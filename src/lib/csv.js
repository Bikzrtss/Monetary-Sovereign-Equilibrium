import { simulate, MODEL_VERSION, PRESETS } from './simulator.js';

/** Ekspor CSV — input numerik saja, jadi aman dari injeksi formula. */
export function downloadCsv(state) {
  const rows = [
    ['bagian', 'kunci', 'nilai', 'catatan'],
    ['meta', 'versi_model', MODEL_VERSION, ''],
    ['meta', 'mode', state.mode, state.mode === 'eksplorasi' ? 'elastisitas ilustratif' : 'rumus naskah esai'],
    ['meta', 'tanggal_rujukan_kurs', '2026-11-17', 'Bank Indonesia (2026b); kurs hanya konversi satuan'],
    ['meta', 'diekspor', new Date().toISOString(), ''],
  ];
  const inputKeys = [
    'assetsUsdBn', 'weightPct', 'reductionPct', 'conversionPct', 'fxIdrPerUsd',
    'rateShockBps', 'liquidityIndex', 'kappaRate', 'kappaLiq',
  ];
  inputKeys.forEach((k) => rows.push(['input', k, String(state[k]), '']));
  const out = simulate(state);
  rows.push(['output', 'E_exposure_usd_bn', String(out.exposureUsdBn), '']);
  rows.push(['output', 'q_eff_pct', String(out.qEffPct), '']);
  rows.push(['output', 'F_conversion_usd_bn', String(out.conversionUsdBn), 'konversi bruto, bukan arus keluar bersih']);
  rows.push(['output', 'E_minus_F_usd_bn', String(out.notConvertedUsdBn), 'bukan jaminan dana tetap di Indonesia']);
  rows.push(['output', 'equivalent_idr_tn', String(out.equivalentIdrTn), 'konversi satuan, bukan kerugian']);
  PRESETS.forEach((p) => {
    const r = simulate({ ...state, reductionPct: p.reductionPct });
    rows.push(['banding_preset', `F_r${p.reductionPct}`, String(r.conversionUsdBn), p.label]);
  });
  rows.push(['catatan', 'disclaimer', 'Simulasi ilustratif', 'Bukan estimasi resmi MSCI atau BI, bukan nilai intervensi, bukan prediksi kurs']);

  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sirkuit-rupiah-simulasi-v${MODEL_VERSION}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
