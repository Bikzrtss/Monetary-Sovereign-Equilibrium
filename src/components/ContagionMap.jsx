import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { GROUPS, NODES, EDGES, TRIGGERS, SPIRAL } from '../data/network.js';
import { SectionHeader, Panel, PanelHead, StatusBadge, TONE } from './ui.jsx';
import { usePrefersReducedMotion, SPRING } from '../lib/hooks.js';
import { useScenario } from '../lib/store.jsx';
import { useLang } from '../lib/i18n.jsx';

const W = 1040;
const H = 550;

const ANCHORS = {
  msci: [115, 115],
  usd: [115, 275],
  infl: [115, 425],
  imf: [215, 498],
  passive: [305, 92],
  active: [305, 195],
  ihsg: [465, 128],
  sell: [590, 128],
  rotate: [600, 290],
  fxd: [715, 145],
  idr: [740, 270],
  vol: [555, 210],
  sbn: [730, 402],
  birate: [320, 405],
  fxi: [545, 388],
  srbi: [465, 502],
  comm: [335, 300],
  reserves: [680, 502],
  impinfl: [850, 190],
  firms: [835, 335],
  credit: [845, 445],
  hh: [955, 265],
};

const EDGE_STYLE = {
  p: { stroke: '#FF2A5F', label: 'Transmisi tekanan', labelEn: 'Pressure cascade' },
  s: { stroke: '#00F5A0', label: 'Redaman / stabilisasi', labelEn: 'Damping / stabilization' },
  i: { stroke: '#2979FF', label: 'Rujukan kerangka / sinyal', labelEn: 'Framework / signal' },
};

