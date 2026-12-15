import test from 'node:test';
import assert from 'node:assert/strict';
import { SSHService } from '../src/services/sshService';
import { createMonitor, sample, probe } from '../src/services/vpsMonitor';

const initial = {
    boot: 'a', uptime: 30, ticks: 3000, idle: 1500, wait: 10, cores: 2,
    memory: 1000, available: 500, swap: 200, swapFree: 100, disk: 2000,
    used: 400, free: 1600, load: [0, 0, 0], rx: 1000, tx: 1000
};
const next = { ...initial, uptime: 40, ticks: 5000, idle: 3000, wait: 30, rx: 6000, tx: 3000 };

test('CPU and byte rates use actual elapsed time, never cross reboots or counter resets', () => {
    const result = sample(next, initial);
    assert.equal(result.cpu, 25);
    assert.equal(result.ioWait, 1);
    assert.equal(result.download, 500);
    assert.equal(result.upload, 200);
    assert.equal(sample(next).cpu, null);
    assert.equal(sample({ ...next, boot: 'b' }, initial).cpu, null);
    assert.equal(sample({ ...next, rx: 0 }, initial).download, null);
    assert.equal(sample({ ...next, uptime: 100 }, initial).upload, null);
});

test('VPS survives missing screen, marks outages, resumes and drops old samples', async t => {
    const ssh = new SSHService();
    const monitor = createMonitor(ssh);
    let now = 100000;
    t.mock.method(Date, 'now', () => now);
    const replies = [initial, null, initial, next, next];
    t.mock.method(ssh, 'executeCommand', async () => {
        const data = replies.shift();
        if (!data) throw new Error('SSH unavailable');
        return { success: true, output: JSON.stringify(data) };
    });
    assert.doesNotMatch(probe, /screen|minecraft|bedrock|sudo/i);
    for (let i = 0; i < 4; i++) {
        await monitor.collect();
        now += 10000;
    }
    const history = monitor.snapshot().history;
    assert.equal(history[0].metrics?.memory, 1000);
    assert.equal(history[1].metrics, null);
    assert.equal(history[2].metrics?.cpu, null);
    assert.equal(history[3].metrics?.cpu, 25);
    now += 3600000;
    await monitor.collect();
    assert.equal(monitor.snapshot().history.length, 1);
});

test('authenticated VPS metrics stay available when Bedrock is stopped', async t => {
    const { default: fastify } = await import('fastify');
    const { default: jwt } = await import('jsonwebtoken');
    const { serverRoutes } = await import('../src/routes/server');
    process.env.JWT_SECRET = 'local-test-only';
    const app = fastify();
    t.after(() => app.close());
    t.mock.method(SSHService.prototype, 'executeCommand', async (command: string) => ({
        success: true,
        output: command === probe ? JSON.stringify(initial) : 'stopped\n1.26.20.5\n'
    }));
    await app.register(serverRoutes, { prefix: '/api/server' });
    const headers = { authorization: 'Bearer ' + jwt.sign({ role: 'operator' }, process.env.JWT_SECRET) };
    const unauth = await app.inject({ url: '/api/server/vps', headers: { authorization: 'Bearer invalid' } });
    assert.equal(unauth.statusCode, 403);
    const game = await app.inject({ url: '/api/server/status', headers });
    assert.equal(game.json().online, false);
    const host = await app.inject({ url: '/api/server/vps', headers });
    assert.equal(host.statusCode, 200);
    assert.equal(host.json().history[0].metrics.cores, 2);
});
