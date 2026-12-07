import { useRef, useState, useId } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { useScramble, usePrefersReducedMotion } from '../lib/hooks.js';
import { useLang } from '../lib/i18n.jsx';

export const TONE = {
  emerald: '#00F5A0',
  vermilion: '#FF2A5F',
  cobalt: '#2979FF',
  amber: '#FFB800',
  mute: '#8A96A8',
  ink: '#E8ECF2',
};

export function Panel({ as: Tag = 'div', className = '', children, corners = true, ...rest }) {
  return (
    <Tag className={`panel min-w-0 ${corners ? 'panel-corners' : ''} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

export function PanelHead({ code, title, right, tone = 'emerald' }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b hairline px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="h-1.5 w-1.5 shrink-0" style={{ background: TONE[tone], boxShadow: `0 0 8px ${TONE[tone]}` }} />
        {code ? <span className="label shrink-0 !text-dim">{code}</span> : null}
        <span className="label truncate !text-ink">{title}</span>
      </div>
      {right}
    </div>
  );
}

export function SectionHeader({ index, kicker, title, lede, id }) {
  return (
    <header className="mb-10 grid gap-6 md:grid-cols-12 md:items-end">
      <div className="min-w-0 md:col-span-7">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-emerald">§{index}</span>
          <span className="h-px w-10 bg-hair2" />
          <span className="label">{kicker}</span>
        </div>
        <h2 id={id} className="display text-[clamp(1.85rem,4.2vw,3.8rem)] font-extrabold text-ink">
          {title}
        </h2>
      </div>
      {lede ? <p className="min-w-0 text-[15px] leading-relaxed text-mute md:col-span-5">{lede}</p> : null}
    </header>
  );
}

const STATUS_STYLE = {
  REF: { c: '#00F5A0', id: 'TERRUJUK', en: 'REFERENCED' },
  CEK: { c: '#FFB800', id: 'PERLU VERIFIKASI', en: 'VERIFY PRIMARY' },
  ILUS: { c: '#2979FF', id: 'ILUSTRATIF', en: 'ILLUSTRATIVE' },
  SIM: { c: '#FF2A5F', id: 'SIMULASI HIPOTETIS', en: 'HYPOTHETICAL SIM' },
};

export function StatusBadge({ status, className = '' }) {
  const { lang } = useLang();
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.ILUS;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9.5px] tracking-[0.12em] ${className}`}
      style={{ borderColor: `${s.c}55`, color: s.c }}
      title={
        status === 'CEK'
          ? lang === 'en'
            ? 'Sourced from media reports; verify against primary release before citing.'
            : 'Diperoleh dari pemberitaan; verifikasi ke sumber primer sebelum dikutip.'
          : undefined
      }
    >
      <span className="h-1 w-1" style={{ background: s.c }} />
      {s[lang] ?? s.id}
    </span>
  );
}

export function Scramble({ text, className = '', duration }) {
  const out = useScramble(text, { duration });
  return (
    <span className={`font-mono tnum ${className}`} aria-label={String(text)}>
      <span aria-hidden="true">{out}</span>
    </span>
  );
}

/** Tombol magnetik dengan pegas fisik. */
export function MagneticButton({ children, className = '', strength = 0.35, tone = 'emerald', variant = 'solid', ...rest }) {
  const ref = useRef(null);
  const reduced = usePrefersReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 18, mass: 0.4 });
  const sy = useSpring(y, { stiffness: 260, damping: 18, mass: 0.4 });
  const onMove = (e) => {
    if (reduced) return;
    const r = ref.current.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * strength);
    y.set((e.clientY - (r.top + r.height / 2)) * strength);
  };
  const onLeave = () => {
    x.set(0);
    y.set(0);
  };
  const c = TONE[tone];
  const solid = variant === 'solid';
  return (
    <motion.button
      ref={ref}
      type="button"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{
        x: sx,
        y: sy,
        background: solid ? c : 'transparent',
        color: solid ? '#07090D' : c,
        borderColor: solid ? c : `${c}66`,
      }}
      whileTap={{ scale: 0.96 }}
      className={`group relative inline-flex items-center gap-2 border px-4 py-2.5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.12em] transition-shadow duration-300 hover:shadow-[0_0_28px_-4px_currentColor] ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/** Slider + input angka alternatif (aksesibilitas). */
export function TeleSlider({ label, sub, value, min, max, step = 1, unit = '', tone = 'emerald', onChange, onCommit, format, disabled }) {
  const id = useId();
  const [draft, setDraft] = useState(null);
  const [err, setErr] = useState('');
  const fill = ((value - min) / (max - min)) * 100;
  const shown = format ? format(value) : value;

  const commitDraft = () => {
    if (draft === null) return;
    const v = Number(String(draft).replace(',', '.'));
    if (draft === '' || !Number.isFinite(v)) setErr('Masukkan angka yang valid.');
    else if (v < min || v > max) setErr(`Rentang ${min}–${max}${unit}.`);
    else {
      setErr('');
      onChange(v);
      onCommit?.(v);
    }
    setDraft(null);
  };

  return (
    <div className={`group ${disabled ? 'pointer-events-none opacity-35' : ''}`}>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="min-w-0">
          <span className="block font-mono text-[11px] uppercase tracking-[0.1em] text-ink">{label}</span>
          {sub ? <span className="block truncate text-[11px] text-dim">{sub}</span> : null}
        </label>
        <div className="flex items-baseline gap-1">
          <input
            aria-label={`${label} (angka)`}
            inputMode="decimal"
            className="w-[86px] border-b border-transparent bg-transparent text-right font-mono text-lg font-semibold tnum outline-none transition-colors focus:border-current"
            style={{ color: TONE[tone] }}
            value={draft ?? shown}
            onFocus={() => setDraft(String(value))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <span className="font-mono text-[11px] text-mute">{unit}</span>
        </div>
      </div>
      <input
        id={id}
        type="range"
        className="tele"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => onCommit?.(Number(e.currentTarget.value))}
        style={{ '--fill': `${fill}%`, '--accent': TONE[tone] }}
        aria-valuetext={`${shown}${unit}`}
      />
      <div className="flex justify-between font-mono text-[9.5px] text-dim">
        <span>{min}</span>
        {err ? <span className="text-vermilion" role="alert">{err}</span> : null}
        <span>{max}</span>
      </div>
    </div>
  );
}

export function Kbd({ children }) {
  return <kbd className="border border-hair2 bg-carbon px-1.5 py-0.5 font-mono text-[10px] text-mute">{children}</kbd>;
}
