import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { SectionHeader, Panel, PanelHead, StatusBadge, TONE, TeleSlider, Scramble } from './ui.jsx';
import { EVENT_STUDY_V3 } from '../data/snapshot.js';
import { diagnoseShock } from '../lib/simulator.js';
import { setupCanvas, useSize, useVisible, usePrefersReducedMotion, SPRING } from '../lib/hooks.js';
import { useScenario } from '../lib/store.jsx';
import { useLang } from '../lib/i18n.jsx';

const T0 = -30;
const T1 = 30;
const CH = [
  { key: 'idx', label: 'CH1 · INDEKS', labelEn: 'CH1 · INDEX', color: '#FFB800' },
  { key: 'glb', label: 'CH2 · GLOBAL', labelEn: 'CH2 · GLOBAL', color: '#2979FF' },
  { key: 'fnd', label: 'CH3 · FUNDAMENTAL', labelEn: 'CH3 · FUNDAMENTAL', color: '#FF2A5F' },
  { key: 'sum', label: 'Σ · TEKANAN TOTAL', labelEn: 'Σ · COMPOSITE', color: '#00F5A0' },
];

const noise = (t) => ((Math.sin(t * 12.9898) * 43758.5453) % 1) * 0.06;

function comp(t, a) {
  const idx = t >= 0 ? a.idx * Math.exp(-t / 6) * (1 - Math.exp(-t * 2.2)) * 1.25 : a.idx * 0.12 * Math.exp(t / 3);
  const glb = a.glb * (0.55 * Math.sin((2 * Math.PI * (t + 30)) / 38) + 0.35 * Math.sin((2 * Math.PI * (t + 7)) / 15));
  const fnd = a.fnd * ((t - T0) / (T1 - T0)) * 1.1;
  return { idx, glb, fnd, sum: idx + glb + fnd + noise(t) };
}

const PRESETS = [
  { id: 'idx', label: 'Dominan indeks', labelEn: 'Index-dominant', a: { idx: 0.9, glb: 0.15, fnd: 0.1 } },
  { id: 'glb', label: 'Dominan global', labelEn: 'Global-dominant', a: { idx: 0.15, glb: 0.9, fnd: 0.15 } },
  { id: 'fnd', label: 'Dominan fundamental', labelEn: 'Fundamental-dominant', a: { idx: 0.1, glb: 0.15, fnd: 0.9 } },
  { id: 'mix', label: 'Campuran', labelEn: 'Mixed shock', a: { idx: 0.6, glb: 0.55, fnd: 0.5 } },
];

function attribution(a) {
  const e = { idx: 0, glb: 0, fnd: 0 };
  for (let t = -5; t <= 5; t += 0.25) {
    const c = comp(t, a);
    e.idx += c.idx * c.idx;
    e.glb += c.glb * c.glb;
    e.fnd += c.fnd * c.fnd;
  }
  const s = e.idx + e.glb + e.fnd || 1;
  return { idx: e.idx / s, glb: e.glb / s, fnd: e.fnd / s };
}

