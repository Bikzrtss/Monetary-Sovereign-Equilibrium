import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const LangCtx = createContext(null);
const KEY = 'sirkuit_lang';

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'en' ? 'en' : 'id';
    } catch {
      return 'id';
    }
  });

  const setLang = useCallback((next) => {
    const val = next === 'en' ? 'en' : 'id';
    setLangState(val);
    try {
      localStorage.setItem(KEY, val);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next = prev === 'id' ? 'en' : 'id';
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'SIRKUIT RUPIAH — Monetary Sovereign Equilibrium Telemetry'
        : 'SIRKUIT RUPIAH — Monetary Sovereign Equilibrium';
  }, [lang]);

  const bi = useCallback((idVal, enVal) => (lang === 'en' ? enVal : idVal), [lang]);

  const value = useMemo(
    () => ({ lang, isEn: lang === 'en', setLang, toggleLang, bi }),
    [lang, setLang, toggleLang, bi],
  );

  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export function useLang() {
  const v = useContext(LangCtx);
  if (!v) throw new Error('useLang harus dipakai di dalam LangProvider');
  return v;
}
