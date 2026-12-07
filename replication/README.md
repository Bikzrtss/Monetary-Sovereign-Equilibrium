# SIRKUIT RUPIAH — Paket Reproduksibilitas Penelitian (V6)

Paket ini berisi skrip komputasi dan dataset pasar selaras untuk mereplikasi secara mandiri seluruh hasil kuantitatif pada penelitian **SIRKUIT RUPIAH** (Tim PioneerSpiking — Bimo Satrio & Putra Pangeran Jeremia). Direktori ini sengaja dipisahkan dari berkas naskah esai dan hanya memuat kode pengolahan data, keluaran numerik, serta generator grafik sensitivitas.

## Struktur Berkas

- `aligned_market_data_v3.csv` — 693 hari bursa Jakarta yang selaras (`2024-01-04` s.d. `2026-12-04`; SHA-256: `7c649fb4d80577448a7cf934300ab59b665d652ff9a267be5ea045e8f97dcb17`), disusun dari seri historis harian `^JKSE`, `IDR=X`, `DX-Y.NYB`, dan `^VIX` tanpa *forward fill* harga.
- `run_pipeline.py` — Skrip tunggal portabel (berbasis `pathlib.Path(__file__).resolve().parent`) yang menjalankan seluruh tahapan secara berurutan:
  1. Estimasi OLS lintas spesifikasi (`S1` variabel kontrol global sebelum sesi Jakarta, `S2` *mean-adjusted*, `S3` *ex-post same-date + lag*) serta ketahanan panjang estimasi `L_est = 80, 120, 160` hari.
  2. Perhitungan CAR logaritmik, kesalahan baku dan IK 95% distribusi-t MacKinlay (1997), *placebo out-of-sample* bergulir (`B = 480`, pengecualian ±15 hari bursa), dan *placebo* jendela pengamatan tidak tumpang tindih (`step = 8 > L_maks = 7`, `B = 61`, `p_min = 1/62 = 0,01613`).
  3. Koreksi *multiple testing* **Holm–Bonferroni berpresisi penuh** (menggunakan nilai-*p* mentah sebelum pembulatan) pada keluarga `m = 4` hipotesis utama jendela `[0, +1]`.
  4. Demonstrasi terhitung fungsi kerugian multikriteria `J(a)` pada tiga profil bobot prioritas (dengan syarat `U_k > L_k`).
  5. Pembuatan grafik sensitivitas eksposur dan konversi valas (`gambar4_sensitivitas_v6.png`) dengan notasi `r_idx`.
- `event_study_results.json` — Keluaran lengkap terstruktur (nilai presisi penuh dan terbulatkan).
- `regression_coefficients.csv` — Koefisien regresi OLS (`α`, `β`, `SE`, `t`, `p`) lintas spesifikasi.
- `requirements.txt` — Versi pustaka Python teruji (`Python 3.14.0`, `NumPy 2.3.4`, `Pandas 2.3.3`, `SciPy 1.18.1`, `Matplotlib 3.11.2`).

## Cara Menjalankan (Satu Perintah)

```bash
cd replication
pip install -r requirements.txt
python run_pipeline.py
```

## Batasan & Lisensi Data

- Seri pasar historis harian diperoleh dari Yahoo Finance (`^JKSE`, `IDR=X`, `DX-Y.NYB`, `^VIX`, diakses 7 Desember 2026) semata untuk keperluan replikasi akademik nonkomersial.
- Protokol ini merupakan riset akademik independen dan bukan sistem resmi Bank Indonesia, OJK, BEI, KSEI, IMF, maupun MSCI.
