import { useMemo, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import BrandLogo from './BrandLogo.jsx';
import { SectionHeader, Panel, PanelHead, TONE } from './ui.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePrefersReducedMotion } from '../lib/hooks.js';

/** Pola Guilloché uang kertas bank sentral (kurva harmonik parametrik SVG). */
function GuillochePattern({ accent, seed = 0 }) {
  const paths = useMemo(() => {
    const out = [];
    for (let k = 0; k < 5; k++) {
      let d = '';
      for (let x = 0; x <= 440; x += 4) {
        const y =
          60 +
          Math.sin((x / 32) + k * 0.55 + seed) * (16 + k * 2.5) +
          Math.cos((x / 17) - k * 0.35) * 9;
        d += `${x === 0 ? 'M' : 'L'}${x} ${y.toFixed(1)} `;
      }
      out.push(d);
    }
    return out;
  }, [seed]);

  return (
    <svg
      viewBox="0 0 440 120"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full opacity-25"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {paths.map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill="none"
          stroke={idx % 2 === 0 ? '#C8AD75' : accent}
          strokeWidth="0.7"
          strokeOpacity={0.35 + idx * 0.1}
        />
      ))}
    </svg>
  );
}

/** Telemetri mini ekonomi di dalam kartu 3D (berbeda sesuai peran tiap personel). */
function EconomicMiniVisual({ kind, accent, isEn }) {
  if (kind === 'architect') {
    return (
      <div className="border hairline bg-void/75 p-3">
        <div className="mb-1.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em]">
          <span className="text-dim">{isEn ? 'QUANT ENGINE & 3D MANIFOLD' : 'MESIN KUANTITATIF & MANIFOLD 3D'}</span>
          <span style={{ color: accent }}>E = A·w·r · F = E·q</span>
        </div>
        <svg viewBox="0 0 320 64" className="block h-14 w-full" aria-hidden="true">
          {/* Kisi wireframe sadel 3D + gelombang osiloskop */}
          {[14, 28, 42, 54].map((y) => (
            <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="#1E2633" strokeWidth="0.7" />
          ))}
          <path
            d="M 0 44 Q 40 18 80 34 T 160 32 T 240 18 T 320 12"
            fill="none"
            stroke="#C8AD75"
            strokeWidth="1.2"
            strokeDasharray="3 4"
          />
          <path
            d="M 0 50 C 42 48, 70 10, 112 34 S 176 52, 224 22 S 280 28, 320 14"
            fill="none"
            stroke={accent}
            strokeWidth="1.8"
          />
          <path
            d="M 0 50 C 42 48, 70 10, 112 34 S 176 52, 224 22 S 280 28, 320 14"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.1"
            className="dash-pulse"
            opacity="0.7"
          />
          <circle cx="224" cy="22" r="3.5" fill="#07090D" stroke={accent} strokeWidth="2" />
          <text x="234" y="12" fill="#C8AD75" fontFamily="JetBrains Mono" fontSize="8">
            ISO-F 3D
          </text>
        </svg>
      </div>
    );
  }

  // Policy & Macro Researcher: Yield Curve + Policy Mix Bars (BI-Rate, SRBI, DNDF, IPF)
  const bars = [
    ['BI-RATE', 68, '#FF2A5F'],
    ['SRBI', 84, '#00F5A0'],
    ['DNDF', 76, '#C8AD75'],
    ['SBN', 60, '#2979FF'],
    ['KPPK', 52, '#93D9B8'],
  ];
  return (
    <div className="border hairline bg-void/75 p-3">
      <div className="mb-1.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em]">
        <span className="text-dim">{isEn ? 'POLICY MIX & TRANSMISSION' : 'BAURAN KEBIJAKAN & TRANSMISI'}</span>
        <span style={{ color: accent }}>PBI 4/2024 · IMF IPF</span>
      </div>
      <svg viewBox="0 0 320 64" className="block h-14 w-full" aria-hidden="true">
        {bars.map(([lbl, h, col], i) => {
          const x = 10 + i * 62;
          const bh = (h / 100) * 40;
          return (
            <g key={lbl}>
              <rect x={x} y={48 - bh} width="38" height={bh} fill={col} fillOpacity="0.22" stroke={col} strokeWidth="1" />
              <text x={x + 19} y="60" textAnchor="middle" fill="#8A96A8" fontFamily="JetBrains Mono" fontSize="8">
                {lbl}
              </text>
            </g>
          );
        })}
        <path d="M 29 22 Q 120 10, 196 18 T 277 26" fill="none" stroke="#C8AD75" strokeWidth="1.4" className="dash-pulse" />
      </svg>
    </div>
  );
}

