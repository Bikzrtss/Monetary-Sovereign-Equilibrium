/**
 * Graf kontagion konseptual (Bilingual ID / EN).
 */
export const GROUPS = {
  trigger: { color: '#FFB800', label: 'Pemicu', labelEn: 'Shock Trigger' },
  market: { color: '#E8ECF2', label: 'Pasar', labelEn: 'Financial Market' },
  policy: { color: '#00F5A0', label: 'Instrumen kebijakan', labelEn: 'Policy Instrument' },
  real: { color: '#FF2A5F', label: 'Sektor riil', labelEn: 'Real Economy' },
  frame: { color: '#2979FF', label: 'Kerangka / global', labelEn: 'Global / Framework' },
};

export const NODES = [
  { id: 'msci', label: 'Reklasifikasi MSCI', labelEn: 'MSCI Reclassification', group: 'trigger', r: 15, desc: 'Usulan EM → Standalone. Mengubah bobot acuan, bukan fundamental.', descEn: 'EM → Standalone proposal. Shifts benchmark weight, not domestic productivity.' },
  { id: 'usd', label: 'Dolar global / suku bunga AS', labelEn: 'Global USD / US Yields', group: 'frame', r: 12, desc: 'Guncangan global: penguatan dolar (DXY) dan lonjakan VIX.', descEn: 'Global financial cycle shock: stronger DXY and elevated VIX.' },
  { id: 'infl', label: 'Fundamental domestik', labelEn: 'Domestic Fundamentals', group: 'trigger', r: 12, desc: 'Inflasi persisten, defisit eksternal, atau prospek laba memburuk.', descEn: 'Persistent inflation, external deficit, or weakening corporate earnings.' },
  { id: 'imf', label: 'IMF · Integrated Policy Framework', labelEn: 'IMF · Integrated Policy Framework', group: 'frame', r: 11, desc: 'Kerangka pemilihan instrumen menurut jenis guncangan & friksi pasar.', descEn: 'Analytical framework calibrating policy tools to shock nature & market frictions.' },
  { id: 'passive', label: 'Dana pasif (benchmark)', labelEn: 'Passive Index Funds', group: 'market', r: 10, desc: 'Wajib mengikuti komposisi indeks — benchmark effect.', descEn: 'Mandated to track benchmark weights — mechanical rebalancing.' },
  { id: 'active', label: 'Dana aktif / ekspektasi', labelEn: 'Active Funds / Expectations', group: 'market', r: 10, desc: 'Mengurangi eksposur karena persepsi risiko; sumber spiral.', descEn: 'De-risking driven by sentiment; primary catalyst of expectation spirals.' },
  { id: 'ihsg', label: 'IHSG', labelEn: 'JCI (IHSG)', group: 'market', r: 11, desc: 'Harga saham domestik menyerap tekanan jual awal.', descEn: 'Domestic equity index absorbs initial liquidation shock.' },
  { id: 'sell', label: 'Jual bersih asing', labelEn: 'Foreign Equity Net Sell', group: 'market', r: 10, desc: 'Penjualan saham ≠ arus modal keluar valas.', descEn: 'Equity net selling ≠ automatic FX capital outflow.' },
  { id: 'rotate', label: 'Belum dikonversi (1−q)', labelEn: 'Unconverted IDR (1−q)', group: 'market', r: 9, desc: 'Bagian 1−q dalam horizon 20 hari: kas rupiah kustodian, transfer domestik, atau rotasi aset rupiah (SBN/SRBI) sesuai mandat — bukan otomatis seluruhnya SBN/SRBI.', descEn: 'Unconverted share (1−q) over 20-day horizon: custodian IDR cash, domestic transfer, or rotation into IDR assets (SBN/SRBI) per mandate—not automatically all SBN/SRBI.' },
  { id: 'fxd', label: 'Permintaan valas bersih', labelEn: 'Net FX Demand', group: 'market', r: 11, desc: 'Bagian q yang dikonversi, dikurangi transaksi lawan & DHE.', descEn: 'Converted fraction q, net of offsetting inflows & export receipts.' },
  { id: 'idr', label: 'USD/IDR', labelEn: 'USD/IDR Exchange Rate', group: 'market', r: 14, desc: 'Titik temu semua tekanan. Diagnosis menentukan ketepatan respons.', descEn: 'Convergence node of all shocks. Diagnosis dictates policy mix.' },
  { id: 'vol', label: 'Volatilitas kurs', labelEn: 'FX Volatility', group: 'market', r: 9, desc: 'Umpan balik ke ekspektasi — penutup spiral kepanikan.', descEn: 'Feeds back into risk perception — closing the panic spiral.' },
  { id: 'sbn', label: 'Imbal hasil SBN', labelEn: 'SBN Bond Yields', group: 'market', r: 9, desc: 'Biaya pembiayaan pemerintah & acuan pasar surat utang.', descEn: 'Sovereign financing cost and local fixed-income benchmark.' },
  { id: 'birate', label: 'BI-Rate', labelEn: 'BI-Rate', group: 'policy', r: 11, desc: 'Untuk ekspektasi inflasi & fundamental; tidak membatalkan rebalancing indeks.', descEn: 'Anchors inflation & yield spreads; cannot halt passive index exits.' },
  { id: 'fxi', label: 'Triple Intervention (spot·DNDF·SBN)', labelEn: 'Triple Intervention (Spot·DNDF·SBN)', group: 'policy', r: 11, desc: 'Untuk gangguan likuiditas pasar; DNDF berpenyelesaian rupiah acuan JISDOR (bukan penyerahan USD fisik), namun tetap memiliki risiko harga & neraca.', descEn: 'Targets market liquidity disorder; DNDF is cash-settled in IDR referencing JISDOR (not physical spot USD), yet carries pricing & balance-sheet risks.' },
  { id: 'srbi', label: 'Operasi moneter (SRBI/SVBI)', labelEn: 'Monetary Ops (SRBI/SVBI)', group: 'policy', r: 9, desc: 'Opsi instrumen rupiah pro-pasar sesuai mandat investor; membawa biaya bunga sterilisasi & risiko jatuh tempo (rollover).', descEn: 'Pro-market IDR instrument option per investor mandate; entails sterilization interest costs & rollover risks.' },
  { id: 'comm', label: 'Komunikasi & data pasar', labelEn: 'Communication & Market Data', group: 'policy', r: 9, desc: 'Memisahkan sinyal teknis dari fundamental — memutus spiral.', descEn: 'Separates technical index noise from fundamentals — breaks spirals.' },
  { id: 'reserves', label: 'Cadangan devisa', labelEn: 'FX Reserves', group: 'real', r: 9, desc: 'Kapasitas penyangga stabilisasi; terbatas & berbiaya.', descEn: 'Stabilization buffer; finite capacity with opportunity cost.' },
  { id: 'impinfl', label: 'Inflasi impor', labelEn: 'Imported Inflation', group: 'real', r: 9, desc: 'Pass-through kurs ke harga bahan baku impor.', descEn: 'Exchange-rate pass-through to imported industrial inputs.' },
  { id: 'credit', label: 'Biaya kredit', labelEn: 'Credit & Borrowing Cost', group: 'real', r: 9, desc: 'Cicilan bunga mengambang & pembiayaan investasi baru.', descEn: 'Floating-rate loan servicing and SME investment financing.' },
  { id: 'firms', label: 'Korporasi utang valas', labelEn: 'FX-Indebted Corporates', group: 'real', r: 9, desc: 'Kewajiban valas korporasi (diatur prinsip KPPK BI).', descEn: 'Corporate FX liabilities (regulated under BI KPPK hedging rules).' },
  { id: 'hh', label: 'Daya beli rumah tangga', labelEn: 'Household Purchasing Power', group: 'real', r: 10, desc: 'Ujung transmisi makroekonomi ke kesejahteraan masyarakat.', descEn: 'Terminal transmission node to household real income.' },
];

