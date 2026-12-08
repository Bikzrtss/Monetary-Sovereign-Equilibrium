import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCENARIO,
  simulate,
  sensitivity,
  iplHorizonTable,
  diagnoseShock,
  lossJ,
  evaluateLossJ,
  effectiveConversion,
} from './simulator.js';
import { LOSS_J_ALTERNATIVES } from '../data/policy.js';

describe('SIRKUIT V8 — model 5 keluaran E/F/U/T/D & IPL', () => {
  it('cocok penuh dengan baseline V8 (E 5,60; F 3,92; U 1,68; T 1,96; D 1,96; IPL 2,94%; dF/dq 5,60)', () => {
    const r = simulate(DEFAULT_SCENARIO);
    expect(r.exposureUsdBn).toBeCloseTo(5.6, 8);
    expect(r.conversionUsdBn).toBeCloseTo(3.92, 8);
    expect(r.unconvertedUsdBn).toBeCloseTo(1.68, 8);
    expect(r.transferUsdBn).toBeCloseTo(1.96, 8);
    expect(r.fxNotTransferredUsdBn).toBeCloseTo(1.96, 8);
    expect(r.identityError).toBeLessThan(1e-12);
    expect(r.dFdQUsdBn).toBeCloseTo(5.6, 8);
    expect(r.deltaFPer1ppUsdMn).toBeCloseTo(56.0, 8);
    expect(r.iplPct).toBeCloseTo(2.93897136, 4);
    expect(r.equivalentIdrTn).toBeCloseTo(71.5204, 8);
  });

  it('skala IPL lintas horizon: 20->5 sesi = 4x (11,76%), 20->1 sesi = 20x (58,78%), dan >100% diizinkan sebagai rasio', () => {
    const rows = iplHorizonTable(DEFAULT_SCENARIO);
    expect(rows[0].iplPct).toBeCloseTo(2.93897, 3);
    expect(rows[2].iplPct / rows[0].iplPct).toBeCloseTo(4.0, 8);
    expect(rows[3].iplPct / rows[0].iplPct).toBeCloseTo(20.0, 8);
    expect(rows[3].iplPct).toBeCloseTo(58.7794, 3);
    const extreme = simulate({ ...DEFAULT_SCENARIO, assetsUsdBn: 3000, conversionPct: 100, horizonSessions: 1 });
    expect(extreme.iplPct).toBeGreaterThan(100);
    expect(extreme.iplExceeds100).toBe(true);
  });

  it('preset 25/50/100% menghasilkan F 0,98 / 1,96 / 3,92', () => {
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 25 }).conversionUsdBn).toBeCloseTo(0.98, 8);
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 50 }).conversionUsdBn).toBeCloseTo(1.96, 8);
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 100 }).conversionUsdBn).toBeCloseTo(3.92, 8);
  });

  it('menolak input negatif, NaN, horizon 0, V_spot <= 0, dan di luar domain', () => {
    expect(() => simulate({ ...DEFAULT_SCENARIO, assetsUsdBn: -1 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, weightPct: NaN })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, conversionPct: 101 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, transferPct: -5 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, horizonSessions: 0 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, spotVolumeUsdBn: 0 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, fxIdrPerUsd: Infinity })).toThrow();
  });

  it('ujung kurva sensitivitas konsisten & mode esai mengabaikan parameter eksplorasi', () => {
    const pts = sensitivity(DEFAULT_SCENARIO);
    expect(pts[0].q70).toBe(0);
    expect(pts[20].q70).toBeCloseTo(3.92, 8);
    expect(pts[20].q40).toBeCloseTo(2.24, 8);
    expect(pts[20].q100).toBeCloseTo(5.6, 8);
    const r = simulate({ ...DEFAULT_SCENARIO, rateShockBps: 200, liquidityIndex: 20 });
    expect(r.conversionUsdBn).toBeCloseTo(3.92, 8);
  });
});