function SovereignCard3D({ member, isEn }) {
  const cardRef = useRef(null);
  const reduced = usePrefersReducedMotion();
  const [flipped, setFlipped] = useState(false);

  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const spotX = useMotionValue(50);
  const spotY = useMotionValue(50);

  const sRx = useSpring(rx, { stiffness: 200, damping: 22, mass: 0.5 });
  const sRy = useSpring(ry, { stiffness: 200, damping: 22, mass: 0.5 });
  const accent = TONE[member.tone];

  const sheen = useMotionTemplate`radial-gradient(360px circle at ${spotX}% ${spotY}%, rgba(200, 173, 117, 0.16), ${accent}14 35%, transparent 72%)`;

  const onMove = (e) => {
    if (reduced || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    rx.set((0.5 - py) * 14);
    ry.set((px - 0.5) * 16);
    spotX.set(px * 100);
    spotY.set(py * 100);
  };

  const onLeave = () => {
    rx.set(0);
    ry.set(0);
    spotX.set(50);
    spotY.set(50);
  };

  const duties = isEn ? member.dutiesEn : member.duties;
  const modules = isEn ? member.modulesEn : member.modules;

  return (
    <div style={{ perspective: 1300 }} className="min-w-0">
      <motion.div
        ref={cardRef}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        style={{
          rotateX: reduced ? 0 : sRx,
          rotateY: reduced ? 0 : sRy,
          transformStyle: 'preserve-3d',
        }}
        className="relative min-h-[525px] w-full"
      >
        <motion.div
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
          style={{ transformStyle: 'preserve-3d' }}
          className="relative h-full min-h-[525px] w-full"
        >
          {/* ===================== SISI DEPAN KARTU 3D ===================== */}
          <div
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            className="panel panel-corners absolute inset-0 flex flex-col justify-between overflow-hidden border p-6"
          >
            {/* Lapisan kilau holografik dinamis */}
            <motion.div style={{ background: sheen }} className="pointer-events-none absolute inset-0 z-0" />
            {/* Garis bingkai emas berdaulat tipis */}
            <div
              className="pointer-events-none absolute inset-2 z-0 border border-dashed opacity-25"
              style={{ borderColor: '#C8AD75' }}
            />
            <GuillochePattern accent={accent} seed={member.seed} />

            {/* Header Kredensial */}
            <div className="relative z-10 flex items-start justify-between gap-3" style={{ transform: 'translateZ(26px)' }}>
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2" style={{ background: accent, boxShadow: `0 0 10px ${accent}` }} />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.16em]" style={{ color: '#C8AD75' }}>
                    {member.serial}
                  </span>
                </div>
                <span
                  className="mt-1.5 inline-block border px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em]"
                  style={{ borderColor: `${accent}66`, color: accent, background: `${accent}10` }}
                >
                  {isEn ? member.badgeEn : member.badge}
                </span>
              </div>

              {/* Segel 3D Emblem Pengguna */}
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#C8AD75]/45 bg-[#0A1916]/90 shadow-[0_0_24px_rgba(147,217,184,0.18)]">
                <BrandLogo size={42} animated />
              </div>
            </div>

            {/* Identitas Utama */}
            <div className="relative z-10 my-4" style={{ transform: 'translateZ(36px)' }}>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-dim">
                {isEn ? member.divisionEn : member.division}
              </div>
              <h3 className="display mt-1.5 text-[clamp(1.75rem,2.6vw,2.45rem)] font-extrabold text-ink">
                {member.name}
              </h3>
              <p className="mt-1.5 font-mono text-[12px] leading-snug" style={{ color: accent }}>
                {isEn ? member.roleEn : member.role}
              </p>
              <p className="mt-2.5 text-[13px] leading-relaxed text-mute">
                {isEn ? member.summaryEn : member.summary}
              </p>
            </div>

            {/* Telemetri Mini Ekonomi */}
            <div className="relative z-10" style={{ transform: 'translateZ(22px)' }}>
              <EconomicMiniVisual kind={member.visualKind} accent={accent} isEn={isEn} />
            </div>

            {/* Kepemilikan Modul & Tombol Flip 3D */}
            <div className="relative z-10 mt-4 flex flex-wrap items-end justify-between gap-3 border-t hairline pt-3.5" style={{ transform: 'translateZ(30px)' }}>
              <div className="flex flex-wrap gap-1.5">
                {modules.map((m) => (
                  <span key={m} className="border hairline bg-void/80 px-2 py-0.5 font-mono text-[9.5px] text-ink">
                    {m}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="shrink-0 border border-[#C8AD75]/70 bg-[#C8AD75]/10 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C8AD75] transition-colors hover:bg-[#C8AD75] hover:text-void"
              >
                {isEn ? 'Flip 3D Dossier ↻' : 'Balik Kartu 3D ↻'}
              </button>
            </div>
          </div>

          {/* ===================== SISI BELAKANG KARTU 3D ===================== */}
          <div
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
            className="panel panel-corners absolute inset-0 flex flex-col justify-between overflow-hidden border p-6"
          >
            <div
              className="pointer-events-none absolute inset-2 z-0 border border-dashed opacity-20"
              style={{ borderColor: accent }}
            />
            <div className="relative z-10 flex items-center justify-between border-b hairline pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: '#C8AD75' }}>
                  {isEn ? 'VERIFIED CONTRIBUTION LEDGER' : 'BUKU BESAR JOBDESK & KONTRIBUSI'}
                </div>
                <div className="font-display text-xl font-extrabold text-ink">{member.name}</div>
              </div>
              <BrandLogo size={34} framed />
            </div>

            <ul className="relative z-10 my-4 space-y-3 text-[13px] leading-relaxed text-mute">
              {duties.map((item, idx) => (
                <li key={idx} className="flex gap-2.5">
                  <span className="mt-0.5 shrink-0 font-mono text-xs font-bold" style={{ color: accent }}>
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="relative z-10 flex items-center justify-between border-t hairline pt-3.5">
              <div className="font-mono text-[10px] text-dim">
                {isEn ? 'Aligned with GENWRITE 2026 Manuscript' : 'Selaras Naskah GENWRITE 2026'} · {member.serial}
              </div>
              <button
                type="button"
                onClick={() => setFlipped(false)}
                className="border border-emerald/70 bg-emerald/10 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald transition-colors hover:bg-emerald hover:text-void"
              >
                {isEn ? '← Front Card' : '← Sisi Depan'}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

const TEAM_MEMBERS = [
  {
    serial: 'MSE-ID-001 · LEAD',
    tone: 'emerald',
    seed: 0.4,
    visualKind: 'architect',
    name: 'Bimo Satrio',
    badge: 'KETUA PROYEK & ARSITEK UTAMA WEB',
    badgeEn: 'PROJECT LEAD & PRINCIPAL WEB ARCHITECT',
    division: 'DIREKTORAT REKAYASA SISTEM & KOMPUTASI KUANTITATIF',
    divisionEn: 'SYSTEMS ENGINEERING & QUANTITATIVE COMPUTING',
    role: 'Ketua Proyek Lomba Esai & Perancang Utama Platform Web SIRKUIT RUPIAH',
    roleEn: 'Essay Project Lead & Principal Architect of SIRKUIT RUPIAH Web Platform',
    summary:
      'Memimpin arsitektur strategis gagasan SIRKUIT RUPIAH, pengujian ekonometrika studi peristiwa, serta perancangan penuh antarmuka telemetri dan instrumen 3D WebGL.',
    summaryEn:
      'Leads strategic architecture of SIRKUIT RUPIAH, empirical event-study econometrics, and full-stack Neo-Brutalist telemetry UI & 3D WebGL engineering.',
    modules: ['§00 Stress-Test Engine', '§03 Osiloskop', '§05 Bento HUD', '§06 Topologi 3D WebGL'],
    modulesEn: ['§00 Stress-Test Engine', '§03 Oscilloscope', '§05 Bento HUD', '§06 3D WebGL Manifold'],
    duties: [
      'Memimpin koordinasi penuh proyek esai SIRKUIT RUPIAH serta menerjemahkan konsep sistem kendali umpan balik ke kerangka pendukung keputusan moneter.',
      'Merancang dan membangun keseluruhan platform web Neo-Brutalist Quantitative Telemetry: mesin simulasi deterministik (E = A·w·r; F = E·q), kanvas aliran partikel 60fps, dan audit CSV/JSON.',
      'Mengembangkan instrumen Topologi Kuantitatif 3D WebGL (permukaan iso-konversi F(r, q) & ruang fase redaman spiral ekspektasi) serta eksekusi regresi studi peristiwa OLS & uji placebo.',
    ],
    dutiesEn: [
      'Directs overall SIRKUIT RUPIAH research strategy and translates closed-loop feedback control into an auditable monetary decision-support architecture.',
      'Architects and builds the entire Neo-Brutalist Quantitative Telemetry web platform: deterministic simulation engine (E = A·w·r; F = E·q), 60fps capital-flow particles, and CSV/JSON audit.',
      'Engineers the 3D WebGL Quantitative Manifold (F(r, q) iso-conversion surface & expectation-spiral phase space) alongside empirical OLS event-study & placebo validation.',
    ],
  },
  {
    serial: 'MSE-ID-002 · POLICY',
    tone: 'cobalt',
    seed: 2.1,
    visualKind: 'policy',
    name: 'Putra Pangeran Jeremia',
    badge: 'PENELITI UTAMA KEBIJAKAN MONETER',
    badgeEn: 'LEAD MONETARY POLICY RESEARCHER',
    division: 'DIREKTORAT EKONOMI MONETER & TATA KELOLA KELEMBAGAAN',
    divisionEn: 'MONETARY ECONOMICS & INSTITUTIONAL GOVERNANCE',
    role: 'Peneliti Utama Kebijakan Moneter, Transmisi Pasar Modal & Tata Kelola',
    roleEn: 'Lead Researcher in Monetary Policy, Market Transmission & Governance',
    summary:
      'Membedah mekanisme benchmark effect MSCI, transmisi bauran instrumen Bank Indonesia (BI-Rate, SRBI, DNDF), kerangka IPF IMF, dan tata kelola lintas-otoritas.',
    summaryEn:
      'Analyzes MSCI benchmark-effect mechanics, Bank Indonesia policy-mix transmission (BI-Rate, SRBI, DNDF), IMF IPF synthesis, and cross-agency governance.',
    modules: ['§01 Kronologi Makro', '§02 Jalur Transmisi', '§04 Peta Kontagion', '§07 Bauran BI & IPF'],
    modulesEn: ['§01 Macro Timeline', '§02 Transmission Flow', '§04 Contagion Map', '§07 BI Policy & IPF'],
    duties: [
      'Menyusun analisis mekanisme benchmark effect indeks MSCI dan dekomposisi arus modal antara penjualan saham (IHSG), retensi rupiah (SBN/SRBI), serta permintaan valas bersih.',
      'Mensintesiskan kalibrasi bauran kebijakan Bank Indonesia (PBI No. 4/2024: BI-Rate, SRBI/SVBI, Triple Intervention spot/DNDF/SBN) dengan Integrated Policy Framework (IPF) IMF.',
      'Merumuskan fungsi kerugian konseptual J = w₁V + w₂I + w₃G + w₄C, peta jalan implementasi 24 bulan (BI–OJK–BEI–KSEI–Kemenkeu), serta analisis dampak terhadap sektor riil dan rumah tangga.',
    ],
    dutiesEn: [
      'Constructs MSCI benchmark-effect analysis and capital-flow decomposition across equity liquidation (JCI), domestic rupiah retention (SBN/SRBI), and net FX demand.',
      'Synthesizes Bank Indonesia policy-mix calibration (PBI No. 4/2024: BI-Rate, SRBI/SVBI, Triple Intervention spot/DNDF/SBN) with the IMF Integrated Policy Framework (IPF).',
      'Formulates the conceptual policy loss function J = w₁V + w₂I + w₃G + w₄C, 24-month inter-agency roadmap (BI–OJK–IDX–KSEI–MoF), and household/SME real-sector impact review.',
    ],
  },
];

export default function TeamCards3D({ anonymousMode, onToggleAnonymous }) {
  const { isEn } = useLang();

  return (
    <section id="tim" aria-labelledby="tim-t" className="mx-auto max-w-frame px-4 pb-24 pt-6 md:px-8">
      <SectionHeader
        id="tim-t"
        index="09"
        kicker={
          isEn
            ? 'Project Architecture · 3D Sovereign Credential Cards'
            : 'Struktur proyek · kartu kredensial 3D ekonomi moneter'
        }
        title={
          isEn ? (
            <>
              System <span className="text-emerald">architects</span> &amp; research team.
            </>
          ) : (
            <>
              Arsitek <span className="text-emerald">sistem</span> &amp; tim riset.
            </>
          )
        }
        lede={
          isEn
            ? 'Move your cursor across each 3D sovereign card to inspect the metallic banknote guilloché relief, or click Flip 3D to view the itemized essay-to-system contribution ledger.'
            : 'Arahkan kursor pada tiap kartu 3D untuk merasakan kemiringan holografik dan ukiran guilloché moneter, atau klik Balik Kartu 3D untuk meninjau rincian jobdesk yang selaras dengan naskah esai.'
        }
      />

      {anonymousMode ? (
        <Panel className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="label !text-emerald">
                {isEn ? 'Anonymous Blind-Review Mode Active' : 'Mode Penjurian Anonim sedang aktif'}
              </div>
              <p className="mt-1 text-sm text-mute">
                {isEn
                  ? 'Team credentials are temporarily hidden for blind review. Click the button to restore the 3D Team Cards.'
                  : 'Identitas personel disembunyikan sementara untuk kebutuhan penjurian buta. Klik tombol di kanan untuk menampilkan kartu 3D tim.'}
              </p>
            </div>
            <button
              onClick={onToggleAnonymous}
              className="border border-emerald bg-emerald/10 px-4 py-2 font-mono text-xs font-semibold text-emerald hover:bg-emerald hover:text-void"
            >
              {isEn ? 'Show 3D Team Structure' : 'Tampilkan Struktur Tim 3D'}
            </button>
          </div>
        </Panel>
      ) : (
        <>
          {/* Jembatan Struktur Organisasi Proyek */}
          <Panel className="mb-6 overflow-hidden">
            <PanelHead
              code="ORG-09"
              title={
                isEn
                  ? 'Executive command bridge · Monetary Sovereign Equilibrium'
                  : 'Bagan struktur komando proyek · Monetary Sovereign Equilibrium'
              }
              tone="amber"
            />
            <div className="grid items-center gap-4 bg-void/60 p-5 md:grid-cols-11">
              <div className="border border-emerald/45 bg-carbon/90 p-3.5 text-center md:col-span-4">
                <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-emerald">
                  {isEn ? 'PROJECT LEAD & WEB ARCHITECT' : 'KETUA PROYEK & PERANCANG UTAMA WEB'}
                </div>
                <div className="mt-1 font-display text-lg font-extrabold text-ink">Bimo Satrio</div>
                <div className="mt-0.5 font-mono text-[10px] text-mute">
                  {isEn ? 'Simulation · Econometrics · 3D WebGL' : 'Simulasi · Ekonometrika · 3D WebGL'}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-1.5 md:col-span-3">
                <div className="flex w-full items-center justify-center gap-2">
                  <span className="h-px flex-1 bg-gradient-to-r from-emerald/70 to-[#C8AD75]" />
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#C8AD75]/65 bg-[#0A1916] shadow-[0_0_28px_rgba(200,173,117,0.22)]">
                    <BrandLogo size={48} animated />
                  </div>
                  <span className="h-px flex-1 bg-gradient-to-l from-cobalt/70 to-[#C8AD75]" />
                </div>
                <div className="font-mono text-[9.5px] font-semibold tracking-[0.16em] text-[#C8AD75]">
                  SIRKUIT RUPIAH · MSE
                </div>
              </div>

              <div className="border border-cobalt/45 bg-carbon/90 p-3.5 text-center md:col-span-4">
                <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-cobalt">
                  {isEn ? 'LEAD MONETARY POLICY RESEARCHER' : 'PENELITI UTAMA KEBIJAKAN MONETER'}
                </div>
                <div className="mt-1 font-display text-lg font-extrabold text-ink">Putra Pangeran Jeremia</div>
                <div className="mt-0.5 font-mono text-[10px] text-mute">
                  {isEn ? 'BI Policy Mix · IMF IPF · Governance' : 'Bauran BI · IPF IMF · Tata Kelola'}
                </div>
              </div>
            </div>
          </Panel>

          {/* Dua Kartu 3D Holografik Ekonomi */}
          <div className="grid gap-6 lg:grid-cols-2">
            {TEAM_MEMBERS.map((m) => (
              <SovereignCard3D key={m.serial} member={m} isEn={isEn} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
