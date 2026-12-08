import { simulate, iplHorizonTable, MODEL_VERSION, PRESETS } from './simulator.js';

/** Ekspor CSV V8 — menyertakan identitas E/F/U/T/D, IPL, dan sensitivitas horizon secara utuh. */
export function downloadCsv(state) {
  const rows = [
    ['bagian', 'kunci', 'nilai', 'catatan'],
    ['meta', 'versi_model', MODEL_VERSION, 'V8 Final Precision Audit (E/F/U/T/D + IPL)'],
    ['meta', 'mode', state.mode, state.mode === 'eksplorasi' ? 'elastisitas ilustratif' : 'rumus naskah esai V8'],
    ['meta', 'tanggal_rujukan_kurs', '2026-11-17', 'TKM Bank Indonesia Nov 2026; hanya penyetaraan satuan'],
    ['meta', 'rujukan_volume_spot', '6.669', 'Perkiraan volume spot agregat BI PTBI 2026 (US$12,35 M x 54%)'],
    ['meta', 'diekspor', new Date().toISOString(), ''],
  ];
  const inputKeys = [
    'assetsUsdBn', 'weightPct', 'reductionPct', 'conversionPct', 'transferPct',
    'horizonSessions', 'spotVolumeUsdBn', 'fxIdrPerUsd',
    'rateShockBps', 'liquidityIndex', 'kappaRate', 'kappaLiq',
  ];
  inputKeys.forEach((k) => rows.push(['input', k, String(state[k]), '']));
  const out = simulate(state);
  rows.push(['output', 'E_exposure_usd_bn', String(out.exposureUsdBn), 'A * w * r_idx']);
  rows.push(['output', 'q_eff_pct', String(out.qEffPct), 'proporsi konversi efektif (%)']);
  rows.push(['output', 'F_conversion_usd_bn', String(out.conversionUsdBn), 'konversi valas bruto; bukan arus keluar bersih']);
  rows.push(['output', 'U_unconverted_usd_bn', String(out.unconvertedUsdBn), 'E - F; kas IDR / penempatan domestik (tidak otomatis SBN/SRBI)']);
  rows.push(['output', 'T_transfer_usd_bn', String(out.transferUsdBn), 'F * p_tr; transfer lintas batas bersyarat']);
  rows.push(['output', 'D_fx_not_transferred_usd_bn', String(out.fxNotTransferredUsdBn), 'F - T; dana hasil konversi yang belum ditransfer']);
  rows.push(['output', 'identity_error_abs', String(out.identityError), '|E - (U + T + D)|']);
  rows.push(['output', 'dF_dq_usd_bn_per_unit', String(out.dFdQUsdBn), 'turunan parsial per unit fraksi q in [0,1]']);
  rows.push(['output', 'deltaF_per_1pp_q_usd_mn', String(out.deltaFPer1ppUsdMn), 'kenaikan F per +1 poin persentase q']);
  rows.push(['output', 'F_per_session_usd_mn', String(out.fPerSessionUsdMn), 'konversi bruto rata-rata per sesi pada horizon h']);
  rows.push(['output', 'IPL_pct', String(out.iplPct), 'rasio F / (h * V_spot) x 100%; BUKAN probabilitas krisis']);
  rows.push(['output', 'equivalent_idr_tn', String(out.equivalentIdrTn), 'penyetaraan satuan kurs; bukan kerugian ekonomi']);
  PRESETS.forEach((p) => {
    const r = simulate({ ...state, reductionPct: p.reductionPct });
    rows.push(['banding_preset', `F_r${p.reductionPct}`, String(r.conversionUsdBn), p.label]);
  });
  iplHorizonTable(state).forEach((row) => {
    rows.push(['sensitivitas_ipl', `IPL_h${row.horizonSessions}`, String(row.iplPct), `${row.horizonSessions} sesi (${row.multipleVs20}x vs 20 sesi)`]);
  });
  rows.push(['catatan', 'disclaimer', 'Simulasi hipotetis', 'Bukan estimasi resmi MSCI/BI, bukan proyeksi neraca pembayaran, bukan nilai intervensi, dan bukan ambang krisis']);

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
