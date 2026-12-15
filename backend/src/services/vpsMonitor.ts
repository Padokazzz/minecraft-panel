import { SSHService } from './sshService';
import { logger } from '../utils/logger';

// Read Linux counters without sudo or any dependency on the game session.
export const probe = `timeout 6s python3 - <<'PY'
import json, os, shutil
from pathlib import Path
def read(name):
    return Path('/proc', name).read_text()
cpu = list(map(int, read('stat').splitlines()[0].split()[1:9]))
mem = {line.split(':')[0]: int(line.split()[1])*1024 for line in read('meminfo').splitlines()}
net = [line.split(':')[1].split() for line in read('net/dev').splitlines()[2:] if line.split(':')[0].strip() != 'lo']
disk = shutil.disk_usage('/home')
print(json.dumps(dict(
    boot=read('sys/kernel/random/boot_id').strip(), uptime=float(read('uptime').split()[0]),
    ticks=sum(cpu), idle=cpu[3]+cpu[4], wait=cpu[4], cores=os.cpu_count(), load=os.getloadavg(),
    memory=mem['MemTotal'], available=mem['MemAvailable'], swap=mem['SwapTotal'], swapFree=mem['SwapFree'],
    disk=disk.total, used=disk.used, free=disk.free,
    rx=sum(int(row[0]) for row in net), tx=sum(int(row[8]) for row in net))))
PY`;

interface Counters {
    boot: string;
    uptime: number;
    ticks: number;
    idle: number;
    wait: number;
    rx: number;
    tx: number;
    cores: number;
    load: number[];
    memory: number;
    available: number;
    swap: number;
    swapFree: number;
    disk: number;
    used: number;
    free: number;
}

export function sample(current: Counters, previous?: Counters) {
    const { boot, ticks, idle, wait, rx, tx, ...values } = current;
    const elapsed = previous ? current.uptime - previous.uptime : 0;
    const delta = previous ? ticks - previous.ticks : 0;
    const base = previous?.boot === boot && elapsed > 0 && elapsed < 30 && delta > 0 ? previous : null;
    const percent = (n: number) => Math.round(Math.max(0, Math.min(1, n / delta)) * 1000) / 10;
    return {
        ...values,
        cpu: base ? percent(delta - (idle - base.idle)) : null,
        ioWait: base ? percent(wait - base.wait) : null,
        download: base && rx >= base.rx ? Math.round((rx - base.rx) / elapsed) : null,
        upload: base && tx >= base.tx ? Math.round((tx - base.tx) / elapsed) : null,
    };
}

export function createMonitor(ssh = new SSHService()) {
    let previous: Counters | undefined;
    let busy = false;
    const history: { at: number; metrics: ReturnType<typeof sample> | null }[] = [];
    async function collect() {
        if (busy) return;
        busy = true;
        let metrics = null;
        try {
            const result = await ssh.executeCommand(probe);
            if (!result.success) throw new Error(result.error || 'VPS probe failed');
            const raw: Counters = JSON.parse(result.output);
            if (!raw.boot || !raw.memory || !raw.disk || !Array.isArray(raw.load)) throw new Error('Invalid VPS data');
            metrics = sample(raw, previous);
            previous = raw;
        } catch (error) {
            if (history.at(-1)?.metrics !== null) logger.warn('VPS monitoring unavailable', error);
            previous = undefined;
        } finally {
            const at = Date.now();
            history.push({ at, metrics });
            while (history[0].at < at - 3600000) history.shift();
            busy = false;
        }
    }
    return {
        collect,
        snapshot: () => ({ now: Date.now(), history }),
        start() {
            void collect();
            const timer = setInterval(collect, 10000);
            return async () => {
                clearInterval(timer);
                await ssh.disconnect();
            };
        },
    };
}
