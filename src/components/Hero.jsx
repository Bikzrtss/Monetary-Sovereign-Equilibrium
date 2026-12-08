import { motion } from 'framer-motion';
import { useScenario } from '../lib/store.jsx';
import { PRESETS } from '../lib/simulator.js';
import { num } from '../lib/format.js';
import { Panel, PanelHead, TeleSlider, MagneticButton, Scramble, StatusBadge, TONE } from './ui.jsx';
import FlowCanvas from './FlowCanvas.jsx';
import { SPRING } from '../lib/hooks.js';
import { useLang } from '../lib/i18n.jsx';

const fade = (d = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 1.1, delay: d, ease: SPRING },
});

function Readout({ label, value, unit, tone, sub }) {
  return (
    <div className="min-w-0 border-l hairline pl-3">
      <div className="label truncate">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <Scramble text={value} className="text-[clamp(1.25rem,2.1vw,1.9rem)] font-bold leading-none" />
        <span className="font-mono text-[10px] text-mute">{unit}</span>
      </div>
      <div className="mt-1 h-[2px] w-8" style={{ background: TONE[tone] }} />
      {sub ? <div className="mt-1 truncate font-mono text-[9.5px] text-dim">{sub}</div> : null}
    </div>
  );
}

export default function Hero() {
  const { lang, isEn } = useLang();
  const { params, out, set, patch, setMode, reset, log } = useScenario();
  const explore = params.mode === 'eksplorasi';

  const presetLabel = {
    terbatas: isEn ? 'Limited' : 'Terbatas',
    menengah: isEn ? 'Moderate' : 'Menengah',
    penuh: isEn ? 'Full · standalone' : 'Penuh · standalone',
  };

  let insight;
  if (explore && params.rateShockBps > 0) {
    insight = isEn ? (
      <>
        <b className="text-emerald">Δi +{params.rateShockBps} bps</b> lowers q_eff to {num(out.qEffPct, 1, lang)}%, yet{' '}
        <b className="text-amber">E stays ${num(out.exposureUsdBn, 2, lang)}B</b>. Policy rates shape where proceeds stay—they cannot cancel
        mandated passive index exits.
      </>
    ) : (
      <>
        <b className="text-emerald">Δi +{params.rateShockBps} bps</b> menurunkan q_eff menjadi {num(out.qEffPct, 1, lang)}%, tetapi{' '}
        <b className="text-amber">E tetap US${num(out.exposureUsdBn, 2, lang)} M</b>. Suku bunga dapat memengaruhi ke mana dana hasil penjualan
        ditempatkan — tidak membatalkan kewajiban rebalancing dana acuan.
      </>
    );
  } else if (explore && params.liquidityIndex < 70) {
    insight = isEn ? (
      <>
        Tight global liquidity (L={params.liquidityIndex}) lifts q_eff to {num(out.qEffPct, 1, lang)}% in this illustrative mode. Offsetting
        inflows thin out—entering the <b className="text-cobalt">global shock</b> regime.
      </>
    ) : (
      <>
        Likuiditas global ketat (L={params.liquidityIndex}) menaikkan q_eff ke {num(out.qEffPct, 1, lang)}% dalam asumsi ilustratif ini. Arus
        balik menipis — ini wilayah diagnosis <b className="text-cobalt">guncangan global</b>, bukan indeks.
      </>
    );
  } else if (params.reductionPct === 100) {
    insight = isEn ? (
      <>
        <b className="text-amber">r = 100%</b> models a full <i>standalone</i> exit for the defined passive pool. Equity liquidation ≠ FX flight:
        only share q translates into gross FX demand.
      </>
    ) : (
      <>
        <b className="text-amber">r = 100%</b> setara usulan <i>standalone</i>: Indonesia keluar penuh dari indeks EM bagi kelompok dana yang
        didefinisikan. Penjualan saham ≠ arus keluar: hanya bagian q yang menjadi permintaan valas bruto.
      </>
    );
  } else {
    insight = isEn ? (
      <>
        Equity sales, domestic asset rotation, and net FX demand are <b className="text-ink">three distinct quantities</b>. Adjust q to inspect
        how sensitive FX exposure is to conversion behavior.
      </>
    ) : (
      <>
        Penjualan saham, perpindahan aset, dan permintaan valas adalah <b className="text-ink">tiga besaran berbeda</b>. Ubah q untuk melihat
        betapa sensitifnya eksposur valas terhadap perilaku konversi.
      </>
    );
  }

  return (
    <section id="simulator" aria-labelledby="hero-title" className="relative mx-auto max-w-frame px-4 pb-10 pt-24 md:px-8 md:pt-28">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* KIRI: editorial + kontrol */}
        <div className="min-w-0 lg:col-span-5">
          <motion.div {...fade(0.05)} className="mb-5 flex flex-wrap items-center gap-3">
            <span className="label !text-emerald">{isEn ? 'Monetary Simulation Lab' : 'Laboratorium simulasi moneter'}</span>
            <span className="h-px w-8 bg-hair2" />
            <span className="label !text-[#C8AD75]">Monetary Sovereign Equilibrium</span>
          </motion.div>

          <motion.h1 {...fade(0.12)} id="hero-title" className="display text-[clamp(2.25rem,4.4vw,4.25rem)] font-extrabold text-ink">
            {isEn ? (
              <>
                Diagnose
                <br />
                <span className="relative inline-block">
                  before
                  <svg className="absolute -bottom-2 left-0 h-3 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0 8 Q 25 0 50 7 T 100 7 T 150 6 T 200 5" stroke="#00F5A0" strokeWidth="2" fill="none" className="dash-slow" />
                  </svg>
                </span>
                <br />
                <span className="text-vermilion">intervening.</span>
              </>
            ) : (
              <>
                Diagnosis
                <br />
                <span className="relative inline-block">
                  sebelum
                  <svg className="absolute -bottom-2 left-0 h-3 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M0 8 Q 25 0 50 7 T 100 7 T 150 6 T 200 5" stroke="#00F5A0" strokeWidth="2" fill="none" className="dash-slow" />
                  </svg>
                </span>
                <br />
                <span className="text-vermilion">intervensi.</span>
              </>
            )}
          </motion.h1>

          <motion.p {...fade(0.22)} className="mt-6 max-w-[34rem] text-[15.5px] leading-relaxed text-mute">
            {isEn ? (
              <>
                Not every rupiah shock shares the same root cause. <b className="text-ink">SIRKUIT RUPIAH</b> separates MSCI index
                reclassification mechanics from global liquidity and domestic fundamental shocks—quantifying FX exposure transparently.
              </>
            ) : (
              <>
                Tidak semua tekanan terhadap rupiah berasal dari sebab yang sama. <b className="text-ink">SIRKUIT RUPIAH</b> memisahkan guncangan
                reklasifikasi indeks MSCI dari tekanan global dan fundamental — lalu mengukur eksposurnya secara transparan.
              </>
            )}
          </motion.p>

          <motion.div {...fade(0.3)} className="mt-7">
            <Panel>
              <PanelHead
                code="CTL-01"
                title={isEn ? 'Macro stress-test parameters' : 'Stress-test parameter'}
                right={
                  <div role="tablist" aria-label={isEn ? 'Model mode' : 'Mode model'} className="flex border hairline">
                    {[
                      ['esai', isEn ? 'Essay' : 'Esai'],
                      ['eksplorasi', isEn ? 'Explore' : 'Eksplorasi'],
                    ].map(([id, l]) => (
                      <button
                        key={id}
                        role="tab"
                        aria-selected={params.mode === id}
                        onClick={() => setMode(id)}
                        className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                          params.mode === id ? 'bg-ink text-void' : 'text-mute hover:text-ink'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                }
              />
              <div className="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
                <TeleSlider
                  label={isEn ? 'r_idx · exposure cut' : 'r_idx · pengurangan eksposur'}
                  sub={isEn ? '0% = unchanged · 100% = standalone' : '0% = tetap · 100% = standalone'}
                  value={params.reductionPct}
                  min={0}
                  max={100}
                  unit="%"
                  tone="amber"
                  onChange={(v) => set('reductionPct', v)}
                />
                <TeleSlider
                  label={isEn ? 'q · FX conversion ratio' : 'q · proporsi konversi'}
                  sub={isEn ? 'equity proceeds → USD' : 'dana hasil jual → USD'}
                  value={params.conversionPct}
                  min={0}
                  max={100}
                  unit="%"
                  tone="vermilion"
                  onChange={(v) => set('conversionPct', v)}
                />
                <TeleSlider
                  label={isEn ? 'p_tr · cross-border transfer' : 'p_tr · proporsi transfer'}
                  sub={isEn ? 'share of F transferred out' : 'bagian F ditransfer lintas batas'}
                  value={params.transferPct}
                  min={0}
                  max={100}
                  unit="%"
                  tone="amber"
                  onChange={(v) => set('transferPct', v)}
                />
                <TeleSlider
                  label={isEn ? 'h · conversion horizon' : 'h · horizon konversi'}
                  sub={isEn ? 'sessions (IPL = F / h·V_spot)' : 'sesi bursa (IPL = F / h·V_spot)'}
                  value={params.horizonSessions}
                  min={1}
                  max={20}
                  step={1}
                  unit={isEn ? 'd' : ' sesi'}
                  tone="cobalt"
                  onChange={(v) => set('horizonSessions', v)}
                />
                <TeleSlider
                  label={isEn ? 'w · MSCI EM weight' : 'w · bobot MSCI EM'}
                  sub={isEn ? 'Indonesia effective weight' : 'bobot efektif Indonesia'}
                  value={params.weightPct}
                  min={0}
                  max={10}
                  step={0.05}
                  unit="%"
                  tone="cobalt"
                  format={(v) => num(v, 2, lang)}
                  onChange={(v) => set('weightPct', v)}
                />
                <TeleSlider
                  label={isEn ? 'A · tracked AUM pool' : 'A · aset dana acuan'}
                  sub={isEn ? 'hypothetical, USD billions' : 'hipotetis, miliar USD'}
                  value={params.assetsUsdBn}
                  min={0}
                  max={10000}
                  step={50}
                  unit={isEn ? 'B$' : 'M$'}
                  tone="ink"
                  format={(v) => num(v, 0, lang)}
                  onChange={(v) => set('assetsUsdBn', v)}
                />
                <TeleSlider
                  label={isEn ? 'Δi · policy rate shock' : 'Δi · suku bunga kebijakan'}
                  sub={explore ? (isEn ? 'relative to 6.00% BI-Rate' : 'relatif BI-Rate 6,00%') : (isEn ? 'enabled in Explore mode' : 'aktif di mode eksplorasi')}
                  value={params.rateShockBps}
                  min={-200}
                  max={300}
                  step={25}
                  unit="bps"
                  tone="emerald"
                  disabled={!explore}
                  onChange={(v) => set('rateShockBps', v)}
                />
                <TeleSlider
                  label={isEn ? 'L · global liquidity' : 'L · likuiditas global'}
                  sub={explore ? (isEn ? '100 = neutral (abstract idx)' : '100 = netral (indeks abstrak)') : (isEn ? 'enabled in Explore mode' : 'aktif di mode eksplorasi')}
                  value={params.liquidityIndex}
                  min={0}
                  max={200}
                  step={5}
                  unit="idx"
                  tone="cobalt"
                  disabled={!explore}
                  onChange={(v) => set('liquidityIndex', v)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t hairline px-4 py-3">
                <span className="label mr-1">{isEn ? 'Presets r' : 'Preset r'}</span>
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => patch({ reductionPct: p.reductionPct }, `PRESET := ${p.label.toUpperCase()} (r=${p.reductionPct}%)`)}
                    className={`border px-2 py-1 font-mono text-[10.5px] transition-colors duration-300 ease-spring ${
                      params.reductionPct === p.reductionPct ? 'border-amber text-amber' : 'border-hair2 text-mute hover:border-ink hover:text-ink'
                    }`}
                  >
                    {presetLabel[p.id]} · {p.reductionPct}%
                  </button>
                ))}
                <button onClick={reset} className="ml-auto font-mono text-[10.5px] uppercase tracking-[0.12em] text-dim underline-offset-4 hover:text-ink hover:underline">
                  Reset
                </button>
              </div>
            </Panel>
          </motion.div>

          <motion.div {...fade(0.4)} className="mt-6 flex flex-wrap gap-3">
            <MagneticButton onClick={() => { document.getElementById('telemetri')?.scrollIntoView(); log('NAV → §05 Telemetri HUD'); }}>
              {isEn ? 'Open Telemetry HUD' : 'Buka telemetri'} <span aria-hidden="true">→</span>
            </MagneticButton>
            <MagneticButton variant="ghost" tone="ink" onClick={() => window.dispatchEvent(new CustomEvent('sirkuit:palette'))}>
              Command palette <span className="text-dim">Ctrl K</span>
            </MagneticButton>
          </motion.div>
        </div>

        {/* KANAN: kanvas aliran */}
        <motion.div {...fade(0.2)} className="min-w-0 lg:col-span-7">
          <Panel className="flex h-full min-h-[560px] flex-col overflow-hidden">
            <PanelHead
              code="FLW-00"
              title={isEn ? 'Capital exposure flow · Indonesia → FX conversion / retention' : 'Aliran eksposur · Indonesia → konversi / retensi'}
              tone="amber"
              right={<StatusBadge status="SIM" />}
            />
            <div className="relative min-h-[340px] flex-1 scanline">
              <FlowCanvas
                exposure={out.exposureUsdBn}
                qEff={out.qEffPct}
                mode={params.mode}
                liquidity={params.liquidityIndex}
                rateShock={params.rateShockBps}
                lang={lang}
              />
            </div>
            <div className="grid grid-cols-2 gap-4 border-t hairline p-4 sm:grid-cols-3 md:grid-cols-6">
              <Readout label={isEn ? 'E · exposure' : 'E · eksposur'} value={num(out.exposureUsdBn, 2, lang)} unit={isEn ? 'USD B' : 'M USD'} tone="amber" sub="A·w·r_idx" />
              <Readout label={isEn ? 'F · gross FX' : 'F · konversi'} value={num(out.conversionUsdBn, 2, lang)} unit={isEn ? 'USD B' : 'M USD'} tone="vermilion" sub={`E·q (${num(out.qEffPct, 0, lang)}%)`} />
              <Readout label={isEn ? 'U · unconverted' : 'U · blm konversi'} value={num(out.unconvertedUsdBn, 2, lang)} unit={isEn ? 'USD B' : 'M USD'} tone="emerald" sub="E − F (IDR)" />
              <Readout label={isEn ? 'T · transfer' : 'T · transfer'} value={num(out.transferUsdBn, 2, lang)} unit={isEn ? 'USD B' : 'M USD'} tone="vermilion" sub={`F·p_tr (${num(out.pTrPct, 0, lang)}%)`} />
              <Readout label={isEn ? 'D · FX held' : 'D · blm transfer'} value={num(out.fxNotTransferredUsdBn, 2, lang)} unit={isEn ? 'USD B' : 'M USD'} tone="amber" sub="F − T (valas)" />
              <Readout label={isEn ? 'IPL · liquidity' : 'IPL · likuiditas'} value={num(out.iplPct, 2, lang)} unit="%" tone={out.iplExceeds100 ? 'vermilion' : 'cobalt'} sub={`h=${params.horizonSessions}s · V=$6,669M`} />
            </div>
            <div className="border-t hairline bg-void/40 px-4 py-3 text-[13px] leading-relaxed text-mute" aria-live="polite">
              <span className="mr-2 font-mono text-[10px] text-emerald">INSIGHT ›</span>
              {insight}
            </div>
          </Panel>
        </motion.div>
      </div>
      <p className="mt-4 font-mono text-[10.5px] leading-relaxed text-dim">
        {isEn
          ? '⚠ Illustrative academic simulation. Values are neither official MSCI/BI estimates nor net capital outflows, intervention targets, or FX forecasts.'
          : '⚠ Simulasi ilustratif. Nilai bukan estimasi resmi MSCI atau BI, bukan arus keluar bersih, bukan nilai intervensi, dan bukan prediksi kurs.'}
      </p>
    </section>
  );
}
