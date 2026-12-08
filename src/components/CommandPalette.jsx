import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useScenario } from '../lib/store.jsx';
import { DEFAULT_SCENARIO, MODEL_VERSION } from '../lib/simulator.js';
import { downloadCsv } from '../lib/csv.js';
import { SNAPSHOT } from '../data/snapshot.js';
import { Kbd } from './ui.jsx';
import { useLang } from '../lib/i18n.jsx';

export default function CommandPalette({ anonymousMode, onToggleAnonymous }) {
  const { lang, isEn, toggleLang } = useLang();
  const { params, out, patch, setMode, reset, log } = useScenario();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('cmd');
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
        setTab('cmd');
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onCustom = (e) => {
      setTab(e.detail?.tab === 'json' ? 'json' : 'cmd');
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('sirkuit:palette', onCustom);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('sirkuit:palette', onCustom);
    };
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 20);
    else setQuery('');
  }, [open]);

  const actions = useMemo(
    () => [
      {
        id: 'lang-switch',
        group: isEn ? 'Language' : 'Bahasa',
        title: isEn ? 'Switch interface language → Bahasa Indonesia (ID)' : 'Ganti bahasa antarmuka → English (EN)',
        run: () => { toggleLang(); log(`LANG := ${lang === 'id' ? 'EN' : 'ID'}`); },
      },
      {
        id: 'sc-base',
        group: isEn ? 'Scenario' : 'Skenario',
        title: isEn ? 'Load Essay Baseline (r=100%, q=70%, E=$5.60B, F=$3.92B)' : 'Muat Baseline Naskah Esai (r=100%, q=70%, E=5,60M, F=3,92M)',
        run: () => reset(),
      },
      {
        id: 'sc-25',
        group: isEn ? 'Scenario' : 'Skenario',
        title: isEn ? 'Limited Preset: Weight Reduction r = 25% (F = $0.98B)' : 'Preset Terbatas: Pengurangan Bobot r = 25% (F = US$0,98 M)',
        run: () => { setMode('esai'); patch({ reductionPct: 25, conversionPct: 70 }, 'PALETTE → r=25%'); },
      },
      {
        id: 'sc-50',
        group: isEn ? 'Scenario' : 'Skenario',
        title: isEn ? 'Moderate Preset: Weight Reduction r = 50% (F = $1.96B)' : 'Preset Menengah: Pengurangan Bobot r = 50% (F = US$1,96 M)',
        run: () => { setMode('esai'); patch({ reductionPct: 50, conversionPct: 70 }, 'PALETTE → r=50%'); },
      },
      {
        id: 'sc-sbn',
        group: isEn ? 'Scenario' : 'Skenario',
        title: isEn ? 'Strong Domestic SBN/SRBI Retention (r=100%, q=40%)' : 'Rotasi Domestik SBN/SRBI Kuat (r=100%, q=40%)',
        run: () => { setMode('esai'); patch({ reductionPct: 100, conversionPct: 40 }, 'PALETTE → q=40%'); },
      },
      {
        id: 'sc-hike',
        group: isEn ? 'Explore' : 'Eksplorasi',
        title: isEn ? 'Explore Test: +50 bps Policy Rate Shock (E unchanged, q_eff drops)' : 'Uji Eksplorasi: Kenaikan BI-Rate +50 bps (E tetap, q_eff turun)',
        run: () => { setMode('eksplorasi'); patch({ mode: 'eksplorasi', rateShockBps: 50, liquidityIndex: 100 }, 'PALETTE → +50bps'); },
      },
      {
        id: 'sc-liq',
        group: isEn ? 'Explore' : 'Eksplorasi',
        title: isEn ? 'Explore Test: Global Liquidity Crunch (L = 45)' : 'Uji Eksplorasi: Pengetatan Likuiditas Global (L = 45)',
        run: () => { setMode('eksplorasi'); patch({ mode: 'eksplorasi', rateShockBps: 0, liquidityIndex: 45 }, 'PALETTE → L=45'); },
      },
      {
        id: 'insp-json',
        group: 'Audit',
        title: isEn ? 'Inspect Raw JSON & Mathematical Formula Model' : 'Inspeksi Raw JSON & Model Rumus Matematika',
        keepOpen: true,
        run: () => setTab('json'),
      },
      {
        id: 'exp-csv',
        group: 'Audit',
        title: isEn ? 'Download Simulation Results as CSV (UTF-8)' : 'Unduh Hasil Simulasi sebagai CSV (UTF-8)',
        run: () => { downloadCsv(params); log('CSV exported via Command Palette'); },
      },
      {
        id: 'anon',
        group: isEn ? 'Compliance' : 'Kepatuhan',
        title: isEn
          ? `Toggle Blind-Review Mode (currently: ${anonymousMode ? 'ON' : 'OFF'})`
          : `Ubah Mode Penjurian Anonim (saat ini: ${anonymousMode ? 'AKTIF' : 'NONAKTIF'})`,
        run: () => onToggleAnonymous(),
      },
      ...[
        ['simulator', '§00 Stress-Test Simulator', '§00 Stress-Test Simulator'],
        ['urgensi', '§01 Kronologi & Snapshot', '§01 Chronology & Snapshot'],
        ['transmisi', '§02 Alur Transmisi', '§02 Transmission Flow'],
        ['diagnosis', '§03 Osiloskop Diagnosis', '§03 Diagnostic Oscilloscope'],
        ['kontagion', '§04 Peta Kontagion', '§04 Contagion Map'],
        ['telemetri', '§05 Bento Telemetry HUD', '§05 Bento Telemetry HUD'],
        ['ekspektasi', '§06 Instrumen 3D WebGL', '§06 3D WebGL Manifold'],
        ['kebijakan', '§07 Policy Explorer & Umpan Balik', '§07 Policy Explorer & Feedback Loop'],
        ['metodologi', '§08 Metodologi & Daftar Pustaka', '§08 Methodology & References'],
        ['tim', '§09 Kartu 3D Struktur Tim & Perancang Web', '§09 3D Sovereign Team Cards'],
      ].map(([id, lId, lEn]) => ({
        id: `nav-${id}`,
        group: isEn ? 'Navigate' : 'Navigasi',
        title: isEn ? `Jump to ${lEn}` : `Lompat ke ${lId}`,
        run: () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }),
      })),
    ],
    [anonymousMode, isEn, lang, log, onToggleAnonymous, params, patch, reset, setMode, toggleLang],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => `${a.group} ${a.title}`.toLowerCase().includes(q));
  }, [actions, query]);

  useEffect(() => setCursor(0), [query, tab]);

  const onListKey = (e) => {
    if (tab !== 'cmd' || !filtered.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => (c + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => (c - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = filtered[cursor];
      if (item) {
        item.run();
        if (!item.keepOpen) setOpen(false);
      }
    }
  };

  const rawPayload = useMemo(
    () =>
      JSON.stringify(
        {
          platform: 'SIRKUIT RUPIAH — Monetary Sovereign Equilibrium',
          engine: `SIRKUIT_RUPIAH_DETERMINISTIC_v${MODEL_VERSION}`,
          language: lang.toUpperCase(),
          disclaimer: 'Hypothetical academic simulation. Not official BI/MSCI estimate or FX forecast.',
          formulas: {
            E_exposureUsdBn: 'A * (w / 100) * (r_idx / 100)',
            q_eff_esai: 'q',
            q_eff_eksplorasi: 'clamp(q - kappaRate*(rateShockBps/100) + kappaLiq*((100 - liquidityIndex)/100), 0, 100)',
            F_conversionUsdBn: 'E * (q_eff / 100)',
            U_unconvertedUsdBn: 'E - F',
            T_transferUsdBn: 'F * (p_tr / 100)',
            D_fxNotTransferredUsdBn: 'F - T',
            identity: 'E = U + T + D (0 <= T <= F <= E)',
            dF_dq_usdBn_per_unit: 'A * (w / 100) * (r_idx / 100)  [+US$56M per 1 pp q at baseline]',
            IPL_pct: 'F / (h * V_spot) * 100  [V_spot = 6.669 USD B/day; ratio, not crisis probability]',
            equivalentIdrTn: 'F * fxIdrPerUsd / 1000',
          },
          baselineDefaults: DEFAULT_SCENARIO,
          activeInput: params,
          computedOutput: out,
          historicalSnapshotMeta: { asOf: SNAPSHOT.asOf, source: SNAPSHOT.source },
        },
        null,
        2,
      ),
    [params, out, lang],
  );

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-20 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command Palette SIRKUIT RUPIAH"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.22 }}
            className="panel panel-corners w-full max-w-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={onListKey}
          >
            <div className="flex items-center justify-between border-b hairline px-4 py-2.5">
              <div className="flex gap-2">
                {[
                  ['cmd', isEn ? 'Commands & Scenarios' : 'Perintah & Skenario'],
                  ['json', isEn ? 'Raw JSON & Formulas' : 'Raw JSON & Rumus'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`px-2.5 py-1 font-mono text-[10.5px] uppercase ${
                      tab === id ? 'bg-emerald text-void font-bold' : 'text-mute hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button onClick={() => setOpen(false)} className="font-mono text-[10px] text-dim hover:text-ink">
                {isEn ? 'CLOSE' : 'TUTUP'} <Kbd>Esc</Kbd>
              </button>
            </div>

            {tab === 'cmd' ? (
              <>
                <div className="border-b hairline px-4 py-2.5">
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={isEn ? 'Search scenarios, sections, language, CSV, JSON...' : 'Ketik skenario, bagian halaman, bahasa, CSV, atau JSON...'}
                    className="w-full bg-transparent font-mono text-sm text-ink placeholder:text-dim outline-none"
                  />
                </div>
                <ul className="max-h-[360px] overflow-y-auto divide-y divide-hair/50 scrollbar-thin">
                  {filtered.map((item, idx) => (
                    <li key={item.id}>
                      <button
                        onClick={() => {
                          item.run();
                          if (!item.keepOpen) setOpen(false);
                        }}
                        onPointerEnter={() => setCursor(idx)}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left font-mono text-xs ${
                          cursor === idx ? 'bg-emerald/10 text-ink' : 'text-mute'
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        <span className="shrink-0 text-[10px] uppercase text-cobalt">{item.group}</span>
                      </button>
                    </li>
                  ))}
                  {!filtered.length ? (
                    <li className="px-4 py-6 text-center font-mono text-xs text-dim">
                      {isEn ? 'No matching command.' : 'Tidak ada perintah yang cocok.'}
                    </li>
                  ) : null}
                </ul>
              </>
            ) : (
              <div className="p-4">
                <pre className="crt max-h-[380px] overflow-auto p-3 font-mono text-[11px] leading-relaxed text-emerald scrollbar-thin">
                  {rawPayload}
                </pre>
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
