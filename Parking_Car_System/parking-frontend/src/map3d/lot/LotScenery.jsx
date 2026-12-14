import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, Path, RepeatWrapping, Shape,
  ShapeGeometry, SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useMap } from '../core/MapContext';
import { preset } from '../core/presets';
import { strokePolyline } from '../ground/parseSvgGround';
import { LOBBY } from './lotLayout';

const mergeBoxes = (list) => {
  const g = mergeGeometries(list);
  list.forEach((b) => b.dispose());
  return g;
};

// Cảnh quan cấp bãi FPT — cho mô hình "có hồn" hơn nhìn từ ngoài vào trong:
// - Khuôn viên giữa chữ ∩: thảm cỏ, toà nhà chính ĐH FPT dạng vòng có sân trong (theo OSM, relation 13698121), cây trong sân.
// - Viền ngoài hàng rào: nhịp đèn sân vườn + cọc chắn màu tím / cam (thay cho hàng cây).
// - Ánh sáng (bán cầu + nắng xiên) chỉ tác động lên các khối Lambert ở đây; nền/ô/xe vẫn là màu phẳng của mockup.
// Toạ độ: px mặt bằng (1 px = 0,1 m) → X = x, Z = y, Y = cao. Không nhận chạm (raycast tắt) để không cản chọn ô.

const noRaycast = () => null;

/** Thảm cỏ khuôn viên (bên trong làn chữ ∩, chừa mép để không đè lên ô). */
const LAWN = [[368, 500], [1688, 372], [1690, 1272], [366, 1272]];

/**
 * Toà nhà chính ĐH FPT HCM: khối vòng bao quanh sân trong (OSM multipolygon building=university).
 * Mép ngoài lấy theo OSM nhưng lùi vào ≥ 15 px khỏi dãy ô phía trong làn (trái x 285, phải x 1730, trên theo cạnh xiên)
 * để không che ô; sân trong giữ nguyên theo OSM. Cao 90 px (≈ 3 tầng theo tỉ lệ mô hình).
 */
const MAIN_OUTER = [[312, 1140], [1708, 1144], [1708, 480], [1290, 405], [312, 475]];
const MAIN_COURT = [[508, 1001], [1545, 988], [1555, 578], [1299, 492], [506, 576]];
const MAIN_H = 90;

/** Cây trong sân trong và dải cỏ phía trước toà nhà: [x, z, tỉ lệ]. */
const CAMPUS_TREES = [
  [590, 650, 1.1], [600, 930, 1.2], [760, 625, 1], [920, 600, 1.15], [1080, 585, 1.05], [1230, 560, 1.2],
  [1380, 590, 1], [1480, 660, 1.25], [1490, 920, 1.1], [1330, 945, 1.2], [1150, 950, 1], [960, 955, 1.15], [780, 950, 1.05],
  [420, 1210, 1], [620, 1225, 1.15], [860, 1205, 1.05], [1100, 1225, 1.2], [1340, 1205, 1], [1580, 1220, 1.1],
];

/**
 * Viền ngoài hàng rào (bờ trên nghiêng, cạnh trái, cạnh phải): thay hàng cây bằng nhịp đèn sân vườn + cọc chắn.
 * Mỗi đoạn chia đều theo bước `step`; cứ 4 nhịp một cột đèn, còn lại là cọc thấp xen màu tím / cam của thương hiệu.
 */
function fenceRhythm() {
  const lamps = [];
  const posts = [];
  const line = (a, b, step) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.floor(len / step);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (i % 4 === 0) lamps.push(p);
      else posts.push([...p, i % 2]);
    }
  };
  line([60, 190], [1930, 32], 40); // bờ trên (ngoài hàng rào)
  line([14, 270], [30, 1250], 40); // cạnh trái
  line([1992, 110], [1994, 1240], 40); // cạnh phải
  return { lamps, posts };
}

/** Một InstancedMesh đặt tại các điểm [x, z]; màu theo từng bản nếu có `colorOf`. */
function instanced(geometry, material, points, colorOf) {
  const m = new InstancedMesh(geometry, material, points.length);
  const o = new Object3D();
  const c = new Color();
  points.forEach((p, i) => {
    o.position.set(p[0], 0, p[1]);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (colorOf) m.setColorAt(i, c.set(colorOf(p, i)));
  });
  m.raycast = noRaycast;
  m.computeBoundingSphere();
  return m;
}

const CAPS = ['#8B5CF6', '#FF8A5B'];

