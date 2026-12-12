import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, ShaderMaterial,
} from 'three';
import { strokePolyline } from '../ground/parseSvgGround';
import PulseDriver from '../markers/PulseDriver';
import { PULSE_ENABLED } from '../markers/markerArt';
import { SLOT_LIFT } from './SlotField';

// Đường dẫn từ Cổng 1 tới ô đang chọn (mockup: 2 lớp path ở translateZ(2px)):
// - nét lót #FFF4EC rộng 22, khớp/đầu tròn, mờ .95;
// - nét đứt #FF6B4A rộng 10, gạch 16 cách 10, đầu tròn, chạy về phía ô (stroke-dashoffset −26 / 0,9 s);
// - điểm rẽ: tròn r12 nền kem viền cam 5; điểm xuất phát: tròn r15 cam viền #FFE4D6 6;
// - ghim ở ô: vòng nhấp nháy, cột 70 px, nhãn mã ô + khoảng cách.

export const ROUTE_Y = SLOT_LIFT + 1.5;
/** Độ cao đỉnh cột ghim (nhãn nổi gắn ở đây). */
export const PIN_TOP = ROUTE_Y + 70;
const ORDER = { under: 6, dash: 6.1, dots: 6.2, pin: 6.3 };
const noRaycast = () => null;

