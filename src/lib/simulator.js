/**
 * SIRKUIT RUPIAH — mesin simulasi deterministik.
 *
 * MODE ESAI (default): rumus persis seperti naskah esai.
 *   E = A × (w/100) × (r/100)        potensi pengurangan eksposur (miliar USD)
 *   F = E × (q/100)                  potensi konversi valas bruto (miliar USD)
 *   E − F                            bagian yang diasumsikan tidak dikonversi
 *   Rp triliun = F × kurs / 1000     konversi satuan, BUKAN kerugian ekonomi
 *
 * MODE EKSPLORASI (opsional, dilabeli ilustratif):
 *   q_eff = clamp(q − κi·(Δi/100) + κL·((100 − L)/100), 0, 100)
 *   Δi  = perubahan suku bunga kebijakan (bps) relatif baseline
 *   L   = indeks likuiditas global abstrak (100 = netral)
 *   κi, κL = elastisitas ILUSTRATIF yang dapat diubah pengguna.
 *   E sengaja TIDAK dipengaruhi Δi: kenaikan suku bunga tidak menghapus
 *   kewajiban penyesuaian portofolio yang mengikuti indeks (tesis esai).
 */

export const MODEL_VERSION = '1.1';

export const DEFAULT_SCENARIO = Object.freeze({
  assetsUsdBn: 1400,
  weightPct: 0.4,
  reductionPct: 100,
  conversionPct: 70,
  fxIdrPerUsd: 18245,
  // lapisan eksplorasi
  mode: 'esai',
  rateShockBps: 0,
  liquidityIndex: 100,
  kappaRate: 5,
  kappaLiq: 10,
});

export const RANGES = Object.freeze({
  assetsUsdBn: [0, 10000],
  weightPct: [0, 10],
  reductionPct: [0, 100],
  conversionPct: [0, 100],
  fxIdrPerUsd: [1, 100000],
  rateShockBps: [-200, 300],
  liquidityIndex: [0, 200],
  kappaRate: [0, 30],
  kappaLiq: [0, 40],
});

export const LABELS = Object.freeze({
  assetsUsdBn: 'A · aset dana acuan',
  weightPct: 'w · bobot Indonesia',
  reductionPct: 'r · pengurangan bobot',
  conversionPct: 'q · proporsi konversi',
  fxIdrPerUsd: 'kurs ekuivalensi',
  rateShockBps: 'Δi · guncangan suku bunga',
  liquidityIndex: 'L · indeks likuiditas global',
  kappaRate: 'κi · elastisitas suku bunga',
  kappaLiq: 'κL · elastisitas likuiditas',
});

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function validate(input) {
  const errors = {};
  for (const key of Object.keys(RANGES)) {
    const x = input[key];
    const [min, max] = RANGES[key];
    if (typeof x !== 'number' || !Number.isFinite(x)) {
      errors[key] = `${LABELS[key]} harus berupa angka yang valid.`;
    } else if (x < min || x > max) {
      errors[key] = `${LABELS[key]} harus di antara ${min} dan ${max}.`;
    }
  }
  return errors;
}

export function effectiveConversion(input) {
  if (input.mode !== 'eksplorasi') return input.conversionPct;
  const q =
    input.conversionPct -
    input.kappaRate * (input.rateShockBps / 100) +
    input.kappaLiq * ((100 - input.liquidityIndex) / 100);
  return clamp(q, 0, 100);
}

export function simulate(input) {
  const errors = validate(input);
  const keys = Object.keys(errors);
  if (keys.length) throw new RangeError(errors[keys[0]]);

  const exposureUsdBn = (input.assetsUsdBn * input.weightPct) / 100 * (input.reductionPct / 100);
  const qEff = effectiveConversion(input);
  const conversionUsdBn = exposureUsdBn * (qEff / 100);
  return {
    exposureUsdBn,
    conversionUsdBn,
    notConvertedUsdBn: exposureUsdBn - conversionUsdBn,
    equivalentIdrTn: (conversionUsdBn * input.fxIdrPerUsd) / 1000,
    qEffPct: qEff,
    mode: input.mode === 'eksplorasi' ? 'eksplorasi' : 'esai',
    modelVersion: MODEL_VERSION,
    status: 'hypothetical',
  };
}

/** Kurva sensitivitas F terhadap r untuk q = 40/70/100% dan q pengguna. */
export function sensitivity(input, steps = 20) {
  return Array.from({ length: steps + 1 }, (_, i) => (i * 100) / steps).map((reductionPct) => {
    const base = { ...input, reductionPct, mode: 'esai' };
    return {
      reductionPct,
      q40: simulate({ ...base, conversionPct: 40 }).conversionUsdBn,
      q70: simulate({ ...base, conversionPct: 70 }).conversionUsdBn,
      q100: simulate({ ...base, conversionPct: 100 }).conversionUsdBn,
      custom: simulate({ ...input, reductionPct }).conversionUsdBn,
    };
  });
}

export const PRESETS = Object.freeze([
  { id: 'terbatas', label: 'Terbatas', reductionPct: 25 },
  { id: 'menengah', label: 'Menengah', reductionPct: 50 },
  { id: 'penuh', label: 'Penuh · standalone', reductionPct: 100 },
]);

/** Fungsi kerugian konseptual J = w1·V + w2·I + w3·G + w4·C (edukatif). */
export function lossJ({ V, I, G, C }, weights) {
  const vals = [V, I, G, C];
  const ws = [weights.w1, weights.w2, weights.w3, weights.w4];
  if ([...vals, ...ws].some((x) => !Number.isFinite(x) || x < 0)) throw new RangeError('Nilai harus nonnegatif.');
  if (vals.some((x) => x > 1)) throw new RangeError('V, I, G, C berskala 0–1.');
  const sum = ws.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-6) throw new RangeError('Bobot harus berjumlah 1.');
  return vals.reduce((acc, v, i) => acc + v * ws[i], 0);
}