/** Đèn sân vườn (cột mảnh, chụp sáng vàng nhạt, đế tròn) và cọc chắn thấp có nắp màu – vẽ instanced, 6 lần vẽ cho cả viền. */
function FenceRhythm() {
  const meshes = useMemo(() => {
    const { lamps, posts } = fenceRhythm();
    const lambert = (color) => new MeshLambertMaterial({ color });
    return [
      instanced(new CylinderGeometry(5, 6, 3, 12).translate(0, 1.5, 0), lambert('#C7D2FE'), lamps),
      instanced(new CylinderGeometry(1.4, 1.8, 44, 8).translate(0, 22, 0), lambert('#6366F1'), lamps),
      instanced(new CylinderGeometry(6, 3, 5, 12).translate(0, 47, 0), lambert('#4F46E5'), lamps),
      instanced(new IcosahedronGeometry(4.2, 1).translate(0, 42, 0), new MeshBasicMaterial({ color: '#FFF1B8', toneMapped: false }), lamps),
      instanced(new CylinderGeometry(3, 3.4, 10, 10).translate(0, 5, 0), lambert('#EEF2FF'), posts),
      instanced(new CylinderGeometry(3.4, 3.4, 2.4, 10).translate(0, 11.2, 0), new MeshLambertMaterial(), posts, (p) => CAPS[p[2]]),
    ];
  }, []);
  useEffect(() => () => {
    for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  }, [meshes]);
  return meshes.map((m, i) => <primitive key={i} object={m} />);
}

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = 120; c.height = 70;
  const g = c.getContext('2d');
  g.fillStyle = '#E9E6FB'; g.fillRect(0, 0, 120, 70);
  g.fillStyle = '#C9C3F0'; g.fillRect(0, 60, 120, 10); // gờ sàn
  const glass = g.createLinearGradient(0, 14, 0, 50);
  glass.addColorStop(0, '#A5B4FC'); glass.addColorStop(1, '#7C8CF0');
  g.fillStyle = glass; g.fillRect(14, 14, 92, 36);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(14, 14, 92, 4); // ánh kính
  g.fillStyle = '#E9E6FB'; g.fillRect(58, 14, 4, 36); // song cửa
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const toShape = (pts, shape) => {
  pts.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  shape.closePath();
  return shape;
};

/**
 * Khối vòng: đùn mặt bằng (có lỗ sân trong) lên MAIN_H. Đùn theo +z rồi xoay −90° quanh X → cao theo +Y,
 * toạ độ mặt bằng (x, z) giữ nguyên nhờ đảo dấu z khi dựng Shape. UV tường của ExtrudeGeometry tính theo đơn vị thế giới
 * → texture lặp 1/60 × 1/35 để mỗi ô cửa ≈ 6 m × 3,5 m (một tầng).
 */