function Oscilloscope({ amp, on, isEn }) {
  const wrap = useRef(null);
  const cv = useRef(null);
  const size = useSize(wrap);
  const visible = useVisible(wrap);
  const reduced = usePrefersReducedMotion();
  const [hover, setHover] = useState(null);
  const live = useRef({ amp, on, isEn });
  live.current = { amp, on, isEn };

  useEffect(() => {
    const c = cv.current;
    if (!c || !size.w) return;
    const { w, h } = size;
    const ctx = setupCanvas(c, w, h);
    const pad = { l: 38, r: 22, t: 14, b: 24 };
    const X = (t) => pad.l + ((t - T0) / (T1 - T0)) * (w - pad.l - pad.r);
    const Y = (v) => pad.t + (1 - (v + 1.2) / 3.2) * (h - pad.t - pad.b);
    let raf = 0;
    const start = performance.now();

    const draw = (phase) => {
      const { amp: a, on: o, isEn: en } = live.current;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(0,245,160,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const x = pad.l + (i / 12) * (w - pad.l - pad.r);
        ctx.moveTo(x + 0.5, pad.t);
        ctx.lineTo(x + 0.5, h - pad.b);
      }
      for (let i = 0; i <= 8; i++) {
        const y = pad.t + (i / 8) * (h - pad.t - pad.b);
        ctx.moveTo(pad.l, y + 0.5);
        ctx.lineTo(w - pad.r, y + 0.5);
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,184,0,0.06)';
      ctx.fillRect(X(-5), pad.t, X(5) - X(-5), h - pad.t - pad.b);
      ctx.fillStyle = 'rgba(255,184,0,0.08)';
      ctx.fillRect(X(-1), pad.t, X(1) - X(-1), h - pad.t - pad.b);
      ctx.strokeStyle = 'rgba(255,184,0,0.8)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(X(0) + 0.5, pad.t);
      ctx.lineTo(X(0) + 0.5, h - pad.b);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,184,0,0.9)';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.textAlign = 'start';
      ctx.fillText(en ? 't₀ ANNOUNCEMENT' : 't₀ PENGUMUMAN', X(0) + 4, pad.t + 10);
      ctx.fillStyle = 'rgba(138,150,168,0.8)';
      ctx.fillText('[−5,+5]', X(-5) + 2, h - pad.b - 4);

      ctx.fillStyle = 'rgba(91,102,120,1)';
      for (let t = T0; t <= T1; t += 10) {
        ctx.textAlign = t === T1 ? 'end' : t === T0 ? 'start' : 'center';
        ctx.fillText(`${t > 0 ? '+' : ''}${t}`, X(t), h - 6);
      }
      ctx.textAlign = 'start';
      ctx.fillText(en ? 't (days)' : 't (hari)', pad.l, pad.t + 10);
      ctx.save();
      ctx.translate(10, h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(en ? 'pressure (a.u.)' : 'tekanan (a.u.)', -30, 0);
      ctx.restore();

      const tEnd = T0 + (T1 - T0) * phase;
      CH.forEach((ch) => {
        if (!o[ch.key]) return;
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = ch.key === 'sum' ? 2 : 1.2;
        ctx.shadowColor = ch.color;
        ctx.shadowBlur = ch.key === 'sum' ? 10 : 4;
        ctx.globalAlpha = ch.key === 'sum' ? 1 : 0.85;
        ctx.beginPath();
        for (let t = T0; t <= tEnd; t += 0.2) {
          const v = comp(t, a)[ch.key];
          if (t === T0) ctx.moveTo(X(t), Y(v));
          else ctx.lineTo(X(t), Y(v));
        }
        ctx.stroke();
        if (phase < 1) {
          ctx.globalAlpha = 0.14;
          ctx.beginPath();
          for (let t = tEnd; t <= T1; t += 0.4) {
            const v = comp(t, a)[ch.key];
            if (t === tEnd) ctx.moveTo(X(t), Y(v));
            else ctx.lineTo(X(t), Y(v));
          }
          ctx.stroke();
          const v = comp(tEnd, a)[ch.key];
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#fff';
          ctx.fillRect(X(tEnd) - 1.5, Y(v) - 1.5, 3, 3);
        }
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
      });
    };

    if (reduced || !visible) {
      draw(1);
      return undefined;
    }
    const loop = (now) => {
      const p = ((now - start) / 5200) % 1.25;
      draw(Math.min(1, p));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [size, visible, reduced, isEn, reduced ? JSON.stringify([amp, on]) : '']);

  const onMove = (e) => {
    const r = wrap.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    const t = T0 + ((x - 38) / (r.width - 60)) * (T1 - T0);
    if (t < T0 || t > T1) return setHover(null);
    setHover({ x, y: e.clientY - r.top, t, c: comp(t, amp) });
  };

  return (
    <div ref={wrap} className="crt relative h-[320px] cursor-crosshair overflow-hidden md:h-[380px]" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
      <canvas ref={cv} className="block max-w-full" role="img" aria-label={isEn ? 'Synthetic signal decomposition oscilloscope' : 'Osiloskop sinyal sintetis dekomposisi tekanan rupiah'} />
      {hover ? (
        <>
          <div className="pointer-events-none absolute inset-y-0 w-px bg-ink/40" style={{ left: hover.x }} />
          <div className="pointer-events-none absolute inset-x-0 h-px bg-ink/20" style={{ top: hover.y }} />
          <div
            className="pointer-events-none absolute z-10 border hairline bg-void/90 px-2.5 py-2 font-mono text-[10px] tnum backdrop-blur"
            style={{ left: Math.min(hover.x + 12, (size.w || 300) - 170), top: Math.max(8, hover.y - 80) }}
          >
            <div className="text-ink">t = {hover.t >= 0 ? '+' : ''}{hover.t.toFixed(1)} {isEn ? 'days' : 'hari'}</div>
            {CH.map((ch) => (
              <div key={ch.key} style={{ color: ch.color }}>
                {(isEn ? ch.labelEn : ch.label).split(' · ')[1].padEnd(12, ' ')} {hover.c[ch.key].toFixed(3)}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Prism({ share, isEn }) {
  const beams = [
    ['idx', isEn ? 'INDEX' : 'INDEKS', '#FFB800', 70],
    ['glb', 'GLOBAL', '#2979FF', 140],
    ['fnd', 'FUNDAMENTAL', '#FF2A5F', 210],
  ];
  return (
    <svg viewBox="0 0 520 280" className="h-auto w-full" role="img" aria-label={isEn ? 'Shock decomposition prism' : 'Prisma diagnosis sumber guncangan'}>
      <defs>
        <linearGradient id="prism" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E8ECF2" stopOpacity="0.16" />
          <stop offset="1" stopColor="#2979FF" stopOpacity="0.05" />
        </linearGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <line x1="0" y1="150" x2="200" y2="140" stroke="#E8ECF2" strokeWidth="6" opacity="0.25" filter="url(#glow)" />
      <line x1="0" y1="150" x2="200" y2="140" stroke="#FFF" strokeWidth="2" />
      <text x="4" y="132" fill="#8A96A8" fontFamily="JetBrains Mono" fontSize="10">{isEn ? 'Σ RUPIAH PRESSURE' : 'Σ TEKANAN RUPIAH'}</text>
      <polygon points="240,40 320,220 160,220" fill="url(#prism)" stroke="#E8ECF2" strokeOpacity="0.6" />
      <polygon points="240,40 320,220 160,220" fill="none" stroke="#00F5A0" strokeOpacity="0.4" className="dash-slow" />
      <text x="240" y="244" textAnchor="middle" fill="#5B6678" fontFamily="JetBrains Mono" fontSize="9">
        {isEn ? 'DIAGNOSIS · EVENT STUDY' : 'DIAGNOSIS · STUDI PERISTIWA'}
      </text>
      {beams.map(([k, l, c, y]) => {
        const wv = 1 + share[k] * 22;
        return (
          <g key={k}>
            <motion.line x1="262" y1="140" x2="500" y2={y} stroke={c} strokeOpacity="0.35" filter="url(#glow)" animate={{ strokeWidth: wv * 2 }} transition={{ duration: 0.8, ease: SPRING }} />
            <motion.line x1="262" y1="140" x2="500" y2={y} stroke={c} animate={{ strokeWidth: wv }} transition={{ duration: 0.8, ease: SPRING }} />
            <text x="512" y={y - 10} textAnchor="end" fill={c} fontFamily="JetBrains Mono" fontSize="10" fontWeight="700">
              {l} {(share[k] * 100).toFixed(0)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Diagnosis() {
  const { isEn } = useLang();
  const { log } = useScenario();
  const [amp, setAmp] = useState(PRESETS[0].a);
  const [preset, setPreset] = useState('idx');
  const [on, setOn] = useState({ idx: true, glb: true, fnd: true, sum: true });
  const [gateInput, setGateInput] = useState({
    dataComplete: true,
    msciConfirmed: false,
    carEqP95: true,
    regionalGe3: false,
    globalStress: false,
    domSurprise: false,
    fxResidStress: false,
    liqDisruption: false,
    conflictingEvidence: false,
  });
  const gateResult = useMemo(() => diagnoseShock(gateInput), [gateInput]);
  const share = useMemo(() => attribution(amp), [amp]);
  const top = Object.entries(share).sort((a, b) => b[1] - a[1])[0];

  const verdict =
    top[1] >= 0.55
      ? isEn
        ? { idx: 'INDICATION: INDEX SHOCK', glb: 'INDICATION: GLOBAL SHOCK', fnd: 'INDICATION: FUNDAMENTAL SHOCK' }[top[0]]
        : { idx: 'INDIKASI: GUNCANGAN INDEKS', glb: 'INDIKASI: GUNCANGAN GLOBAL', fnd: 'INDIKASI: TEKANAN FUNDAMENTAL' }[top[0]]
      : isEn
        ? 'MIXED / INDETERMINATE'
        : 'CAMPURAN / BELUM DAPAT DITENTUKAN';

  const vTone = top[1] >= 0.55 ? { idx: 'amber', glb: 'cobalt', fnd: 'vermilion' }[top[0]] : 'mute';

  return (
    <section id="diagnosis" aria-labelledby="dg-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <SectionHeader
        id="dg-t"
        index="03"
        kicker={isEn ? 'Shock Diagnosis · Event Study Econometrics' : 'Diagnosis guncangan · studi peristiwa'}
        title={
          isEn ? (
            <>
              Three signals,<br />one <span className="text-emerald">exchange rate</span>.
            </>
          ) : (
            <>
              Tiga sinyal,<br />satu <span className="text-emerald">kurs</span>.
            </>
          )
        }
        lede={
          isEn
            ? 'Distinct shocks can generate nearly identical rupiah depreciation. This oscilloscope decomposes composite market pressure into index, global, and fundamental channels around announcement windows.'
            : 'Dua guncangan dapat menghasilkan pelemahan rupiah yang serupa dari mekanisme yang berbeda. Osiloskop ini mengurai sinyal sintetis menjadi komponen indeks, global, dan fundamental.'
        }
      />
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="overflow-hidden lg:col-span-8">
          <PanelHead
            code="OSC-03"
            title={isEn ? 'Pressure oscilloscope · event window' : 'Osiloskop tekanan · jendela peristiwa'}
            right={<StatusBadge status="ILUS" />}
          />
          <div className="flex flex-wrap gap-1.5 border-b hairline px-4 py-2">
            {CH.map((ch) => (
              <button
                key={ch.key}
                onClick={() => setOn((o) => ({ ...o, [ch.key]: !o[ch.key] }))}
                aria-pressed={on[ch.key]}
                className="border px-2 py-0.5 font-mono text-[10px] transition-opacity"
                style={{ borderColor: `${ch.color}66`, color: ch.color, opacity: on[ch.key] ? 1 : 0.35 }}
              >
                {isEn ? ch.labelEn : ch.label}
              </button>
            ))}
          </div>
          <Oscilloscope amp={amp} on={on} isEn={isEn} />
          <p className="border-t hairline px-4 py-2.5 font-mono text-[10px] leading-relaxed text-dim">
            {isEn
              ? `SYNTHETIC SIGNAL DEMO. Audited V8 ex-ante lagged OLS event-study across 3 MSCI 2026 episodes (${EVENT_STUDY_V3.alignedDays} aligned Jakarta days, ${EVENT_STUDY_V3.periodEn}, cutoff ${EVENT_STUDY_V3.cutoff}): 28 Jan JCI −8.98% (Holm 0.012) vs FX +0.05%; 24 Jun contrast (EM retained with warning) JCI −0.64% vs FX +0.41% (non-significant); 16 Oct JCI −15.72% (Holm 0.008) vs FX +1.40% (p_param=0.021; Holm placebo 0.133; paired-date placebo p=0.027).`
              : `DEMO SINYAL SINTETIS. Replikasi empiris V8 ex-ante lagged OLS pada 3 episode MSCI 2026 (${EVENT_STUDY_V3.alignedDays} hari bursa selaras, ${EVENT_STUDY_V3.period}, cutoff ${EVENT_STUDY_V3.cutoff}): 28 Jan IHSG −8,98% (Holm 0,012) vs kurs +0,05%; 24 Jun pembanding (tetap EM dengan peringatan) IHSG −0,64% vs kurs +0,41% (tak signifikan); 16 Okt IHSG −15,72% (Holm 0,008) vs kurs +1,40% (p_param=0,021; Holm placebo 0,133; uji beda berpasangan p=0,027).`}
          </p>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          <Panel>
            <PanelHead code="PRS-03" title={isEn ? 'Diagnostic prism' : 'Prisma diagnosis'} tone="cobalt" />
            <div className="p-4"><Prism share={share} isEn={isEn} /></div>
            <div className="border-t hairline px-4 py-3">
              <div className="label">{isEn ? 'Diagnostic readout' : 'Keluaran kategori'}</div>
              <Scramble text={verdict} className="mt-1 block text-[13px] font-bold" />
              <div className="mt-1 h-0.5 w-10" style={{ background: TONE[vTone] }} />
              <p className="mt-2 text-[12px] leading-relaxed text-mute">
                {isEn
                  ? 'Illustrative 55% energy threshold on [−5,+5]. Operational thresholds rely on historical walk-forward validation, and “indeterminate” remains a valid output.'
                  : 'Ambang ilustratif 55% energi pada jendela [−5,+5]. Dalam sistem nyata, ambang ditetapkan lewat validasi historis — dan “belum dapat ditentukan” adalah keluaran yang sah.'}
              </p>
            </div>
          </Panel>
          <Panel>
            <PanelHead code="CTL-03" title={isEn ? 'Channel amplitudes' : 'Amplitudo komponen'} tone="amber" />
            <div className="flex flex-wrap gap-1.5 px-4 pt-3">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => { setAmp(p.a); setPreset(p.id); log(`DIAGNOSIS ← preset "${isEn ? p.labelEn : p.label}"`); }}
                  className={`border px-2 py-1 font-mono text-[10px] ${preset === p.id ? 'border-emerald text-emerald' : 'border-hair2 text-mute hover:text-ink'}`}
                >
                  {isEn ? p.labelEn : p.label}
                </button>
              ))}
            </div>
            <div className="grid gap-3 p-4">
              {[
                ['idx', isEn ? 'Index' : 'Indeks', 'amber'],
                ['glb', 'Global', 'cobalt'],
                ['fnd', 'Fundamental', 'vermilion'],
              ].map(([k, l, t]) => (
                <TeleSlider key={k} label={l} value={amp[k]} min={0} max={1} step={0.05} tone={t} format={(v) => v.toFixed(2)} onChange={(v) => { setAmp((a) => ({ ...a, [k]: v })); setPreset(''); }} />
              ))}
            </div>
          </Panel>
        </div>
      </div>

      {/* PANEL EMPIRIS V8 TERVERIFIKASI (3 EPISODE MSCI, EXCL_2 vs EXCL_3, PAIRED PLACEBO, & DIAGNOSTIK OLS) */}
      <Panel className="mt-4 overflow-hidden">
        <PanelHead
          code="EMP-03"
          title={
            isEn
              ? `Audited V8 Event-Study · 3 MSCI 2026 Episodes (${EVENT_STUDY_V3.alignedDays} Days · excl_2 B=480/61 · excl_3 B=449/58 · Paired Placebo)`
              : `Replikasi Empiris V8 · 3 Episode MSCI 2026 (${EVENT_STUDY_V3.alignedDays} Hari · excl_2 B=480/61 · excl_3 B=449/58 · Placebo Berpasangan)`
          }
          tone="emerald"
          right={<StatusBadge status="REF" />}
        />
        <div className="overflow-x-auto p-4 scrollbar-thin">
          <table className="w-full text-left font-mono text-[11px] tnum">
            <thead>
              <tr className="border-b hairline text-dim">
                <th className="py-2 pr-3">{isEn ? 'Event (t₀ WIB)' : 'Peristiwa (t₀ WIB)'}</th>
                <th className="py-2 pr-3">{isEn ? 'Win' : 'Jendela'}</th>
                <th className="py-2 pr-3 text-right">{isEn ? 'CAR JCI (%) [95% CI]' : 'CAR IHSG (%) [IK 95%]'}</th>
                <th className="py-2 pr-3 text-right">p_oos / p_disj</th>
                <th className="py-2 pr-3 text-right">{isEn ? 'CAR FX (%) [95% CI]' : 'CAR Kurs (%) [IK 95%]'}</th>
                <th className="py-2 pr-3 text-right">{isEn ? 'FX Placebo p' : 'p_placebo Kurs'}</th>
                <th className="py-2 text-right">{isEn ? 'Cross-Mkt Paired p (Holm m=3)' : 'Kontras p_paired (Holm m=3)'}</th>
              </tr>
            </thead>
            <tbody>
              {EVENT_STUDY_V3.rows.map((r) => (
                <tr key={`${r.event}-${r.win}`} className={`border-b border-hair/60 ${r.primary ? 'bg-emerald/5 text-ink' : 'text-mute'}`}>
                  <td className="py-1.5 pr-3 font-semibold">{isEn ? r.eventEn : r.event}</td>
                  <td className="py-1.5 pr-3">{r.win}</td>
                  <td className="py-1.5 pr-3 text-right text-vermilion">{isEn ? `${r.ihsgEn} ${r.ciIEn}` : `${r.ihsg} ${r.ciI}`}</td>
                  <td className="py-1.5 pr-3 text-right text-emerald">{isEn ? r.pOosIEn : r.pOosI}</td>
                  <td className="py-1.5 pr-3 text-right text-amber">{isEn ? `${r.fxEn} ${r.ciFEn}` : `${r.fx} ${r.ciF}`}</td>
                  <td className="py-1.5 pr-3 text-right">{isEn ? r.pOosFEn : r.pOosF}</td>
                  <td className="py-1.5 text-right text-cobalt">{r.pairedP}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Diagnostik Residual OLS & Batas HC3 (Audit §5.3 & §5.4) */}
        <div className="border-t hairline bg-void/30 p-4">
          <div className="label mb-2 text-amber">
            {isEn
              ? 'OLS Residual Diagnostics & HC3 Parameter-Uncertainty Sensitivity (S1, N = 120)'
              : 'Diagnostik Residual OLS & Sensitivitas Ketidakpastian Parameter HC3 (S1, N = 120)'}
          </div>
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-left font-mono text-[10.5px] tnum">
              <thead>
                <tr className="border-b hairline text-dim">
                  <th className="py-1 pr-3">{isEn ? 'Series' : 'Seri'}</th>
                  <th className="py-1 pr-3 text-right">BP p</th>
                  <th className="py-1 pr-3 text-right">White p</th>
                  <th className="py-1 pr-3 text-right">Ljung–Box Q(5)</th>
                  <th className="py-1 pr-3 text-right">Jarque–Bera</th>
                  <th className="py-1 pr-3 text-right">SE MacKinlay</th>
                  <th className="py-1 text-right">SE HC3 (param)</th>
                </tr>
              </thead>
              <tbody>
                {EVENT_STUDY_V3.diagnostics.map((d) => (
                  <tr key={d.series} className="border-b border-hair/50 text-mute">
                    <td className="py-1 pr-3 text-ink">{d.series}</td>
                    <td className="py-1 pr-3 text-right">{d.bp}</td>
                    <td className={`py-1 pr-3 text-right ${d.flagWhite ? 'font-bold text-vermilion' : ''}`}>{d.white}</td>
                    <td className={`py-1 pr-3 text-right ${d.flagLb ? 'font-bold text-vermilion' : ''}`}>{d.lb5}</td>
                    <td className={`py-1 pr-3 text-right ${d.flagJb ? 'font-bold text-amber' : ''}`}>{d.jb}</td>
                    <td className="py-1 pr-3 text-right">{d.seMac}</td>
                    <td className="py-1 text-right text-cobalt">{d.seHc3}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 font-mono text-[10px] leading-relaxed text-dim">
            {isEn
              ? 'Breusch–Pagan finds no significant heteroskedasticity (p = 0.202–0.895), yet White test indicates heteroskedasticity on Jun JCI (p < 0.001). Ljung–Box flags autocorrelation on Jan & Oct FX (p ≤ 0.004) and Jarque–Bera flags non-normality on several series. HC3 checks parameter-estimation sensitivity only (forecast variance retains σ²·L); paired-date empirical placebo D(b) = (−Z_JCI) − Z_FX evaluates cross-market contrast without assuming bivariate normality.'
              : 'Uji Breusch–Pagan tidak mendeteksi heteroskedastisitas signifikan (p = 0,202–0,895), namun uji White mengindikasikan heteroskedastisitas pada IHSG Juni (p < 0,001). Ljung–Box mendeteksi autokorelasi pada kurs Jan & Okt (p ≤ 0,004) dan Jarque–Bera mendeteksi penyimpangan normalitas pada beberapa seri. HC3 adalah pemeriksaan sensitivitas ketidakpastian parameter (varians peramalan tetap σ²·L); placebo berpasangan D(b) = (−Z_IHSG) − Z_kurs menguji beda respons antarpasar secara empiris pada tanggal sama (eksploratif, bukan bukti kausal tunggal).'}
          </p>
        </div>
      </Panel>

      {/* PANEL GERBANG DIAGNOSIS OPERASIONAL & ABSTENSI V8 (AUDIT §6.2) */}
      <Panel className="mt-4 overflow-hidden">
        <PanelHead
          code="GRD-03"
          title={isEn ? 'Operational Diagnosis & Evidence Gate Audit (V8 Rule Engine)' : 'Audit Aturan Diagnosis Operasional & Gerbang Abstensi (Mesin V8)'}
          tone="amber"
          right={<StatusBadge status="ILUS" />}
        />
        <div className="grid gap-4 p-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {[
                { label: isEn ? 'Case: Unidentified JCI Drop → Abstain' : 'Uji V8: IHSG Anjlok Tanpa MSCI → Abstensi', val: { dataComplete: true, msciConfirmed: false, carEqP95: true, regionalGe3: false, globalStress: false, domSurprise: false, fxResidStress: false, liqDisruption: false, conflictingEvidence: false } },
                { label: isEn ? 'Case: 16 Oct Index Shock' : 'Kasus: 16 Okt (Indeks)', val: { dataComplete: true, msciConfirmed: true, carEqP95: true, regionalGe3: false, globalStress: false, domSurprise: false, fxResidStress: false, liqDisruption: false, conflictingEvidence: false } },
                { label: isEn ? 'Case: Mixed Shock' : 'Kasus: Campuran', val: { dataComplete: true, msciConfirmed: true, carEqP95: true, regionalGe3: true, globalStress: true, domSurprise: false, fxResidStress: false, liqDisruption: false, conflictingEvidence: false } },
                { label: isEn ? 'Case: Normal Market' : 'Kasus: Pasar Normal', val: { dataComplete: true, msciConfirmed: false, carEqP95: false, regionalGe3: false, globalStress: false, domSurprise: false, fxResidStress: false, liqDisruption: false, conflictingEvidence: false } },
              ].map((c) => (
                <button
                  key={c.label}
                  onClick={() => setGateInput(c.val)}
                  className="border border-hair2 px-2 py-1 font-mono text-[10px] text-mute hover:border-amber hover:text-amber"
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 font-mono text-[11px]">
              {[
                ['dataComplete', isEn ? 'Core market data complete' : 'Data inti lengkap'],
                ['msciConfirmed', isEn ? 'MSCI announcement confirmed' : 'Rilis MSCI terkonfirmasi'],
                ['carEqP95', isEn ? 'CAR JCI < 0 and |CAR| > P95' : 'CAR IHSG negatif & |CAR| > P95'],
                ['regionalGe3', isEn ? '≥3/5 ASEAN peers weaken' : '≥3/5 mata uang ASEAN melemah'],
                ['globalStress', isEn ? 'Global DXY / VIX > P95' : 'Tekanan DXY / VIX > P95'],
                ['domSurprise', isEn ? 'Domestic fundamental surprise' : 'Kejutan fundamental domestik'],
                ['fxResidStress', isEn ? 'FX residual > P95 threshold' : 'Residual kurs > ambang P95'],
                ['liqDisruption', isEn ? 'FX liquidity disruption' : 'Gangguan likuiditas valas'],
                ['conflictingEvidence', isEn ? 'Conflicting cross-market signals' : 'Bukti antarsegmen bertentangan'],
              ].map(([k, lbl]) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 border hairline bg-void/50 px-2.5 py-1.5 text-ink">
                  <input
                    type="checkbox"
                    checked={gateInput[k]}
                    onChange={(e) => setGateInput((g) => ({ ...g, [k]: e.target.checked }))}
                    className="accent-emerald"
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-col justify-between border hairline bg-void/60 p-4 lg:col-span-5">
            <div>
              <div className="label" style={{ color: TONE[gateResult.tone] }}>{gateResult.code} · {isEn ? 'V8 Diagnostic Verdict' : 'Keluaran Mesin Diagnosis V8'}</div>
              <div className="mt-1.5 font-display text-xl font-bold text-ink">{isEn ? gateResult.categoryEn : gateResult.category}</div>
              <div className="mt-2 h-0.5 w-12" style={{ background: TONE[gateResult.tone] }} />
              <p className="mt-3 text-[12.5px] leading-relaxed text-mute">{isEn ? gateResult.reasonEn : gateResult.reason}</p>
            </div>
            <p className="mt-4 border-t hairline pt-2.5 font-mono text-[9.5px] leading-relaxed text-dim">
              {isEn
                ? 'Logical rule demonstration (verified in 22/22 unit tests). Full out-of-sample historical classification accuracy against B0/B1/B2 remains a proposed validation agenda.'
                : 'Demonstrasi logika aturan operasional (terverifikasi dalam 22/22 uji unit). Akurasi klasifikasi historis di luar sampel terhadap B0/B1/B2 tetap menjadi agenda validasi usulan.'}
            </p>
          </div>
        </div>
      </Panel>
    </section>
  );
}
