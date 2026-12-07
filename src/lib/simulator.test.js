import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENARIO, simulate, sensitivity, lossJ, effectiveConversion } from './simulator.js';

describe('SIRKUIT — mode esai', () => {
  it('cocok dengan baseline naskah (E 5,60; F 3,92; E−F 1,68; Rp71,5204 T)', () => {
    const r = simulate(DEFAULT_SCENARIO);
    expect(r.exposureUsdBn).toBeCloseTo(5.6, 8);
    expect(r.conversionUsdBn).toBeCloseTo(3.92, 8);
    expect(r.notConvertedUsdBn).toBeCloseTo(1.68, 8);
    expect(r.equivalentIdrTn).toBeCloseTo(71.5204, 8);
  });
  it('preset 25/50/100% menghasilkan F 0,98 / 1,96 / 3,92', () => {
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 25 }).conversionUsdBn).toBeCloseTo(0.98, 8);
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 50 }).conversionUsdBn).toBeCloseTo(1.96, 8);
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 100 }).conversionUsdBn).toBeCloseTo(3.92, 8);
  });
  it('nol ketika r atau q nol', () => {
    expect(simulate({ ...DEFAULT_SCENARIO, reductionPct: 0 }).conversionUsdBn).toBe(0);
    expect(simulate({ ...DEFAULT_SCENARIO, conversionPct: 0 }).conversionUsdBn).toBe(0);
  });
  it('menolak input negatif, NaN, dan di luar batas', () => {
    expect(() => simulate({ ...DEFAULT_SCENARIO, assetsUsdBn: -1 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, weightPct: NaN })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, conversionPct: 101 })).toThrow();
    expect(() => simulate({ ...DEFAULT_SCENARIO, fxIdrPerUsd: Infinity })).toThrow();
  });
  it('ujung kurva sensitivitas konsisten', () => {
    const pts = sensitivity(DEFAULT_SCENARIO);
    expect(pts[0].q70).toBe(0);
    expect(pts[20].q70).toBeCloseTo(3.92, 8);
    expect(pts[20].q40).toBeCloseTo(2.24, 8);
    expect(pts[20].q100).toBeCloseTo(5.6, 8);
  });
  it('mode esai mengabaikan parameter eksplorasi', () => {
    const r = simulate({ ...DEFAULT_SCENARIO, rateShockBps: 200, liquidityIndex: 20 });
    expect(r.conversionUsdBn).toBeCloseTo(3.92, 8);
  });
});

describe('SIRKUIT — mode eksplorasi', () => {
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

describe('Fungsi kerugian konseptual J', () => {
  it('menghitung kombinasi berbobot', () => {
    expect(lossJ({ V: 1, I: 0, G: 0.5, C: 0 }, { w1: 0.25, w2: 0.25, w3: 0.25, w4: 0.25 })).toBeCloseTo(0.375, 8);
  });
  it('menolak bobot yang tidak berjumlah 1', () => {
    expect(() => lossJ({ V: 1, I: 1, G: 1, C: 1 }, { w1: 0.5, w2: 0.5, w3: 0.5, w4: 0 })).toThrow();
  });
});