export const EDGES = [
  ['msci', 'passive', 'p'],
  ['msci', 'active', 'p'],
  ['passive', 'ihsg', 'p'],
  ['active', 'ihsg', 'p'],
  ['ihsg', 'sell', 'p'],
  ['sell', 'fxd', 'p'],
  ['sell', 'rotate', 's'],
  ['fxd', 'idr', 'p'],
  ['usd', 'idr', 'p'],
  ['usd', 'sbn', 'p'],
  ['infl', 'idr', 'p'],
  ['infl', 'birate', 'i'],
  ['idr', 'vol', 'p'],
  ['vol', 'active', 'p'],
  ['idr', 'impinfl', 'p'],
  ['idr', 'firms', 'p'],
  ['impinfl', 'hh', 'p'],
  ['credit', 'hh', 'p'],
  ['firms', 'credit', 'p'],
  ['birate', 'credit', 'p'],
  ['birate', 'impinfl', 's'],
  ['birate', 'rotate', 's'],
  ['fxi', 'fxd', 's'],
  ['fxi', 'reserves', 'p'],
  ['srbi', 'rotate', 's'],
  ['comm', 'active', 's'],
  ['imf', 'fxi', 'i'],
  ['imf', 'birate', 'i'],
  ['imf', 'comm', 'i'],
  ['rotate', 'sbn', 's'],
];

export const TRIGGERS = [
  { id: 'msci', label: 'Guncangan indeks', labelEn: 'Index Shock', tone: 'amber' },
  { id: 'usd', label: 'Guncangan global', labelEn: 'Global Shock', tone: 'cobalt' },
  { id: 'infl', label: 'Guncangan fundamental', labelEn: 'Fundamental Shock', tone: 'vermilion' },
];

export const SPIRAL = ['active', 'ihsg', 'sell', 'fxd', 'idr', 'vol', 'active'];
