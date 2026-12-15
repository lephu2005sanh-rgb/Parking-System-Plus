// Chi tiết cảnh cho trang xem thử bãi 3D: xe có bánh/kính/đèn, bó vỉa, chặn bánh, cột đèn, cây, chòi gác +
// barie, cột/lan can tầng trên, đường có vạch, vỉa hè, nhà phố, bờ kè sông, nhà ga.
// Vật lặp nhiều (bánh xe, cây, cột đèn…) dùng drei <Instances> để giữ số lần vẽ thấp.
// Toạ độ: mét theo khung của lotGenerator (x dọc bãi, y vào sâu); `toWorld(x, y)` → [X, Z] của three.
import { useEffect, useMemo } from 'react';
import { BoxGeometry, CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Instance, Instances, Text } from '@react-three/drei';
import { MAP_FONT_800 } from '../ground/fonts';
import { districtLayout } from './district';

const noRaycast = () => null;

/** RNG cố định để cảnh không đổi giữa các lần mở. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────── Xe ───────────────────────── */

/**
 * Đoàn xe đang đỗ. cars: [{ x, z, rot, color: [nóc, đầu, thân] }] – rot quanh trục Y, đầu xe hướng +x cục bộ.
 * Mỗi phần xe là một Instances: thân, cabin kính, nóc, bánh, đèn trước, đèn sau.
 */
export function CarFleet({ cars }) {
  const n = Math.max(cars.length, 1);
  const parts = (render) => cars.map((c, i) => (
    <group key={i} position={[c.x, 0, c.z]} rotation={[0, c.rot, 0]}>{render(c)}</group>
  ));
  return (
    <group raycast={noRaycast}>
      <Instances limit={n} castShadow receiveShadow>
        <boxGeometry args={[4.3, 0.62, 1.78]} />
        <meshStandardMaterial roughness={0.45} metalness={0.25} />
        {parts((c) => <Instance position={[0, 0.62, 0]} color={c.color[2]} />)}
      </Instances>
      <Instances limit={n} castShadow>
        <boxGeometry args={[2.25, 0.52, 1.6]} />
        <meshStandardMaterial color="#1E293B" roughness={0.15} metalness={0.6} />
        {parts(() => <Instance position={[-0.25, 1.18, 0]} />)}
      </Instances>
      <Instances limit={n}>
        <boxGeometry args={[1.95, 0.07, 1.48]} />
        <meshStandardMaterial roughness={0.4} />
        {parts((c) => <Instance position={[-0.3, 1.47, 0]} color={c.color[0]} />)}
      </Instances>
      <Instances limit={n * 4} castShadow>
        <cylinderGeometry args={[0.34, 0.34, 0.24, 14]} />
        <meshStandardMaterial color="#111827" roughness={0.9} />
        {parts(() => [[1.38, 0.86], [1.38, -0.86], [-1.38, 0.86], [-1.38, -0.86]].map(([x, z]) => (
          <Instance key={`${x}${z}`} position={[x, 0.34, z]} rotation={[Math.PI / 2, 0, 0]} />
        )))}
      </Instances>
      <Instances limit={n * 2}>
        <boxGeometry args={[0.06, 0.16, 0.36]} />
        <meshStandardMaterial color="#FEF9C3" emissive="#FDE68A" emissiveIntensity={0.6} />
        {parts(() => [0.6, -0.6].map((z) => <Instance key={z} position={[2.16, 0.7, z]} />))}
      </Instances>
      <Instances limit={n * 2}>
        <boxGeometry args={[0.06, 0.14, 0.4]} />
        <meshStandardMaterial color="#DC2626" emissive="#B91C1C" emissiveIntensity={0.5} />
        {parts(() => [0.58, -0.58].map((z) => <Instance key={z} position={[-2.16, 0.72, z]} />))}
      </Instances>
    </group>
  );
}

/* ───────────────────────── Bãi ───────────────────────── */

