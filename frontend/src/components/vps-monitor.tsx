'use client';

import { useEffect, useState, useId } from 'react';
import { ArrowDown, ArrowUp, Cpu, HardDrive, MemoryStick, Layers3 } from 'lucide-react';

import { apiClient, type VpsMetrics, type VpsReport } from '@/lib/api';

function bytes(n: number) {
  const unit = Math.min(4, Math.floor(Math.log2(Math.max(n, 1)) / 10));
  return (n / 1024 ** unit).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
    + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][unit];
}

const rate = (n: number | null) => n == null ? '—' : bytes(n) + '/s';
const percent = (n: number | null) => n == null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
const ram = (m: VpsMetrics) => 100 * (1 - m.available / m.memory);
const disk = (m: VpsMetrics) => 100 * m.used / m.disk;
const time = (t: number) => new Date(t).toLocaleTimeString('pt-BR');

const palette = ['var(--cpu)', 'var(--ram)', 'var(--rx)', 'var(--tx)'];
const stamp = (at: number) => time(at).slice(0, 5);
const series = {
  usage: [
    { name: 'CPU', color: palette[0], read: (m: VpsMetrics) => m.cpu },
    { name: 'RAM', color: palette[1], read: ram },
  ],
  network: [
    { name: 'Entrada', color: palette[2], read: (m: VpsMetrics) => m.download },
    { name: 'Saída', color: palette[3], read: (m: VpsMetrics) => m.upload },
  ],
};

function History({ report, minutes, kind }: {
  report: VpsReport; minutes: number; kind: keyof typeof series;
}) {
  const id = useId();
  const [cursor, setCursor] = useState<number | null>(null);
  const network = kind === 'network';
  const format = network ? rate : percent;
  const lines = series[kind];
  const end = report.now;
  const start = Math.max(end - minutes * 60000, Math.min(report.history[0].at, end - 60000));
  const points = report.history.filter(p => p.at >= start).map(p => ({
    at: p.at, x: (p.at - start) / (end - start),
    values: lines.map(line => p.metrics ? line.read(p.metrics) : null),
  }));
  const peak = Math.max(1, ...points.flatMap(p => p.values.map(v => v ?? 0)));
  const scale = !network ? 1 : peak >= 1048576 ? 1048576 : peak >= 1024 ? 1024 : 1;
  const max = network ? Math.ceil(peak / scale / 4) * 4 * scale : Math.min(100, Math.ceil(peak / 20) * 20);
  const unit = scale === 1 ? 'B/s' : scale === 1024 ? 'KiB/s' : 'MiB/s';
  const selected = cursor === null || cursor < start || !points.length ? null : points.reduce((a, b) =>
    Math.abs(b.at - cursor) < Math.abs(a.at - cursor) ? b : a);
  const latest = points.at(-1);
  const focused = selected ?? latest;
  const index = focused ? points.indexOf(focused) : 0;
  const inspect = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursor(start + (e.clientX - rect.left) / rect.width * (end - start));
  };
  return (
    <section className="plot panel">
      <div className="plot-head">
        <h3>{network ? 'Tráfego de rede' : 'Uso de recursos'}</h3>
        <span>{network ? unit : '%'}</span>
      </div>
      <div className="legend">
        {lines.map((line, i) => (
          <span key={line.name}>
            {network ? (i ? <ArrowUp color={line.color} size={15} /> : <ArrowDown color={line.color} size={15} />)
              : <i style={{ background: line.color }} />}
            {line.name} <b>{format(latest?.values[i] ?? null)}</b>
          </span>
        ))}
      </div>
      <div className="graph" role="slider" tabIndex={0}
        aria-label={network ? 'Histórico de tráfego' : 'Histórico de CPU e memória'}
        aria-valuemin={0} aria-valuemax={Math.max(0, points.length-1)} aria-valuenow={index}
        aria-valuetext={focused ? [time(focused.at), ...lines.map((line,i) => line.name + ' ' + format(focused.values[i]))].join(', ') : 'Sem dados'}
        onKeyDown={e => {
          const keys: Record<string, number> = {
            ArrowLeft: index-1, ArrowDown: index-1, ArrowRight: index+1, ArrowUp: index+1,
            Home: 0, End: points.length-1,
          };
          if (e.key === 'Escape') setCursor(null);
          if (e.key in keys && points.length) {
            e.preventDefault();
            setCursor(points[Math.max(0, Math.min(points.length-1, keys[e.key]))].at);
          }
        }}
        onPointerDown={inspect} onPointerMove={inspect}
        onPointerLeave={e => { if (e.pointerType !== 'touch') setCursor(null); }}
        onBlur={() => setCursor(null)}>
        {[0,1,2,3,4].map(i => <div key={i} className="gridline" style={{ top: i * 25 + '%' }}>
          <span>{(max / scale * (4 - i) / 4).toLocaleString('pt-BR')}</span>
        </div>)}
        <svg viewBox="0 0 500 150" preserveAspectRatio="none" aria-label={network ? 'Entrada e saída de rede' : 'CPU e memória'} role="img">
          {lines.map(({ color, name }, i) => {
            const groups: { x: number; y: number }[][] = [];
            points.forEach(({ at, values, x }, j) => {
              const v = values[i];
              if (v == null) return;
              if (points[j-1]?.values[i] == null || at - points[j-1].at > 18000) groups.push([]);
              groups[groups.length-1].push({ x: x * 500, y: 150 * (1 - v / max) });
            });
            return <g key={name}>
              <defs><linearGradient id={id+i} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor={color} stopOpacity=".11" /><stop offset="1" stopColor={color} stopOpacity=".015" />
              </linearGradient></defs>
              {groups.map((group, index) => {
                const d = 'M' + group.map(p => p.x + ',' + p.y).join(' L');
                const last = group[group.length-1];
                return <g key={index}>
                  <path d={d + ' L' + last.x + ',150 L' + group[0].x + ',150 Z'} fill={'url(#' + id+i + ')'} />
                  <path d={d} fill="none" stroke={color} strokeDasharray={i ? "6 3" : undefined} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  <circle cx={last.x} cy={last.y} r="3" fill={color} stroke="var(--card)" />
                </g>;
              })}
            </g>;
          })}
        </svg>
        {selected && selected.values.map((value, i) => value === null ? null : (
          <span key={i} className="sample-dot" style={{
            left: selected.x * 100 + '%', top: 100 - value / max * 100 + '%', background: lines[i].color,
          }} />
        ))}
        {selected && <div className="cursor" style={{ left: selected.x * 100 + '%' }}>
          <div style={selected.x > .5 ? { right: 7 } : { left: 7 }}>
            {time(selected.at)}
            {lines.map((line,i) => <span key={line.name}>{line.name} <b>{format(selected.values[i])}</b></span>)}
          </div>
        </div>}
        <div className="ticks">{[0,1,2,3,4].map(i => {
          const t = start + (end-start) * i / 4;
          return <span key={i}>{end-start < 240000 ? time(t) : stamp(t)}</span>;
        })}</div>
      </div>
    </section>
  );
}

