import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { POLICY_MODES, FEEDBACK_STAGES } from '../data/policy.js';
import { lossJ } from '../lib/simulator.js';
import { num } from '../lib/format.js';
import { SectionHeader, Panel, PanelHead, StatusBadge, TeleSlider, Scramble, TONE } from './ui.jsx';
import { SPRING } from '../lib/hooks.js';
import { useScenario } from '../lib/store.jsx';
import { useLang } from '../lib/i18n.jsx';

const GOVERNANCE = [
  {
    actor: 'Rumah tangga',
    actorEn: 'Households',
    tag: 'Daya beli & harga impor',
    tagEn: 'Purchasing power & imported CPI',
    benefit: 'Stabilitas kurs yang dikelola proporsional meredam kejutan harga barang konsumsi berbahan baku impor serta cicilan kredit berbunga mengambang.',
    benefitEn: 'Measured FX stability cushions imported consumer inflation and prevents undue spikes in floating-rate household loans.',
    limit: 'Sistem ini tidak menjamin harga pangan atau tingkat bunga kredit tertentu.',
    limitEn: 'Does not guarantee fixed food prices or specific lending rates.',
  },
  {
    actor: 'UMKM & korporasi',
    actorEn: 'SMEs & Corporates',
    tag: 'Input impor & KPPK hedging',
    tagEn: 'Imported inputs & KPPK hedging',
    benefit: 'Ilustrasi mekanisme kurs: UMKM pengimpor bahan US$1.000 mengalami kenaikan biaya Rp18,0 jt → Rp18,5 jt (+Rp500 rb sebelum hedging/pajak) saat kurs Rp18.000→Rp18.500. Dampak tidak seragam antara eksportir dolar, importir bahan baku, & korporasi berutang valas.',
    benefitEn: 'FX mechanism illustration: an SME importing US$1,000 of inputs sees costs rise IDR 18.0M → 18.5M (+IDR 500k before hedging/tax) if FX moves 18,000→18,500. Impacts vary across USD exporters, raw-material importers, and FX-indebted firms.',
    limit: 'Korporasi berutang valas tetap wajib mematuhi rasio lindung nilai KPPK BI (PBI 16/21/PBI/2014 jo. PBI 18/4/PBI/2016).',
    limitEn: 'FX-indebted firms remain bound by BI KPPK mandatory hedging ratios (PBI 16/21/PBI/2014 as amended 18/4/PBI/2016).',
  },
  {
    actor: 'Lembaga keuangan & SBN',
    actorEn: 'Financial Sector & SBN',
    tag: 'Likuiditas antar-segmen',
    tagEn: 'Cross-asset liquidity',
    benefit: 'Memantau apakah dana hasil penjualan saham berpindah ke SBN/SRBI atau keluar ke pasar valas.',
    benefitEn: 'Tracks whether foreign equity proceeds rotate into domestic SBN/SRBI or exit into spot USD demand.',
    limit: 'Tetap menuntut manajemen risiko likuiditas dan kualitas aset perbankan.',
    limitEn: 'Requires ongoing bank liquidity and asset-quality risk management.',
  },
  {
    actor: 'BI · OJK · BEI · KSEI · Kemenkeu',
    actorEn: 'BI · OJK · IDX · KSEI · MoF',
    tag: 'Pembagian kewenangan',
    tagEn: 'Mandate separation',
    benefit: 'BI fokus moneter & valas; OJK/BEI/KSEI fokus reformasi free float 15%, keterbukaan >1%, & HSC; Kemenkeu fokus pengelolaan SBN.',
    benefitEn: 'BI handles monetary/FX mix; OJK/IDX/KSEI execute 15% free-float & >1% disclosure reforms; MoF manages sovereign bond markets.',
    limit: 'BI tidak memutuskan status MSCI; MSCI bukan otoritas moneter.',
    limitEn: 'BI does not rule on MSCI tiers; MSCI holds no monetary authority.',
  },
];

