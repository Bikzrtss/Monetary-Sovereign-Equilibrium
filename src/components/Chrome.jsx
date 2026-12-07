import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { SNAPSHOT, TIMELINE } from '../data/snapshot.js';
import { SectionHeader, StatusBadge, TONE, Kbd } from './ui.jsx';
import BrandLogo from './BrandLogo.jsx';
import { SPRING } from '../lib/hooks.js';
import { useLang } from '../lib/i18n.jsx';

const LINKS = [
  ['simulator', '00', 'Simulator', 'Simulator'],
  ['urgensi', '01', 'Urgensi', 'Urgency'],
  ['transmisi', '02', 'Transmisi', 'Transmission'],
  ['diagnosis', '03', 'Diagnosis', 'Diagnosis'],
  ['kontagion', '04', 'Kontagion', 'Contagion'],
  ['telemetri', '05', 'Telemetri', 'Telemetry'],
  ['ekspektasi', '06', '3D', '3D'],
  ['kebijakan', '07', 'Kebijakan', 'Policy'],
  ['metodologi', '08', 'Metode', 'Methods'],
  ['tim', '09', 'Tim', 'Team'],
];

export function Nav() {
  const { lang, setLang, isEn } = useLang();
  const [active, setActive] = useState('simulator');
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState('');

  useEffect(() => {
    const els = LINKS.map(([id]) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    els.forEach((el) => io.observe(el));
    const tick = () => setTime(new Date().toLocaleTimeString('id-ID', { hour12: false, timeZone: 'Asia/Jakarta' }));
    tick();
    const t = setInterval(tick, 1000);
    return () => {
      io.disconnect();
      clearInterval(t);
    };
  }, []);

  return (
    <nav aria-label={isEn ? 'Primary navigation' : 'Navigasi utama'} className="fixed inset-x-0 top-0 z-50 border-b hairline bg-void/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-frame items-center gap-3 px-4 md:px-8">
        <a href="#simulator" className="flex shrink-0 items-center gap-2.5">
          <BrandLogo size={30} framed />
          <div className="leading-none">
            <span className="block font-display text-[14.5px] font-extrabold tracking-tighter2">
              SIRKUIT<span className="text-[#93D9B8]">/</span>RUPIAH
            </span>
            <span className="hidden font-mono text-[8.5px] tracking-[0.16em] text-[#C8AD75] sm:block">
              MONETARY SOVEREIGN EQUILIBRIUM
            </span>
          </div>
        </a>

        <ul className="ml-3 hidden items-center gap-0.5 xl:flex">
          {LINKS.map(([id, n, lId, lEn]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className={`relative px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.09em] transition-colors ${active === id ? 'text-ink' : 'text-dim hover:text-mute'}`}
              >
                <span className="mr-1 text-[8.5px] text-dim">{n}</span>
                {isEn ? lEn : lId}
                {active === id ? (
                  <motion.span layoutId="navline" className="absolute inset-x-2 -bottom-[14px] h-px bg-emerald" transition={{ duration: 0.6, ease: SPRING }} />
                ) : null}
              </a>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2.5">
          <span className="hidden font-mono text-[10px] text-dim 2xl:inline">
            WIB <span className="tnum text-mute">{time}</span>
          </span>

          {/* Pengalih 2 Bahasa: ID (utama) / EN */}
          <div
            role="group"
            aria-label={isEn ? 'Language switcher' : 'Pengalih bahasa'}
            className="flex items-center border hairline bg-carbon"
          >
            {[
              ['id', 'ID'],
              ['en', 'EN'],
            ].map(([code, lbl]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.12em] transition-colors ${
                  lang === code ? 'bg-[#C8AD75] text-void' : 'text-mute hover:text-ink'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            onClick={() => window.dispatchEvent(new CustomEvent('sirkuit:palette'))}
            className="hidden items-center gap-1.5 border hairline px-2 py-1 font-mono text-[10px] text-mute hover:text-ink sm:flex"
            aria-label={isEn ? 'Open command palette' : 'Buka command palette'}
          >
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </button>

          <button
            className="border hairline px-2.5 py-1 font-mono text-[10px] uppercase text-mute xl:hidden"
            aria-expanded={open}
            aria-controls="mnav"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? (isEn ? 'Close' : 'Tutup') : 'Menu'}
          </button>
        </div>
      </div>

      {open ? (
        <ul id="mnav" className="grid grid-cols-2 gap-px border-t hairline bg-hair xl:hidden">
          {LINKS.map(([id, n, lId, lEn]) => (
            <li key={id} className="bg-void">
              <a href={`#${id}`} onClick={() => setOpen(false)} className="block px-4 py-3 font-mono text-[11px] uppercase text-mute">
                <span className="text-dim">{n}</span> {isEn ? lEn : lId}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </nav>
  );
}

export function TickerTape() {
  const { isEn } = useLang();
  const items = [...SNAPSHOT.metrics, ...SNAPSHOT.metrics];
  return (
    <div className="relative overflow-hidden border-y hairline bg-carbon/70" aria-label={isEn ? 'Dated historical snapshot' : 'Snapshot data historis bertanggal'}>
      <div className="absolute left-0 top-0 z-10 flex h-full items-center bg-void px-3 font-mono text-[10px] tracking-[0.14em] text-[#C8AD75] md:px-5">
        SNAPSHOT · 07/12/26
      </div>
      <div className="marquee flex w-max gap-10 py-2.5 pl-40">
        {items.map((m, i) => (
          <div key={i} className="flex items-center gap-3 whitespace-nowrap font-mono text-[11.5px]" aria-hidden={i >= SNAPSHOT.metrics.length}>
            <span className="text-dim">{isEn ? m.labelEn : m.label}</span>
            <span className="tnum font-semibold text-ink">{isEn ? m.valueEn : m.value}</span>
            <span className="tnum" style={{ color: TONE[m.tone] }}>{isEn ? m.deltaEn : m.delta}</span>
            <span className="text-[10px] text-dim">[{isEn ? m.dateEn : m.date}]</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Urgency() {
  const { isEn } = useLang();
  return (
    <section id="urgensi" aria-labelledby="urg-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <SectionHeader
        id="urg-t"
        index="01"
        kicker={isEn ? 'Chronology · dated primary snapshot' : 'Kronologi · data bertanggal'}
        title={
          isEn ? (
            <>
              Risk, <span className="text-amber">not yet</span> realization.
            </>
          ) : (
            <>
              Risiko, <span className="text-amber">bukan</span> realisasi.
            </>
          )
        }
        lede={
          isEn
            ? 'MSCI has not issued a final ruling yet. This 6-month policy window through June 2027 is precisely where early shock diagnosis creates maximum value—distinguishing index noise from global and fundamental pressures.'
            : 'MSCI belum memutuskan. Justru di jendela waktu hingga Juni 2027 inilah diagnosis dini paling bernilai: membedakan tekanan indeks dari tekanan global dan fundamental sebelum keputusan final dijatuhkan.'
        }
      />

      <div className="grid gap-4 md:grid-cols-4">
        {SNAPSHOT.metrics.slice(0, 4).map((m) => (
          <div key={m.id} className="panel panel-corners min-w-0 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="label truncate">{isEn ? m.labelEn : m.label}</span>
              <StatusBadge status={m.status} />
            </div>
            <div className="mt-3 font-mono text-3xl font-bold tnum text-ink">{isEn ? m.valueEn : m.value}</div>
            <div className="mt-1 font-mono text-[11px]" style={{ color: TONE[m.tone] }}>{isEn ? m.deltaEn : m.delta}</div>
            <div className="mt-3 border-t hairline pt-2 font-mono text-[10px] text-dim">
              {isEn ? m.dateEn : m.date} · {isEn ? m.noteEn : m.note}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 font-mono text-[10.5px] text-dim">
        {isEn ? 'Historical snapshot verified 7 December 2026. Source: ' : 'Snapshot historis, diverifikasi 7 Desember 2026. Sumber: '}
        <a className="text-mute underline underline-offset-2 hover:text-ink" href={SNAPSHOT.sourceUrl} target="_blank" rel="noopener noreferrer">
          {isEn ? SNAPSHOT.sourceEn : SNAPSHOT.source}
        </a>
        {isEn ? '. Not a live market feed.' : '. Bukan data real-time.'}
      </p>

      <ol className="relative mt-14 grid gap-0 md:grid-cols-7">
        <div className="absolute left-[7px] top-0 h-full w-px bg-hair2 md:left-0 md:top-[7px] md:h-px md:w-full" aria-hidden="true" />
        {TIMELINE.map((t, i) => (
          <motion.li
            key={t.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.9, delay: i * 0.07, ease: SPRING }}
            className="relative min-w-0 pb-8 pl-8 md:pb-0 md:pl-0 md:pr-4 md:pt-8"
          >
            <span className="absolute left-0 top-1 h-[15px] w-[15px] rotate-45 border-2 bg-void md:top-0" style={{ borderColor: TONE[t.tone] }} aria-hidden="true" />
            <div className="font-mono text-[11px] font-semibold tnum" style={{ color: TONE[t.tone] }}>{isEn ? t.dateEn : t.date}</div>
            <div className="label mt-1 !text-[9.5px]">{isEn ? t.tagEn : t.tag}</div>
            <h3 className="mt-2 font-display text-[16.5px] font-bold leading-tight tracking-tighter2 text-ink">
              {isEn ? t.titleEn : t.title}
            </h3>
            <p className="mt-2 text-[12.5px] leading-relaxed text-mute">{isEn ? t.bodyEn : t.body}</p>
            <StatusBadge status={t.status} className="mt-3" />
          </motion.li>
        ))}
      </ol>
    </section>
  );
}
