/**
 * SIRKUIT RUPIAH — mesin simulasi deterministik, diagnosis operasional, & kalibrasi J (V8).
 *
 * MODE ESAI V8 (default — 100% selaras naskah V8):
 *   E = A × (w/100) × (r_idx/100)       potensi pengurangan eksposur saham (miliar USD)
 *   F = E × (q/100)                     potensi konversi valas bruto (miliar USD)
 *   U = E − F                           dana hasil penjualan belum dikonversi ke valas (miliar USD)
 *   T = F × (p_tr/100)                  transfer lintas batas bersyarat setelah konversi (miliar USD)
 *   D = F − T                           dana hasil konversi yang belum ditransfer (miliar USD)
 *   Identitas ketat: E = U + T + D      (0 ≤ T ≤ F ≤ E)
 *   IPL = F / (h × V_spot) × 100%       Indikator Paparan Likuiditas (rasio volume, BUKAN probabilitas krisis)
 *   ∂F/∂q = A × w × r_idx               turunan parsial per unit fraksi q∈[0,1] (= US$5,60 M dasar; +US$56 jt per 1 pp)
 *   Rp triliun = F × kurs / 1000        konversi satuan, BUKAN kerugian ekonomi
 *
 * MODE EKSPLORASI (opsional, dilabeli ilustratif):
 *   q_eff = clamp(q − κi·(Δi/100) + κL·((100 − L)/100), 0, 100)
 *   E sengaja TIDAK dipengaruhi Δi: suku bunga tidak menghapus kewajiban rebalancing indeks.
 */

export const MODEL_VERSION = '8.0';
export const DEFAULT_SPOT_VOLUME_USD_BN = 6.669; // BI PTBI 2026: US$12,35 M/hari × (1 − 46% derivatif)

export const DEFAULT_SCENARIO = Object.freeze({
  assetsUsdBn: 1400,
  weightPct: 0.4,
  reductionPct: 100,
  conversionPct: 70,
  transferPct: 50,
  horizonSessions: 20,
  spotVolumeUsdBn: DEFAULT_SPOT_VOLUME_USD_BN,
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
  transferPct: [0, 100],
  horizonSessions: [1, 60],
  spotVolumeUsdBn: [0.001, 1000],
  fxIdrPerUsd: [1, 100000],
  rateShockBps: [-200, 300],
  liquidityIndex: [0, 200],
  kappaRate: [0, 30],
  kappaLiq: [0, 40],
});

export const LABELS = Object.freeze({
  assetsUsdBn: 'A · aset dana acuan',
  weightPct: 'w · bobot Indonesia',
  reductionPct: 'r_idx · pengurangan eksposur',
  conversionPct: 'q · proporsi konversi valas',
  transferPct: 'p_tr · proporsi transfer lintas batas',
  horizonSessions: 'h · horizon konversi (sesi)',
  spotVolumeUsdBn: 'V_spot · perkiraan volume spot/hari',
  fxIdrPerUsd: 'kurs ekuivalensi',
  rateShockBps: 'Δi · guncangan suku bunga',
  liquidityIndex: 'L · indeks likuiditas global',
  kappaRate: 'κi · elastisitas suku bunga',
  kappaLiq: 'κL · elastisitas likuiditas',
});

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function validate(input) {
  const errors = {};
  if (!input || typeof input !== 'object') {
    errors._root = 'Objek input skenario tidak valid.';
    return errors;
  }
  for (const key of Object.keys(RANGES)) {
    const raw = input[key] === undefined ? DEFAULT_SCENARIO[key] : input[key];
    const [min, max] = RANGES[key];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      errors[key] = `${LABELS[key]} harus berupa angka finit yang valid.`;
    } else if (raw < min || raw > max) {
      errors[key] = `${LABELS[key]} harus berada di antara ${min} dan ${max}.`;
    }
  }
  return errors;
}

export function effectiveConversion(input) {
  const qBase = input.conversionPct;
  if (input.mode !== 'eksplorasi') return qBase;
  const q =
    qBase -
    input.kappaRate * (input.rateShockBps / 100) +
    input.kappaLiq * ((100 - input.liquidityIndex) / 100);
  return clamp(q, 0, 100);
}