export function VpsMonitor({ compact = false }: { compact?: boolean }) {
  const [report, setReport] = useState<VpsReport>();
  const [failed, setFailed] = useState(false);

  const [minutes, setMinutes] = useState(10);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const next = await apiClient.getVps();
        if (active) {
          setReport(next);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    };
    void refresh();
    const timer = setInterval(refresh, 10000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const latest = report?.history.at(-1);
  const last = report?.history.findLast(point => point.metrics !== null);
  const m = last?.metrics;
  const fresh = !failed && report && latest?.metrics && report.now - latest.at < 25000;
  const status = failed ? 'Sem resposta da API' : !latest ? 'Coletando dados…'
    : fresh ? 'Conectada' : 'Sem leitura recente da VPS';
  const tiles = m ? [
    { label: 'Processador', icon: Cpu, usage: m.cpu, detail: m.cores + ' vCPUs' },
    { label: 'Memória RAM', icon: MemoryStick, usage: ram(m), detail: bytes(m.memory-m.available) + ' de ' + bytes(m.memory) },
    { label: 'Disco', icon: HardDrive, usage: disk(m), detail: bytes(m.used) + ' de ' + bytes(m.disk) },
    { label: 'Swap', icon: Layers3, usage: m.swap ? 100*(1-m.swapFree/m.swap) : null, detail: m.swap ? bytes(m.swap-m.swapFree) + ' de ' + bytes(m.swap) : 'Desativada' },
  ] : [];
  return (
    <section aria-label="Monitoramento da VPS" className={compact ? "monitor compact" : "monitor"}>
      <div className="monitor-top">
        <div>
          <div className="heading"><h2>Desempenho da VPS</h2>
            <span role="status" className={'live ' + (fresh ? '' : 'waiting')}><i />{status}</span>
          </div>
          <p>{last ? (fresh ? 'Atualizado às ' : 'Última leitura às ') + time(last.at) : 'Aguardando primeira leitura'} · a cada 10 s</p>
        </div>
        <div className="ranges" aria-label="Intervalo dos gráficos">
          {[10, 30, 60].map(n => <button key={n} onClick={() => setMinutes(n)} aria-pressed={n===minutes}>
            {n === 60 ? '1 hora' : n + ' min'}</button>)}
        </div>
      </div>
      {m && report ? <>
        <div className="tiles panel">
          {tiles.map(({ label, icon: Icon, usage, detail }, i) =>
            <section key={label} className="tile" style={{ '--accent': i < 2 ? palette[i] : "var(--storage)" } as React.CSSProperties}>
              <h3><span><Icon size={18} /></span>{label}</h3>
              <strong>{percent(usage)}</strong>
              <div className="meter"><div style={{ transform: 'scaleX(' + (usage ?? 0) / 100 + ')' }} /></div>
              <div className="tile-detail">{detail}</div>
            </section>)}
        </div>
        {!fresh && <p className="stale">Dados da última leitura disponível. Reconectando…</p>}
        <div className="plots">
          <History report={report} minutes={minutes} key={"usage"+minutes} kind="usage" />
          <History report={report} minutes={minutes} key={"network"+minutes} kind="network" />
        </div>
        <div className="details panel">
          <div><span>Tempo em atividade<b>{Math.floor(m.uptime/86400)}d {Math.floor(m.uptime/3600)%24}h {Math.floor(m.uptime/60)%60}min</b></span></div>
          <div><span>Carga · 1 / 5 / 15 min<b>{m.load.map(n => n.toFixed(2).replace('.', ',')).join('  /  ')}</b></span></div>
          <div><span>Espera por disco<b>{percent(m.ioWait)}</b></span></div>
          <div><span>Espaço livre · /home<b>{bytes(m.free)}</b></span></div>
          <div><span>RAM disponível<b>{bytes(m.available)}</b></span></div>
        </div>
      </> : <div className="panel p-8 text-center text-sm text-slate-500">{failed ? 'Tentando reconectar à API…' : 'Aguardando métricas da VPS…'}</div>}
    </section>
  );
}