const dashVert = /* glsl */ `
  attribute float aDist;
  attribute float aSide;
  varying float vDist;
  varying float vSide;
  void main() {
    vDist = aDist; vSide = aSide;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const dashFrag = /* glsl */ `
  uniform float uOffset;
  varying float vDist;
  varying float vSide;
  void main() {
    float d = mod(vDist - uOffset, 26.0);
    float w = vSide * 5.0;
    bool on = d < 16.0
      || (d < 21.0 && length(vec2(d - 16.0, w)) < 5.0)
      || (d > 21.0 && length(vec2(26.0 - d, w)) < 5.0);
    if (!on) discard;
    gl_FragColor = vec4(1.0, 0.420, 0.290, 1.0);
  }`;

/** Dải rộng `width` dọc đường gấp khúc, khớp vát (miter) – có lý trình từng đỉnh cho shader nét đứt. */
function ribbon(pts, width) {
  const r = width / 2;
  const pos = [];
  const dist = [];
  const side = [];
  let s = 0;
  const left = [];
  const right = [];
  const along = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
    const d0 = norm(i > 0 ? [p[0] - a[0], p[1] - a[1]] : [b[0] - p[0], b[1] - p[1]]);
    const d1 = norm(i < pts.length - 1 ? [b[0] - p[0], b[1] - p[1]] : d0);
    const n0 = [-d0[1], d0[0]];
    const m = norm([n0[0] - d1[1], n0[1] + d1[0]]);
    const k = r / Math.max(0.3, m[0] * n0[0] + m[1] * n0[1]);
    left.push([p[0] + m[0] * k, p[1] + m[1] * k]);
    right.push([p[0] - m[0] * k, p[1] - m[1] * k]);
    along.push(s);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const quad = [[left[i], along[i], 1], [right[i], along[i], -1], [right[i + 1], along[i + 1], -1], [left[i], along[i], 1], [right[i + 1], along[i + 1], -1], [left[i + 1], along[i + 1], 1]];
    for (const [[x, y], dd, sd] of quad) { pos.push(x, ROUTE_Y + 0.05, y); dist.push(dd); side.push(sd); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('aDist', new Float32BufferAttribute(dist, 1));
  g.setAttribute('aSide', new Float32BufferAttribute(side, 1));
  return g;
}

function norm([x, y]) {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

function flatGeometry(tri, y) {
  const xyz = new Float32Array((tri.length / 2) * 3);
  for (let i = 0, j = 0; i < tri.length; i += 2, j += 3) { xyz[j] = tri[i]; xyz[j + 1] = y; xyz[j + 2] = tri[i + 1]; }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  return g;
}

/** Nét đứt chạy (stroke-dashoffset −26 / 0,9 s) và vòng ghim nhấp nháy (pkpulse 1,6 s: scale 1 → 1,5, mờ .9 → .3). */
function animate(dash, pulse, t) {
  if (dash) dash.material.uniforms.uOffset.value = PULSE_ENABLED ? (t / 0.9) * 26 : 0;
  if (!pulse) return;
  const ph = PULSE_ENABLED ? 0.5 - 0.5 * Math.cos((t * Math.PI * 2) / 1.6) : 0;
  pulse.scale.setScalar(1 + 0.5 * ph);
  pulse.material.opacity = 0.5 * (0.9 - 0.6 * ph);
}

const mat = (color, opacity = 1) => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, depthWrite: false, side: DoubleSide });

export default function LotRoute({ route, pin }) {
  const geos = useMemo(() => {
    const tri = [];
    strokePolyline(route.pts, false, 22, tri, 'round');
    return { under: flatGeometry(tri, ROUTE_Y), dash: ribbon(route.pts, 10) };
  }, [route]);
  useEffect(() => () => { geos.under.dispose(); geos.dash.dispose(); }, [geos]);

  const shared = useMemo(() => ({
    under: mat('#FFF4EC', 0.95),
    dash: new ShaderMaterial({ vertexShader: dashVert, fragmentShader: dashFrag, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uOffset: { value: 0 } } }),
    coral: mat('#FF6B4A'), cream: mat('#FFF4EC'), peach: mat('#FFE4D6'), indigo: mat('#6366F1'),
    pulse: mat('#6366F1', 0.5),
    disc: (r) => new CircleGeometry(r, 32).rotateX(-Math.PI / 2),
    pole: new CylinderGeometry(2, 2, 70, 10).translate(0, 35, 0),
  }), []);
  const discs = useMemo(() => ({ r9: shared.disc(9.5), r14: shared.disc(14.5), r12: shared.disc(12), r18: shared.disc(18), pulse: shared.disc(12) }), [shared]);
  useEffect(() => () => {
    Object.values(shared).forEach((v) => v?.dispose?.());
    Object.values(discs).forEach((g) => g.dispose());
  }, [shared, discs]);

  const pulseRef = useRef();
  const dashRef = useRef();
  useFrame(({ clock }) => animate(dashRef.current, pulseRef.current, clock.getElapsedTime()));

  return (
    <group>
      <PulseDriver />
      <mesh geometry={geos.under} material={shared.under} renderOrder={ORDER.under} raycast={noRaycast} />
      <mesh ref={dashRef} geometry={geos.dash} material={shared.dash} renderOrder={ORDER.dash} raycast={noRaycast} />
      {route.turns.map(([x, y], i) => (
        <group key={i} position={[x, ROUTE_Y + 0.1, y]}>
          <mesh geometry={discs.r14} material={shared.coral} renderOrder={ORDER.dots} raycast={noRaycast} />
          <mesh geometry={discs.r9} material={shared.cream} position-y={0.05} renderOrder={ORDER.dots + 0.01} raycast={noRaycast} />
        </group>
      ))}
      <group position={[route.start[0], ROUTE_Y + 0.1, route.start[1]]}>
        <mesh geometry={discs.r18} material={shared.peach} renderOrder={ORDER.dots} raycast={noRaycast} />
        <mesh geometry={discs.r12} material={shared.coral} position-y={0.05} renderOrder={ORDER.dots + 0.01} raycast={noRaycast} />
      </group>
      <group position={[pin[0], ROUTE_Y + 0.2, pin[1]]}>
        <mesh ref={pulseRef} geometry={discs.pulse} material={shared.pulse} renderOrder={ORDER.pin} raycast={noRaycast} />
        <mesh geometry={shared.pole} material={shared.indigo} raycast={noRaycast} />
      </group>
    </group>
  );
}