export function simulate(rawInput) {
  const input = { ...DEFAULT_SCENARIO, ...rawInput };
  const errors = validate(input);
  const keys = Object.keys(errors);
  if (keys.length) throw new RangeError(errors[keys[0]]);

  const exposureUsdBn = (input.assetsUsdBn * (input.weightPct / 100)) * (input.reductionPct / 100);
  const qEff = effectiveConversion(input);
  const conversionUsdBn = exposureUsdBn * (qEff / 100);
  const unconvertedUsdBn = exposureUsdBn - conversionUsdBn;
  const transferUsdBn = conversionUsdBn * (input.transferPct / 100);
  const fxNotTransferredUsdBn = conversionUsdBn - transferUsdBn;
  const identityError = Math.abs(exposureUsdBn - (unconvertedUsdBn + transferUsdBn + fxNotTransferredUsdBn));

  const fPerSessionUsdMn = (conversionUsdBn / input.horizonSessions) * 1000;
  const iplPct = (conversionUsdBn / (input.horizonSessions * input.spotVolumeUsdBn)) * 100;

  return {
    exposureUsdBn,
    conversionUsdBn,
    unconvertedUsdBn,
    notConvertedUsdBn: unconvertedUsdBn, // backward-compatible alias
    transferUsdBn,
    fxNotTransferredUsdBn,
    identityError,
    dFdQUsdBn: exposureUsdBn, // ∂F/∂q per unit fraksi q∈[0,1]
    deltaFPer1ppUsdMn: exposureUsdBn * 10, // ΔF per +1 poin persentase q (juta USD)
    fPerSessionUsdMn,
    iplPct,
    iplExceeds100: iplPct > 100,
    horizonSessions: input.horizonSessions,
    spotVolumeUsdBn: input.spotVolumeUsdBn,
    equivalentIdrTn: (conversionUsdBn * input.fxIdrPerUsd) / 1000,
    qEffPct: qEff,
    pTrPct: input.transferPct,
    mode: input.mode === 'eksplorasi' ? 'eksplorasi' : 'esai',
    modelVersion: MODEL_VERSION,
    status: 'hypothetical',
  };
}

/** Kurva sensitivitas F terhadap r_idx untuk q = 40/70/100% dan q pengguna. */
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

/** Tabel sensitivitas IPL lintas horizon standar (20, 10, 5, 1 sesi). */
export function iplHorizonTable(input, horizons = [20, 10, 5, 1]) {
  return horizons.map((h) => {
    const res = simulate({ ...input, horizonSessions: h });
    return {
      horizonSessions: h,
      fUsdBn: res.conversionUsdBn,
      fPerSessionUsdMn: res.fPerSessionUsdMn,
      iplPct: res.iplPct,
      multipleVs20: 20 / h,
    };
  });
}

export const PRESETS = Object.freeze([
  { id: 'terbatas', label: 'Terbatas', reductionPct: 25 },
  { id: 'menengah', label: 'Menengah', reductionPct: 50 },
  { id: 'penuh', label: 'Penuh · standalone', reductionPct: 100 },
]);

/**
 * Mesin aturan diagnosis operasional V8 (100% sinkron dengan replication/run_pipeline.py).
 * Koreksi V8: tekanan material tanpa kanal penyebab terkonfirmasi wajib menghasilkan ABSTENSI,
 * bukan otomatis "Pasar normal".
 */
export function diagnoseShock({
  dataComplete = true,
  msciConfirmed = false,
  carEqP95 = false,
  regionalGe3 = false,
  globalStress = false,
  domSurprise = false,
  fxResidStress = false,
  liqDisruption = false,
  conflictingEvidence = false,
} = {}) {
  if (!dataComplete || conflictingEvidence) {
    return {
      code: 'GAT-ABS',
      category: 'Belum pasti (Abstensi)',
      categoryEn: 'Uncertain (Abstain)',
      reason: !dataComplete
        ? 'Data inti tidak lengkap — klasifikasi ditahan hingga verifikasi data selesai.'
        : 'Bukti antarsegmen saling bertentangan — klasifikasi ditahan untuk telaah ekonom.',
      reasonEn: !dataComplete
        ? 'Core market data incomplete—classification withheld pending data verification.'
        : 'Conflicting cross-market evidence—classification withheld for economist review.',
      abstain: true,
      tone: 'mute',
    };
  }
  const indIdx = Boolean(msciConfirmed && carEqP95);
  const indGlb = Boolean(regionalGe3 && globalStress);
  const indFnd = Boolean(domSurprise && fxResidStress);
  const active = [
    indIdx ? 'indeks' : null,
    indGlb ? 'global' : null,
    indFnd ? 'fundamental' : null,
  ].filter(Boolean);

  if (active.length >= 2) {
    return {
      code: 'SHK-MIX',
      category: 'Guncangan campuran',
      categoryEn: 'Mixed shock',
      reason: `Lebih dari satu kanal penyebab terkonfirmasi secara bersamaan (${active.join(' + ')}).`,
      reasonEn: `Multiple shock channels confirmed concurrently (${active.join(' + ')}).`,
      abstain: false,
      tone: 'amber',
    };
  }
  if (active.length === 1) {
    if (indIdx) {
      return {
        code: 'SHK-IDX',
        category: 'Guncangan indeks',
        categoryEn: 'Index shock',
        reason: 'Rilis MSCI terkonfirmasi disertai CAR IHSG negatif dengan magnitudo |CAR| > P95 historis.',
        reasonEn: 'Confirmed MSCI announcement with negative JCI CAR and |CAR| > historical P95.',
        abstain: false,
        tone: 'amber',
      };
    }
    if (indGlb) {
      return {
        code: 'SHK-GLB',
        category: 'Guncangan global',
        categoryEn: 'Global shock',
        reason: 'Depresiasi serentak ≥3/5 mata uang pembanding ASEAN disertai tekanan DXY/VIX > P95.',
        reasonEn: 'Synchronized depreciation in ≥3/5 ASEAN peers with DXY/VIX stress > P95.',
        abstain: false,
        tone: 'cobalt',
      };
    }
    return {
      code: 'SHK-FND',
      category: 'Guncangan fundamental',
      categoryEn: 'Fundamental shock',
      reason: 'Kejutan indikator fundamental domestik disertai residual kurs melampaui ambang P95.',
      reasonEn: 'Domestic fundamental surprise paired with FX residual exceeding P95 threshold.',
      abstain: false,
      tone: 'vermilion',
    };
  }

  const anyMaterialStress = Boolean(
    carEqP95 || regionalGe3 || globalStress || domSurprise || fxResidStress || liqDisruption,
  );
  if (anyMaterialStress) {
    return {
      code: 'GAT-ABS',
      category: 'Belum pasti (Abstensi — sumber tekanan belum teridentifikasi)',
      categoryEn: 'Uncertain (Abstain — unidentified stress source)',
      reason: 'Terdapat sinyal tekanan pasar material, tetapi belum ada kanal penyebab yang memenuhi syarat diagnosis lengkap — sistem wajib abstensi, bukan melabeli pasar normal.',
      reasonEn: 'Material market stress is present, yet no causal channel satisfies full diagnostic rules—system must abstain rather than defaulting to normal market.',
      abstain: true,
      tone: 'vermilion',
    };
  }
  return {
    code: 'REF-BAS',
    category: 'Pasar normal',
    categoryEn: 'Normal market',
    reason: 'Data lengkap dan tidak terdeteksi tekanan material maupun gangguan likuiditas pada seluruh kanal.',
    reasonEn: 'Complete data with zero material stress or liquidity disruption detected across all channels.',
    abstain: false,
    tone: 'emerald',
  };
}

