import { useEffect, useMemo } from 'react';
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, ShaderMaterial,
} from 'three';
import { strokePolyline } from '../ground/parseSvgGround';
import SvgGround from '../ground/SvgGround';
import { useLotContext, useShowContext } from './useLotContext';
import { GATE_POLE, GATES, LOBBY, LOBBY_POLE } from './lotLayout';

// Nền cấp bãi FPT (mockup Main.dc.html – isLot):
// - Khu xung quanh (đất, kênh, đường D1, các khối nhà mờ dần) ở translateZ(−6px), chỉ hiện khi chưa phóng to
//   quá ctxMax (web eff ≤ 1,45; app ≤ 0,7) – phóng to thì tập trung vào ô, đỡ vẽ.
// - Mặt bằng bãi: khuôn viên viền nét đứt, làn chữ ∩ (lót / mặt đường / vạch tim), chữ zone.
// - Cổng 1 (vào, cam) và Cổng 2 (ra, tím): trụ 30×30 cao 28, rào chắn sọc ở độ cao 9, cột 54 px; Sảnh chính.


const ORDER = { ctx: 0, buildings: 2.2, lot: 2.5, props: 4.8 };
const noRaycast = () => null;

/**
 * Tường + mái các khối nhà: một mesh, màu theo đỉnh (có alpha). Mỗi đỉnh kèm aWall = (u, v, h):
 * u = quãng dọc tường (px), v = độ cao tính từ chân (px), h = chiều cao tường (0 = không phải tường).
 * Shader dựa vào aWall để vẽ cửa sổ theo tầng, gờ sàn, tầng trệt kính và lan can – không tốn thêm lần vẽ.
 */
