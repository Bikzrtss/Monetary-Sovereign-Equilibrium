import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { SectionHeader, Panel, PanelHead, StatusBadge, TONE, TeleSlider, Scramble } from './ui.jsx';
import { EVENT_STUDY_V3 } from '../data/snapshot.js';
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
              ? `SYNTHETIC SIGNAL DEMO. Audited V4 ex-ante lagged OLS event-study (${EVENT_STUDY_V3.alignedDays} aligned Jakarta days, ${EVENT_STUDY_V3.periodEn}, cutoff ${EVENT_STUDY_V3.cutoff}, MacKinlay SE/95% CI & OOS placebo B=${EVENT_STUDY_V3.bRolling} rolling / B=${EVENT_STUDY_V3.bSpaced} disjoint step=8): t₀=28 Jan JCI CAR [0,+1] −8.98%*** vs USD/IDR +0.05%; t₀=16 Oct WIB JCI −15.72%*** vs USD/IDR +1.40%** (p_param=0.021 vs p_oos=0.067 / p_disj=0.097, fading to +0.90% by [−1,+5]).`
              : `DEMO SINYAL SINTETIS. Replikasi empiris V4 ex-ante lagged OLS (${EVENT_STUDY_V3.alignedDays} hari bursa selaras, ${EVENT_STUDY_V3.period}, cutoff ${EVENT_STUDY_V3.cutoff}, SE/IK 95% MacKinlay & placebo OOS B=${EVENT_STUDY_V3.bRolling} bergulir / B=${EVENT_STUDY_V3.bSpaced} disjoint jarak 8 hari): t₀=28 Jan CAR IHSG [0,+1] −8,98%*** vs USD/IDR +0,05%; t₀=16 Okt WIB IHSG −15,72%*** vs USD/IDR +1,40%** (p_param=0,021 vs p_oos=0,067 / p_disj=0,097, mereda ke +0,90% pada [−1,+5]).`}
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

      {/* PANEL EMPIRIS V4 TERVERIFIKASI (693 HARI BURSA, EX-ANTE LAGGED, IK 95%, DISJOINT B=61) */}
      <Panel className="mt-4 overflow-hidden">
        <PanelHead
          code="EMP-03"
          title={
            isEn
              ? `Audited V4 Event-Study Replication · Ex-Ante Lagged OLS (${EVENT_STUDY_V3.alignedDays} Trading Days · 95% CI · B=480/61 · SHA-256 ${EVENT_STUDY_V3.sha256})`
              : `Replikasi Empiris Studi Peristiwa V4 · Ex-Ante Lagged OLS (${EVENT_STUDY_V3.alignedDays} Hari Bursa · IK 95% · B=480/61 · SHA-256 ${EVENT_STUDY_V3.sha256})`
          }
          tone="emerald"
          right={<StatusBadge status="REF" />}
        />
        <div className="overflow-x-auto p-4 scrollbar-thin">
          <table className="w-full text-left font-mono text-[11px] tnum">
            <thead>
              <tr className="border-b hairline text-dim">
                <th className="py-2 pr-3">{isEn ? 'Event (t₀ WIB)' : 'Peristiwa (t₀ WIB)'}</th>
                <th className="py-2 pr-3">{isEn ? 'Window' : 'Jendela'}</th>
                <th className="py-2 pr-3 text-right">{isEn ? 'CAR JCI (%) [95% CI]' : 'CAR IHSG (%) [IK 95%]'}</th>
                <th className="py-2 pr-3 text-right">p_oos / p_disj</th>
                <th className="py-2 pr-3 text-right">{isEn ? 'CAR FX (%) [95% CI]' : 'CAR Kurs (%) [IK 95%]'}</th>
                <th className="py-2 pr-3 text-right">p_param FX</th>
                <th className="py-2 text-right">p_oos / p_disj FX</th>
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
                  <td className="py-1.5 pr-3 text-right">{isEn ? r.pParFEn : r.pParF}</td>
                  <td className="py-1.5 text-right">{isEn ? r.pOosFEn : r.pOosF}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t hairline bg-void/40 px-4 py-2.5 font-mono text-[10px] leading-relaxed text-dim">
          {isEn
            ? 'CAR in log-return % with MacKinlay (1997) 95% CI (*** p < 0.01; ** p < 0.05; * p < 0.10). p_oos = rolling OOS placebo (B = 480, p_min = 0.00208); p_disj = non-overlapping observation-window placebo (step = 8, B = 61, p_min = 0.01613; not fully independent). Full-precision Holm–Bonferroni (m = 4 primary [0,+1]): JCI remains 5% significant on rolling (0.012 / 0.008) yet 10% on disjoint (0.097 / 0.065), whereas Oct FX is 5% parametrically (0.041) yet >10% on both placebos (0.133 / 0.194); longer-window FX significance is inconsistent and custodian flows are unmeasured.'
            : 'CAR dalam persen log-return dengan IK 95% MacKinlay (1997) (*** p < 0,01; ** p < 0,05; * p < 0,10). p_oos = placebo OOS bergulir (B = 480, p_min = 0,00208); p_disj = placebo jendela pengamatan tidak tumpang tindih (jarak 8 hari, B = 61, p_min = 0,01613; tidak independen penuh). Holm–Bonferroni presisi penuh (m = 4 utama [0,+1]): IHSG tetap 5% pada bergulir (0,012 / 0,008) namun 10% pada tidak tumpang tindih (0,097 / 0,065), sedangkan kurs Okt 5% parametrik (0,041) namun >10% pada kedua placebo (0,133 / 0,194); signifikansi jendela panjang tidak konsisten dan arus kustodian belum terukur.'}
        </p>
      </Panel>
    </section>
  );
}
