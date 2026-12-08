import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useScenario } from '../lib/store.jsx';
import { num } from '../lib/format.js';
import { SectionHeader, Panel, PanelHead, TONE, Scramble } from './ui.jsx';
import { SPRING } from '../lib/hooks.js';
import { useLang } from '../lib/i18n.jsx';

const STAGES = [
  {
    id: 1,
    code: 'T1',
    title: 'Risiko perubahan indeks',
    titleEn: 'Index reclassification risk',
    tone: 'amber',
    body: 'MSCI menimbang perubahan bobot atau klasifikasi. Yang berubah adalah acuan investasi global — bukan kapasitas produksi atau laba perusahaan domestik.',
    bodyEn: 'MSCI reviews market weight or classification. What changes is a global investment benchmark—not domestic industrial capacity or corporate earnings.',
  },
  {
    id: 2,
    code: 'T2',
    title: 'Pengurangan eksposur',
    titleEn: 'Portfolio rebalancing',
    tone: 'amber',
    body: 'Dana pasif wajib mengikuti indeks; dana aktif mengukur kinerja terhadapnya (benchmark effect, Raddatz dkk., 2017). Besarnya: E = A·w·r.',
    bodyEn: 'Passive funds must replicate index weights while active funds limit tracking error (benchmark effect, Raddatz et al., 2017). Magnitude: E = A·w·r.',
  },
  {
    id: 3,
    code: 'T3',
    title: 'Pilihan penempatan dana',
    titleEn: 'Proceeds allocation fork',
    tone: 'ink',
    body: 'Titik cabang kritis pada horizon skenario h (dasar 20 sesi). Dana belum dikonversi (U = E−F) dapat bertahan sebagai kas rupiah kustodian atau penempatan domestik (tidak otomatis menjadi SBN/SRBI), sementara dana konversi F terpisah lagi menjadi transfer lintas batas (T = F·p_tr) dan dana hasil konversi yang belum ditransfer (D = F−T), memenuhi E = U + T + D.',
    bodyEn: 'Critical branching point over scenario horizon h (20-session base). Unconverted funds (U = E−F) may remain as IDR cash or local placement (not automatically SBN/SRBI), while converted FX (F) further splits into cross-border transfer (T = F·p_tr) and FX not yet transferred (D = F−T), obeying E = U + T + D.',
  },
  {
    id: 4,
    code: 'T4',
    title: 'Permintaan valas bersih',
    titleEn: 'Net FX demand',
    tone: 'vermilion',
    body: 'Hanya bagian q yang menjadi konversi valas bruto F = E·q — permintaan valas bersih tetap bergantung pada arus lawan dan lindung nilai DNDF yang berpenyelesaian rupiah acuan JISDOR (bukan penyerahan dolar spot fisik).',
    bodyEn: 'Only fraction q generates gross FX conversion F = E·q—net FX demand depends on offsetting inflows and cash-settled IDR DNDF hedging referencing JISDOR (not physical spot USD delivery).',
  },
  {
    id: 5,
    code: 'T5',
    title: 'Tekanan kurs bersyarat',
    titleEn: 'Conditional FX pressure',
    tone: 'vermilion',
    body: 'Depresiasi membesar bila permintaan valas bersih meningkat saat likuiditas pasar tipis. Dampak ke inflasi impor dan kredit bergantung struktur biaya dan lindung nilai.',
    bodyEn: 'Depreciation intensifies only when net FX demand hits thin interbank liquidity. Pass-through to imported inflation and credit depends on corporate hedging.',
  },
];