const ROADMAP = [
  ['0–1 Bulan (Kesiapsiagaan)', 'Months 0–1 (Readiness)', 'Jalur Cepat I · Daftar peristiwa & replikasi terbuka', 'Fast Track I · Event Log & Open Replication', 'Kalender MSCI zona WIB, audit 693 hari bursa, hasil replikasi ex-ante lagged, & prototipe berlabel publik (tanpa data rahasia).', 'WIB MSCI calendar, 693-day data audit, ex-ante lagged replication, and labeled public prototype (zero confidential data).'],
  ['1–6 Bulan (Pra-Juni 2027)', 'Months 1–6 (Pre-Jun 2027)', 'Jalur Cepat II · Kartu diagnosis abstain & uji meja', 'Fast Track II · Abstain Cards & Tabletop Drill', 'Dasbor pemantauan kartu diagnosis dengan gerbang abstain serta memo skenario dan tabletop exercise menjelang tenggat MSCI Juni 2027.', 'Diagnostic monitoring cards with abstain gate plus scenario memos and tabletop coordination drills ahead of MSCI’s June 2027 ruling.'],
  ['6–18 Bulan (Validasi)', 'Months 6–18 (Validation)', 'Validasi Penuh · Kalibrasi kustodian & KPI shadow run', 'Full Validation · Custodian Calibration & Shadow-Run KPIs', 'Kalibrasi data agregat kustodian diikuti shadow run non-mengikat dengan KPI terukur: keterlacakan data, precision/recall, false positive rate, cakupan abstain, & waktu diagnosis.', 'Aggregate custodian calibration followed by non-binding shadow run measuring traceability, precision/recall, false positive rate, abstain coverage, and diagnostic latency.'],
  ['18–24 Bulan (Audit)', 'Months 18–24 (Audit)', 'Tata Kelola · Audit independen & kriteria sunset', 'Governance · Independent Audit & Sunset Clause', 'Audit keamanan, pemisahan lapis internal-publik (anti front-running), dan penghentian model jika tidak melampaui baseline sederhana.', 'Security audit, strict internal/public separation (anti front-running), and mandatory sunset if value-add fails to beat simple baselines.'],
];

