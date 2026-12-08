import { createContext, useCallback, useContext, useMemo, useReducer } from 'react';
import { DEFAULT_SCENARIO, RANGES, LABELS, MODEL_VERSION, simulate, validate, effectiveConversion } from './simulator.js';
import { clock, num } from './format.js';

const Ctx = createContext(null);

const UNIT = {
  assetsUsdBn: ' M USD',
  weightPct: '%',
  reductionPct: '%',
  conversionPct: '%',
  transferPct: '%',
  horizonSessions: ' sesi',
  spotVolumeUsdBn: ' M USD/hr',
  fxIdrPerUsd: ' Rp/USD',
  rateShockBps: ' bps',
  liquidityIndex: '',
  kappaRate: ' pp',
  kappaLiq: ' pp',
};

function entry(level, text) {
  return { id: Math.random().toString(36).slice(2), t: clock(), level, text };
}

function reducer(state, action) {
  switch (action.type) {
    case 'set': {
      const { key, value } = action;
      const [lo, hi] = RANGES[key] ?? [-Infinity, Infinity];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi) return state;
      if (state.params[key] === value) return state;
      const params = { ...state.params, [key]: value };
      return { ...state, params, log: pushLog(state.log, logFor(params, key, value), action.quiet) };
    }
    case 'patch': {
      const params = { ...state.params, ...action.patch };
      if (Object.keys(validate(params)).length) return state;
      return { ...state, params, log: pushLog(state.log, entry('cmd', action.label ?? 'scenario := patch'), false) };
    }
    case 'mode': {
      const params = { ...state.params, mode: action.mode };
      return {
        ...state,
        params,
        log: pushLog(
          state.log,
          entry(
            'sys',
            action.mode === 'eksplorasi'
              ? 'MODE := EKSPLORASI · elastisitas ilustratif aktif (κi, κL)'
              : 'MODE := ESAI V8 · identitas E=U+T+D & rasio IPL',
          ),
          false,
        ),
      };
    }
    case 'reset':
      return {
        ...state,
        params: { ...DEFAULT_SCENARIO },
        log: pushLog(
          state.log,
          entry('sys', 'RESET → baseline esai V8 (A=1.400; w=0,4; r_idx=100; q=70; p_tr=50; h=20)'),
          false,
        ),
      };
    case 'log':
      return { ...state, log: [entry(action.level ?? 'info', action.text), ...state.log].slice(0, 60) };
    default:
      return state;
  }
}

function logFor(params, key, value) {
  const out = simulate(params);
  const q = params.mode === 'eksplorasi' ? ` q_eff=${num(out.qEffPct, 1)}%` : '';
  return entry(
    'cmd',
    `${LABELS[key].split(' · ')[0]} := ${num(value, key === 'weightPct' ? 2 : 0)}${UNIT[key]}  →  E=${num(out.exposureUsdBn)} F=${num(out.conversionUsdBn)} U=${num(out.unconvertedUsdBn)} T=${num(out.transferUsdBn)} D=${num(out.fxNotTransferredUsdBn)} IPL=${num(out.iplPct)}%${q}`,
  );
}

let lastQuiet = 0;
function pushLog(log, e, quiet) {
  const now = performance.now();
  if (quiet && now - lastQuiet < 140) {
    return [e, ...log.slice(1)];
  }
  lastQuiet = now;
  return [e, ...log].slice(0, 60);
}

const initial = {
  params: { ...DEFAULT_SCENARIO },
  log: [
    entry('sys', `SIRKUIT RUPIAH v${MODEL_VERSION} (V8 Final Precision Audit) · mesin lokal E/F/U/T/D + IPL`),
    entry('sys', 'Snapshot faktual bertanggal 07-12-2026 · sumber: Bank Indonesia, MSCI (Jan/Jun/Okt), BEI, OJK, IMF'),
    entry('warn', 'Semua keluaran = SIMULASI HIPOTETIS. IPL adalah rasio volume spot, bukan probabilitas krisis.'),
  ],
};

export function ScenarioProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const out = useMemo(() => simulate(state.params), [state.params]);
  const set = useCallback((key, value, quiet = true) => dispatch({ type: 'set', key, value, quiet }), []);
  const patch = useCallback((p, label) => dispatch({ type: 'patch', patch: p, label }), []);
  const setMode = useCallback((mode) => dispatch({ type: 'mode', mode }), []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);
  const log = useCallback((text, level) => dispatch({ type: 'log', text, level }), []);
  const value = useMemo(
    () => ({ params: state.params, out, logLines: state.log, set, patch, setMode, reset, log, qEff: effectiveConversion(state.params) }),
    [state, out, set, patch, setMode, reset, log],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useScenario() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useScenario harus di dalam ScenarioProvider');
  return v;
}