function computeDownstream(rootId) {
  if (!rootId) return new Set();
  const visited = new Set([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const cur = queue.shift();
    for (const [u, v] of EDGES) {
      if (u === cur && !visited.has(v)) {
        visited.add(v);
        queue.push(v);
      }
    }
  }
  return visited;
}

export default function ContagionMap() {
  const { isEn } = useLang();
  const { log } = useScenario();
  const reduced = usePrefersReducedMotion();
  const svgRef = useRef(null);
  const [selected, setSelected] = useState('msci');
  const [hovered, setHovered] = useState(null);
  const [triggerFilter, setTriggerFilter] = useState('msci');
  const [showSpiral, setShowSpiral] = useState(false);
  const [showTable, setShowTable] = useState(false);

  const simRef = useRef(
    NODES.map((n) => {
      const [ax, ay] = ANCHORS[n.id] ?? [W / 2, H / 2];
      return { ...n, x: ax, y: ay, vx: 0, vy: 0, ax, ay, pinned: false };
    }),
  );
  const [positions, setPositions] = useState(() =>
    Object.fromEntries(simRef.current.map((n) => [n.id, { x: n.x, y: n.y }])),
  );
  const dragRef = useRef(null);

  useEffect(() => {
    if (reduced) return undefined;
    let raf = 0;
    let ticks = 0;
    const nodes = simRef.current;
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

    const step = () => {
      ticks += 1;
      const activeDrag = dragRef.current !== null;
      if (ticks < 160 || activeDrag) {
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            const d2 = Math.max(180, dx * dx + dy * dy);
            const d = Math.sqrt(d2);
            const f = 920 / d2;
            dx = (dx / d) * f;
            dy = (dy / d) * f;
            if (!a.pinned) { a.vx -= dx; a.vy -= dy; }
            if (!b.pinned) { b.vx += dx; b.vy += dy; }
          }
        }
        for (const [u, v] of EDGES) {
          const a = byId[u];
          const b = byId[v];
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.max(1, Math.hypot(dx, dy));
          const k = 0.008 * (d - 135);
          const fx = (dx / d) * k;
          const fy = (dy / d) * k;
          if (!a.pinned) { a.vx += fx; a.vy += fy; }
          if (!b.pinned) { b.vx -= fx; b.vy -= fy; }
        }
        for (const n of nodes) {
          if (n.pinned) continue;
          n.vx += (n.ax - n.x) * 0.045;
          n.vy += (n.ay - n.y) * 0.045;
          n.vx *= 0.78;
          n.vy *= 0.78;
          n.x = Math.max(70, Math.min(W - 85, n.x + n.vx));
          n.y = Math.max(42, Math.min(H - 36, n.y + n.vy));
        }
        setPositions(Object.fromEntries(nodes.map((n) => [n.id, { x: n.x, y: n.y }])));
      }
      if (ticks < 160 || activeDrag) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const startDrag = (id, e) => {
    e.stopPropagation();
    const n = simRef.current.find((x) => x.id === id);
    if (!n) return;
    n.pinned = true;
    dragRef.current = id;
    setSelected(id);
    const move = (ev) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      n.x = Math.max(40, Math.min(W - 40, ((ev.clientX - rect.left) / rect.width) * W));
      n.y = Math.max(36, Math.min(H - 36, ((ev.clientY - rect.top) / rect.height) * H));
      setPositions((prev) => ({ ...prev, [id]: { x: n.x, y: n.y } }));
    };
    const up = () => {
      n.ax = n.x;
      n.ay = n.y;
      n.pinned = false;
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const focusId = hovered || selected;
  const downstream = useMemo(() => computeDownstream(triggerFilter), [triggerFilter]);
  const spiralEdges = useMemo(() => {
    const s = new Set();
    for (let i = 0; i < SPIRAL.length - 1; i++) s.add(`${SPIRAL[i]}->${SPIRAL[i + 1]}`);
    return s;
  }, []);

  const activeNode = NODES.find((n) => n.id === focusId) ?? NODES[0];
  const connectedIn = EDGES.filter(([, v]) => v === activeNode.id).map(([u, , t]) => ({ node: NODES.find((n) => n.id === u), type: t }));
  const connectedOut = EDGES.filter(([u]) => u === activeNode.id).map(([, v, t]) => ({ node: NODES.find((n) => n.id === v), type: t }));

  return (
    <section id="kontagion" aria-labelledby="ctg-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <SectionHeader
        id="ctg-t"
        index="04"
        kicker={isEn ? 'Force-Directed Contagion Graph · Spillover Map' : 'Graf jaringan terarah · peta rambatan'}
        title={
          isEn ? (
            <>
              Contagion map &amp; <span className="text-cobalt">feedback</span>.
            </>
          ) : (
            <>
              Peta kontagion &amp; <span className="text-cobalt">umpan balik</span>.
            </>
          )
        }
        lede={
          isEn
            ? 'Trace how MSCI rebalancing, global USD tightening, or domestic fundamentals cascade through equities, FX, sovereign bonds, and household purchasing power—and where BI and IMF IPF tools intervene.'
            : 'Telusuri bagaimana guncangan indeks MSCI, penguatan dolar global, atau pelemahan fundamental merambat melalui pasar saham, permintaan valas, SBN, hingga daya beli rumah tangga.'
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="overflow-hidden lg:col-span-9">
          <PanelHead
            code="NET-04"
            title={isEn ? 'Macro-financial transmission network (drag nodes · hover paths)' : 'Jaringan transmisi makro-finansial (seret simpul · arahkan kursor)'}
            tone="cobalt"
            right={<StatusBadge status="ILUS" />}
          />

          <div className="flex flex-wrap items-center gap-2 border-b hairline px-4 py-2.5">
            <span className="label mr-1">{isEn ? 'Trigger path:' : 'Jalur pemicu:'}</span>
            {TRIGGERS.map((tr) => {
              const on = triggerFilter === tr.id && !showSpiral;
              const lbl = isEn ? tr.labelEn : tr.label;
              return (
                <button
                  key={tr.id}
                  onClick={() => {
                    setShowSpiral(false);
                    setTriggerFilter(tr.id);
                    setSelected(tr.id);
                    log(`KONTAGION → "${lbl}"`);
                  }}
                  className="border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors"
                  style={{
                    borderColor: on ? TONE[tr.tone] : '#2A3445',
                    color: on ? TONE[tr.tone] : '#8A96A8',
                    background: on ? `${TONE[tr.tone]}14` : 'transparent',
                  }}
                >
                  {lbl}
                </button>
              );
            })}
            <button
              onClick={() => {
                setShowSpiral((s) => !s);
                setSelected('active');
                log('KONTAGION → expectation spiral');
              }}
              className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                showSpiral ? 'border-vermilion bg-vermilion/10 text-vermilion' : 'border-hair2 text-mute hover:text-ink'
              }`}
            >
              ⟳ {isEn ? 'Expectation spiral' : 'Spiral ekspektasi'}
            </button>
            <button
              onClick={() => {
                setShowSpiral(false);
                setTriggerFilter(null);
              }}
              className={`border px-2 py-1 font-mono text-[10px] uppercase ${
                !triggerFilter && !showSpiral ? 'border-emerald text-emerald' : 'border-hair2 text-dim hover:text-ink'
              }`}
            >
              {isEn ? 'All paths' : 'Semua jalur'}
            </button>
            <button
              onClick={() => setShowTable((t) => !t)}
              className="ml-auto border border-hair2 px-2 py-1 font-mono text-[10px] uppercase text-mute hover:text-ink"
            >
              {showTable ? (isEn ? 'Graph view' : 'Tampilan graf') : (isEn ? 'Accessible table' : 'Tabel aksesibel')}
            </button>
          </div>

          {showTable ? (
            <div className="max-h-[520px] overflow-auto p-4 scrollbar-thin">
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead>
                  <tr className="border-b hairline text-dim">
                    <th className="py-2 pr-3">{isEn ? 'Source node' : 'Dari simpul'}</th>
                    <th className="py-2 pr-3">{isEn ? 'Target node' : 'Ke simpul'}</th>
                    <th className="py-2 pr-3">{isEn ? 'Channel type' : 'Sifat hubungan'}</th>
                  </tr>
                </thead>
                <tbody>
                  {EDGES.map(([u, v, t]) => {
                    const nu = NODES.find((n) => n.id === u);
                    const nv = NODES.find((n) => n.id === v);
                    return (
                      <tr key={`${u}-${v}`} className="border-b border-hair/60">
                        <td className="py-1.5 pr-3 text-ink">{isEn ? nu?.labelEn : nu?.label}</td>
                        <td className="py-1.5 pr-3 text-ink">{isEn ? nv?.labelEn : nv?.label}</td>
                        <td className="py-1.5 pr-3" style={{ color: EDGE_STYLE[t].stroke }}>
                          {isEn ? EDGE_STYLE[t].labelEn : EDGE_STYLE[t].label}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto bg-void/60 scrollbar-thin">
              <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="block min-w-[760px] select-none" role="img" aria-label={isEn ? 'Interactive contagion graph' : 'Graf terarah interaktif kontagion ekonomi'}>
                <defs>
                  {Object.entries(EDGE_STYLE).map(([k, v]) => (
                    <marker key={k} id={`arr-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={v.stroke} />
                    </marker>
                  ))}
                </defs>

                {[
                  [110, isEn ? 'ZONE I · TRIGGERS' : 'ZONA I · PEMICU'],
                  [350, isEn ? 'ZONE II · PORTFOLIOS & POLICY' : 'ZONA II · PORTOFOLIO & KEBIJAKAN'],
                  [675, isEn ? 'ZONE III · MARKETS & FX' : 'ZONA III · PASAR ASET & KURS'],
                  [895, isEn ? 'ZONE IV · REAL SECTOR' : 'ZONA IV · SEKTOR RIIL'],
                ].map(([x, txt]) => (
                  <text key={txt} x={x} y="22" textAnchor="middle" fill="#5B6678" fontFamily="JetBrains Mono" fontSize="9.5" letterSpacing="1.4">
                    {txt}
                  </text>
                ))}

                {EDGES.map(([u, v, kind]) => {
                  const a = positions[u];
                  const b = positions[v];
                  if (!a || !b) return null;
                  const dx = b.x - a.x;
                  const dy = b.y - a.y;
                  const d = Math.max(1, Math.hypot(dx, dy));
                  const nr = (NODES.find((n) => n.id === v)?.r ?? 10) + 5;
                  const ex = b.x - (dx / d) * nr;
                  const ey = b.y - (dy / d) * nr;
                  const mx = (a.x + ex) / 2 - (dy / d) * 16;
                  const my = (a.y + ey) / 2 + (dx / d) * 16;
                  const pathD = `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
                  const directFocus = focusId && (u === focusId || v === focusId);
                  const inSpiral = showSpiral && spiralEdges.has(`${u}->${v}`);
                  const inTrigger = !showSpiral && triggerFilter && downstream.has(u) && downstream.has(v);
                  const highlighted = directFocus || inSpiral || inTrigger || (!triggerFilter && !showSpiral && !hovered);
                  const pulse = directFocus || inSpiral || (inTrigger && (u === triggerFilter || kind === 'p'));
                  const col = EDGE_STYLE[kind].stroke;
                  return (
                    <g key={`${u}-${v}`} opacity={highlighted ? 0.92 : 0.14} style={{ transition: 'opacity 0.25s ease' }}>
                      <path d={pathD} fill="none" stroke={col} strokeWidth={directFocus || inSpiral ? 2 : 1.15} markerEnd={`url(#arr-${kind})`} />
                      {pulse ? <path d={pathD} fill="none" stroke="#FFFFFF" strokeWidth="1.4" className="dash-pulse" /> : null}
                    </g>
                  );
                })}

                {NODES.map((n) => {
                  const p = positions[n.id] ?? { x: 0, y: 0 };
                  const gCol = GROUPS[n.group].color;
                  const isFocus = focusId === n.id;
                  const inSpiral = showSpiral && SPIRAL.includes(n.id);
                  const active =
                    isFocus ||
                    inSpiral ||
                    (!showSpiral && triggerFilter && downstream.has(n.id)) ||
                    (!triggerFilter && !showSpiral) ||
                    (focusId && EDGES.some(([u, v]) => (u === focusId && v === n.id) || (v === focusId && u === n.id)));
                  const lbl = isEn ? n.labelEn : n.label;
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
                      className="cursor-grab active:cursor-grabbing"
                      opacity={active ? 1 : 0.28}
                      onPointerDown={(e) => startDrag(n.id, e)}
                      onPointerEnter={() => setHovered(n.id)}
                      onPointerLeave={() => setHovered(null)}
                      onClick={() => setSelected(n.id)}
                      tabIndex={0}
                      role="button"
                      aria-label={lbl}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(n.id)}
                    >
                      {isFocus || inSpiral ? (
                        <circle r={n.r + 7} fill="none" stroke={inSpiral ? '#FF2A5F' : gCol} strokeOpacity="0.6" className="dash-pulse" />
                      ) : null}
                      <circle r={n.r} fill="#07090D" stroke={gCol} strokeWidth={isFocus ? 2.4 : 1.4} />
                      <circle r="2.6" fill={gCol} />
                      <text y={n.r + 14} textAnchor="middle" fill={isFocus ? '#FFFFFF' : '#E8ECF2'} fontFamily="JetBrains Mono" fontSize="9.5" fontWeight={isFocus ? '700' : '500'}>
                        {lbl}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-5 border-t hairline px-4 py-2.5 font-mono text-[10px] text-mute">
            {Object.entries(GROUPS).map(([k, g]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                {isEn ? g.labelEn : g.label}
              </span>
            ))}
            <span className="ml-auto inline-flex flex-wrap items-center gap-4">
              {Object.entries(EDGE_STYLE).map(([k, s]) => (
                <span key={k} className="inline-flex items-center gap-1.5" style={{ color: s.stroke }}>
                  <span className="h-0.5 w-4" style={{ background: s.stroke }} />
                  {isEn ? s.labelEn : s.label}
                </span>
              ))}
            </span>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          <Panel className="flex-1">
            <PanelHead code="INS-04" title={isEn ? 'Node inspector' : 'Inspektur simpul'} tone="emerald" />
            <motion.div key={`${activeNode.id}-${isEn}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: SPRING }} className="p-4">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2" style={{ background: GROUPS[activeNode.group].color }} />
                <span className="label">{isEn ? GROUPS[activeNode.group].labelEn : GROUPS[activeNode.group].label}</span>
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold tracking-tighter2 text-ink">
                {isEn ? activeNode.labelEn : activeNode.label}
              </h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-mute">
                {isEn ? activeNode.descEn : activeNode.desc}
              </p>

              <div className="mt-5 border-t hairline pt-3">
                <div className="label">{isEn ? `Upstream inputs (${connectedIn.length})` : `Masukan hulu (${connectedIn.length})`}</div>
                {connectedIn.length ? (
                  <ul className="mt-2 space-y-1.5 font-mono text-[11px]">
                    {connectedIn.map(({ node, type }) => (
                      <li key={node.id} className="flex items-center justify-between gap-2">
                        <button onClick={() => setSelected(node.id)} className="truncate text-left text-ink hover:underline">
                          ← {isEn ? node.labelEn : node.label}
                        </button>
                        <span className="shrink-0 text-[9.5px]" style={{ color: EDGE_STYLE[type].stroke }}>
                          {type === 'p' ? (isEn ? 'SHOCK' : 'TEKANAN') : type === 's' ? (isEn ? 'DAMP' : 'REDAMAN') : (isEn ? 'FRAME' : 'KERANGKA')}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-1 font-mono text-[11px] text-dim">{isEn ? 'Exogenous trigger / benchmark.' : 'Simpul pemicu eksogen / acuan.'}</div>
                )}
              </div>

              <div className="mt-4 border-t hairline pt-3">
                <div className="label">{isEn ? `Downstream spillover (${connectedOut.length})` : `Rambatan hilir (${connectedOut.length})`}</div>
                {connectedOut.length ? (
                  <ul className="mt-2 space-y-1.5 font-mono text-[11px]">
                    {connectedOut.map(({ node, type }) => (
                      <li key={node.id} className="flex items-center justify-between gap-2">
                        <button onClick={() => setSelected(node.id)} className="truncate text-left text-ink hover:underline">
                          → {isEn ? node.labelEn : node.label}
                        </button>
                        <span className="shrink-0 text-[9.5px]" style={{ color: EDGE_STYLE[type].stroke }}>
                          {type === 'p' ? (isEn ? 'SHOCK' : 'TEKANAN') : type === 's' ? (isEn ? 'DAMP' : 'REDAMAN') : (isEn ? 'FRAME' : 'KERANGKA')}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-1 font-mono text-[11px] text-dim">{isEn ? 'Terminal real-sector node.' : 'Ujung transmisi sektor riil.'}</div>
                )}
              </div>
            </motion.div>
          </Panel>

          <Panel className="p-4">
            <div className="label !text-amber">{isEn ? 'Structural takeaway' : 'Pelajaran struktural'}</div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-mute">
              {isEn ? (
                <>
                  Notice <b className="text-ink">Passive Index Funds</b>: no arrow from <b className="text-emerald">BI-Rate</b> cancels mandated
                  benchmark exits. Instead, <b className="text-emerald">communication</b>, <b className="text-emerald">SRBI/SBN depth</b>, and{' '}
                  <b className="text-emerald">DNDF/FXI</b> act directly on <b className="text-ink">expectations</b> and{' '}
                  <b className="text-ink">conversion ratio q</b>.
                </>
              ) : (
                <>
                  Perhatikan simpul <b className="text-ink">Dana pasif</b>: tidak ada panah dari <b className="text-emerald">BI-Rate</b> yang
                  memutus kewajiban penyesuaian indeks. Sebaliknya, <b className="text-emerald">komunikasi</b>, <b className="text-emerald">SRBI/SBN</b>, dan{' '}
                  <b className="text-emerald">Triple Intervention</b> bekerja di simpul <b className="text-ink">ekspektasi</b> serta{' '}
                  <b className="text-ink">konversi valas</b>.
                </>
              )}
            </p>
          </Panel>
        </div>
      </div>
    </section>
  );
}