/** Bó vỉa chạy theo ranh giới bãi. */
export function Curb({ outline, toWorld }) {
  const segs = outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const [ax, az] = toWorld(p[0], p[1]);
    const [bx, bz] = toWorld(q[0], q[1]);
    const len = Math.hypot(bx - ax, bz - az);
    return { x: (ax + bx) / 2, z: (az + bz) / 2, len, rot: -Math.atan2(bz - az, bx - ax) };
  });
  return (
    <Instances limit={segs.length} receiveShadow raycast={noRaycast}>
      <boxGeometry args={[1, 0.18, 0.35]} />
      <meshStandardMaterial color="#E5E7EB" roughness={0.9} />
      {segs.map((s, i) => (
        <Instance key={i} position={[s.x, 0.09, s.z]} rotation={[0, s.rot, 0]} scale={[s.len + 0.35, 1, 1]} />
      ))}
    </Instances>
  );
}

/** Chặn bánh bê tông ở cuối mỗi ô (phía trong, xa làn). */
export function WheelStops({ slots, toWorld }) {
  return (
    <Instances limit={Math.max(slots.length, 1)} raycast={noRaycast}>
      <boxGeometry args={[0.22, 0.14, 1.7]} />
      <meshStandardMaterial color="#F1F5F9" roughness={0.8} />
      {slots.map((s) => {
        const [x, z] = toWorld(s.x, s.y);
        const d = s.l / 2 - 0.55;
        return (
          <Instance key={s.code} position={[x + Math.cos(s.heading) * d, 0.1, z - Math.sin(s.heading) * d]}
            rotation={[0, s.heading, 0]} />
        );
      })}
    </Instances>
  );
}

/** Vạch kẻ: tim làn đứt quãng (làn 2 chiều) và vạch dừng ở cổng. */
export function LaneMarkings({ lot, toWorld }) {
  const dashes = [];
  for (const a of lot.aisles) {
    if (a.dir) continue;
    const y = (a.y0 + a.y1) / 2;
    for (let x = a.x0 + 1; x < a.x1 - 1; x += 4) dashes.push([x + 1, y]);
  }
  return (
    <Instances limit={Math.max(dashes.length, 1)} raycast={noRaycast}>
      <boxGeometry args={[2, 0.02, 0.15]} />
      <meshStandardMaterial color="#FACC15" />
      {dashes.map(([x, y]) => {
        const [wx, wz] = toWorld(x, y);
        return <Instance key={`${x}-${y}`} position={[wx, 0.05, wz]} />;
      })}
    </Instances>
  );
}

/** Cột đèn dọc mép bãi, mỗi ~16 m. */
export function LampPosts({ size, toWorld, skip = [] }) {
  const pts = useMemo(() => {
    const out = [];
    const { length: L, depth: D } = size;
    const edge = (a, b) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(len / 16));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, nx: (b[1] - a[1]) / len, ny: -(b[0] - a[0]) / len });
      }
    };
    edge([0.6, D - 0.6], [L - 0.6, D - 0.6]);
    edge([0.6, 0.6], [L - 0.6, 0.6]);
    if (D > 30) {
      edge([0.6, 0.6], [0.6, D - 0.6]);
      edge([L - 0.6, D - 0.6], [L - 0.6, 0.6]);
    }
    return out.filter((p) => !skip.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 6));
  }, [size, skip]);
  const n = Math.max(pts.length, 1);
  return (
    <group raycast={noRaycast}>
      <Instances limit={n} castShadow>
        <cylinderGeometry args={[0.09, 0.13, 6, 8]} />
        <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
        {pts.map((p, i) => {
          const [x, z] = toWorld(p.x, p.y);
          return <Instance key={i} position={[x, 3, z]} />;
        })}
      </Instances>
      <Instances limit={n}>
        <boxGeometry args={[0.3, 0.22, 0.45]} />
        <meshStandardMaterial color="#1F2937" />
        {pts.map((p, i) => {
          const [x, z] = toWorld(p.x, p.y);
          return <Instance key={i} position={[x + 0.25, 5.1, z]} />;
        })}
      </Instances>
      <Instances limit={n}>
        <boxGeometry args={[1.1, 0.16, 0.4]} />
        <meshStandardMaterial color="#F8FAFC" emissive="#FEF3C7" emissiveIntensity={0.9} />
        {pts.map((p, i) => {
          const [x, z] = toWorld(p.x, p.y);
          return <Instance key={i} position={[x, 6, z]} />;
        })}
      </Instances>
    </group>
  );
}

