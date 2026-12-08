import { useMemo, useRef, useState } from 'react';
import { useScenario } from '../lib/store.jsx';
import { sensitivity, simulate, iplHorizonTable, PRESETS } from '../lib/simulator.js';
import { downloadCsv } from '../lib/csv.js';
import { num } from '../lib/format.js';
import { EXTERNAL_BENCHMARKS } from '../data/snapshot.js';
import { SectionHeader, Panel, PanelHead, StatusBadge, MagneticButton, Scramble, Kbd, TONE } from './ui.jsx';
import { useLang } from '../lib/i18n.jsx';

function SensitivityChart({ params, out, lang, isEn }) {
  const svgRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [showAnalyst, setShowAnalyst] = useState(false);
  const [tableMode, setTableMode] = useState(false);

  const pts = useMemo(() => sensitivity(params, 20), [params]);
  const maxY = useMemo(() => {
    const top = Math.max(6, ...pts.map((p) => Math.max(p.q100, p.custom)));
    return Math.ceil(top * 1.12);
  }, [pts]);

  const W = 680;
  const H = 310;
  const pad = { l: 48, r: 20, t: 18, b: 36 };
  const X = (r) => pad.l + (r / 100) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - v / maxY) * (H - pad.t - pad.b);
  const line = (key) => pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${X(p.reductionPct).toFixed(1)} ${Y(p[key]).toFixed(1)}`).join(' ');

  const onMove = (e) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const r = Math.round(Math.max(0, Math.min(100, ((sx - pad.l) / (W - pad.l - pad.r)) * 100)) / 5) * 5;
    const row = pts.find((p) => p.reductionPct === r) ?? pts[0];
    setHover({ x: X(r), y: ((e.clientY - rect.top) / rect.height) * H, row });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b hairline px-4 py-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-cobalt">
          <span className="h-0.5 w-3.5 bg-cobalt" /> q=40%
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-amber">
          <span className="h-0.5 w-3.5 bg-amber" /> q=70% ({isEn ? 'base' : 'esai'})
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-vermilion">
          <span className="h-0.5 w-3.5 bg-vermilion" /> q=100%
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald">
          <span className="h-2 w-2 rotate-45 border border-emerald" /> {isEn ? 'Your scenario' : 'Skenario Anda'} (q_eff={num(out.qEffPct, 1, lang)}%)
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setShowAnalyst((s) => !s)}
            className={`border px-2 py-0.5 font-mono text-[9.5px] uppercase ${showAnalyst ? 'border-amber text-amber' : 'border-hair2 text-dim hover:text-ink'}`}
          >
            {isEn ? 'UBS & Goldman benchmarks' : 'Pembanding UBS & Goldman'}
          </button>
          <button
            onClick={() => setTableMode((t) => !t)}
            className="border border-hair2 px-2 py-0.5 font-mono text-[9.5px] uppercase text-mute hover:text-ink"
          >
            {tableMode ? (isEn ? 'Chart' : 'Grafik') : (isEn ? 'Table' : 'Tabel')}
          </button>
        </div>
      </div>

      {tableMode ? (
        <div className="max-h-[300px] overflow-auto p-4 scrollbar-thin">
          <table className="w-full text-left font-mono text-xs tnum">
            <thead>
              <tr className="border-b hairline text-dim">
                <th className="py-1.5">r (%)</th>
                <th className="py-1.5">F (q=40%)</th>
                <th className="py-1.5">F (q=70%)</th>
                <th className="py-1.5">F (q=100%)</th>
                <th className="py-1.5 text-emerald">{isEn ? 'Active F' : 'F skenario Anda'}</th>
              </tr>
            </thead>
            <tbody>
              {pts.filter((_, i) => i % 5 === 0).map((p) => (
                <tr key={p.reductionPct} className="border-b border-hair/60">
                  <td className="py-1.5 text-ink">{p.reductionPct}%</td>
                  <td className="py-1.5 text-cobalt">${num(p.q40, 2, lang)}B</td>
                  <td className="py-1.5 text-amber">${num(p.q70, 2, lang)}B</td>
                  <td className="py-1.5 text-vermilion">${num(p.q100, 2, lang)}B</td>
                  <td className="py-1.5 text-emerald">${num(p.custom, 2, lang)}B</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className="block w-full cursor-crosshair select-none"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
            role="img"
            aria-label={isEn ? 'FX conversion sensitivity chart' : 'Grafik sensitivitas potensi konversi valas bruto'}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const v = f * maxY;
              const y = Y(v);
              return (
                <g key={f}>
                  <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#1E2633" strokeDasharray={f === 0 ? undefined : '2 5'} />
                  <text x={pad.l - 8} y={y + 3} textAnchor="end" fill="#5B6678" fontFamily="JetBrains Mono" fontSize="9.5">
                    {v.toFixed(1)}
                  </text>
                </g>
              );
            })}
            {[0, 25, 50, 75, 100].map((r) => (
              <g key={r}>
                <line x1={X(r)} x2={X(r)} y1={pad.t} y2={H - pad.b} stroke="#1E2633" strokeOpacity="0.6" />
                <text x={X(r)} y={H - 12} textAnchor="middle" fill="#8A96A8" fontFamily="JetBrains Mono" fontSize="9.5">
                  {r}%
                </text>
              </g>
            ))}

            {showAnalyst ? (
              <g>
                {EXTERNAL_BENCHMARKS.map((bm) =>
                  maxY >= bm.value ? (
                    <g key={bm.id}>
                      <line
                        x1={pad.l}
                        x2={W - pad.r}
                        y1={Y(bm.value)}
                        y2={Y(bm.value)}
                        stroke={bm.color}
                        strokeWidth="1.2"
                        strokeDasharray="4 4"
                      />
                      <text x={pad.l + 8} y={Y(bm.value) - 5} fill={bm.color} fontFamily="JetBrains Mono" fontSize="8.8">
                        {isEn ? `${bm.nameEn} (${bm.sourceEn})` : `${bm.name} (${bm.source})`}
                      </text>
                    </g>
                  ) : null,
                )}
              </g>
            ) : null}

            <path d={line('q40')} fill="none" stroke="#2979FF" strokeWidth="1.5" strokeDasharray="5 4" />
            <path d={line('q70')} fill="none" stroke="#FFB800" strokeWidth="2" />
            <path d={line('q100')} fill="none" stroke="#FF2A5F" strokeWidth="1.5" strokeDasharray="2 3" />
            <path d={line('custom')} fill="none" stroke="#00F5A0" strokeWidth="2.2" />

            <line x1={X(params.reductionPct)} x2={X(params.reductionPct)} y1={pad.t} y2={H - pad.b} stroke="#00F5A0" strokeOpacity="0.45" strokeDasharray="3 4" />
            <g transform={`translate(${X(params.reductionPct)} ${Y(out.conversionUsdBn)})`}>
              <rect x="-5" y="-5" width="10" height="10" transform="rotate(45)" fill="#07090D" stroke="#00F5A0" strokeWidth="2" />
            </g>

            {hover ? (
              <g>
                <line x1={hover.x} x2={hover.x} y1={pad.t} y2={H - pad.b} stroke="#E8ECF2" strokeOpacity="0.45" />
                <line x1={pad.l} x2={W - pad.r} y1={hover.y} y2={hover.y} stroke="#E8ECF2" strokeOpacity="0.2" />
                {['q40', 'q70', 'q100', 'custom'].map((k, idx) => (
                  <circle key={k} cx={hover.x} cy={Y(hover.row[k])} r="3.2" fill={['#2979FF', '#FFB800', '#FF2A5F', '#00F5A0'][idx]} />
                ))}
              </g>
            ) : null}

            <text x="14" y={H / 2} transform={`rotate(-90 14 ${H / 2})`} textAnchor="middle" fill="#5B6678" fontFamily="JetBrains Mono" fontSize="9.5">
              {isEn ? 'F · USD Billions' : 'F · Miliar USD'}
            </text>
          </svg>

          {hover ? (
            <div className="pointer-events-none absolute right-4 top-3 border hairline bg-void/95 px-3 py-2 font-mono text-[10px] tnum shadow-lg">
              <div className="font-semibold text-ink">r = {hover.row.reductionPct}%</div>
              <div className="text-cobalt">q=40%  : ${num(hover.row.q40, 2, lang)}B</div>
              <div className="text-amber">q=70%  : ${num(hover.row.q70, 2, lang)}B</div>
              <div className="text-vermilion">q=100% : ${num(hover.row.q100, 2, lang)}B</div>
              <div className="border-t hairline pt-1 text-emerald">{isEn ? 'Active' : 'Anda'}   : ${num(hover.row.custom, 2, lang)}B</div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function BentoHud() {
  const { lang, isEn } = useLang();
  const { params, out, patch, reset, logLines, log } = useScenario();
  const [compareAll, setCompareAll] = useState(true);

  const presetLabel = {
    terbatas: isEn ? 'Limited' : 'Terbatas',
    menengah: isEn ? 'Moderate' : 'Menengah',
    penuh: isEn ? 'Full · standalone' : 'Penuh · standalone',
  };

  const presetRows = useMemo(
    () => PRESETS.map((p) => ({ ...p, res: simulate({ ...params, reductionPct: p.reductionPct }) })),
    [params],
  );
  const iplRows = useMemo(() => iplHorizonTable(params), [params]);
  const tShare = out.exposureUsdBn > 0 ? (out.transferUsdBn / out.exposureUsdBn) * 100 : 0;
  const dShare = out.exposureUsdBn > 0 ? (out.fxNotTransferredUsdBn / out.exposureUsdBn) * 100 : 0;
  const uShare = Math.max(0, 100 - tShare - dShare);

  return (
    <section id="telemetri" aria-labelledby="hud-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <SectionHeader
        id="hud-t"
        index="05"
        kicker="Bento-Grid Telemetry HUD · Index Shock Lab"
        title={
          isEn ? (
            <>
              Sensitivity stress-test &amp; <span className="text-emerald">audit</span>.
            </>
          ) : (
            <>
              Uji sensitivitas &amp; <span className="text-emerald">audit</span> angka.
            </>
          )
        }
        lede={
          isEn
            ? 'One pure deterministic function powers every card, sensitivity curve, preset matrix, and CSV export across a 20-trading-day scenario horizon (scenario sensitivity, not causal reserve savings).'
            : 'Satu fungsi simulasi deterministik menggerakkan seluruh kartu, kurva sensitivitas, matriks preset, dan ekspor CSV pada horizon skenario 20 hari (sensitivitas asumsi, bukan penghematan devisa kausal).'
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="overflow-hidden lg:col-span-7">
          <PanelHead
            code="HUD-A"
            title={isEn ? 'Gross FX conversion (F) sensitivity to weight reduction (r)' : 'Sensitivitas potensi konversi valas bruto (F) terhadap pengurangan bobot (r)'}
            tone="emerald"
            right={<StatusBadge status="SIM" />}
          />
          <SensitivityChart params={params} out={out} lang={lang} isEn={isEn} />
          <div className="border-t hairline px-4 py-2.5 font-mono text-[10px] text-dim">
            {isEn
              ? 'F denotes gross FX conversion prior to counter-flows, DNDF hedging, and incoming foreign investors—not a direct exchange-rate forecast.'
              : 'F adalah konversi bruto sebelum memperhitungkan transaksi lawan, lindung nilai DNDF, dan arus masuk investor lain — bukan depresiasi kurs.'}
          </div>
        </Panel>

        <Panel className="flex flex-col lg:col-span-5">
          <PanelHead
            code="HUD-B"
            title={isEn ? 'Exposure partition & scenario matrix' : 'Partisi eksposur & pembanding skenario'}
            tone="amber"
            right={
              <button onClick={() => setCompareAll((c) => !c)} className="font-mono text-[9.5px] uppercase text-mute hover:text-ink">
                {compareAll ? (isEn ? 'Hide table' : 'Sembunyikan tabel') : (isEn ? 'Compare presets' : 'Bandingkan preset')}
              </button>
            }
          />
          <div className="p-4">
            <div className="flex items-baseline justify-between font-mono text-xs">
              <span className="text-mute">{isEn ? 'Identity' : 'Identitas'} E = U + T + D = ${num(out.exposureUsdBn, 2, lang)}B</span>
              <span className="text-ink tnum">q={num(out.qEffPct, 0, lang)}% · p_tr={num(out.pTrPct, 0, lang)}%</span>
            </div>
            <div className="mt-2.5 flex h-7 w-full overflow-hidden border hairline bg-void">
              <div className="flex items-center justify-center bg-vermilion/85 font-mono text-[10px] font-bold text-void transition-all duration-500 ease-spring" style={{ width: `${tShare}%` }}>
                {tShare >= 14 ? `T ${num(out.transferUsdBn, 2, lang)}` : ''}
              </div>
              <div className="flex items-center justify-center bg-amber/85 font-mono text-[10px] font-bold text-void transition-all duration-500 ease-spring" style={{ width: `${dShare}%` }}>
                {dShare >= 14 ? `D ${num(out.fxNotTransferredUsdBn, 2, lang)}` : ''}
              </div>
              <div className="flex items-center justify-center bg-emerald/80 font-mono text-[10px] font-bold text-void transition-all duration-500 ease-spring" style={{ width: `${uShare}%` }}>
                {uShare >= 14 ? `U ${num(out.unconvertedUsdBn, 2, lang)}` : ''}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 font-mono text-[10px]">
              <span className="text-vermilion">■ T ({num(out.transferUsdBn, 2, lang)}B)</span>
              <span className="text-amber">■ D ({num(out.fxNotTransferredUsdBn, 2, lang)}B)</span>
              <span className="text-emerald">■ U ({num(out.unconvertedUsdBn, 2, lang)}B)</span>
            </div>

            {compareAll ? (
              <div className="mt-5 border-t hairline pt-3">
                <div className="label mb-2">
                  {isEn
                    ? `Preset comparison at A=$${num(params.assetsUsdBn, 0, lang)}B, w=${num(params.weightPct, 2, lang)}%, q_eff=${num(out.qEffPct, 1, lang)}%`
                    : `Perbandingan preset pada A=${num(params.assetsUsdBn, 0, lang)}M, w=${num(params.weightPct, 2, lang)}%, q_eff=${num(out.qEffPct, 1, lang)}%`}
                </div>
                <table className="w-full text-left font-mono text-[11px] tnum">
                  <thead>
                    <tr className="border-b hairline text-dim">
                      <th className="py-1.5">{isEn ? 'Scenario' : 'Skenario'}</th>
                      <th className="py-1.5 text-right">E ($B)</th>
                      <th className="py-1.5 text-right">F ($B)</th>
                      <th className="py-1.5 text-right">{isEn ? 'IDR Eq.' : 'Ekuiv. Rp'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {presetRows.map((row) => {
                      const active = params.reductionPct === row.reductionPct;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => patch({ reductionPct: row.reductionPct }, `ROW := ${row.label}`)}
                          className={`cursor-pointer border-b border-hair/60 transition-colors ${active ? 'bg-amber/10 text-ink' : 'text-mute hover:text-ink'}`}
                        >
                          <td className="py-1.5 font-semibold">
                            {active ? '▸ ' : ''}{presetLabel[row.id]} ({row.reductionPct}%)
                          </td>
                          <td className="py-1.5 text-right">{num(row.res.exposureUsdBn, 2, lang)}</td>
                          <td className="py-1.5 text-right text-vermilion">{num(row.res.conversionUsdBn, 2, lang)}</td>
                          <td className="py-1.5 text-right text-cobalt">{isEn ? `IDR ${num(row.res.equivalentIdrTn, 2, lang)}T` : `Rp${num(row.res.equivalentIdrTn, 2, lang)} T`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t hairline pt-4">
              <MagneticButton tone="emerald" onClick={() => { downloadCsv(params); log('CSV → local export complete'); }}>
                {isEn ? 'Download CSV' : 'Unduh CSV hasil'}
              </MagneticButton>
              <MagneticButton variant="ghost" tone="cobalt" onClick={() => window.dispatchEvent(new CustomEvent('sirkuit:palette', { detail: { tab: 'json' } }))}>
                {isEn ? 'Inspect JSON & Formulas' : 'Inspeksi JSON & rumus'}
              </MagneticButton>
              <button onClick={reset} className="ml-auto font-mono text-[10.5px] uppercase text-dim hover:text-ink">
                {isEn ? 'Reset baseline' : 'Reset baseline'}
              </button>
            </div>
          </div>
        </Panel>

        <Panel className="lg:col-span-4">
          <PanelHead code="HUD-IPL" title={isEn ? 'Liquidity Exposure Lab (IPL = F / h·V_spot)' : 'Lab Paparan Likuiditas (IPL = F / h·V_spot)'} tone="cobalt" right={<StatusBadge status="SIM" />} />
          <div className="p-4">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="label">{isEn ? `Active horizon: ${params.horizonSessions} sessions` : `Horizon aktif: ${params.horizonSessions} sesi`}</div>
                <div className="mt-1 font-mono text-2xl font-extrabold tnum text-ink">
                  <Scramble text={num(out.iplPct, 2, lang)} />%
                </div>
              </div>
              <div className="text-right font-mono text-[10.5px] text-cobalt">
                <div>US${num(out.fPerSessionUsdMn, 0, lang)} {isEn ? 'M/sess.' : 'jt/sesi'}</div>
                <div className="text-dim">V_spot = $6,669M/hr</div>
              </div>
            </div>
            <table className="mt-3 w-full text-left font-mono text-[10.5px] tnum">
              <thead>
                <tr className="border-b hairline text-dim">
                  <th className="py-1">{isEn ? 'Horizon' : 'Horizon'}</th>
                  <th className="py-1 text-right">{isEn ? 'F/session' : 'F/sesi'}</th>
                  <th className="py-1 text-right">IPL</th>
                  <th className="py-1 text-right">{isEn ? 'vs 20s' : 'vs 20s'}</th>
                </tr>
              </thead>
              <tbody>
                {iplRows.map((r) => (
                  <tr
                    key={r.horizonSessions}
                    onClick={() => patch({ horizonSessions: r.horizonSessions }, `HORIZON := ${r.horizonSessions} sesi`)}
                    className={`cursor-pointer border-b border-hair/50 ${params.horizonSessions === r.horizonSessions ? 'bg-cobalt/15 text-ink font-semibold' : 'text-mute hover:text-ink'}`}
                  >
                    <td className="py-1">{r.horizonSessions} {isEn ? 'sess.' : 'sesi'}</td>
                    <td className="py-1 text-right">${num(r.fPerSessionUsdMn, 0, lang)}M</td>
                    <td className={`py-1 text-right ${r.iplPct > 100 ? 'text-vermilion font-bold' : 'text-amber'}`}>{num(r.iplPct, 2, lang)}%</td>
                    <td className="py-1 text-right text-emerald">{r.multipleVs20}×</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 font-mono text-[9.5px] leading-relaxed text-dim">
              {isEn
                ? 'Ratio vs est. aggregate spot volume (BI PTBI 2026). 20→5 sessions = 4×; 20→1 session = 20×. IPL > 100% means conversion exceeds reference spot volume—not >100% crisis probability.'
                : 'Rasio terhadap perkiraan volume spot agregat (BI PTBI 2026). 20→5 sesi naik 4×; 20→1 sesi naik 20×. IPL > 100% berarti transaksi hipotetis melampaui volume acuan — bukan probabilitas krisis >100%.'}
            </p>
          </div>
        </Panel>

        <Panel className="lg:col-span-3">
          <PanelHead code="HUD-D" title={isEn ? 'Unit equivalence & ∂F/∂q' : 'Konversi satuan & ∂F/∂q'} tone="cobalt" right={<StatusBadge status="SIM" />} />
          <div className="p-4">
            <div className="label">{isEn ? 'IDR equivalent of F at reference FX' : 'Nilai ekuivalen F pada kurs rujukan'}</div>
            <div className="mt-2 font-mono text-2xl font-extrabold tnum text-ink">
              {isEn ? 'IDR ' : 'Rp'}<Scramble text={num(out.equivalentIdrTn, 2, lang)} />{isEn ? 'T' : ' T'}
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-cobalt">
              = {num(out.conversionUsdBn, 2, lang)}{isEn ? 'B × ' : ' M × Rp'}{num(params.fxIdrPerUsd, 0, lang)} / 1,000
            </div>
            <div className="mt-3 border-t hairline pt-2.5 font-mono text-[10px] text-emerald">
              ∂F/∂q = US${num(out.dFdQUsdBn, 2, lang)} M/unit fraksi
              <div className="text-dim">ΔF per +1 pp q = +US${num(out.deltaFPer1ppUsdMn, 1, lang)} jt</div>
            </div>
            <p className="mt-2 font-mono text-[9.5px] leading-relaxed text-dim">
              {isEn
                ? 'Pure unit conversion at BI 17 Nov 2026 FX. Not economic loss or intervention size.'
                : 'Penyetaraan satuan kurs laporan BI 17 Nov 2026. Bukan kerugian ekonomi atau nilai intervensi.'}
            </p>
          </div>
        </Panel>

        <Panel className="flex flex-col lg:col-span-5">
          <PanelHead
            code="LOG-05"
            title={isEn ? 'Terminal computation audit log' : 'Jejak audit sesi terminal'}
            tone="emerald"
            right={
              <button onClick={() => window.dispatchEvent(new CustomEvent('sirkuit:palette'))} className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald hover:underline">
                Palette <Kbd>Ctrl K</Kbd>
              </button>
            }
          />
          <div className="crt h-[168px] overflow-y-auto p-3 font-mono text-[10.5px] leading-relaxed scrollbar-thin" aria-live="off">
            {logLines.slice(0, 14).map((l, idx) => {
              const col = l.level === 'warn' ? TONE.amber : l.level === 'sys' ? TONE.cobalt : TONE.emerald;
              return (
                <div key={l.id} className={`flex gap-2 ${idx === 0 ? 'caret text-ink' : 'text-mute'}`}>
                  <span className="shrink-0 text-dim">[{l.t}]</span>
                  <span className="shrink-0" style={{ color: col }}>{l.level.toUpperCase()}</span>
                  <span className="break-all tnum">{l.text}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </section>
  );
}