export default function PolicySection() {
  const { lang, isEn } = useLang();
  const { log } = useScenario();
  const [modeId, setModeId] = useState('indeks');
  const [stageId, setStageId] = useState('diag');
  const [risks, setRisks] = useState({ V: 0.65, I: 0.25, G: 0.35, C: 0.45 });
  const [rawW, setRawW] = useState({ w1: 35, w2: 25, w3: 20, w4: 20 });

  const activeMode = POLICY_MODES.find((m) => m.id === modeId) ?? POLICY_MODES[0];
  const activeStage = FEEDBACK_STAGES.find((s) => s.id === stageId) ?? FEEDBACK_STAGES[0];

  const zeroWeights = rawW.w1 + rawW.w2 + rawW.w3 + rawW.w4 === 0;
  const normWeights = useMemo(() => {
    const sum = rawW.w1 + rawW.w2 + rawW.w3 + rawW.w4;
    if (sum === 0) return { w1: 0.25, w2: 0.25, w3: 0.25, w4: 0.25 };
    return { w1: rawW.w1 / sum, w2: rawW.w2 / sum, w3: rawW.w3 / sum, w4: rawW.w4 / sum };
  }, [rawW]);
  const jVal = useMemo(() => (zeroWeights ? null : lossJ(risks, normWeights)), [risks, normWeights, zeroWeights]);

  return (
    <section id="kebijakan" aria-labelledby="pol-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <SectionHeader
        id="pol-t"
        index="07"
        kicker="Policy Response Explorer · IMF IPF & PBI No. 4/2024"
        title={
          isEn ? (
            <>
              Different shocks,<br />calibrated <span className="text-emerald">responses</span>.
            </>
          ) : (
            <>
              Guncangan berbeda,<br />telaah <span className="text-emerald">berbeda</span>.
            </>
          )
        }
        lede={
          isEn
            ? 'Interactive exploration of central bank policy-mix alternatives mapped to shock origins—without automated rate prescriptions and safeguarded by mandatory human review.'
            : 'Eksplorasi edukatif bauran instrumen berdasarkan indikasi sumber tekanan — tanpa rekomendasi suku bunga otomatis dan dengan simpul telaah manusia sebagai pagar pengaman wajib.'
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <PanelHead code="POL-07" title={isEn ? 'Policy calibration decision matrix' : 'Matriks alternatif telaah kebijakan'} tone="emerald" right={<StatusBadge status="REF" />} />
          <div role="tablist" aria-label={isEn ? 'Shock category' : 'Kategori sumber guncangan'} className="grid grid-cols-2 border-b hairline sm:grid-cols-6">
            {POLICY_MODES.map((m) => {
              const on = m.id === modeId;
              return (
                <button
                  key={m.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => { setModeId(m.id); log(`POLICY → "${isEn ? m.labelEn : m.label}"`); }}
                  className={`border-r hairline px-3 py-3 text-left font-mono text-[11px] uppercase transition-colors last:border-r-0 ${
                    on ? 'bg-carbon2 text-ink' : 'text-mute hover:text-ink'
                  }`}
                >
                  <span className="block text-[9.5px]" style={{ color: TONE[m.tone] }}>{m.code}</span>
                  <span className="mt-0.5 block font-semibold">{isEn ? m.labelEn : m.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={`${activeMode.id}-${lang}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.4, ease: SPRING }} className="p-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <div className="label" style={{ color: TONE[activeMode.tone] }}>{isEn ? 'Diagnostic signal' : 'Indikasi gejala'}</div>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{isEn ? activeMode.signalEn : activeMode.signal}</p>
                  <div className="label mt-4">{isEn ? 'Economist verification check' : 'Pertanyaan verifikasi ekonom'}</div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-mute">{isEn ? activeMode.verifyEn : activeMode.verify}</p>
                </div>
                <div>
                  <div className="label !text-emerald">{isEn ? 'Candidate policy instruments' : 'Instrumen yang dapat ditelaah'}</div>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] text-ink">
                    {(isEn ? activeMode.toolsEn : activeMode.tools).map((t) => (
                      <li key={t} className="flex gap-2">
                        <span className="font-mono text-emerald">›</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 grid gap-3 border-t hairline pt-4 sm:grid-cols-2">
                <div>
                  <div className="label !text-vermilion">{isEn ? 'Policy boundary (caveat)' : 'Batas pertimbangan (caveat)'}</div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-mute">{isEn ? activeMode.caveatEn : activeMode.caveat}</p>
                </div>
                <div>
                  <div className="label !text-cobalt">{isEn ? 'Institutional mandate' : 'Kewenangan kelembagaan'}</div>
                  <p className="mt-1 font-mono text-[12px] text-ink">{isEn ? activeMode.authorityEn : activeMode.authority}</p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </Panel>

        <Panel className="lg:col-span-5">
          <PanelHead code="LSS-07" title={isEn ? 'Conceptual loss function J = Σ wᵢ·Xᵢ' : 'Fungsi kerugian konseptual J = Σ wᵢ·Xᵢ'} tone="cobalt" right={<StatusBadge status="ILUS" />} />
          <div className="p-4">
            <div className="flex items-baseline justify-between border-b hairline pb-3">
              <div>
                <div className="label">{isEn ? 'Hypothetical loss index' : 'Nilai indeks kerugian hipotetis'}</div>
                <div className="mt-1 font-mono text-[11px] text-dim">{isEn ? 'Z_k = clip((X_k−L_k)/(U_k−L_k),0,1) with U_k > L_k · I = |π−2.5%|' : 'Z_k = clip((X_k−L_k)/(U_k−L_k),0,1), syarat U_k > L_k · I = |π−2,5%|'}</div>
              </div>
              <div className="text-right">
                {zeroWeights ? (
                  <div className="font-mono text-xs font-bold text-vermilion">{isEn ? 'INVALID (Σw = 0)' : 'TIDAK VALID (Σw = 0)'}</div>
                ) : (
                  <Scramble text={num(jVal, 3, lang)} className="text-3xl font-extrabold text-ink" />
                )}
                <div className="font-mono text-[10px] text-cobalt">{isEn ? 'scale 0.000 – 1.000' : 'skala 0,000 – 1,000'}</div>
              </div>
            </div>

            <div className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2">
              <TeleSlider label={isEn ? 'V · excess FX volatility' : 'V · volatilitas berlebih'} value={risks.V} min={0} max={1} step={0.05} tone="vermilion" format={(v) => num(v, 2, lang)} onChange={(v) => setRisks((r) => ({ ...r, V: v }))} />
              <TeleSlider label={isEn ? 'I · inflation deviation' : 'I · deviasi inflasi'} value={risks.I} min={0} max={1} step={0.05} tone="amber" format={(v) => num(v, 2, lang)} onChange={(v) => setRisks((r) => ({ ...r, I: v }))} />
              <TeleSlider label={isEn ? 'G · real output risk' : 'G · risiko output riil'} value={risks.G} min={0} max={1} step={0.05} tone="cobalt" format={(v) => num(v, 2, lang)} onChange={(v) => setRisks((r) => ({ ...r, G: v }))} />
              <TeleSlider label={isEn ? 'C · FX reserve cost' : 'C · biaya cadangan devisa'} value={risks.C} min={0} max={1} step={0.05} tone="emerald" format={(v) => num(v, 2, lang)} onChange={(v) => setRisks((r) => ({ ...r, C: v }))} />
            </div>

            <div className="mt-4 border-t hairline pt-3">
              <div className="label mb-2">{isEn ? 'Normalized priority weights (auto Σw = 1)' : 'Bobot prioritas hipotetis (dinormalisasi otomatis Σw = 1)'}</div>
              <div className="grid grid-cols-4 gap-2 font-mono text-[10.5px]">
                {[
                  ['w1', 'w₁(V)', normWeights.w1],
                  ['w2', 'w₂(I)', normWeights.w2],
                  ['w3', 'w₃(G)', normWeights.w3],
                  ['w4', 'w₄(C)', normWeights.w4],
                ].map(([k, lbl, nw]) => (
                  <label key={k} className="border hairline bg-void/60 p-2">
                    <span className="block text-dim">{lbl} = {num(nw, 2, lang)}</span>
                    <input type="range" min={0} max={100} value={rawW[k]} onChange={(e) => setRawW((w) => ({ ...w, [k]: Number(e.target.value) }))} className="tele mt-1" aria-label={lbl} />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <Panel className="mt-6 overflow-hidden">
        <PanelHead code="LUP-07" title={isEn ? 'SIRKUIT closed-loop feedback architecture (with mandatory human safeguard)' : 'Lingkar kendali umpan balik SIRKUIT RUPIAH (dengan pagar telaah manusia)'} tone="amber" />
        <div className="grid lg:grid-cols-12">
          <div className="min-w-0 overflow-x-auto border-b hairline p-4 lg:col-span-8 lg:border-b-0 lg:border-r scrollbar-thin">
            <svg viewBox="0 0 820 220" className="block min-w-[680px]" role="group" aria-label="Closed-loop feedback architecture">
              <path d="M 95 95 H 725" stroke="#2A3445" strokeWidth="2" />
              <path d="M 95 95 H 725" stroke="#00F5A0" strokeWidth="1.5" className="dash-pulse" />
              <path d="M 725 125 V 188 H 95 V 125" fill="none" stroke="#FFB800" strokeWidth="1.5" className="dash-pulse" />
              <text x="410" y="206" textAnchor="middle" fill="#FFB800" fontFamily="JetBrains Mono" fontSize="10">
                {isEn
                  ? '⟲ FEEDBACK & RE-CALIBRATION LOOP (updates q and diagnosis when pressure shifts across assets)'
                  : '⟲ UMPAN BALIK & KOREKSI DIAGNOSIS (bila tekanan bergeser ke SBN / biaya stabilisasi naik)'}
              </text>

              {FEEDBACK_STAGES.map((st, idx) => {
                const x = 95 + idx * 157.5;
                const on = st.id === stageId;
                const isHuman = st.id === 'human';
                const col = isHuman ? '#FFB800' : on ? '#00F5A0' : '#E8ECF2';
                const t = isEn ? st.titleEn : st.title;
                const sub = isEn ? st.subEn : st.sub;
                return (
                  <g
                    key={st.id}
                    transform={`translate(${x} 95)`}
                    className="cursor-pointer"
                    onClick={() => setStageId(st.id)}
                    tabIndex={0}
                    role="button"
                    aria-pressed={on}
                    aria-label={t}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setStageId(st.id)}
                  >
                    <rect x="-58" y="-34" width="116" height="68" fill={isHuman ? '#19140A' : '#07090D'} stroke={col} strokeWidth={on ? 2.2 : 1.1} />
                    <text y="-12" textAnchor="middle" fill={col} fontFamily="JetBrains Mono" fontSize="9.5" fontWeight="700">
                      [{st.n}] {t.toUpperCase()}
                    </text>
                    <text y="10" textAnchor="middle" fill="#8A96A8" fontFamily="Plus Jakarta Sans" fontSize="9.5">
                      {sub.slice(0, 22)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="min-w-0 p-5 lg:col-span-4">
            <div className="label !text-amber">{isEn ? 'Selected stage' : 'Simpul terpilih'} · [{activeStage.n}]</div>
            <h3 className="mt-1 font-display text-2xl font-bold tracking-tighter2 text-ink">{isEn ? activeStage.titleEn : activeStage.title}</h3>
            <div className="mt-1 font-mono text-[11px] text-emerald">{isEn ? activeStage.subEn : activeStage.sub}</div>
            <p className="mt-3 text-[13.5px] leading-relaxed text-mute">{isEn ? activeStage.detailEn : activeStage.detail}</p>
          </div>
        </div>
      </Panel>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:col-span-7">
          {GOVERNANCE.map((g) => (
            <Panel key={g.actor} className="p-4">
              <div className="label !text-cobalt">{isEn ? g.tagEn : g.tag}</div>
              <h3 className="mt-1 font-display text-xl font-bold text-ink">{isEn ? g.actorEn : g.actor}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-mute">{isEn ? g.benefitEn : g.benefit}</p>
              <p className="mt-2 border-t hairline pt-2 font-mono text-[10.5px] text-dim">
                {isEn ? 'Boundary: ' : 'Batas: '}{isEn ? g.limitEn : g.limit}
              </p>
            </Panel>
          ))}
        </div>

        <Panel className="p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="label !text-emerald">{isEn ? 'Dual-horizon roadmap (0–6m & 6–24m)' : 'Peta jalan dua horizon (0–6 bln & 6–24 bln)'}</span>
            <span className="border border-amber/40 px-1.5 py-0.5 font-mono text-[9.5px] text-amber">
              {isEn ? 'PROPOSED · NOT INSTITUTIONALLY ADOPTED' : 'RANCANGAN · BELUM DIADOPSI INSTITUSI'}
            </span>
          </div>
          <ol className="mt-4 space-y-3.5">
            {ROADMAP.map(([pId, pEn, tId, tEn, dId, dEn]) => (
              <li key={pId} className="border-l-2 border-hair2 pl-3">
                <div className="font-mono text-[10.5px] text-emerald">{isEn ? pEn : pId}</div>
                <div className="font-display text-[15px] font-bold text-ink">{isEn ? tEn : tId}</div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-mute">{isEn ? dEn : dId}</p>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </section>
  );
}
