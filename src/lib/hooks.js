import { useEffect, useRef, useState } from 'react';

const GLYPHS = '0123456789ABCDEF#%/<>[]{}=+-*$';

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const fn = (e) => setReduced(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return reduced;
}

/** Efek decoding "scramble" kinetik saat nilai berubah. */
export function useScramble(text, { duration = 420, enabled = true } = {}) {
  const [out, setOut] = useState(text);
  const raf = useRef(0);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!enabled || reduced) {
      setOut(text);
      return;
    }
    const target = String(text);
    const start = performance.now();
    cancelAnimationFrame(raf.current);
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const settled = Math.floor(p * target.length);
      let s = '';
      for (let i = 0; i < target.length; i++) {
        const ch = target[i];
        if (i < settled || ch === ' ' || ch === ',' || ch === '.') s += ch;
        else s += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      setOut(s);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [text, duration, enabled, reduced]);
  return out;
}

/** Jalankan callback rAF hanya saat elemen terlihat (hemat baterai, jaga 60fps). */
export function useVisible(ref, rootMargin = '120px') {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return visible;
}

/** Ukuran elemen responsif via ResizeObserver. */
export function useSize(ref) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setSize({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Canvas dengan skala DPR. */
export function setupCanvas(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export const SPRING = [0.16, 1, 0.3, 1];