describe('SIRKUIT V8 — mode eksplorasi', () => {
  const X = { ...DEFAULT_SCENARIO, mode: 'eksplorasi' };
  it('kenaikan suku bunga menurunkan q_eff tetapi TIDAK mengubah E', () => {
    const base = simulate(X);
    const hike = simulate({ ...X, rateShockBps: 100 });
    expect(hike.exposureUsdBn).toBeCloseTo(base.exposureUsdBn, 10);
    expect(hike.qEffPct).toBeCloseTo(65, 8);
    expect(hike.conversionUsdBn).toBeLessThan(base.conversionUsdBn);
  });
  it('likuiditas global ketat menaikkan q_eff, dibatasi 0–100', () => {
    expect(effectiveConversion({ ...X, liquidityIndex: 50 })).toBeCloseTo(75, 8);
    expect(effectiveConversion({ ...X, conversionPct: 99, liquidityIndex: 0, kappaLiq: 40 })).toBe(100);
    expect(effectiveConversion({ ...X, conversionPct: 1, rateShockBps: 300, kappaRate: 30 })).toBe(0);
  });
});

describe('SIRKUIT V8 — aturan diagnosis operasional & gerbang abstensi', () => {
  it('menghasilkan Pasar normal HANYA bila data lengkap dan nol tekanan material', () => {
    expect(diagnoseShock({}).category).toBe('Pasar normal');
  });
  it('KOREKSI V8: CAR saham abnormal TANPA MSCI terkonfirmasi wajib ABSTENSI (bukan Pasar normal)', () => {
    const out = diagnoseShock({ carEqP95: true, msciConfirmed: false });
    expect(out.abstain).toBe(true);
    expect(out.category).toContain('Abstensi');
  });
  it('mengenali guncangan indeks, global, fundamental, campuran, dan abstain data hilang', () => {
    expect(diagnoseShock({ msciConfirmed: true, carEqP95: true }).code).toBe('SHK-IDX');
    expect(diagnoseShock({ regionalGe3: true, globalStress: true }).code).toBe('SHK-GLB');
    expect(diagnoseShock({ domSurprise: true, fxResidStress: true }).code).toBe('SHK-FND');
    expect(diagnoseShock({ msciConfirmed: true, carEqP95: true, regionalGe3: true, globalStress: true }).code).toBe('SHK-MIX');
    expect(diagnoseShock({ dataComplete: false }).abstain).toBe(true);
  });
});

describe('SIRKUIT V8 — fungsi kerugian J berkendala mandat', () => {
  it('mengecualikan kontrol modal nonmandat & membalik peringkat Profil A (Adaptif) vs Profil C (Baseline)', () => {
    const resA = evaluateLossJ(LOSS_J_ALTERNATIVES, { w1: 0.45, w2: 0.25, w3: 0.15, w4: 0.15 });
    const resC = evaluateLossJ(LOSS_J_ALTERNATIVES, { w1: 0.2, w2: 0.2, w3: 0.3, w4: 0.3 });
    expect(resA.excluded.map((x) => x.id)).toContain('capctrl');
    expect(resA.winner.id).toBe('adaptive');
    expect(resA.winner.scoreRaw).toBeCloseTo(0.3475, 8);
    expect(resC.winner.id).toBe('baseline');
    expect(resC.winner.scoreRaw).toBeCloseTo(0.3, 8);
  });
  it('menolak bobot negatif/tidak berjumlah 1, abstain saat himpunan layak kosong, & mendeteksi seri', () => {
    expect(() => lossJ({ V: 0.5, I: 0.5, G: 0.5, C: 0.5 }, { w1: -0.1, w2: 0.5, w3: 0.3, w4: 0.3 })).toThrow();
    expect(() => evaluateLossJ(LOSS_J_ALTERNATIVES, { w1: 0.5, w2: 0.5, w3: 0.5, w4: 0 })).toThrow();
    const empty = evaluateLossJ(
      LOSS_J_ALTERNATIVES.filter((x) => !x.feasible),
      { w1: 0.25, w2: 0.25, w3: 0.25, w4: 0.25 },
    );
    expect(empty.status).toBe('abstain');
    const tie = evaluateLossJ(
      [
        { id: 'a', V: 0.4, I: 0.4, G: 0.4, C: 0.4, feasible: true },
        { id: 'b', V: 0.4, I: 0.4, G: 0.4, C: 0.4, feasible: true },
      ],
      { w1: 0.25, w2: 0.25, w3: 0.25, w4: 0.25 },
    );
    expect(tie.status).toBe('tie');
    expect(tie.tiedIds).toEqual(['a', 'b']);
  });
});