/** Cột bê tông giữa các khu + lan can quanh sàn (bãi nhiều tầng). */
export function Structure({ lot, toWorld, parapet }) {
  const cols = useMemo(() => {
    const byZone = new Map();
    for (const s of lot.slots) {
      const z = byZone.get(s.zone) || { x0: Infinity, x1: -Infinity, back: s.y + Math.sin(s.heading) * (s.l / 2) };
      z.x0 = Math.min(z.x0, s.x - s.w / 2);
      z.x1 = Math.max(z.x1, s.x + s.w / 2);
      byZone.set(s.zone, z);
    }
    const out = [];
    for (const z of byZone.values()) {
      out.push([z.x0 - 0.7, z.back], [z.x1 + 0.7, z.back]);
    }
    return out;
  }, [lot]);
  const { length: L, depth: D } = lot.size;
  const rails = parapet ? [
    { x: L / 2, y: D, len: L, rot: 0 }, { x: L / 2, y: 0, len: L, rot: 0 },
    { x: 0, y: D / 2, len: D, rot: Math.PI / 2 }, { x: L, y: D / 2, len: D, rot: Math.PI / 2 },
  ] : [];
  return (
    <group raycast={noRaycast}>
      <Instances limit={Math.max(cols.length, 1)} castShadow>
        <boxGeometry args={[0.7, 3.4, 0.7]} />
        <meshStandardMaterial color="#CBD5E1" roughness={0.9} />
        {cols.map(([x, y], i) => {
          const [wx, wz] = toWorld(x, y);
          return <Instance key={i} position={[wx, 1.7, wz]} />;
        })}
      </Instances>
      <Instances limit={Math.max(cols.length, 1)}>
        <boxGeometry args={[0.35, 0.55, 0.2]} />
        <meshStandardMaterial color="#DC2626" />
        {cols.map(([x, y], i) => {
          const [wx, wz] = toWorld(x, y);
          return <Instance key={i} position={[wx, 1.3, wz + 0.45]} />;
        })}
      </Instances>
      {rails.map((r, i) => {
        const [wx, wz] = toWorld(r.x, r.y);
        return (
          <mesh key={i} position={[wx, 0.55, wz]} rotation={[0, r.rot, 0]} castShadow>
            <boxGeometry args={[r.len, 1.1, 0.25]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.8} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Cổng: chòi gác + barie sọc đỏ trắng (vào/ra), hoặc dốc lên tầng (ramp). */
export function GateModel({ kind, color }) {
  if (kind === 'ramp') {
    return (
      <group raycast={noRaycast}>
        <mesh position={[0, 0.9, 0]} rotation={[0, 0, 0.2]} castShadow receiveShadow>
          <boxGeometry args={[9, 0.35, 4.5]} />
          <meshStandardMaterial color="#94A3B8" roughness={0.8} />
        </mesh>
        {[2.4, -2.4].map((z) => (
          <mesh key={z} position={[0, 1.5, z]} rotation={[0, 0, 0.2]}>
            <boxGeometry args={[9, 0.9, 0.2]} />
            <meshStandardMaterial color={color} />
          </mesh>
        ))}
      </group>
    );
  }
  const stripes = [0, 1, 2, 3, 4, 5];
  return (
    <group raycast={noRaycast}>
      {/* chòi gác */}
      <mesh position={[-4.6, 1.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 2.5, 2]} />
        <meshStandardMaterial color="#F5F5F4" roughness={0.7} />
      </mesh>
      <mesh position={[-4.6, 1.55, 0]}>
        <boxGeometry args={[2.04, 0.8, 2.04]} />
        <meshStandardMaterial color="#38BDF8" roughness={0.1} metalness={0.5} transparent opacity={0.85} />
      </mesh>
      <mesh position={[-4.6, 2.6, 0]} castShadow>
        <boxGeometry args={[2.6, 0.2, 2.6]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {/* trụ + cần barie */}
      <mesh position={[-3.2, 0.55, 0]} castShadow>
        <boxGeometry args={[0.5, 1.1, 0.5]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {stripes.map((i) => (
        <mesh key={i} position={[-2.7 + i * 0.95 + 0.47, 1.05, 0]}>
          <boxGeometry args={[0.95, 0.12, 0.12]} />
          <meshStandardMaterial color={i % 2 ? '#F8FAFC' : '#DC2626'} />
        </mesh>
      ))}
    </group>
  );
}

/* ───────────────────────── Xung quanh ───────────────────────── */

function windowTexture(base, lit) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = lit;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) g.fillRect(4 + k * 16, 5 + r * 16, 9, 8);
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

const FACADES = [['#E7E5E4', '#7DD3FC'], ['#FDE68A', '#334155'], ['#CBD5E1', '#1E3A8A'], ['#FECACA', '#475569'], ['#D9F99D', '#365314']];

function Building({ x, z, w, d, h, palette }) {
  const map = useMemo(() => {
    const t = windowTexture(palette[0], palette[1]);
    t.repeat.set(Math.max(1, Math.round(w / 3.2)) / 4, Math.max(1, Math.round(h / 3.2)) / 4);
    return t;
  }, [w, h, palette]);
  return (
    <group position={[x, 0, z]} raycast={noRaycast}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial map={map} roughness={0.8} />
      </mesh>
      <mesh position={[0, h + 0.3, 0]}>
        <boxGeometry args={[w + 0.4, 0.6, d + 0.4]} />
        <meshStandardMaterial color="#94A3B8" />
      </mesh>
    </group>
  );
}

/** Dãy nhà phố dọc một cạnh (y0 → y1 là bề sâu dải đất), chiều cao ngẫu nhiên cố định. */
function BuildingRow({ x0, x1, y0, y1, toWorld, seed, tall = 1 }) {
  const list = useMemo(() => {
    const r = rng(seed);
    const out = [];
    let x = x0;
    while (x < x1 - 6) {
      const w = 9 + r() * 10;
      const d = Math.min(Math.abs(y1 - y0), 10 + r() * 8);
      const h = (8 + r() * 26) * tall;
      const cx = x + w / 2;
      const cy = y0 + Math.sign(y1 - y0) * (d / 2);
      out.push({ cx, cy, w: w - 1.2, d, h, pal: FACADES[Math.floor(r() * FACADES.length)] });
      x += w;
    }
    return out;
  }, [x0, x1, y0, y1, seed, tall]);
  return list.map((b, i) => {
    const [wx, wz] = toWorld(b.cx, b.cy);
    return <Building key={i} x={wx} z={wz} w={b.w} d={b.d} h={b.h} palette={b.pal} />;
  });
}

/** Cây: thân + tán (2 tầng tán lệch màu cho có khối). */
export function Trees({ points, toWorld }) {
  const n = Math.max(points.length, 1);
  return (
    <group raycast={noRaycast}>
      <Instances limit={n} castShadow>
        <cylinderGeometry args={[0.18, 0.26, 2.4, 6]} />
        <meshStandardMaterial color="#7C5A3A" roughness={1} />
        {points.map((p, i) => {
          const [x, z] = toWorld(p.x, p.y);
          return <Instance key={i} position={[x, 1.2 * p.s, z]} scale={p.s} />;
        })}
      </Instances>
      <Instances limit={n} castShadow>
        <icosahedronGeometry args={[1.9, 0]} />
        <meshStandardMaterial flatShading roughness={1} />
        {points.map((p, i) => {
          const [x, z] = toWorld(p.x, p.y);
          return <Instance key={i} position={[x, 3.4 * p.s, z]} scale={p.s} color={p.c} />;
        })}
      </Instances>
      <Instances limit={n}>
        <icosahedronGeometry args={[1.3, 0]} />
        <meshStandardMaterial flatShading roughness={1} />
        {points.map((p, i) => {
          const [x, z] = toWorld(p.x + 0.4, p.y - 0.3);
          return <Instance key={i} position={[x, 4.6 * p.s, z]} scale={p.s} color={p.c2} />;
        })}
      </Instances>
    </group>
  );
}

const LEAF = [['#4D7C0F', '#65A30D'], ['#15803D', '#22C55E'], ['#3F6212', '#84CC16'], ['#166534', '#4ADE80']];

function treeAt(r, x, y, scale = 1) {
  const leaf = LEAF[Math.floor(r() * LEAF.length)];
  return { x, y, s: scale * (0.8 + r() * 0.45), c: leaf[0], c2: leaf[1] };
}

/** Đường: mặt nhựa sẫm, vạch mép trắng, tim đường đứt quãng, vỉa hè giáp bãi. */
function Road({ c, toWorld, lotSide }) {
  const w = c.x1 - c.x0;
  const h = c.y1 - c.y0;
  const [cx, cz] = toWorld((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  const dashes = [];
  for (let x = c.x0 + 2; x < c.x1 - 2; x += 6) dashes.push(x);
  const swY = lotSide > 0 ? c.y1 + 1 : c.y0 - 1;
  const [, swz] = toWorld(0, swY);
  return (
    <group raycast={noRaycast}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.02, cz]} receiveShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color="#3F4652" roughness={0.95} />
      </mesh>
      {[c.y0 + 0.5, c.y1 - 0.5].map((y) => {
        const [, z] = toWorld(0, y);
        return (
          <mesh key={y} rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.01, z]}>
            <planeGeometry args={[w, 0.18]} />
            <meshStandardMaterial color="#F8FAFC" />
          </mesh>
        );
      })}
      <Instances limit={dashes.length}>
        <planeGeometry args={[3, 0.16]} />
        <meshStandardMaterial color="#FDE047" />
        {dashes.map((x) => {
          const [wx, wz] = toWorld(x, (c.y0 + c.y1) / 2);
          return <Instance key={x} position={[wx, -0.01, wz]} rotation={[-Math.PI / 2, 0, 0]} />;
        })}
      </Instances>
      {/* vỉa hè */}
      <mesh position={[cx, 0.08, swz]} receiveShadow>
        <boxGeometry args={[w, 0.16, 2]} />
        <meshStandardMaterial color="#D6D3D1" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Water({ c, toWorld }) {
  const w = c.x1 - c.x0;
  const h = c.y1 - c.y0;
  const [cx, cz] = toWorld((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  const [, kz] = toWorld(0, c.y0 - 0.2);
  const posts = [];
  for (let x = c.x0 + 1; x < c.x1; x += 2.5) posts.push(x);
  const boats = [[c.x0 + w * 0.3, c.y0 + h * 0.45, 0.2], [c.x0 + w * 0.7, c.y0 + h * 0.7, -0.15]];
  return (
    <group raycast={noRaycast}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.01, cz]} receiveShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial color="#3B82C4" roughness={0.15} metalness={0.3} />
      </mesh>
      {/* bờ kè + lan can */}
      <mesh position={[cx, 0.2, kz]}>
        <boxGeometry args={[w, 0.4, 0.6]} />
        <meshStandardMaterial color="#A8A29E" />
      </mesh>
      <Instances limit={posts.length}>
        <boxGeometry args={[0.1, 1, 0.1]} />
        <meshStandardMaterial color="#334155" />
        {posts.map((x) => {
          const [wx] = toWorld(x, 0);
          return <Instance key={x} position={[wx, 0.5, kz]} />;
        })}
      </Instances>
      <mesh position={[cx, 1, kz]}>
        <boxGeometry args={[w, 0.08, 0.08]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {boats.map(([x, y, rot]) => {
        const [wx, wz] = toWorld(x, y);
        return (
          <group key={x} position={[wx, 0.5, wz]} rotation={[0, rot, 0]}>
            <mesh castShadow><boxGeometry args={[12, 1.2, 3.4]} /><meshStandardMaterial color="#F8FAFC" /></mesh>
            <mesh position={[-1, 1.1, 0]} castShadow><boxGeometry args={[5, 1.2, 2.6]} /><meshStandardMaterial color="#0EA5E9" /></mesh>
          </group>
        );
      })}
    </group>
  );
}

function Terminal({ c, toWorld }) {
  const w = c.x1 - c.x0;
  const d = c.y1 - c.y0;
  const [cx, cz] = toWorld((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
  return (
    <group position={[cx, 0, cz]} raycast={noRaycast}>
      <mesh position={[0, 5, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, 10, d]} />
        <meshStandardMaterial color="#7DD3FC" roughness={0.1} metalness={0.6} />
      </mesh>
      {/* mái vòm */}
      <mesh position={[0, 10, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 1]} castShadow>
        <cylinderGeometry args={[d * 0.6, d * 0.6, w + 4, 24, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#E2E8F0" roughness={0.5} side={2} />
      </mesh>
      {[-0.35, 0, 0.35].map((t) => (
        <mesh key={t} position={[t * w, 2, d / 2 + 2]} castShadow>
          <boxGeometry args={[0.4, 4, 0.4]} />
          <meshStandardMaterial color="#64748B" />
        </mesh>
      ))}
      <mesh position={[0, 4, d / 2 + 2]} castShadow>
        <boxGeometry args={[w, 0.3, 4.5]} />
        <meshStandardMaterial color="#CBD5E1" />
      </mesh>
    </group>
  );
}

/**
 * Cảnh xung quanh bãi từ danh sách context (road | water | park | city | terminal).
 * Tự thêm cây dọc vỉa hè và quanh bãi.
 */
export function Surroundings({ context, size, toWorld, gates }) {
  const { length: L, depth: D } = size;
  const trees = useMemo(() => {
    const r = rng(L * 31 + D);
    const out = [];
    const nearGate = (x, y) => gates.some((g) => Math.hypot(g.x - x, g.y - y) < 9);
    for (const c of context) {
      if (c.kind === 'park') {
        for (let x = c.x0 + 3; x < c.x1 - 2; x += 6) {
          for (let y = c.y0 + 3; y < c.y1 - 2; y += 6) {
            if (Math.abs(x - (c.x0 + c.x1) / 2) < 1.8) continue; // lối đi giữa công viên
            out.push(treeAt(r, x + (r() - 0.5) * 3, y + (r() - 0.5) * 3, 1.15));
          }
        }
      }
      if (c.kind === 'road') {
        // cây dọc vỉa hè phía bãi
        const lotSide = c.y1 <= 0 ? 1 : -1;
        const y = lotSide > 0 ? c.y1 + 1 : c.y0 - 1;
        for (let x = c.x0 + 5; x < c.x1 - 3; x += 11) if (!nearGate(x, Math.min(Math.max(y, 0), D))) out.push(treeAt(r, x, y, 0.9));
      }
    }
    // dải cỏ hai đầu bãi
    for (let y = 3; y < D - 2; y += 7) {
      out.push(treeAt(r, -5.5, y, 0.85));
      out.push(treeAt(r, L + 5.5, y, 0.85));
    }
    return out;
  }, [context, L, D, gates]);

  return (
    <>
      {context.map((c, i) => {
        if (c.kind === 'road') return <Road key={i} c={c} toWorld={toWorld} lotSide={c.y1 <= 0 ? 1 : -1} />;
        if (c.kind === 'water') return <Water key={i} c={c} toWorld={toWorld} />;
        if (c.kind === 'terminal') return <Terminal key={i} c={c} toWorld={toWorld} />;
        if (c.kind === 'city') return <BuildingRow key={i} x0={c.x0} x1={c.x1} y0={c.y0} y1={c.y1} toWorld={toWorld} seed={i * 97 + 13} tall={c.tall || 1} />;
        if (c.kind === 'park') {
          const [cx, cz] = toWorld((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
          return (
            <group key={i} raycast={noRaycast}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.03, cz]} receiveShadow>
                <planeGeometry args={[c.x1 - c.x0, c.y1 - c.y0]} />
                <meshStandardMaterial color="#86C27A" roughness={1} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.02, cz]}>
                <planeGeometry args={[2.4, c.y1 - c.y0]} />
                <meshStandardMaterial color="#E7D9B8" />
              </mesh>
            </group>
          );
        }
        return null;
      })}
      <Trees points={trees} toWorld={toWorld} />
    </>
  );
}

/* ───────────────────────── Tiện ích trong bãi ───────────────────────── */

/**
 * Biển P ở cổng vào, gờ giảm tốc sau cổng, thùng rác cạnh chòi gác, trụ sạc xe điện ở 2 ô cuối mỗi khu
 * cuối cùng (minh hoạ ô ưu tiên EV).
 */
export function LotProps({ lot, toWorld }) {
  const { depth: D } = lot.size;
  const gates = lot.gates.filter((g) => g.kind !== 'ramp');
  const lastZone = lot.slots.length ? lot.slots[lot.slots.length - 1].zone : null;
  const ev = lot.slots.filter((s) => s.zone === lastZone).slice(-2);
  return (
    <group raycast={noRaycast}>
      {gates.map((g) => {
        const out = g.y <= D / 2 ? -1 : 1; // phía ra đường
        const [bx, bz] = toWorld(g.x, g.y - out * 5);
        const [px, pz] = toWorld(g.x + 4.2, g.y + out * 0.6);
        const [tx, tz] = toWorld(g.x - 6.2, g.y);
        return (
          <group key={`${g.kind}${g.x}`}>
            <mesh position={[bx, 0.08, bz]}>
              <boxGeometry args={[5.5, 0.12, 0.5]} />
              <meshStandardMaterial color="#FACC15" />
            </mesh>
            {g.kind === 'in' && (
              <group position={[px, 0, pz]}>
                <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[0.06, 0.06, 3.2, 6]} /><meshStandardMaterial color="#64748B" /></mesh>
                <mesh position={[0, 3.3, 0]}><boxGeometry args={[1.2, 1.2, 0.08]} /><meshStandardMaterial color="#1D4ED8" /></mesh>
                <Text font={MAP_FONT_800} fontSize={0.95} color="#FFFFFF" position={[0, 3.3, 0.05]}>P</Text>
                <Text font={MAP_FONT_800} fontSize={0.95} color="#FFFFFF" position={[0, 3.3, -0.05]} rotation={[0, Math.PI, 0]}>P</Text>
              </group>
            )}
            {[0, 0.7].map((dx) => (
              <mesh key={dx} position={[tx + dx, 0.45, tz]}>
                <cylinderGeometry args={[0.28, 0.24, 0.9, 10]} />
                <meshStandardMaterial color={dx ? '#16A34A' : '#F59E0B'} />
              </mesh>
            ))}
          </group>
        );
      })}
      {ev.map((sl) => {
        const d = sl.l / 2 - 0.25;
        const [x, z] = toWorld(sl.x + Math.cos(sl.heading) * d, sl.y + Math.sin(sl.heading) * d);
        return (
          <group key={`ev${sl.code}`} position={[x, 0, z]} rotation={[0, sl.heading, 0]}>
            <mesh position={[0, 0.7, 0]} castShadow><boxGeometry args={[0.3, 1.4, 0.5]} /><meshStandardMaterial color="#F8FAFC" /></mesh>
            <mesh position={[-0.16, 1, 0]}><boxGeometry args={[0.04, 0.4, 0.36]} /><meshStandardMaterial color="#22C55E" emissive="#16A34A" emissiveIntensity={0.6} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Vạch qua đường trước mỗi cổng, cắt ngang đường chính gần nhất phía ngoài cổng. */
export function Crosswalks({ gates, context, depth, toWorld }) {
  const stripes = [];
  for (const g of gates) {
    if (g.kind === 'ramp') continue;
    const out = g.y <= depth / 2 ? -1 : 1;
    const roads = context.filter((c) => c.kind === 'road' && (out < 0 ? c.y1 <= g.y + 0.5 : c.y0 >= g.y - 0.5));
    if (!roads.length) continue;
    const road = roads.reduce((a, b) => (Math.abs((a.y0 + a.y1) / 2 - g.y) < Math.abs((b.y0 + b.y1) / 2 - g.y) ? a : b));
    for (let k = 0; k < 7; k++) stripes.push({ x: g.x - 3 + k, y: (road.y0 + road.y1) / 2, len: road.y1 - road.y0 - 1.2, key: `${g.kind}${k}` });
  }
  return (
    <Instances limit={Math.max(stripes.length, 1)} raycast={noRaycast}>
      <planeGeometry args={[0.5, 1]} />
      <meshStandardMaterial color="#F8FAFC" />
      {stripes.map((st) => {
        const [x, z] = toWorld(st.x, st.y);
        return <Instance key={st.key} position={[x, -0.005, z]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, st.len, 1]} />;
      })}
    </Instances>
  );
}

/* ───────────────────────── Khu phố tới rìa khu vực ───────────────────────── */

const MODULE = 3.2; // m mỗi ô cửa sổ

/** Gộp mọi khối nhà cùng bảng màu thành 1 hình học (UV theo mét để cửa sổ không bị kéo giãn). */
function mergeTowers(list, toWorld) {
  if (!list.length) return null;
  const geos = list.map((b) => {
    const g = new BoxGeometry(b.w, b.h, b.d);
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) {
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        if (f === 2 || f === 3) {
          uv.setXY(i, 0.01, 0.01); // mái / đáy: màu nền
        } else {
          const across = f < 2 ? b.d : b.w;
          uv.setXY(i, (uv.getX(i) * across) / MODULE / 4, (uv.getY(i) * b.h) / MODULE / 4);
        }
      }
    }
    const [x, z] = toWorld(b.x, b.y);
    g.translate(x, b.h / 2, z);
    return g;
  });
  const merged = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  return merged;
}

function mergeRoofs(list, toWorld) {
  if (!list.length) return null;
  const geos = list.map((b) => {
    const g = new BoxGeometry(b.w + 0.4, 0.6, b.d + 0.4);
    const [x, z] = toWorld(b.x, b.y);
    g.translate(x, b.h + 0.3, z);
    return g;
  });
  const merged = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  return merged;
}

export function District({ size, context, area, toWorld }) {
  const { length: L, depth: D } = size;
  const plan = useMemo(() => districtLayout({ L, D, context, area }), [L, D, context, area]);
  const textures = useMemo(() => FACADES.map(([b, l]) => windowTexture(b, l)), []);
  const towers = useMemo(
    () => FACADES.map((_, k) => mergeTowers(plan.buildings.filter((b) => b.pal === k), toWorld)),
    [plan], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const roofs = useMemo(() => mergeRoofs(plan.buildings, toWorld), [plan]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => {
    towers.forEach((g) => g?.dispose());
    roofs?.dispose();
  }, [towers, roofs]);
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  const trees = useMemo(() => {
    const r = rng(L * 7 + D * 3 + 1);
    return plan.trees.map((t) => treeAt(r, t.x, t.y, 0.8));
  }, [plan, L, D]);

  const rect = (q) => {
    const [x, z] = toWorld((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2);
    return { x, z, w: q.x1 - q.x0, d: q.y1 - q.y0 };
  };
  return (
    <group raycast={noRaycast}>
      <Instances limit={Math.max(plan.roads.length, 1)} receiveShadow>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial color="#3F4652" roughness={0.95} />
        {plan.roads.map((q, i) => {
          const o = rect(q);
          return <Instance key={i} position={[o.x, -0.02, o.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[o.w, o.d, 1]} />;
        })}
      </Instances>
      <Instances limit={Math.max(plan.sidewalks.length, 1)} receiveShadow>
        <boxGeometry args={[1, 0.15, 1]} />
        <meshStandardMaterial color="#D6D3D1" roughness={0.9} />
        {plan.sidewalks.map((q, i) => {
          const o = rect(q);
          return <Instance key={i} position={[o.x, 0.075, o.z]} scale={[o.w, 1, o.d]} />;
        })}
      </Instances>
      <Instances limit={Math.max(plan.plazas.length, 1)}>
        <boxGeometry args={[1, 0.18, 1]} />
        <meshStandardMaterial color="#86C27A" roughness={1} />
        {plan.plazas.map((q, i) => {
          const o = rect(q);
          return <Instance key={i} position={[o.x, 0.09, o.z]} scale={[o.w, 1, o.d]} />;
        })}
      </Instances>
      {towers.map((g, k) => g && (
        <mesh key={k} geometry={g} castShadow receiveShadow>
          <meshStandardMaterial map={textures[k]} roughness={0.8} />
        </mesh>
      ))}
      {roofs && (
        <mesh geometry={roofs}>
          <meshStandardMaterial color="#94A3B8" roughness={0.9} />
        </mesh>
      )}
      <Trees points={trees} toWorld={toWorld} />
    </group>
  );
}