function buildingGeometry(ctx) {
  const pos = [];
  const col = [];
  const wall = [];
  // Màu CSS là sRGB; shader tính trong không gian linear → đổi trước khi nạp.
  const lin = new Color();
  const push = (x, y, z, c, u = 0, v = 0, h = 0) => {
    lin.setRGB(c[0], c[1], c[2], SRGBColorSpace);
    pos.push(x, y, z);
    col.push(lin.r, lin.g, lin.b, c[3]);
    wall.push(u, v, h);
  };
  const base = ctx.base;
  // Khối mockup rất mờ (alpha 0,23–0,9) → nâng độ đặc để đọc ra khối nhà; tường tối/sáng theo hướng
  // (giả nắng từ đông nam) để khối có chiều sâu.
  const solid = (c, k = 1) => [c[0] * k, c[1] * k, c[2] * k, Math.min(1, 0.78 + c[3] * 0.35)];
  const tint = (c, t, k = 1) => [(c[0] + (1 - c[0]) * t) * k, (c[1] + (1 - c[1]) * t) * k, (c[2] + (1 - c[2]) * t) * k, Math.min(1, 0.8 + c[3] * 0.3)];
  const quad = (a, b, h0, h1, c, cTop, len, wallH) => {
    push(a[0], h0, a[1], c, 0, h0 - base, wallH); push(b[0], h0, b[1], c, len, h0 - base, wallH); push(b[0], h1, b[1], cTop, len, h1 - base, wallH);
    push(a[0], h0, a[1], c, 0, h0 - base, wallH); push(b[0], h1, b[1], cTop, len, h1 - base, wallH); push(a[0], h1, a[1], cTop, 0, h1 - base, wallH);
  };
  for (const w of ctx.walls) {
    const ang = Math.atan2(w.y1 - w.y0, w.x1 - w.x0);
    const shade = 0.78 + 0.22 * Math.abs(Math.sin(ang - 0.6));
    const len = Math.hypot(w.x1 - w.x0, w.y1 - w.y0);
    quad([w.x0, w.y0], [w.x1, w.y1], base, base + w.h, solid(w.color, shade), solid(w.color, Math.min(1.08, shade + 0.08)), len, w.h);
  }
  // Hộp trên mái (lồng thang / máy lạnh): 4 mặt bên đổ bóng theo hướng + nắp sáng.
  const box = (cx, cz, sx, sz, y0, hgt, c) => {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const y1 = y0 + hgt;
    const faces = [[[x0, z1], [x1, z1], 1], [[x1, z1], [x1, z0], 0.86], [[x1, z0], [x0, z0], 0.74], [[x0, z0], [x0, z1], 0.8]];
    for (const [a, b, k] of faces) quad(a, b, y0, y1, tint(c, 0, k), tint(c, 0, k), 0, 0);
    const lid = tint(c, 0.35);
    [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]].forEach(([x, z]) => push(x, y1, z, lid));
  };
  for (const r of ctx.roofs) {
    const y = base + r.h;
    const roofCol = tint(r.fill, 0.2);
    for (let i = 1; i < r.pts.length - 1; i++) {
      for (const [x, z] of [r.pts[0], r.pts[i], r.pts[i + 1]]) push(x, y, z, roofCol); // mái lồi
    }
    const tri = [];
    strokePolyline(r.pts, true, r.width, tri);
    const rim = solid(r.stroke);
    for (let i = 0; i < tri.length; i += 2) push(tri[i], y + 0.2, tri[i + 1], rim);

    // Thiết bị trên mái: lồng thang ở tâm, 2 cụm máy lạnh lệch về hai đỉnh đối diện (vẫn nằm trong mái lồi).
    const n = r.pts.length;
    const cx = r.pts.reduce((s, p) => s + p[0], 0) / n;
    const cz = r.pts.reduce((s, p) => s + p[1], 0) / n;
    const xs = r.pts.map((p) => p[0]), zs = r.pts.map((p) => p[1]);
    const span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    if (span < 40) continue;
    const core = Math.min(46, span * 0.28);
    const equip = [0.42, 0.42, 0.5, 1];
    box(cx, cz, core, core * 0.75, y, Math.min(18, 8 + r.h * 0.06), equip);
    const ac = Math.max(8, Math.min(16, span * 0.1));
    for (const k of [0, Math.floor(n / 2)]) {
      const [px, pz] = r.pts[k];
      box(cx + (px - cx) * 0.5, cz + (pz - cz) * 0.5, ac, ac, y, 5, [0.78, 0.8, 0.88, 1]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aCol', new Float32BufferAttribute(col, 4));
  g.setAttribute('aWall', new Float32BufferAttribute(wall, 3));
  g.computeBoundingSphere();
  return g;
}

// Mặt tường: tầng 17,5 px, mỗi gian 22 px. Tầng trệt (v < 16) là mặt tiền kính cao; mỗi tầng có gờ sàn tối
// ở chân; 5 px trên cùng là lan can sáng. Cửa sổ là kính xanh tím nhạt, hơi sáng dần lên cao (phản trời).
const BUILDING_VERT = /* glsl */ `
attribute vec4 aCol;
attribute vec3 aWall;
varying vec4 vCol;
varying vec3 vWall;
void main() {
  vCol = aCol;
  vWall = aWall;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BUILDING_FRAG = /* glsl */ `
varying vec4 vCol;
varying vec3 vWall;
const vec3 GLASS = vec3(0.22, 0.26, 0.52);
const vec3 SKY = vec3(0.78, 0.82, 1.0);
void main() {
  vec4 c = vCol;
  float h = vWall.z;
  if (h > 0.5) {
    float u = vWall.x, v = vWall.y;
    float aa = fwidth(u) + fwidth(v);
    if (v > h - 5.0) {
      c.rgb = mix(c.rgb, vec3(1.0), 0.35);                       // lan can
    } else if (v < 16.0) {
      float mull = step(1.6, mod(u, 30.0));                      // khung đứng mặt tiền
      float glass = mull * step(2.0, v) * step(v, 13.0);
      c.rgb = mix(c.rgb, GLASS * 0.85, glass * 0.85);
      c.rgb *= mix(1.0, 0.7, step(v, 2.0));                      // chân tường
    } else {
      float fv = mod(v - 16.0, 17.5);
      float bu = mod(u, 22.0);
      float win = step(4.0, fv) * step(fv, 14.0) * step(3.5, bu) * step(bu, 18.5);
      float slab = 1.0 - step(1.6, fv);
      float sky = clamp((v - 16.0) / max(h - 16.0, 1.0), 0.0, 1.0);
      vec3 glass = mix(GLASS, SKY, 0.25 + 0.45 * sky);
      glass = mix(glass, SKY, step(10.5, fv) * 0.35);              // vệt phản chiếu trên kính
      c.rgb = mix(c.rgb, glass, win * mix(0.92, 0.55, smoothstep(3.0, 8.0, aa)));
      c.rgb *= 1.0 - slab * 0.22;
    }
  }
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;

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
  const buildingMat = useMemo(() => new ShaderMaterial({
    vertexShader: BUILDING_VERT, fragmentShader: BUILDING_FRAG, transparent: true, side: DoubleSide, toneMapped: false,
  }), []);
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
