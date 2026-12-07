# SIRKUIT RUPIAH — Monetary Sovereign Equilibrium

Platform laboratorium simulasi moneter interaktif (*Neo-Brutalist Quantitative Telemetry*) pendamping karya ilmiah **SIRKUIT RUPIAH** (*Sistem Identifikasi Risiko dan Kalibrasi Umpan Balik Intervensi Terpadu*) — **GENWRITE Essay Competition 2026**.

## Fitur Utama
- **Bilingual Penuh (`ID` Utama / `EN`):** Pengalih bahasa instan di bilah navigasi maupun Command Palette (`Ctrl+K`).
- **Stress-Test Simulator & Aliran Partikel 60fps:** Memisahkan eksposur penjualan saham ($E = A \cdot w \cdot r_{\text{idx}}$), retensi domestik SBN/SRBI ($1 - q$), dan permintaan valas bruto ($F = E \cdot q$) dengan ekspor CSV & inspektur Raw JSON.
- **Osiloskop Dekomposisi Sinyal & Peta Kontagion *Force-Directed*:** Mengurai tekanan Indeks, Global, dan Fundamental serta memetakan rambatan 22 simpul makro-finansial.
- **Instrumen 3D WebGL (`Three.js`):** Permukaan *iso-konversi* 3D $F(r_{\text{idx}}, q)$ dan ruang fase spiral ekspektasi vs redaman umpan balik.
- **Kartu Kredensial Tim 3D Holografik (`§09`):** Kartu 3D dengan efek *tilt*, ukiran *guilloché* moneter, telemetri mini ekonomi, dan fitur balik kartu 180°.
- **Paket Replikasi Ekonometrika Portabel:** Skrip riset murni (tanpa teks naskah esai) tersedia di [`replication/`](./replication/) dan dapat dijalankan dalam satu perintah (`python run_pipeline.py`).

## Tim Proyek
- **Bimo Satrio** — Ketua Proyek Lomba Esai & Perancang Utama Arsitektur Sistem Web (*Quantitative Engine, UI/UX, 3D WebGL, Event Study Econometrics*)
- **Putra Pangeran Jeremia** — Peneliti Utama Kebijakan Moneter, Transmisi Pasar Modal & Tata Kelola Kelembagaan (*BI Policy Mix, IMF IPF, Cross-Agency Governance*)

## Menjalankan Secara Lokal

```bash
npm install
npm test
npm run dev
```

## Deploy Langsung ke Vercel
Repositori ini telah dikonfigurasi penuh dengan [`vercel.json`](./vercel.json) (`framework: "vite"`, `outputDirectory: "dist"`, SPA rewrites, dan HTTP security headers):
1. Buka [Vercel Dashboard](https://vercel.com/new) → **Import Git Repository** → pilih `Bikzrtss/Monetary-Sovereign-Equilibrium`.
2. Vercel otomatis mendeteksi `Vite` + `npm run build` → klik **Deploy**.
3. Atau via Vercel CLI: `npx vercel --prod`.

> **Catatan Kepatuhan Lomba:** Prototipe ini merupakan karya akademik independen (bukan layanan resmi Bank Indonesia, OJK, BEI, KSEI, IMF, atau MSCI). Harap perhatikan ketentuan publikasi panitia sebelum mengumumkan tautan publik secara luas.