export default function Transmission() {
  const { lang, isEn } = useLang();
  const [sel, setSel] = useState(3);
  const { out } = useScenario();
  const q = out.qEffPct / 100;
  const s = STAGES.find((x) => x.id === sel);

  return (
    <section id="transmisi" aria-labelledby="tr-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <SectionHeader
        id="tr-t"
        index="02"
        kicker={isEn ? 'Transmission Mechanics' : 'Mekanisme transmisi'}
        title={
          isEn ? (
            <>
              Equity selling <span className="text-vermilion">≠</span> FX flight.
            </>
          ) : (
            <>
              Jual saham <span className="text-vermilion">≠</span> modal kabur.
            </>
          )
        }
        lede={
          isEn
            ? 'Equating stock liquidation, domestic asset rotation, and net FX demand inflates risk estimates and distorts policy choice. Click any stage below.'
            : 'Menyamakan penjualan saham, perpindahan aset, dan permintaan valas menghasilkan estimasi risiko yang berlebihan dan mengaburkan instrumen yang diperlukan. Klik setiap tahap.'
        }
      />
      <Panel className="overflow-hidden">
        <PanelHead
          code="TRN-05"
          title={isEn ? 'From index change to rupiah exchange-rate pressure' : 'Dari perubahan indeks ke tekanan rupiah'}
          right={<span className="font-mono text-[10px] text-dim">q_eff = {num(out.qEffPct, 1, lang)}% ({isEn ? 'live simulator' : 'dari simulator'})</span>}
        />
        <div className="overflow-x-auto scrollbar-thin">
          <svg viewBox="0 0 1000 300" className="block min-w-[760px]" role="group" aria-label={isEn ? 'Five-stage transmission diagram' : 'Diagram alur transmisi lima tahap'}>
            <defs>
              <linearGradient id="gA" x1="0" x2="1"><stop offset="0" stopColor="#FFB800" /><stop offset="1" stopColor="#FFB800" stopOpacity="0.6" /></linearGradient>
            </defs>
            <path d="M80 150 H 430" stroke="url(#gA)" strokeWidth="10" fill="none" opacity="0.55" />
            <path d={`M430 150 C 520 150, 520 80, 620 80 H 960`} stroke="#FF2A5F" strokeWidth={2 + 16 * q} fill="none" opacity="0.6" style={{ transition: 'stroke-width .6s cubic-bezier(.16,1,.3,1)' }} />
            <path d={`M430 150 C 520 150, 520 230, 620 230 H 760`} stroke="#00F5A0" strokeWidth={2 + 16 * (1 - q)} fill="none" opacity="0.6" style={{ transition: 'stroke-width .6s cubic-bezier(.16,1,.3,1)' }} />
            <path d="M80 150 H 430" stroke="#FFF" strokeWidth="1.2" fill="none" className="dash-pulse" opacity="0.5" />
            <path d="M430 150 C 520 150, 520 80, 620 80 H 960" stroke="#FFF" strokeWidth="1.2" fill="none" className="dash-pulse" opacity="0.5" />
            <path d="M430 150 C 520 150, 520 230, 620 230 H 760" stroke="#FFF" strokeWidth="1.2" fill="none" className="dash-pulse" opacity="0.35" />
            <text x="640" y="62" fill="#FF2A5F" fontFamily="JetBrains Mono" fontSize="11">
              {isEn ? `FX CONVERSION · q = ${num(out.qEffPct, 1, lang)}%` : `KONVERSI VALAS · q = ${num(out.qEffPct, 1, lang)}%`}
            </text>
            <text x="640" y="262" fill="#00F5A0" fontFamily="JetBrains Mono" fontSize="11">
              {isEn ? 'UNCONVERTED IDR · cash / transfer / mandate · 1−q' : 'BELUM DIKONVERSI · kas / transfer / mandat · 1−q'}
            </text>
            <text x="780" y="236" fill="#5B6678" fontFamily="JetBrains Mono" fontSize="10">
              {isEn ? 'no direct USD spot demand' : 'tidak menekan kurs secara langsung'}
            </text>
            {[
              [80, 150, 1], [255, 150, 2], [430, 150, 3], [700, 80, 4], [900, 80, 5],
            ].map(([x, y, id]) => {
              const st = STAGES[id - 1];
              const on = sel === id;
              const title = isEn ? st.titleEn : st.title;
              return (
                <g key={id} transform={`translate(${x} ${y})`} className="cursor-pointer" onClick={() => setSel(id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(id)} tabIndex={0} role="button" aria-pressed={on} aria-label={`${title}`}>
                  <rect x="-16" y="-16" width="32" height="32" transform="rotate(45)" fill="#07090D" stroke={TONE[st.tone]} strokeWidth={on ? 2.5 : 1.2} />
                  {on ? <rect x="-24" y="-24" width="48" height="48" transform="rotate(45)" fill="none" stroke={TONE[st.tone]} strokeOpacity="0.35" className="dash-pulse" /> : null}
                  <text textAnchor="middle" y="4" fill={TONE[st.tone]} fontFamily="JetBrains Mono" fontSize="11" fontWeight="700">{st.code}</text>
                  <text textAnchor="middle" y={id === 4 || id === 5 ? -38 : 46} fill={on ? '#E8ECF2' : '#8A96A8'} fontFamily="Plus Jakarta Sans" fontSize="12.5" fontWeight="600">{title}</text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="grid border-t hairline md:grid-cols-12">
          <div className="min-w-0 p-5 md:col-span-8">
            <AnimatePresence mode="wait">
              <motion.div key={`${s.id}-${lang}`} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.5, ease: SPRING }}>
                <div className="label" style={{ color: TONE[s.tone] }}>{s.code} · {isEn ? `stage ${s.id}/5` : `tahap ${s.id}/5`}</div>
                <h3 className="mt-1 font-display text-2xl font-bold tracking-tighter2">{isEn ? s.titleEn : s.title}</h3>
                <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-mute">{isEn ? s.bodyEn : s.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="grid min-w-0 grid-cols-5 border-t hairline md:col-span-4 md:border-l md:border-t-0">
            {[
              ['E', out.exposureUsdBn, 'amber'],
              ['F', out.conversionUsdBn, 'vermilion'],
              ['U', out.unconvertedUsdBn, 'emerald'],
              ['T', out.transferUsdBn, 'vermilion'],
              ['D', out.fxNotTransferredUsdBn, 'cobalt'],
            ].map(([l, v, t]) => (
              <div key={l} className="border-r hairline p-3 last:border-r-0">
                <div className="label">{l}</div>
                <Scramble text={num(v, 2, lang)} className="mt-2 block text-base font-bold" />
                <div className="mt-1 h-0.5 w-5" style={{ background: TONE[t] }} />
                <div className="mt-1 font-mono text-[9px] text-dim">$B</div>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </section>
  );
}
