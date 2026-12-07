import { REFERENCES } from '../data/policy.js';
import { REPRODUCIBILITY_V5 } from '../data/snapshot.js';
import { MODEL_VERSION } from '../lib/simulator.js';
import { SectionHeader, Panel, PanelHead, StatusBadge, Kbd } from './ui.jsx';
import BrandLogo from './BrandLogo.jsx';
import TeamCards3D from './TeamCards3D.jsx';
import { useLang } from '../lib/i18n.jsx';

const VARIABLES = [
  ['A', 'Miliar USD', 'USD B', '1.400', '1,400', 'Dana pelacak indeks acuan yang dimodelkan (hipotetis; diuji sensitivitasnya ±25%).', 'Hypothetical benchmark-tracking fund pool (subject to ±25% sensitivity checks).'],
  ['w', '%', '%', '0,4%', '0.4%', 'Bobot efektif Indonesia pada indeks acuan (ilustratif; rentang uji 0,3%–0,5%).', 'Effective Indonesia index weight (illustrative; tested across 0.3%–0.5%).'],
  ['r_idx', '%', '%', '0–100%', '0–100%', 'Fraksi pengurangan eksposur indeks efektif pada keranjang dana acuan (dibedakan dari imbal hasil r_{i,t}; bukan koreksi IHSG).', 'Effective index exposure reduction fraction for modeled funds (distinct from log-return r_{i,t}; not JCI price drop).'],
  ['q', '%', '%', '70%', '70%', 'Proporsi dana hasil pelepasan saham yang diasumsikan dikonversi ke USD dalam horizon 20 hari perdagangan (belum diestimasi kausal).', 'Assumed share of proceeds converted to USD over a 20-trading-day horizon (not causally estimated).'],
  ['E', 'Miliar USD', 'USD B', 'A·w·r_idx', 'A·w·r_idx', 'Pengurangan eksposur saham hipotetis — pembanding sepadan bagi estimasi pasif UBS (~US$4,0 miliar) & Goldman Sachs (US$5,6 miliar).', 'Hypothetical equity exposure reduction—comparable metric for passive UBS (~$4.0B) & Goldman Sachs ($5.6B) estimates.'],
  ['F', 'Miliar USD', 'USD B', 'E·q', 'E·q', 'Potensi konversi valas bruto (∂F/∂q = Awr = US$5,60 miliar/unit atau +US$56 juta per 1 pp q; elastisitas ε_(F,q) = 1; horizon ilustratif 20 hari).', 'Gross FX conversion potential (∂F/∂q = Awr = $5.60B/unit or +$56M per 1 pp q; point elasticity ε_(F,q) = 1; illustrative 20-day horizon).'],
  ['R', 'Miliar USD', 'USD B', 'E−F', 'E−F', 'Dana belum dikonversi dalam horizon 20 hari: kas rupiah kustodian, transfer domestik, atau rotasi aset sesuai mandat.', 'Unconverted balance over 20 days: custodian IDR cash, local transfer, or asset rotation per mandate.'],
  ['kurs', 'Rp/USD', 'IDR/USD', '18.245', '18,245', 'Kurs laporan TKM BI 17 Nov 2026 — semata penyetaraan satuan ke Rp triliun, bukan prakiraan kurs.', 'BI Nov MPR 17 Nov 2026 reported rate—strictly IDR unit conversion, not an FX forecast.'],
];

