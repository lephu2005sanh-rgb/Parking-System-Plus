import { useEffect, useMemo, useState } from 'react';
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { useMap } from '../core/MapContext';
import { effScale, preset } from '../core/presets';
import { strokePolyline } from '../ground/parseSvgGround';
import SvgGround from '../ground/SvgGround';
import { loadLotContext } from './lotContext';
import { GATE_POLE, GATES, LOBBY, LOBBY_POLE } from './lotLayout';

// Nền cấp bãi FPT (mockup Main.dc.html – isLot):
// - Khu xung quanh (đất, kênh, đường D1, các khối nhà mờ dần) ở translateZ(−6px), chỉ hiện khi chưa phóng to
//   quá ctxMax (web eff ≤ 1,45; app ≤ 0,7) – phóng to thì tập trung vào ô, đỡ vẽ.
// - Mặt bằng bãi: khuôn viên viền nét đứt, làn chữ ∩ (lót / mặt đường / vạch tim), chữ zone.
// - Cổng 1 (vào, cam) và Cổng 2 (ra, tím): trụ 30×30 cao 28, rào chắn sọc ở độ cao 9, cột 54 px; Sảnh chính.


const ORDER = { ctx: 0, buildings: 2.2, lot: 2.5, props: 4.8 };
const noRaycast = () => null;

function useLotContext() {
  const [ctx, setCtx] = useState(null);
  useEffect(() => {
    let alive = true;
    loadLotContext().then((c) => { if (alive) setCtx(c); });
    return () => { alive = false; };
  }, []);
  return ctx;
}

/** Hiện khu xung quanh khi eff (theo zoom đích, như mockup showCtx) ≤ ctxMax. */
function useShowContext() {
  return useMap((s) => effScale(s.device, s.view.zoom) <= preset(s.device, 'lot').ctxMax);
}

/** Tường + mái các khối nhà: một mesh màu theo đỉnh (có alpha), mái kèm viền 5 px. */
function buildingGeometry(ctx) {
  const pos = [];
  const col = [];
  // Màu CSS là sRGB; vertexColors của three tính trong không gian linear → đổi trước khi nạp.
  const lin = new Color();
  const push = (x, y, z, c) => {
    lin.setRGB(c[0], c[1], c[2], SRGBColorSpace);
    pos.push(x, y, z);
    col.push(lin.r, lin.g, lin.b, c[3]);
  };
  const base = ctx.base;
  for (const w of ctx.walls) {
    const y0 = base, y1 = base + w.h;
    push(w.x0, y0, w.y0, w.color); push(w.x1, y0, w.y1, w.color); push(w.x1, y1, w.y1, w.color);
    push(w.x0, y0, w.y0, w.color); push(w.x1, y1, w.y1, w.color); push(w.x0, y1, w.y0, w.color);
  }
  for (const r of ctx.roofs) {
    const y = base + r.h;
    const fill = [];
    for (let i = 1; i < r.pts.length - 1; i++) fill.push(r.pts[0], r.pts[i], r.pts[i + 1]); // mái lồi
    for (const [x, z] of fill) push(x, y, z, r.fill);
    const tri = [];
    strokePolyline(r.pts, true, r.width, tri);
    for (let i = 0; i < tri.length; i += 2) push(tri[i], y + 0.2, tri[i + 1], r.stroke);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  g.computeBoundingSphere();
  return g;
}

function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 4;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 64; x += 16) {
    ctx.fillStyle = '#F43F5E'; ctx.fillRect(x, 0, 8, 4);
    ctx.fillStyle = '#FFF1F2'; ctx.fillRect(x + 8, 0, 8, 4);
  }
  return new CanvasTexture(c);
}

function roundTopTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(0, 0, 72, 72, 8);
  ctx.fill();
  return new CanvasTexture(c);
}

