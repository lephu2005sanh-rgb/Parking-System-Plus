import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import {
  BoxGeometry, Color, DoubleSide, InstancedBufferAttribute, Matrix4, MeshBasicMaterial, Object3D, PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { useMapApi, useMap } from '../core/MapContext';
import { CARS, SLOT_H, SLOT_W, ST, STATE_KEYS } from './lotModel';
import {
  CODE_BAND, CODE_CELL, CODE_COLS, STATE_CELL, createCodeAtlas, createEvTexture, createOutlineTexture, createStateAtlas,
} from './slotArt';
import { PULSE_ENABLED } from '../markers/markerArt';

// 134 ô của bãi FPT trong MỘT lần vẽ (InstancedMesh): nền/biểu tượng lấy từ atlas trạng thái, mã ô từ atlas
// chữ. Xe đang đỗ, huy hiệu EV, viền chọn/hover là các mesh riêng (cũng instanced). Đổi trạng thái ô chỉ
// cập nhật thuộc tính instance rồi vẽ lại một khung.

/** Độ nâng (px) so với mặt bằng: ô nằm trên nền và chữ nền (0,6). */
export const SLOT_LIFT = 1;
const ORDER = { slot: 5, outline: 7, ev: 8 };
const STATE_INDEX = Object.fromEntries(STATE_KEYS.map((k, i) => [k, i]));

const slotVert = /* glsl */ `
  attribute float aState;
  attribute float aCode;
  attribute vec3 aInk;
  varying vec2 vP;
  varying float vState;
  varying float vCode;
  varying vec3 vInk;
  void main() {
    vP = vec2(uv.x, 1.0 - uv.y) * vec2(${SLOT_W.toFixed(1)}, ${SLOT_H.toFixed(1)});
    vState = aState; vCode = aCode; vInk = aInk;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;

const slotFrag = /* glsl */ `
  uniform sampler2D uState;
  uniform sampler2D uCode;
  uniform vec2 uStateSize;
  uniform vec2 uCodeSize;
  varying vec2 vP;
  varying float vState;
  varying float vCode;
  varying vec3 vInk;
  void main() {
    vec2 su = vec2(vState * ${STATE_CELL.w.toFixed(1)} + 2.0 + vP.x, 2.0 + vP.y) / uStateSize;
    vec4 base = texture2D(uState, su);
    float a = 0.0;
    if (vP.y > ${CODE_BAND.y0.toFixed(1)} && vP.y < ${CODE_BAND.y1.toFixed(1)}) {
      float col = mod(vCode, ${CODE_COLS.toFixed(1)});
      float row = floor(vCode / ${CODE_COLS.toFixed(1)} + 0.001);
      vec2 cu = vec2(col * ${CODE_CELL.w.toFixed(1)} + 2.0 + vP.x, row * ${CODE_CELL.h.toFixed(1)} + 2.0 + vP.y - ${CODE_BAND.y0.toFixed(1)}) / uCodeSize;
      a = texture2D(uCode, cu).a;
    }
    if (base.a < 0.01) discard;
    gl_FragColor = vec4(mix(base.rgb, vInk, a), base.a);
  }`;

/** Xe: màu theo mặt (nóc / đầu-đuôi có đèn / hai bên) lấy từ thuộc tính instance; buồng lái dùng màu kính. */
const carVert = /* glsl */ `
  attribute vec3 aTop;
  attribute vec3 aSide;
  attribute vec3 aSide2;
  varying vec3 vTop; varying vec3 vSide; varying vec3 vSide2;
  varying vec3 vN; varying vec2 vUv;
  void main() {
    vTop = aTop; vSide = aSide; vSide2 = aSide2; vN = normal; vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;

const carFrag = /* glsl */ `
  uniform float uCabin;
  varying vec3 vTop; varying vec3 vSide; varying vec3 vSide2;
  varying vec3 vN; varying vec2 vUv;
  void main() {
    vec3 c;
    if (vN.y > 0.5) c = vTop;
    else if (abs(vN.z) > 0.5) {
      c = uCabin > 0.5 ? vec3(0.729, 0.902, 0.992) : vSide;
      // đèn: 2 ô 4×3 trên mặt 15×9 (đầu vàng, đuôi đỏ)
      bool lamp = vUv.y > 3.0 / 9.0 && vUv.y < 6.0 / 9.0 &&
        ((vUv.x > 2.0 / 15.0 && vUv.x < 6.0 / 15.0) || (vUv.x > 9.0 / 15.0 && vUv.x < 13.0 / 15.0));
      if (uCabin < 0.5 && lamp) c = vN.z < 0.0 ? vec3(0.996, 0.941, 0.541) : vec3(0.973, 0.443, 0.443);
    } else c = uCabin > 0.5 ? vec3(0.576, 0.773, 0.992) : vSide2;
    gl_FragColor = vec4(c, 1.0);
  }`;

const evFrag = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.01) discard;
    gl_FragColor = vec4(mix(vColor, vec3(0.941, 0.976, 1.0), t.g), t.a);
  }`;
const evVert = /* glsl */ `
  attribute vec3 aColor;
  varying vec2 vUv;
  varying vec3 vColor;
  void main() {
    vUv = vec2(uv.x, 1.0 - uv.y); vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;

/** Vòng sáng "đang sạc" (mockup .pk-charge: box-shadow 0 → 5 px, mờ dần, chu kỳ 1,4 s). */
const chargeFrag = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0 * 13.0;    // px tính từ tâm (vòng ngoài 13 px)
    float t = 0.5 - 0.5 * cos(uTime * 6.2832 / 1.4);
    float edge = 8.0 + 5.0 * t;
    float a = (r > 8.0 && r < edge) ? 0.55 * (1.0 - t) : 0.0;
    if (a < 0.01) discard;
    gl_FragColor = vec4(0.133, 0.773, 0.369, a);
  }`;
const chargeVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;

// Màu hex → giá trị sRGB thô (shader xuất thẳng, giống nền bản đồ). Color(hex) trong three đã đổi sang
// linear nếu ColorManagement bật, nên đọc lại bằng getRGB(…, SRGB) cho chắc.
function srgb(hex) {
  const c = new Color(hex);
  const out = { r: 0, g: 0, b: 0 };
  c.getRGB(out, 'srgb');
  return [out.r, out.g, out.b];
}

/** Ma trận đặt một vật ở tâm ô, xoay theo góc ô (CSS rotate(a) theo chiều kim đồng hồ ↔ quay quanh Y −a). */
function slotMatrix(s, lift, out = new Matrix4()) {
  const o = new Object3D();
  o.position.set(s.x, lift, s.y);
  o.rotation.y = (-s.a * Math.PI) / 180;
  o.updateMatrix();
  return out.copy(o.matrix);
}

function useSlotGeometry() {
  return useMemo(() => {
    const plane = new PlaneGeometry(SLOT_W, SLOT_H).rotateX(-Math.PI / 2);
    // Xe: thân 18,6 × 11,2 × 38,4 lùi về đuôi ô 4,3 px; buồng lái 13,6 × 6,2 × 16,1 trên nóc (mockup ×1,24).
    const body = new BoxGeometry(18.6, 11.16, 38.44).translate(0, 5.58, 4.3);
    const cabin = new BoxGeometry(13.64, 6.2, 16.12).translate(0, 11.16 + 3.1, 4.3);
    // Huy hiệu EV: tâm ở (+15, −30) so với tâm ô, nổi 12 px.
    const ev = new PlaneGeometry(16, 16).rotateX(-Math.PI / 2).translate(15, 12, -30);
    const charge = new PlaneGeometry(26, 26).rotateX(-Math.PI / 2).translate(15, 11.9, -30);
    // Viền chọn/hover: khung ô + lề 14 px mỗi bên cho quầng sáng (khớp createOutlineTexture).
    const outline = new PlaneGeometry(SLOT_W + 28, SLOT_H + 28).rotateX(-Math.PI / 2);
    return { plane, body, cabin, ev, charge, hover: outline, selected: outline.clone() };
  }, []);
}

// ---------- cập nhật mesh (hàm thuần mức module, gọi từ effect với ref.current) ----------

function placeStatic(mesh, ev, slots) {
  const m = new Matrix4();
  slots.forEach((s, i) => mesh.setMatrixAt(i, slotMatrix(s, SLOT_LIFT, m)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.geometry.setAttribute('aCode', new InstancedBufferAttribute(Float32Array.from(slots, (_, i) => i), 1));
  mesh.computeBoundingSphere();
  // Huy hiệu EV (tĩnh theo thiết kế twin).
  const evSlots = slots.filter((s) => s.ev);
  evSlots.forEach((s, k) => ev.setMatrixAt(k, slotMatrix(s, SLOT_LIFT, m)));
  ev.count = evSlots.length;
  ev.instanceMatrix.needsUpdate = true;
  ev.computeBoundingSphere();
}

/** Trạng thái → thuộc tính instance (134 số + 134 màu), xe đang đỗ, màu huy hiệu EV, vòng đang sạc. */
function applyStates({ mesh, body, cabin, ev, charge }, slots, states) {
  const st = new Float32Array(slots.length);
  const ink = new Float32Array(slots.length * 3);
  states.forEach((k, i) => {
    st[i] = STATE_INDEX[k] ?? STATE_INDEX.L;
    ink.set(srgb(ST[k]?.ink ?? ST.L.ink), i * 3);
  });
  mesh.geometry.setAttribute('aState', new InstancedBufferAttribute(st, 1));
  mesh.geometry.setAttribute('aInk', new InstancedBufferAttribute(ink, 3));

  const m = new Matrix4();
  const parked = slots.filter((_, i) => states[i] === 'O');
  for (const car of [body, cabin]) {
    const top = new Float32Array(slots.length * 3);
    const side = new Float32Array(slots.length * 3);
    const side2 = new Float32Array(slots.length * 3);
    parked.forEach((s, k) => {
      car.setMatrixAt(k, slotMatrix(s, SLOT_LIFT, m));
      const c = CARS[(s.i * 3) % CARS.length];
      top.set(srgb(c[0]), k * 3); side.set(srgb(c[1]), k * 3); side2.set(srgb(c[2]), k * 3);
    });
    car.count = parked.length;
    car.instanceMatrix.needsUpdate = true;
    car.geometry.setAttribute('aTop', new InstancedBufferAttribute(top, 3));
    car.geometry.setAttribute('aSide', new InstancedBufferAttribute(side, 3));
    car.geometry.setAttribute('aSide2', new InstancedBufferAttribute(side2, 3));
    car.computeBoundingSphere();
  }

  const evSlots = slots.filter((s) => s.ev);
  const evColor = new Float32Array(slots.length * 3);
  const charging = [];
  evSlots.forEach((s, k) => {
    const on = states[s.i] === 'O';
    evColor.set(srgb(on ? '#22C55E' : '#0EA5E9'), k * 3);
    if (on) charging.push(s);
  });
  ev.geometry.setAttribute('aColor', new InstancedBufferAttribute(evColor, 3));
  charging.forEach((s, k) => charge.setMatrixAt(k, slotMatrix(s, SLOT_LIFT, m)));
  charge.count = charging.length;
  charge.instanceMatrix.needsUpdate = true;
  charge.computeBoundingSphere();
}

/** Đặt viền (chọn/hover) lên ô s; s rỗng thì ẩn. */
function placeOutline(mesh, s, lift) {
  mesh.visible = !!s;
  if (!s) return;
  mesh.position.set(s.x, lift, s.y);
  mesh.rotation.set(0, (-s.a * Math.PI) / 180, 0);
}

function setTime(mesh, t) {
  mesh.material.uniforms.uTime.value = t;
}

export default function SlotField({ slots, states, onPick }) {
  const store = useMapApi();
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const sel = useMap((s) => s.sel.lot);
  const geo = useSlotGeometry();
  const slotsRef = useRef();
  const bodyRef = useRef();
  const cabinRef = useRef();
  const evRef = useRef();
  const chargeRef = useRef();
  const hoverRef = useRef();
  const selectedRef = useRef();
  const hoverIndex = useRef(-1);

  const art = useMemo(() => ({
    state: createStateAtlas(),
    code: createCodeAtlas(slots.map((s) => s.short)),
    selectedTex: createOutlineTexture('selected'),
    hoverTex: createOutlineTexture('hover'),
    ev: createEvTexture(),
  }), [slots]);
  const materials = useMemo(() => {
    const n = STATE_KEYS.length;
    return {
      slot: new ShaderMaterial({
        vertexShader: slotVert,
        fragmentShader: slotFrag,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uState: { value: art.state },
          uCode: { value: art.code.texture },
          uStateSize: { value: [STATE_CELL.w * n, STATE_CELL.h] },
          uCodeSize: { value: [CODE_CELL.w * CODE_COLS, CODE_CELL.h * art.code.rows] },
        },
      }),
      body: new ShaderMaterial({ vertexShader: carVert, fragmentShader: carFrag, uniforms: { uCabin: { value: 0 } } }),
      cabin: new ShaderMaterial({ vertexShader: carVert, fragmentShader: carFrag, uniforms: { uCabin: { value: 1 } } }),
      ev: new ShaderMaterial({ vertexShader: evVert, fragmentShader: evFrag, transparent: true, depthWrite: false, uniforms: { uMap: { value: art.ev } } }),
      charge: new ShaderMaterial({ vertexShader: chargeVert, fragmentShader: chargeFrag, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } } }),
      selected: new MeshBasicMaterial({ map: art.selectedTex.texture, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }),
      hover: new MeshBasicMaterial({ map: art.hoverTex.texture, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }),
    };
  }, [art]);

  useEffect(() => () => {
    Object.values(materials).forEach((m) => m.dispose());
    [art.state, art.code.texture, art.selectedTex.texture, art.hoverTex.texture, art.ev].forEach((t) => t.dispose());
  }, [materials, art]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  // Ma trận các ô (tĩnh) + mã ô + huy hiệu EV.
  useEffect(() => {
    placeStatic(slotsRef.current, evRef.current, slots);
    invalidate();
  }, [slots, invalidate]);

  useEffect(() => {
    applyStates({ mesh: slotsRef.current, body: bodyRef.current, cabin: cabinRef.current, ev: evRef.current, charge: chargeRef.current }, slots, states);
    invalidate();
  }, [slots, states, invalidate]);

  // Vòng "đang sạc" nhấp nháy ~30 khung/giây khi có xe EV đang sạc (tôn trọng giảm chuyển động).
  const chargingCount = useMemo(() => slots.filter((s) => s.ev && states[s.i] === 'O').length, [slots, states]);
  useEffect(() => {
    if (!PULSE_ENABLED || !chargingCount) return undefined;
    const t0 = performance.now();
    const id = setInterval(() => {
      if (document.hidden) return;
      setTime(chargeRef.current, (performance.now() - t0) / 1000);
      invalidate();
    }, 33);
    return () => clearInterval(id);
  }, [chargingCount, invalidate]);

  // Viền ô đang chọn.
  useEffect(() => {
    placeOutline(selectedRef.current, slots[sel], SLOT_LIFT + 0.4);
    invalidate();
  }, [sel, slots, invalidate]);

  const setHover = (i) => {
    if (hoverIndex.current === i) return;
    hoverIndex.current = i;
    const s = i !== store.getState().sel.lot ? slots[i] : null;
    placeOutline(hoverRef.current, s, SLOT_LIFT + 0.3);
    setCursor(gl.domElement, slots[i] ? 'pointer' : '');
    invalidate();
  };

  return (
    <group>
      <instancedMesh
        ref={slotsRef}
        args={[geo.plane, materials.slot, slots.length]}
        renderOrder={ORDER.slot}
        onClick={(e) => {
          e.stopPropagation();
          if (store.getState().justDragged) return;
          onPick(e.instanceId);
        }}
        onPointerMove={(e) => { e.stopPropagation(); setHover(e.instanceId); }}
        onPointerOut={() => setHover(-1)}
      />
      <instancedMesh ref={bodyRef} args={[geo.body, materials.body, slots.length]} raycast={noRaycast} />
      <instancedMesh ref={cabinRef} args={[geo.cabin, materials.cabin, slots.length]} raycast={noRaycast} />
      <instancedMesh ref={evRef} args={[geo.ev, materials.ev, slots.length]} renderOrder={ORDER.ev} raycast={noRaycast} />
      <instancedMesh ref={chargeRef} args={[geo.charge, materials.charge, slots.length]} renderOrder={ORDER.ev - 0.5} raycast={noRaycast} />
      <mesh ref={hoverRef} visible={false} geometry={geo.hover} material={materials.hover} renderOrder={ORDER.outline} raycast={noRaycast} />
      <mesh ref={selectedRef} visible={false} geometry={geo.selected} material={materials.selected} renderOrder={ORDER.outline} raycast={noRaycast} />
    </group>
  );
}

const noRaycast = () => null;

/** Đổi con trỏ ở mức module (tránh lint "mutation" trong component). */
function setCursor(el, value) {
  el.style.cursor = value;
}