const DATA_STATUS = [
  ['TERRUJUK (Resmi)', 'REFERENCED (Official)', 'BI-Rate 6,00%, kurs Rp18.245 (17 Nov), arus saham −US$0,9 miliar vs Q4 +US$4,8 miliar (16 Nov), regulasi aktif PBI 4/2024, PBI 6/2024, PADG 11/2024, 15/2026, 21/2025, 28/2026, 20 & 38/2026 (VASTRA), jadwal CCR ≤ Mar 2027, cadangan US$147,9 miliar (5,2 bln impor), MSCI & OJK 21 Okt (SP 196).', 'BI-Rate 6.00%, FX IDR 18,245 (17 Nov), equity −$0.9B vs Q4 net +$4.8B (16 Nov), active PBI 4/2024, PBI 6/2024, PADG 11/2024, 15/2026, 21/2025, 28/2026, 20 & 38/2026 (VASTRA), CCR ≤ Mar 2027, reserves $147.9B (5.2 mo imports), MSCI & OJK 21 Oct (SP 196).', 'REF'],
  ['STUDI PERISTIWA V6', 'V6 EMPIRICAL EVENT STUDY', 'Pengolahan ulang tunggal portabel (replication/run_pipeline.py) pada 693 hari bursa (4 Jan 2024–4 Des 2026, SHA-256 7c649fb4d8057744), IK 95% MacKinlay, Holm–Bonferroni presisi penuh (IHSG 0,012 / 0,008 rolling & 0,097 / 0,065 disjoint), serta placebo B=480 & B=61.', 'Single portable pipeline (replication/run_pipeline.py) across 693 trading days (4 Jan 2024–4 Dec 2026, SHA-256 7c649fb4d8057744), MacKinlay 95% CI, full-precision Holm–Bonferroni (JCI 0.012 / 0.008 rolling & 0.097 / 0.065 disjoint), & placebo B=480 / B=61.', 'REF'],
  ['SIMULASI / ILUSTRATIF', 'ILLUSTRATIVE SIMULATION', 'Identitas skenario E/F/R (horizon 20 hari), pembanding UBS/Goldman Sachs, sinyal sintetis osiloskop, permukaan bilinear 3D, ruang fase, serta bobot fungsi kerugian J.', 'Hypothetical E/F/R scenario identities (20-day horizon), UBS/GS benchmarks, synthetic oscilloscope waveforms, 3D bilinear surface, phase space, and illustrative Loss J weights.', 'ILUS'],
  ['BELUM TERSEDIA PUBLIK', 'UNAVAILABLE PUBLICLY', 'Konversi valas mikro per investor kustodian, posisi lindung nilai korporasi real-time, bid–ask spread antarbank, serta elastisitas kausal q terhadap instrumen BI.', 'Custodian-level FX conversions, real-time corporate hedge books, interbank bid–ask depth, and causal elasticity of q to BI instruments.', 'SIM'],
];

