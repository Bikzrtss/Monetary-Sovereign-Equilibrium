# SIRKUIT RUPIAH — Portable Econometric, Diagnostic & Validation Pipeline (V7)

**Tim PioneerSpiking** (Bimo Satrio & Putra Pangeran Jeremia) — *GENWRITE 2026*

Direktori ini hanya memuat kode komputasi, data pasar numerik, keluaran statistik, dan grafik ilmiah — **tanpa berkas teks naskah esai**.

## Eksekusi Satu Perintah (Portabel, Alamat Relatif)

```bash
pip install -r requirements.txt
python run_pipeline.py
```

## Cakupan Perhitungan (`run_pipeline.py`)

1. **Verifikasi Integritas Dataset:** Memeriksa kecocokan SHA-256 `aligned_market_data_v3.csv` (`693` hari bursa selaras, 4 Januari 2024–4 Desember 2026; SHA-256: `7c649fb4d80577448a7cf934300ab59b665d652ff9a267be5ea045e8f97dcb17`). *Catatan: hash memverifikasi identitas berkas, bukan kebenaran data mentah sumber.*
2. **Studi Peristiwa 3 Episode MSCI 2026:** Mengestimasi OLS prasesi (`S1`), *mean-adjusted* (`S2`), *ex-post* (`S3`), dan uji panjang estimasi (`L_est = 80, 120, 160`) pada 28 Januari 2026 (Pembekuan), 24 Juni 2026 (Pembanding Tetap EM), dan 16 Oktober 2026 (Konsultasi Standalone) dengan kesalahan baku MacKinlay (1997), SE HC3, *placebo* retrospektif (`B = 480` bergulir & `B = 61` terpisah), serta *placebo* operasional praperistiwa murni (`p_pre`).
3. **Koreksi Holm–Bonferroni Presisi Penuh (`m = 4`):** Dihitung sebelum pembulatan, disertai pembuktian batas resolusi minimum `B = 61` (`p_Holm,min = 4/62 = 0,064516`; perlu minimal 79 jendela terpisah agar 5% mungkin dicapai).
4. **Diagnostik Residual OLS & Uji Beda Terstandardisasi:** Breusch–Pagan, White, Durbin–Watson, Ljung–Box `Q(5)/Q(10)`, Jarque–Bera (`diagnostic_tests.csv`), serta uji beda respons terstandardisasi antarpasar dengan korelasi residual empiris $\hat{\rho}$.
5. **Validasi Komputasional (`computational_validation.json`):** `16/16` pemeriksaan unit + audit `1.200` kombinasi parameter model `E/F/U/T/D` (`E = U + T + D`, toleransi $10^{-10}$, galat maksimum $4,44 \times 10^{-16}$), sensitivitas Indikator Paparan Likuiditas (`IPL`), serta kalibrasi fungsi kerugian $J(a|s)$ berkendala mandat $\mathcal{A}_{\text{layak}}(s)$.
6. **5 Grafik Resolusi Tinggi (350 DPI):** `gambar1_transmisi_v7.png` hingga `gambar5_ipl_likuiditas_v7.png`.

## Daftar Berkas

- `aligned_market_data_v3.csv` — Seri selaras 693 hari bursa (`^JKSE`, `IDR=X`, `DX-Y.NYB`, `^VIX`, Yahoo Finance).
- `run_pipeline.py` — Skrip utama eksekusi tunggal.
- `event_calendar.csv` — Kalender waktu pengumuman MSCI (UTC & WIB) ke sesi bursa Jakarta.
- `event_study_results.json` — Keluaran studi peristiwa presisi penuh.
- `regression_coefficients.csv` — Koefisien regresi OLS (`S1`, `S2`, `S3`).
- `diagnostic_tests.csv` — Hasil uji diagnostik residual OLS & HC3.
- `computational_validation.json` — Hasil 16 pemeriksaan unit, 1.200 kombinasi grid, IPL, dan fungsi `J`.
- `data_manifest.json` — Manifes sumber data dan sidik SHA-256 seluruh berkas.
- `requirements.txt` — Versi pustaka Python (`numpy`, `pandas`, `scipy`, `matplotlib`).

> **Catatan Lisensi & Batas Penelitian:** Seri historis Yahoo Finance digunakan khusus untuk replikasi riset akademik nonkomersial; verifikasi terhadap sumber resmi (BEI dan JISDOR Bank Indonesia) tetap disyaratkan sebelum pemakaian institusional.
