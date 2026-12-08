# SIRKUIT RUPIAH — Portable Econometric, Diagnostic & Validation Pipeline (V9 Final Quality Control)

**Tim PioneerSpiking** (Bimo Satrio & Putra Pangeran Jeremia) — *GENWRITE 2026*

Direktori ini hanya memuat kode komputasi, data pasar numerik, keluaran statistik, dan grafik ilmiah — **tanpa berkas teks naskah esai**.

## Eksekusi Satu Perintah (Portabel, Alamat Relatif)

```bash
pip install -r requirements.txt
python run_pipeline.py
```

## Cakupan Perhitungan (`run_pipeline.py`)

1. **Verifikasi Integritas Dataset:** Memeriksa kecocokan SHA-256 `aligned_market_data_v3.csv` (`693` hari bursa selaras, 4 Januari 2024–4 Desember 2026; SHA-256: `7c649fb4d80577448a7cf934300ab59b665d652ff9a267be5ea045e8f97dcb17`). *Catatan: hash memverifikasi identitas berkas yang diolah, bukan autentisitas setiap observasi mentah penyedia data.*
2. **Studi Peristiwa 3 Episode MSCI 2026 (Waktu Primer Presisi):** Mengestimasi OLS prasesi (`S1`), *mean-adjusted* (`S2`), *ex-post* (`S3`), dan sensitivitas panjang estimasi (`L_est = 80, 120, 160`) pada:
   - `28 Jan 2026` (`27 Jan 21:24 GMT` / `28 Jan 04:24 WIB`, MSCI Pembekuan Sementara)
   - `24 Jun 2026` (`23 Jun 20:39 GMT` / `24 Jun 03:39 WIB`, MSCI Annual Market Classification Review — pembanding mempertahankan EM dengan peringatan risiko lanjutan)
   - `16 Okt 2026` (`15 Okt 20:40 GMT` / `16 Okt 03:40 WIB`, MSCI Konsultasi Standalone)
3. **Koreksi Holm–Bonferroni & Uji Sensitivitas Placebo Ganda (`excl_2` vs `excl_3`):**
   - `excl_2` (mengecualikan Jan & Okt ±15 hari bursa: `B_roll = 480`, `B_disj = 61`, batas resolusi minimum Holm `4/62 = 0,064516`).
   - `excl_3` (mengecualikan ketiga episode MSCI ±15 hari bursa: `B_roll = 449`, `B_disj = 58`, batas resolusi minimum Holm `4/59 = 0,067797`).
   - *Placebo* praperistiwa murni (`p_pre`) yang mengecualikan seluruh episode MSCI sebelumnya.
4. **Diagnostik Residual OLS, Sensitivitas Parameter HC3, & Uji Beda Terstandardisasi Berpasangan:**
   - Breusch–Pagan, White, Durbin–Watson, Ljung–Box `Q(5)/Q(10)`, Jarque–Bera (`diagnostic_tests.csv`), serta pemeriksaan sensitivitas ketidakpastian parameter menggunakan kovarians HC3 (varians peramalan tetap menggunakan $\hat{\sigma}^2 L$).
   - Uji beda respons terstandardisasi antarpasar menggunakan pendekatan normal bersama **dan** simulasi *placebo* berpasangan berpresisi penuh (`t_stat_raw`, sebelum pembulatan) pada tanggal yang sama (`D(b) = (-Z_IHSG(b)) - Z_USDIDR(b)` pada `B = 449` bergulir & `B = 58` terpisah), dilengkapi pemeriksaan sensitivitas **Holm–Bonferroni `m = 3`** lintas ketiga episode (`holm_bonferroni_paired_m3`).
5. **Validasi Komputasional (`computational_validation.json`):** `24/24` pemeriksaan unit (`C01–C24`, termasuk matriks uji tekanan 10 kasus protokol diagnosis & kalibrasi serta Holm `m = 3`) + audit `1.200` kombinasi parameter model `E/F/U/T/D` (`E = U + T + D`, toleransi $10^{-10}$, galat maksimum $4,44 \times 10^{-16}$), validasi domain ketat (penolakan input negatif, `>1`, `NaN`, `None`, `h=0`, `V_spot<=0`), logika diagnosis yang menahan tekanan tak teridentifikasi sebagai **Abstensi** (bukan `Pasar normal`), rasio `IPL` (`4×` pada 20→5 sesi; `20×` pada 20→1 sesi; rasio dapat `>100%`), serta fungsi kerugian $J(a|s)$ berkendala mandat dengan validasi bobot nonnegatif dan pemeringkatan presisi penuh sebelum pembulatan.
6. **5 Grafik Publikasi 350 DPI:** Termasuk *Forest Plot* dua panel berskala eksplisit terpisah (`gambar2_event_study_v7.png`, tanpa sumbu ganda) dan kurva `IPL` (`gambar5_ipl_likuiditas_v7.png`).

## Daftar Berkas

- `aligned_market_data_v3.csv` — Seri selaras 693 hari bursa (`^JKSE`, `IDR=X`, `DX-Y.NYB`, `^VIX`, Yahoo Finance).
- `run_pipeline.py` — Skrip utama V8 eksekusi tunggal.
- `event_calendar.csv` — Kalender waktu pengumuman MSCI (UTC & WIB presisi primer) ke sesi bursa Jakarta.
- `event_study_results.json` — Keluaran studi peristiwa presisi penuh (`excl_2`, `excl_3`, `p_pre`, *paired placebo*).
- `regression_coefficients.csv` — Koefisien regresi OLS (`S1`, `S2`, `S3`).
- `diagnostic_tests.csv` — Hasil uji diagnostik residual OLS & sensitivitas parameter HC3.
- `computational_validation.json` — Hasil `22/22` pemeriksaan unit, `1.200` kombinasi grid, `IPL`, dan fungsi `J`.
- `data_manifest.json` — Manifes sumber data dan sidik SHA-256 seluruh berkas.
- `requirements.txt` — Versi pustaka Python (`numpy`, `pandas`, `scipy`, `matplotlib`).

> **Catatan Lisensi & Batas Penelitian:** Seri historis Yahoo Finance digunakan khusus untuk replikasi riset akademik nonkomersial; verifikasi terhadap sumber resmi (BEI dan JISDOR Bank Indonesia, termasuk pemberlakuan jendela transaksi JISDOR pukul 09.00–15.00 WIB sejak 1 April 2026) tetap disyaratkan sebelum pemakaian institusional.