export default function Methodology({ anonymousMode, onToggleAnonymous }) {
  const { isEn } = useLang();

  return (
    <>
      <section id="metodologi" aria-labelledby="met-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
        <SectionHeader
          id="met-t"
          index="08"
          kicker={
            isEn
              ? `Methodology · Spec v${MODEL_VERSION} · V6 Precision Audit 8 Dec 2026 (Market Cutoff 4 Dec)`
              : `Metodologi · spesifikasi v${MODEL_VERSION} · Audit Presisi V6 per 8 Desember 2026 (Batas Data Pasar 4 Des)`
          }
          title={
            isEn ? (
              <>
                Method <span className="text-cobalt">transparency</span> &amp; bibliography.
              </>
            ) : (
              <>
                Transparansi <span className="text-cobalt">metode</span> &amp; pustaka.
              </>
            )
          }
          lede={
            isEn
              ? 'Academic rigor rests not on inflated claims, but on transparent assumptions, auditable equations, and strict separation between verified facts, simulations, and unavailable micro-data.'
              : 'Kekuatan karya ilmiah bukan pada klaim berlebihan, melainkan pada batas asumsi yang jujur, rumus yang dapat diaudit, dan pemisahan tegas antara data resmi, ilustrasi, serta data yang belum tersedia.'
          }
        />

        <div className="grid gap-4 lg:grid-cols-12">
          <Panel className="lg:col-span-7">
            <PanelHead code="MET-A" title={isEn ? 'Variable definitions & deterministic equations' : 'Definisi variabel & persamaan deterministik'} tone="cobalt" />
            <div className="overflow-x-auto p-4 scrollbar-thin">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b hairline text-dim">
                    <th className="py-2 pr-3">{isEn ? 'Symbol' : 'Simbol'}</th>
                    <th className="py-2 pr-3">{isEn ? 'Unit' : 'Satuan'}</th>
                    <th className="py-2 pr-3">{isEn ? 'Baseline' : 'Nilai awal'}</th>
                    <th className="py-2">{isEn ? 'Definition & scope' : 'Definisi & batasan'}</th>
                  </tr>
                </thead>
                <tbody>
                  {VARIABLES.map(([sym, uId, uEn, dId, dEn, descId, descEn]) => (
                    <tr key={sym} className="border-b border-hair/60 align-top">
                      <td className="py-2 pr-3 font-bold text-emerald">{sym}</td>
                      <td className="py-2 pr-3 text-mute">{isEn ? uEn : uId}</td>
                      <td className="py-2 pr-3 text-amber tnum">{isEn ? dEn : dId}</td>
                      <td className="py-2 font-sans text-[12.5px] text-ink">{isEn ? descEn : descId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t hairline bg-void/50 px-4 py-3 font-mono text-[11px] text-mute">
              {isEn ? (
                <>Integrity statement: <b className="text-ink">Browser exposure simulations are deterministic-illustrative</b>; econometric event-study results are documented in the companion manuscript appendix.</>
              ) : (
                <>Pernyataan integritas: <b className="text-ink">Simulasi eksposur di peramban bersifat deterministik-ilustratif</b>; hasil pengujian studi peristiwa empiris terdokumentasi lengkap pada lampiran naskah.</>
              )}
            </div>
          </Panel>

          <Panel className="lg:col-span-5">
            <PanelHead code="MET-B" title={isEn ? 'Data provenance taxonomy' : 'Taksonomi keabsahan data'} tone="amber" />
            <div className="divide-y divide-hair p-4">
              {DATA_STATUS.map(([tId, tEn, bId, bEn, st]) => (
                <div key={tId} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">{isEn ? tEn : tId}</span>
                    <StatusBadge status={st} />
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-mute">{isEn ? bEn : bId}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <Panel className="mt-6">
          <PanelHead
            code="REP-08"
            title={isEn ? 'Research Reproducibility & Verification Hub (V6 · Portable)' : 'Pusat Reproduksibilitas & Verifikasi Penelitian (V6 · Portabel)'}
            tone="emerald"
            right={<StatusBadge status="REF" />}
          />
          <div className="grid gap-4 p-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-6">
              <div>
                <div className="label">{isEn ? 'Event calendar (GMT → WIB)' : 'Kalender peristiwa (GMT → WIB)'}</div>
                <div className="mt-1.5 space-y-1 font-mono text-[11px] text-ink">
                  {REPRODUCIBILITY_V5.eventCalendar.map((ev) => (
                    <div key={ev.id} className="border hairline bg-void/50 px-2.5 py-1.5">
                      <span className="text-emerald">{ev.id}</span> · <b>{ev.name}</b> — {ev.gmt} ({ev.wib}) → t₀ = <span className="text-amber">{ev.t0}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="label">{isEn ? 'OLS S1 regression coefficients (N = 120, df = 117)' : 'Koefisien regresi OLS S1 (N = 120, df = 117)'}</div>
                <div className="mt-1.5 overflow-x-auto scrollbar-thin">
                  <table className="w-full text-left font-mono text-[10.5px] tnum">
                    <thead>
                      <tr className="border-b hairline text-dim">
                        <th className="py-1 pr-2">Seri</th>
                        <th className="py-1 pr-2 text-right">σ / R²</th>
                        <th className="py-1 pr-2 text-right">α (p)</th>
                        <th className="py-1 pr-2 text-right">β_DXY (p)</th>
                        <th className="py-1 text-right">β_VIX (p)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {REPRODUCIBILITY_V5.olsCoefsS1.map((c) => (
                        <tr key={c.label} className="border-b border-hair/50 text-mute">
                          <td className="py-1 pr-2 text-ink">{c.label}</td>
                          <td className="py-1 pr-2 text-right">{c.sigmaR2}</td>
                          <td className="py-1 pr-2 text-right">{c.alpha}</td>
                          <td className="py-1 pr-2 text-right">{c.bDxy}</td>
                          <td className="py-1 text-right">{c.bVix}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <div className="label">{isEn ? 'Holm–Bonferroni primary family (m = 4, [0,+1])' : 'Koreksi Holm–Bonferroni empat hipotesis utama ([0,+1])'}</div>
                <div className="mt-1.5 overflow-x-auto scrollbar-thin">
                  <table className="w-full text-left font-mono text-[10.5px] tnum">
                    <thead>
                      <tr className="border-b hairline text-dim">
                        <th className="py-1 pr-2">Hipotesis</th>
                        <th className="py-1 pr-2 text-right">p_param → Holm</th>
                        <th className="py-1 pr-2 text-right">p_oos → Holm</th>
                        <th className="py-1 text-right">p_disj → Holm</th>
                      </tr>
                    </thead>
                    <tbody>
                      {REPRODUCIBILITY_V5.holmPrimary.map((h) => (
                        <tr key={h.hyp} className="border-b border-hair/50 text-mute">
                          <td className="py-1 pr-2 text-ink">{h.hyp}</td>
                          <td className="py-1 pr-2 text-right">{h.pPar}</td>
                          <td className="py-1 pr-2 text-right">{h.pOos}</td>
                          <td className="py-1 text-right">{h.pDisj}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-6">
              <div>
                <div className="label">{isEn ? 'Worked Loss Function J calibration (3 weight profiles)' : 'Contoh terhitung kalibrasi fungsi kerugian J (3 profil bobot)'}</div>
                <div className="mt-1.5 overflow-x-auto scrollbar-thin">
                  <table className="w-full text-left font-mono text-[10.5px] tnum">
                    <thead>
                      <tr className="border-b hairline text-dim">
                        <th className="py-1 pr-2">{isEn ? 'Alternative' : 'Alternatif'}</th>
                        <th className="py-1 pr-2 text-right">A (45/25/15/15)</th>
                        <th className="py-1 pr-2 text-right">B (35/25/20/20)</th>
                        <th className="py-1 text-right">C (20/20/30/30)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {REPRODUCIBILITY_V5.lossJWorked.map((row) => (
                        <tr key={row.alt} className="border-b border-hair/50 text-mute">
                          <td className="py-1 pr-2 text-ink">{isEn ? row.altEn : row.alt}</td>
                          <td className="py-1 pr-2 text-right">{row.profA}</td>
                          <td className="py-1 pr-2 text-right">{row.profB}</td>
                          <td className="py-1 text-right">{row.profC}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <div className="label">{isEn ? 'Replication archive & dataset manifest' : 'Arsip skrip replikasi & manifes dataset'}</div>
                <ul className="mt-1.5 space-y-1 font-mono text-[10.5px] text-mute">
                  {REPRODUCIBILITY_V5.scripts.map((s) => (
                    <li key={s.name} className="border hairline bg-void/50 px-2.5 py-1">
                      <span className="text-cobalt">{s.name}</span> — {isEn ? s.roleEn : s.role}
                    </li>
                  ))}
                </ul>
                <a
                  href={REPRODUCIBILITY_V5.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block font-mono text-[11px] text-emerald underline underline-offset-2 hover:text-ink"
                >
                  {isEn ? 'Open Pure-Code Replication Folder (GitHub) ↗' : 'Buka Folder Replikasi Kode Murni (GitHub) ↗'}
                </a>
              </div>
              <div>
                <div className="label">{isEn ? 'Revision version history' : 'Riwayat versi penelitian'}</div>
                <div className="mt-1.5 grid gap-1 font-mono text-[10px] text-dim sm:grid-cols-2">
                  {REPRODUCIBILITY_V5.versions.map((v) => (
                    <div key={v.ver} className="border hairline bg-void/40 px-2 py-1">
                      <b className="text-amber">{v.ver}</b>: {isEn ? v.noteEn : v.note}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="mt-6">
          <PanelHead code="REF-08" title={isEn ? 'Primary References (31 Active APA 7th Entries)' : 'Daftar pustaka utama (31 Entri Aktif APA 7th)'} tone="emerald" />
          <ol className="grid gap-3 p-5 text-[13px] leading-relaxed text-mute md:grid-cols-2">
            {REFERENCES.map((r) => (
              <li key={r.key} className="border-l hairline pl-3">
                <span className="font-mono text-[10.5px] text-emerald">[{r.key}]</span>{' '}
                <span>{r.text}</span>{' '}
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] text-cobalt underline underline-offset-2 hover:text-ink">
                  {isEn ? 'Source ↗' : 'Buka sumber ↗'}
                </a>
              </li>
            ))}
          </ol>
        </Panel>
      </section>

      {/* §09 KARTU 3D STRUKTUR TIM & PERANCANG UTAMA WEB */}
      <TeamCards3D anonymousMode={anonymousMode} onToggleAnonymous={onToggleAnonymous} />

      <footer className="border-t hairline bg-carbon/80">
        <div className="mx-auto max-w-frame px-4 py-10 md:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-start gap-3.5">
              <BrandLogo size={44} framed className="mt-0.5 shrink-0" />
              <div>
                <div className="font-display text-xl font-extrabold tracking-tighter2 text-ink">
                  SIRKUIT<span className="text-[#93D9B8]">/</span>RUPIAH
                </div>
                <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#C8AD75]">
                  Monetary Sovereign Equilibrium
                </p>
                <p className="mt-1 font-display text-sm text-mute">
                  {isEn
                    ? '“Resilience begins with diagnosis, not mere intervention.”'
                    : '“Ketahanan dimulai dari pemahaman, bukan sekadar intervensi.”'}
                </p>
                <p className="mt-2 max-w-2xl font-mono text-[10.5px] leading-relaxed text-dim">
                  {isEn
                    ? 'SIRKUIT RUPIAH — Independent academic prototype. Not affiliated with Bank Indonesia, OJK, IDX, KSEI, IMF, or MSCI; not investment advice or an FX forecast.'
                    : 'SIRKUIT RUPIAH — Prototipe akademik independen. Bukan layanan atau informasi kebijakan resmi Bank Indonesia, OJK, BEI, KSEI, IMF, maupun MSCI; bukan sistem perdagangan, rekomendasi investasi, atau prakiraan kurs.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-start gap-2 md:items-end">
              {!anonymousMode ? (
                <div className="text-left font-mono text-[11px] text-mute md:text-right">
                  <div>
                    <b className="text-emerald">{isEn ? 'Project Lead & Principal Web Architect:' : 'Ketua Proyek & Perancang Utama Web:'}</b> Bimo Satrio
                  </div>
                  <div>
                    <b className="text-cobalt">{isEn ? 'Lead Monetary Policy Researcher:' : 'Peneliti Utama Kebijakan Moneter:'}</b> Putra Pangeran Jeremia
                  </div>
                </div>
              ) : null}
              <button
                onClick={onToggleAnonymous}
                className="border hairline bg-void px-3 py-1.5 font-mono text-[10.5px] text-mute hover:border-emerald hover:text-ink"
              >
                {isEn ? 'Blind-Review Mode:' : 'Mode Penjurian Anonim:'}{' '}
                <b className={anonymousMode ? 'text-emerald' : 'text-amber'}>
                  {anonymousMode ? (isEn ? 'ON' : 'AKTIF') : (isEn ? 'OFF' : 'NONAKTIF')}
                </b>
              </button>
              <div className="font-mono text-[10px] text-dim">
                {isEn ? 'Press' : 'Tekan'} <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> {isEn ? 'for Command Palette & Formula Inspector.' : 'untuk membuka Command Palette & inspektur rumus.'}
              </div>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
