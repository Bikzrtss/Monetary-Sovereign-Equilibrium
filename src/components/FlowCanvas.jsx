import { useEffect, useRef } from 'react';
import { setupCanvas, useSize, useVisible, usePrefersReducedMotion } from '../lib/hooks.js';

const C = {
  emerald: [0, 245, 160],
  vermilion: [255, 42, 95],
  cobalt: [41, 121, 255],
  amber: [255, 184, 0],
};
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}

/**
 * Kanvas aliran partikel: eksposur E keluar dari pasar saham Indonesia,
 * bercabang di simpul q: sebagian dikonversi ke valas (vermilion),
 * sisanya tetap dalam aset rupiah (emerald). Arus balik (cobalt) hanya
 * tampil di mode eksplorasi sebagai ilustrasi kualitatif likuiditas global.
 */
export default function FlowCanvas({ exposure, qEff, mode, liquidity, rateShock, maxExposure = 8, lang = 'id' }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const size = useSize(wrap);
  const visible = useVisible(wrap);
  const reduced = usePrefersReducedMotion();
  const live = useRef({});
  live.current = { exposure, qEff, mode, liquidity, rateShock, maxExposure, lang };

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !size.w || !size.h) return;
    const { w, h } = size;
    const ctx = setupCanvas(cv, w, h);
    const narrow = w < 560;
    const P = {
      src: [w * (narrow ? 0.14 : 0.16), h * 0.5],
      fork: [w * 0.52, h * 0.5],
      usd: [w * (narrow ? 0.88 : 0.86), h * 0.2],
      idr: [w * (narrow ? 0.88 : 0.86), h * 0.8],
      dm: [w * 1.02, h * 0.04],
    };
    const parts = [];
    let acc = 0;
    let accIn = 0;
    let last = performance.now();
    let raf = 0;
    let fillUsd = 0;
    let fillIdr = 0;

    const spawn = (kind) => {
      const spread = (Math.random() - 0.5) * h * 0.34;
      parts.push({
        kind,
        t: 0,
        speed: 0.28 + Math.random() * 0.22,
        o1: spread,
        o2: (Math.random() - 0.5) * h * 0.12,
        size: 0.8 + Math.random() * 1.6,
      });
    };

    const drawNode = (p, label, sub, col, r) => {
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(col, 0.25);
      ctx.beginPath();
      ctx.arc(p[0], p[1], r + 7, 0, Math.PI * 2);
      ctx.stroke();
      // crosshair ticks
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(p[0] + dx * (r + 10), p[1] + dy * (r + 10));
        ctx.lineTo(p[0] + dx * (r + 16), p[1] + dy * (r + 16));
      }
      ctx.stroke();
      ctx.fillStyle = rgba(col, 0.95);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = p[0] > w * 0.7 ? 'right' : 'left';
      const lx = p[0] > w * 0.7 ? p[0] + r : p[0] - r;
      const ly = p[1] < h * 0.5 ? p[1] - r - 22 : p[1] + r + 26;
      ctx.fillText(label, lx, ly);
      ctx.fillStyle = 'rgba(138,150,168,0.9)';
      ctx.font = '9px "JetBrains Mono", monospace';
      ctx.fillText(sub, lx, ly + 12);
    };

    const pathPoint = (pt) => {
      const { src, fork, usd, idr, dm } = P;
      if (pt.kind === 'in') {
        return bez(dm, [w * 0.7, -h * 0.1], [w * 0.3, h * 0.05 + pt.o2], src, pt.t);
      }
      if (pt.t < 1) {
        return bez(src, [src[0] + w * 0.12, src[1] + pt.o1], [fork[0] - w * 0.14, fork[1] + pt.o1 * 0.3], fork, pt.t);
      }
      const dst = pt.kind === 'usd' ? usd : idr;
      const t2 = pt.t - 1;
      return bez(fork, [fork[0] + w * 0.12, fork[1] + pt.o2], [dst[0] - w * 0.16, dst[1] + pt.o2 * 0.5], dst, t2);
    };

    const staticFrame = () => {
      const s = live.current;
      ctx.clearRect(0, 0, w, h);
      const k = Math.min(1, s.exposure / s.maxExposure);
      const q = s.qEff / 100;
      ctx.lineCap = 'round';
      const seg = (from, c1, c2, to, col, lw) => {
        ctx.strokeStyle = rgba(col, 0.75);
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(...from);
        ctx.bezierCurveTo(...c1, ...c2, ...to);
        ctx.stroke();
      };
      seg(P.src, [P.src[0] + w * 0.12, P.src[1]], [P.fork[0] - w * 0.14, P.fork[1]], P.fork, C.amber, 1 + 18 * k);
      seg(P.fork, [P.fork[0] + w * 0.12, P.fork[1]], [P.usd[0] - w * 0.16, P.usd[1]], P.usd, C.vermilion, 1 + 18 * k * q);
      seg(P.fork, [P.fork[0] + w * 0.12, P.fork[1]], [P.idr[0] - w * 0.16, P.idr[1]], P.idr, C.emerald, 1 + 18 * k * (1 - q));
      nodes();
    };

    const nodes = () => {
      const s = live.current;
      const en = s.lang === 'en';
      drawNode(P.src, en ? 'INDONESIAN EQUITIES' : 'SAHAM INDONESIA', en ? 'MSCI EM · exposure E = U+T+D' : 'MSCI EM · eksposur E = U+T+D', C.amber, 16);
      drawNode(P.usd, en ? 'FX CONVERSION (F = T+D)' : 'KONVERSI VALAS (F = T+D)', 'F = E·q → T (transfer) + D', C.vermilion, 12);
      drawNode(P.idr, en ? 'UNCONVERTED (U = E−F)' : 'BELUM DIKONVERSI (U = E−F)', en ? 'IDR cash / local placement' : 'kas IDR / penempatan domestik', C.emerald, 12);
      // fork diamond
      const f = P.fork;
      ctx.save();
      ctx.translate(f[0], f[1]);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = rgba(C.amber, 0.95);
      ctx.strokeRect(-8, -8, 16, 16);
      ctx.restore();
      ctx.fillStyle = 'rgba(232,236,242,0.95)';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`q_eff ${en ? s.qEff.toFixed(1) : s.qEff.toFixed(1).replace('.', ',')}%`, f[0], f[1] - 22);
      if (s.mode === 'eksplorasi' && s.rateShock !== 0) {
        const up = s.rateShock > 0;
        ctx.strokeStyle = rgba(up ? C.emerald : C.vermilion, 0.6);
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(f[0] + 26, f[1] - h * 0.22);
        ctx.lineTo(f[0] + 26, f[1] + h * 0.22);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(up ? C.emerald : C.vermilion, 0.9);
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(`Δi ${up ? '+' : ''}${s.rateShock} bps`, f[0] + 26, f[1] + h * 0.22 + 14);
      }
      if (s.mode === 'eksplorasi') {
        ctx.textAlign = 'right';
        ctx.fillStyle = rgba(C.cobalt, 0.9);
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillText(en ? 'RETURN FLOW · global liquidity (qualitative)' : 'ARUS BALIK · likuiditas global (kualitatif)', w - 12, 16);
      }
      // reservoir bars
      const bw = 4;
      const maxH = h * 0.22;
      ctx.fillStyle = rgba(C.vermilion, 0.18);
      ctx.fillRect(P.usd[0] + 22, P.usd[1] - maxH / 2, bw, maxH);
      ctx.fillStyle = rgba(C.vermilion, 0.9);
      ctx.fillRect(P.usd[0] + 22, P.usd[1] + maxH / 2 - maxH * fillUsd, bw, maxH * fillUsd);
      ctx.fillStyle = rgba(C.emerald, 0.18);
      ctx.fillRect(P.idr[0] + 22, P.idr[1] - maxH / 2, bw, maxH);
      ctx.fillStyle = rgba(C.emerald, 0.9);
      ctx.fillRect(P.idr[0] + 22, P.idr[1] + maxH / 2 - maxH * fillIdr, bw, maxH * fillIdr);
    };

    const grid = () => {
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < w; x += 48) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = 0; y < h; y += 48) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();
    };

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = live.current;
      const k = Math.min(1.4, s.exposure / s.maxExposure);
      const q = s.qEff / 100;
      fillUsd += (Math.min(1, k * q) - fillUsd) * 0.06;
      fillIdr += (Math.min(1, k * (1 - q)) - fillIdr) * 0.06;

      acc += dt * 150 * k;
      while (acc > 1 && parts.length < 900) {
        acc -= 1;
        spawn(Math.random() < q ? 'usd' : 'idr');
      }
      if (s.mode === 'eksplorasi') {
        accIn += dt * 40 * (s.liquidity / 100);
        while (accIn > 1 && parts.length < 900) {
          accIn -= 1;
          spawn('in');
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
      grid();

      // guide paths
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.moveTo(...P.src);
      ctx.lineTo(...P.fork);
      ctx.moveTo(...P.fork);
      ctx.lineTo(...P.usd);
      ctx.moveTo(...P.fork);
      ctx.lineTo(...P.idr);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const pt = parts[i];
        const span = pt.kind === 'in' ? 1 : 2;
        pt.t += dt * pt.speed;
        if (pt.t >= span) {
          parts.splice(i, 1);
          continue;
        }
        const [x, y] = pathPoint(pt);
        const col = pt.kind === 'in' ? C.cobalt : pt.t < 1 ? C.amber : pt.kind === 'usd' ? C.vermilion : C.emerald;
        const prev = pathPoint({ ...pt, t: Math.max(0, pt.t - 0.035) });
        ctx.strokeStyle = rgba(col, 0.35);
        ctx.lineWidth = pt.size;
        ctx.beginPath();
        ctx.moveTo(prev[0], prev[1]);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = rgba(col, 0.95);
        ctx.fillRect(x - pt.size / 2, y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalCompositeOperation = 'source-over';
      nodes();
      raf = requestAnimationFrame(frame);
    };

    if (reduced || !visible) {
      fillUsd = Math.min(1, live.current.exposure / live.current.maxExposure * live.current.qEff / 100);
      fillIdr = Math.min(1, live.current.exposure / live.current.maxExposure * (1 - live.current.qEff / 100));
      staticFrame();
      return undefined;
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, visible, reduced, reduced ? `${exposure}-${qEff}-${mode}` : '']);

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvas}
        className="block max-w-full"
        role="img"
        aria-label={`Ilustrasi aliran: eksposur ${exposure.toFixed(2)} miliar USD, ${qEff.toFixed(1)} persen dikonversi ke valas.`}
      />
    </div>
  );
}