function GateProps() {
  const parts = useMemo(() => {
    const basic = (o) => new MeshBasicMaterial({ toneMapped: false, ...o });
    const box = new BoxGeometry(30, 28, 30).translate(0, 14, 0);
    // CSS: 2 mặt rotateX (trên/dưới mặt bằng) #C7D2FE, 2 mặt rotateY (trái/phải) #A5B4FC.
    const sideA = basic({ color: '#C7D2FE' });
    const sideB = basic({ color: '#A5B4FC' });
    const hidden = basic({ visible: false });
    const tops = Object.fromEntries(GATES.map((g) => [g.key, basic({ map: roundTopTexture(g.top), transparent: true })]));
    return {
      box,
      boxMats: [sideB, sideB, hidden, hidden, sideA, sideA],
      top: new PlaneGeometry(36, 36).rotateX(-Math.PI / 2),
      tops,
      bar: new PlaneGeometry(64, 5).rotateX(-Math.PI / 2),
      barMat: basic({ map: stripeTexture(), side: DoubleSide }),
      pole: (h) => new CylinderGeometry(1.5, 1.5, h, 8).translate(0, h / 2, 0),
      poleMats: Object.fromEntries(GATES.map((g) => [g.key, basic({ color: g.top })])),
      lobbyDot: new CircleGeometry(8, 24).rotateX(-Math.PI / 2),
      lobbyRing: new CircleGeometry(14, 32).rotateX(-Math.PI / 2),
      lobbyMat: basic({ color: '#8B5CF6' }),
      lobbyRingMat: basic({ color: '#8B5CF6', transparent: true, opacity: 0.25, depthWrite: false }),
    };
  }, []);
  const poles = useMemo(() => ({ gate: parts.pole(GATE_POLE), lobby: parts.pole(LOBBY_POLE) }), [parts]);
  useEffect(() => () => {
    [parts.box, parts.top, parts.bar, parts.lobbyDot, parts.lobbyRing, poles.gate, poles.lobby].forEach((g) => g.dispose());
    [...new Set(parts.boxMats), parts.barMat, parts.lobbyMat, parts.lobbyRingMat, ...Object.values(parts.tops), ...Object.values(parts.poleMats)]
      .forEach((m) => { m.map?.dispose(); m.dispose(); });
  }, [parts, poles]);

  return (
    <group>
      {GATES.map((g) => (
        <group key={g.key}>
          <mesh geometry={parts.box} material={parts.boxMats} position={[g.x + 15, 0, g.y + 15]} raycast={noRaycast} />
          <mesh geometry={parts.top} material={parts.tops[g.key]} position={[g.x + 15, 28.05, g.y + 15]} renderOrder={ORDER.props} raycast={noRaycast} />
          <mesh geometry={parts.bar} material={parts.barMat} position={[g.bar[0] + 32, 9, g.bar[1] + 2.5]} raycast={noRaycast} />
          <mesh geometry={poles.gate} material={parts.poleMats[g.key]} position={[g.pole[0], 0, g.pole[1]]} raycast={noRaycast} />
        </group>
      ))}
      <group position={[LOBBY.x, 1.2, LOBBY.y]}>
        <mesh geometry={parts.lobbyRing} material={parts.lobbyRingMat} renderOrder={ORDER.props} raycast={noRaycast} />
        <mesh geometry={parts.lobbyDot} material={parts.lobbyMat} position-y={0.05} renderOrder={ORDER.props + 0.01} raycast={noRaycast} />
        <mesh geometry={poles.lobby} material={parts.lobbyMat} raycast={noRaycast} />
      </group>
    </group>
  );
}

export default function LotGround() {
  const ctx = useLotContext();
  const show = useShowContext();
  const buildings = useMemo(() => (ctx ? buildingGeometry(ctx) : null), [ctx]);
  const buildingMat = useMemo(() => new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }), []);
  useEffect(() => () => { buildings?.dispose(); }, [buildings]);
  useEffect(() => () => buildingMat.dispose(), [buildingMat]);

  return (
    <>
      {ctx && <SvgGround source="lotCtx" y={ctx.base} order={ORDER.ctx} visible={show} />}
      {buildings && <mesh geometry={buildings} material={buildingMat} visible={show} renderOrder={ORDER.buildings} raycast={noRaycast} />}
      <SvgGround source="lot" order={ORDER.lot} />
      <GateProps />
    </>
  );
}