/** Fungsi kerugian konseptual J = w1·V + w2·I + w3·G + w4·C (edukatif). */
export function lossJ({ V, I, G, C }, weights) {
  const vals = [V, I, G, C];
  const ws = [weights.w1, weights.w2, weights.w3, weights.w4];
  if ([...vals, ...ws].some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < 0)) {
    throw new RangeError('Seluruh skor risiko dan bobot harus berupa angka nonnegatif yang valid.');
  }
  if (vals.some((x) => x > 1)) throw new RangeError('Skor ternormalisasi V, I, G, C harus berada pada [0, 1].');
  const sum = ws.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-6) throw new RangeError('Jumlah bobot prioritas harus tepat sama dengan 1.');
  return vals.reduce((acc, v, i) => acc + v * ws[i], 0);
}

/**
 * Evaluasi sekumpulan alternatif bauran kebijakan berkendala mandat A_layak(s) (V8):
 * - Memvalidasi bobot nonnegatif berjumlah 1 & skor [0,1].
 * - Memisahkan alternatif tidak layak secara eksplisit (feasible === false).
 * - Jika himpunan layak kosong → mengembalikan status Abstensi.
 * - Melakukan pemeringkatan berbasis presisi penuh SEBELUM pembulatan & melaporkan hasil seri.
 */
export function evaluateLossJ(alternatives, weights) {
  const ws = [weights.w1, weights.w2, weights.w3, weights.w4];
  if (ws.some((w) => typeof w !== 'number' || !Number.isFinite(w) || w < 0)) {
    throw new RangeError('Bobot fungsi kerugian J harus nonnegatif.');
  }
  const wSum = ws.reduce((a, b) => a + b, 0);
  if (Math.abs(wSum - 1) > 1e-6) {
    throw new RangeError('Jumlah bobot fungsi kerugian J harus sama dengan 1.');
  }
  const feasible = [];
  const excluded = [];
  for (const alt of alternatives) {
    if (typeof alt.feasible !== 'boolean') {
      throw new TypeError(`Status kelayakan (feasible) pada alternatif "${alt.id}" harus boolean.`);
    }
    const rawScore = lossJ(alt, weights);
    if (!alt.feasible) {
      excluded.push({ ...alt, scoreRaw: rawScore });
    } else {
      feasible.push({ ...alt, scoreRaw: rawScore });
    }
  }
  if (!feasible.length) {
    return {
      status: 'abstain',
      winner: null,
      tiedIds: [],
      rankedFeasible: [],
      excluded,
    };
  }
  const rankedFeasible = [...feasible].sort((a, b) => a.scoreRaw - b.scoreRaw);
  const minScore = rankedFeasible[0].scoreRaw;
  const tied = rankedFeasible.filter((x) => Math.abs(x.scoreRaw - minScore) <= 1e-12);
  return {
    status: tied.length > 1 ? 'tie' : 'evaluated',
    winner: tied.length === 1 ? rankedFeasible[0] : null,
    tiedIds: tied.map((x) => x.id),
    rankedFeasible,
    excluded,
  };
}