function mainGeometry() {
  const shape = toShape(MAIN_OUTER, new Shape());
  shape.holes.push(toShape(MAIN_COURT, new Path()));
  return new ExtrudeGeometry(shape, { depth: MAIN_H, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

/** Viền mái (gờ cam) chạy quanh cả mép ngoài lẫn mép sân trong. */
function rimGeometry() {
  const tri = [];
  strokePolyline(MAIN_OUTER, true, 7, tri);
  strokePolyline(MAIN_COURT, true, 7, tri);
  const pos = [];
  for (let i = 0; i < tri.length; i += 2) pos.push(tri[i], MAIN_H + 0.6, tri[i + 1]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Thiết bị trên mái: vài cụm máy lạnh / lồng thang rải dọc các cánh: [x, z, rộng, sâu, cao]. */
const ROOF_UNITS = [
  [410, 620, 40, 28, 14], [410, 900, 22, 22, 7], [760, 1075, 26, 20, 7], [1120, 1070, 44, 30, 14],
  [1440, 1070, 22, 22, 7], [1630, 820, 40, 28, 14], [1630, 600, 22, 22, 7], [1000, 470, 26, 20, 7],
];

/**
 * Toà nhà hạ thấp dần khi phóng vào (zoom từ mức tổng quan → 1,5 lần) để mái không che dãy ô sát tường:
 * nhìn toàn khu vẫn là khối 3D, vào gần chọn ô thì chỉ còn ¼ chiều cao (toàn khu: 0,85).
 */
function useBuildingScale() {
  return useMap((s) => {
    const home = preset(s.device, 'lot').home.zoom;
    const t = Math.min(1, Math.max(0, (s.view.zoom - home) / (home * 0.5)));
    return 0.85 - 0.6 * t;
  });
}

function Campus() {
  const target = useBuildingScale();
  const building = useRef(null);
  useFrame((state) => {
    const g = building.current;
    if (!g) return;
    const d = target - g.scale.y;
    if (Math.abs(d) < 0.002) { g.scale.y = target; return; }
    g.scale.y += d * 0.18;
    state.invalidate();
  });
  const parts = useMemo(() => {
    const shape = new Shape();
    LAWN.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    const lawn = new ShapeGeometry(shape).rotateX(Math.PI / 2);
    const tex = windowTexture();
    tex.repeat.set(1 / 60, 1 / 35);
    const units = mergeBoxes(ROOF_UNITS.map(([x, z, w, d, h]) => new BoxGeometry(w, h, d).translate(x, MAIN_H + h / 2, z)));
    return {
      lawn,
      lawnMat: new MeshBasicMaterial({ color: '#CFEFD3', side: DoubleSide, toneMapped: false }),
      main: mainGeometry(),
      // nhóm 0 = mặt đáy + mái, nhóm 1 = tường
      mainMats: [new MeshLambertMaterial({ color: '#EEEBFF' }), new MeshLambertMaterial({ map: tex })],
      rim: rimGeometry(),
      rimMat: new MeshBasicMaterial({ color: '#FF8A5B', side: DoubleSide, toneMapped: false }),
      units,
      unitMat: new MeshLambertMaterial({ color: '#A8AEC8' }),
      tex,
    };
  }, []);
  useEffect(() => () => {
    [parts.lawn, parts.main, parts.rim, parts.units].forEach((g) => g.dispose());
    [parts.lawnMat, ...parts.mainMats, parts.rimMat, parts.unitMat].forEach((m) => m.dispose());
    parts.tex.dispose();
  }, [parts]);
  return (
    <group>
      {/* 0,8: trên các lớp tô nền của bãi (≈ 0,64), dưới vạch kẻ/chữ nền (≈ 0,94 / 1,24) */}
      <mesh geometry={parts.lawn} material={parts.lawnMat} position-y={0.8} raycast={noRaycast} />
      <group ref={building}>
        <mesh geometry={parts.main} material={parts.mainMats} raycast={noRaycast} />
        <mesh geometry={parts.rim} material={parts.rimMat} raycast={noRaycast} />
        <mesh geometry={parts.units} material={parts.unitMat} raycast={noRaycast} />
      </group>
    </group>
  );
}

const LEAVES = ['#4ADE80', '#34D399', '#22C55E', '#86EFAC', '#10B981'];

/** Cây low-poly (thân trụ + tán khối 20 mặt), vẽ instanced: hai lần vẽ cho mọi cây. */
function Trees({ items }) {
  const meshes = useMemo(() => {
    const trunk = new InstancedMesh(
      new CylinderGeometry(2.6, 3.6, 16, 6).translate(0, 8, 0),
      new MeshLambertMaterial({ color: '#B08968' }),
      items.length,
    );
    const crown = new InstancedMesh(
      new IcosahedronGeometry(20, 0).translate(0, 32, 0),
      new MeshLambertMaterial({ flatShading: true }),
      items.length,
    );
    const o = new Object3D();
    const c = new Color();
    items.forEach(([x, z, s], i) => {
      o.position.set(x, 0, z);
      o.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      trunk.setMatrixAt(i, o.matrix);
      crown.setMatrixAt(i, o.matrix);
      crown.setColorAt(i, c.set(LEAVES[(i * 3) % LEAVES.length]));
    });
    trunk.raycast = noRaycast;
    crown.raycast = noRaycast;
    trunk.computeBoundingSphere();
    crown.computeBoundingSphere();
    return { trunk, crown };
  }, [items]);
  useEffect(() => () => {
    for (const m of [meshes.trunk, meshes.crown]) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  }, [meshes]);
  return (
    <>
      <primitive object={meshes.trunk} />
      <primitive object={meshes.crown} />
    </>
  );
}

export default function LotScenery() {
  const trees = useMemo(() => CAMPUS_TREES.filter(([x, z]) => Math.hypot(x - LOBBY.x, z - LOBBY.y) > 60), []);
  return (
    <>
      {/* Nắng xiên từ phía đông nam + bầu trời tím nhạt: mặt tường quay về hướng khác nhau sáng tối khác nhau. */}
      <hemisphereLight args={['#F5F3FF', '#A5B4FC', 1.5]} />
      <directionalLight position={[2600, 1500, 1800]} intensity={2.2} color="#FFF7ED" />
      <Campus />
      <Trees items={trees} />
      <FenceRhythm />
    </>
  );
}
