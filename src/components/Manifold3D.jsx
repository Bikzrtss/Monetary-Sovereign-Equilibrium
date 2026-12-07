import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useScenario } from '../lib/store.jsx';
import { num } from '../lib/format.js';
import { Panel, PanelHead, StatusBadge, TeleSlider } from './ui.jsx';
import { useSize, useVisible, usePrefersReducedMotion } from '../lib/hooks.js';
import { useLang } from '../lib/i18n.jsx';

export default function Manifold3D() {
  const { lang, isEn } = useLang();
  const { params, out, set, log } = useScenario();
  const wrapRef = useRef(null);
  const mountRef = useRef(null);
  const size = useSize(wrapRef);
  const visible = useVisible(wrapRef);
  const reduced = usePrefersReducedMotion();

  const [viewMode, setViewMode] = useState('surface');
  const [damping, setDamping] = useState(0.65);
  const [webglOk, setWebglOk] = useState(true);

  const rotRef = useRef({ yaw: 0.68, pitch: 0.44, dist: 4.5, dragging: false, lx: 0, ly: 0 });
  const liveRef = useRef({ params, out, viewMode, damping });
  liveRef.current = { params, out, viewMode, damping };

  const rebuildRef = useRef(null);
  const threeRef = useRef({ renderer: null, camera: null });

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglOk(false);
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    threeRef.current = { renderer, camera };

    const baseGroup = new THREE.Group();
    scene.add(baseGroup);

    const grid = new THREE.GridHelper(2.4, 12, 0x2a3445, 0x161d28);
    grid.position.y = -0.75;
    baseGroup.add(grid);

    const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(2.4, 1.5, 2.4));
    const boxFrame = new THREE.LineSegments(
      boxGeo,
      new THREE.LineBasicMaterial({ color: 0x243044, transparent: true, opacity: 0.65 }),
    );
    baseGroup.add(boxFrame);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const disposeGroup = (grp) => {
      while (grp.children.length) {
        const ch = grp.children.pop();
        ch.geometry?.dispose?.();
        if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose?.());
        else ch.material?.dispose?.();
      }
    };

    const buildScene = () => {
      disposeGroup(dynamicGroup);
      const { params: p, out: o, viewMode: vm, damping: dmp } = liveRef.current;

      if (vm === 'surface') {
        const seg = 28;
        const pos = [];
        const cols = [];
        const cLow = new THREE.Color(0x00f5a0);
        const cMid = new THREE.Color(0xc8ad75);
        const cHigh = new THREE.Color(0xff2a5f);
        const tmp = new THREE.Color();

        const mapPt = (rFrac, qFrac) => {
          const x = (rFrac - 0.5) * 2.4;
          const z = (qFrac - 0.5) * 2.4;
          const hFrac = rFrac * qFrac;
          const y = -0.75 + hFrac * 1.45;
          return [x, y, z, hFrac];
        };

        const idxGrid = [];
        for (let i = 0; i <= seg; i++) {
          idxGrid[i] = [];
          for (let j = 0; j <= seg; j++) {
            const [x, y, z, hFrac] = mapPt(i / seg, j / seg);
            idxGrid[i][j] = pos.length / 3;
            pos.push(x, y, z);
            if (hFrac < 0.5) tmp.copy(cLow).lerp(cMid, hFrac * 2);
            else tmp.copy(cMid).lerp(cHigh, (hFrac - 0.5) * 2);
            cols.push(tmp.r, tmp.g, tmp.b);
          }
        }
        const indices = [];
        for (let i = 0; i < seg; i++) {
          for (let j = 0; j < seg; j++) {
            const a = idxGrid[i][j];
            const b = idxGrid[i + 1][j];
            const c = idxGrid[i + 1][j + 1];
            const d = idxGrid[i][j + 1];
            indices.push(a, b, d, b, c, d);
          }
        }
        const surfGeo = new THREE.BufferGeometry();
        surfGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        surfGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
        surfGeo.setIndex(indices);
        surfGeo.computeVertexNormals();

        dynamicGroup.add(
          new THREE.Mesh(
            surfGeo,
            new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.24, side: THREE.DoubleSide }),
          ),
        );
        dynamicGroup.add(
          new THREE.Mesh(
            surfGeo,
            new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.62 }),
          ),
        );

        const rU = p.reductionPct / 100;
        const qU = o.qEffPct / 100;
        const kIso = rU * qU;
        if (kIso > 0.01 && kIso < 0.99) {
          const isoPts = [];
          for (let s = 0; s <= 80; s++) {
            const rf = kIso + (1 - kIso) * (s / 80);
            const qf = Math.min(1, kIso / Math.max(0.001, rf));
            const [ix, iy, iz] = mapPt(rf, qf);
            isoPts.push(new THREE.Vector3(ix, iy + 0.012, iz));
          }
          dynamicGroup.add(
            new THREE.Line(new THREE.BufferGeometry().setFromPoints(isoPts), new THREE.LineBasicMaterial({ color: 0xffffff })),
          );
        }

        const [bx, by, bz] = mapPt(rU, qU);
        const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: 0x00f5a0 }));
        beacon.position.set(bx, by, bz);
        beacon.name = 'beacon';
        dynamicGroup.add(beacon);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.11, 0.135, 32),
          new THREE.MeshBasicMaterial({ color: 0x00f5a0, side: THREE.DoubleSide }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(bx, -0.748, bz);
        dynamicGroup.add(ring);

        const dropPts = [
          new THREE.Vector3(bx, by, bz), new THREE.Vector3(bx, -0.75, bz),
          new THREE.Vector3(bx, by, bz), new THREE.Vector3(-1.2, by, bz),
          new THREE.Vector3(bx, by, bz), new THREE.Vector3(bx, by, -1.2),
        ];
        dynamicGroup.add(
          new THREE.LineSegments(
            new THREE.BufferGeometry().setFromPoints(dropPts),
            new THREE.LineBasicMaterial({ color: 0x00f5a0, transparent: true, opacity: 0.75 }),
          ),
        );
      } else {
        const makeSpiral = (gamma, colHex, radius0) => {
          const pts = [];
          for (let i = 0; i <= 420; i++) {
            const t = (i / 420) * 14;
            const env = gamma >= 0 ? Math.exp(-gamma * t) : Math.min(1.15, 0.28 * Math.exp(-gamma * t));
            const ang = t * 2.35;
            pts.push(new THREE.Vector3(Math.cos(ang) * radius0 * env, -0.62 + Math.min(1.35, env * 0.95 + 0.08 * Math.sin(t * 4.7)), Math.sin(ang) * radius0 * env));
          }
          return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: colHex }));
        };
        dynamicGroup.add(makeSpiral(-0.085, 0xff2a5f, 0.95));
        dynamicGroup.add(makeSpiral(0.04 + dmp * 0.34, 0x00f5a0, 0.98));
        const eq = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: 0xc8ad75 }));
        eq.position.set(0, -0.62, 0);
        eq.name = 'beacon';
        dynamicGroup.add(eq);
      }
    };

    rebuildRef.current = buildScene;
    buildScene();

    let raf = 0;
    const renderFrame = () => {
      const { pitch, dist, dragging } = rotRef.current;
      if (!reduced && !dragging) rotRef.current.yaw += 0.0022;
      const cy = rotRef.current.yaw;
      camera.position.set(Math.cos(pitch) * Math.sin(cy) * dist, Math.sin(pitch) * dist * 0.85, Math.cos(pitch) * Math.cos(cy) * dist);
      camera.lookAt(0, -0.05, 0);
      const b = dynamicGroup.getObjectByName('beacon');
      if (b && !reduced) b.rotation.y += 0.03;
      renderer.render(scene, camera);
      if (visible && !reduced) raf = requestAnimationFrame(renderFrame);
    };

    if (size.w && size.h) {
      renderer.setSize(size.w, size.h);
      camera.aspect = size.w / size.h;
      camera.updateProjectionMatrix();
    }
    renderFrame();

    return () => {
      cancelAnimationFrame(raf);
      disposeGroup(dynamicGroup);
      disposeGroup(baseGroup);
      renderer.dispose();
      threeRef.current = { renderer: null, camera: null };
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reduced]);

  useEffect(() => {
    const { renderer, camera } = threeRef.current;
    if (!renderer || !camera || !size.w || !size.h) return;
    renderer.setSize(size.w, size.h);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
  }, [size.w, size.h]);

  useEffect(() => {
    rebuildRef.current?.();
  }, [params.assetsUsdBn, params.weightPct, params.reductionPct, out.qEffPct, viewMode, damping]);

  const onPointerDown = (e) => {
    rotRef.current.dragging = true;
    rotRef.current.lx = e.clientX;
    rotRef.current.ly = e.clientY;
    const move = (ev) => {
      rotRef.current.yaw -= (ev.clientX - rotRef.current.lx) * 0.007;
      rotRef.current.pitch = Math.max(0.08, Math.min(1.25, rotRef.current.pitch + (ev.clientY - rotRef.current.ly) * 0.006));
      rotRef.current.lx = ev.clientX;
      rotRef.current.ly = ev.clientY;
    };
    const up = () => {
      rotRef.current.dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <section id="ekspektasi" aria-labelledby="m3d-t" className="mx-auto max-w-frame px-4 py-24 md:px-8">
      <div className="mb-10 grid gap-6 md:grid-cols-12 md:items-end">
        <div className="min-w-0 md:col-span-7">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs text-emerald">§06</span>
            <span className="h-px w-10 bg-hair2" />
            <span className="label">{isEn ? '3D WebGL Instrument · Quantitative Topology' : 'Instrumen 3D WebGL · topologi kuantitatif'}</span>
          </div>
          <h2 id="m3d-t" className="display text-[clamp(1.85rem,4.2vw,3.8rem)] font-extrabold text-ink">
            {isEn ? (
              <>
                <span className="text-amber">Iso-conversion</span> manifold &amp; phase space.
              </>
            ) : (
              <>
                Permukaan <span className="text-amber">iso-konversi</span> &amp; ruang fase.
              </>
            )}
          </h2>
        </div>
        <p className="min-w-0 text-[15px] leading-relaxed text-mute md:col-span-5">
          {isEn
            ? 'This 3D bilinear sensitivity surface visualizes the mathematical relationship F(r, q): along the white iso-F curve, identical gross FX conversion can arise from different (r, q) combinations—not causal proof of policy damping.'
            : 'Permukaan sensitivitas bilinear 3D ini memvisualisasikan hubungan matematis F(r, q): sepanjang kurva putih iso-F, besaran konversi valas bruto yang sama dapat muncul dari kombinasi (r, q) berbeda — bukan bukti kausal efektivitas kebijakan.'}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="overflow-hidden lg:col-span-8">
          <PanelHead
            code="WGL-06"
            title={
              viewMode === 'surface'
                ? isEn
                  ? '3D Manifold F(r, q) = A·w·r·q · drag to orbit 360°'
                  : 'Manifold 3D F(r, q) = A·w·r·q · seret untuk memutar orbit'
                : isEn
                  ? '3D Phase Space · expectation spiral vs SIRKUIT damping'
                  : 'Ruang fase 3D · spiral ekspektasi vs redaman umpan balik SIRKUIT'
            }
            tone="amber"
            right={<StatusBadge status="ILUS" />}
          />
          <div className="flex flex-wrap items-center gap-2 border-b hairline px-4 py-2">
            {[
              ['surface', isEn ? '01 · Exposure Surface F(r, q)' : '01 · Permukaan eksposur F(r, q)'],
              ['spiral', isEn ? '02 · Expectation Spiral Phase Space' : '02 · Ruang fase spiral ekspektasi'],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => { setViewMode(id); log(`3D MANIFOLD → "${label}"`); }}
                className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] ${
                  viewMode === id ? 'border-emerald bg-emerald/10 text-emerald' : 'border-hair2 text-mute hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="ml-auto font-mono text-[10px] text-dim">{isEn ? 'Drag cursor to orbit 360°' : 'Seret kursor untuk rotasi 360°'}</span>
          </div>

          <div ref={wrapRef} onPointerDown={onPointerDown} className="relative h-[380px] cursor-grab select-none bg-void/70 active:cursor-grabbing md:h-[440px]">
            {webglOk ? (
              <div ref={mountRef} className="h-full w-full" role="img" aria-label="Interactive 3D exposure surface and phase space" />
            ) : (
              <div className="flex h-full items-center justify-center p-6 font-mono text-xs text-mute">
                {isEn ? 'WebGL unavailable on this device. All numerical calculations remain available in the HUD.' : 'WebGL tidak tersedia di perangkat ini.'}
              </div>
            )}

            <div className="pointer-events-none absolute bottom-3 left-3 border hairline bg-void/85 px-3 py-2 font-mono text-[10px] leading-relaxed text-mute backdrop-blur">
              {viewMode === 'surface' ? (
                <>
                  <div>{isEn ? 'X-AXIS : r · weight reduction' : 'SUMBU X : r · pengurangan bobot'} ({params.reductionPct}%)</div>
                  <div>{isEn ? 'Z-AXIS : q_eff · FX conversion' : 'SUMBU Z : q_eff · proporsi konversi'} ({num(out.qEffPct, 1, lang)}%)</div>
                  <div className="text-emerald">{isEn ? 'Y-AXIS : F =' : 'SUMBU Y : F ='} ${num(out.conversionUsdBn, 2, lang)}B ({isEn ? 'octahedron beacon' : 'suar oktahedron'})</div>
                  <div className="text-ink">{isEn ? 'WHITE CURVE : iso-F contour (constant F)' : 'KURVA PUTIH : kontur iso-F (nilai F konstan)'}</div>
                </>
              ) : (
                <>
                  <div className="text-vermilion">{isEn ? 'RED : undamped expectation spiral' : 'MERAH : spiral ekspektasi tak teredam'}</div>
                  <div className="text-emerald">{isEn ? 'GREEN : SIRKUIT feedback-damped path' : 'HIJAU : lintasan teredam umpan balik SIRKUIT'}</div>
                  <div className="text-[#C8AD75]">{isEn ? 'GOLD CORE : monetary equilibrium node' : 'INTI EMAS : titik keseimbangan moneter'}</div>
                </>
              )}
            </div>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          <Panel className="p-4">
            <div className="label !text-emerald">{isEn ? 'Live 3D coordinate controls' : 'Kontrol koordinat 3D langsung'}</div>
            {viewMode === 'surface' ? (
              <div className="mt-4 space-y-4">
                <TeleSlider label={isEn ? 'r · weight reduction axis' : 'r · sumbu pengurangan bobot'} value={params.reductionPct} min={0} max={100} unit="%" tone="amber" onChange={(v) => set('reductionPct', v)} />
                <TeleSlider label={isEn ? 'q · FX conversion axis' : 'q · sumbu konversi valas'} value={params.conversionPct} min={0} max={100} unit="%" tone="vermilion" onChange={(v) => set('conversionPct', v)} />
                <p className="border-t hairline pt-3 text-[12.5px] leading-relaxed text-mute">
                  {isEn
                    ? 'Slide both axes to inspect the bilinear sensitivity surface F(r, q). Along the white iso-F contour, gross FX conversion remains identical across distinct (r, q) scenario combinations.'
                    : 'Geser kedua sumbu untuk meninjau permukaan sensitivitas bilinear F(r, q). Di sepanjang kurva putih iso-F, besaran konversi bruto F tetap sama meski kombinasi asumsi r dan q berbeda.'}
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <TeleSlider
                  label={isEn ? 'γ · feedback damping intensity' : 'γ · intensitas redaman umpan balik'}
                  sub={isEn ? 'communication + SRBI/SBN depth + targeted DNDF' : 'komunikasi + kedalaman SRBI/SBN + DNDF terukur'}
                  value={Math.round(damping * 100)}
                  min={5}
                  max={100}
                  unit="%"
                  tone="emerald"
                  onChange={(v) => setDamping(v / 100)}
                />
                <p className="border-t hairline pt-3 text-[12.5px] leading-relaxed text-mute">
                  {isEn
                    ? 'Visual dynamical metaphor (not an empirical forecast): unchecked panic amplifies FX volatility (red spiral), while credible diagnosis and calibrated damping steer trajectories toward equilibrium (green).'
                    : 'Metafora visual sistem kendali dari naskah (bukan model empiris): kepanikan tak teredam memicu spiral merah, sedangkan diagnosis jelas dan redaman terkalibrasi mengarahkan lintasan hijau menuju ekuilibrium.'}
                </p>
              </div>
            )}
          </Panel>

          <Panel className="p-4">
            <div className="label !text-cobalt">{isEn ? 'Why this surface matters analytically' : 'Relevansi analitis permukaan bilinear'}</div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-mute">
              {isEn
                ? 'Linear narratives often equate index exits directly with FX flight. Visualizing F(r, q) highlights how sensitive gross conversion scenarios are to the assumed conversion ratio q (US$0.056B per 1 pp at r=100%).'
                : 'Narasi satu dimensi kerap menyamakan keluarnya indeks langsung dengan pelarian valas. Permukaan bilinear F(r, q) menunjukkan besarnya sensitivitas skenario terhadap asumsi q (US$0,056 M per 1 poin persentase pada r=100%).'}
            </p>
          </Panel>
        </div>
      </div>
    </section>
  );
}
