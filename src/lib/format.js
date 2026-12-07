const cache = new Map();

function fmt(digits, lang = 'id') {
  const locale = lang === 'en' ? 'en-US' : 'id-ID';
  const key = `${locale}:${digits}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    );
  }
  return cache.get(key);
}

export const num = (x, d = 2, lang = 'id') => (Number.isFinite(x) ? fmt(d, lang).format(x) : '—');
export const usdBn = (x, d = 2, lang = 'id') =>
  lang === 'en' ? `$${num(x, d, 'en')}B` : `US$${num(x, d, 'id')} M`;
export const pct = (x, d = 1, lang = 'id') => `${num(x, d, lang)}%`;
export const idrTn = (x, d = 2, lang = 'id') =>
  lang === 'en' ? `IDR ${num(x, d, 'en')}T` : `Rp${num(x, d, 'id')} T`;

export function clock(date = new Date()) {
  return date.toLocaleTimeString('id-ID', { hour12: false });
}
