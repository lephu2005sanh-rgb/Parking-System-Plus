// Toán camera cho bản đồ 3D (FRS-30), tương đương chính xác mockup CSS 3D đã duyệt.
//
// Mockup: mặt bằng W×H px, wrapper `scale(zoom) rotateX(tilt) rotateZ(rot) translate(-tx,-ty)`
// lấy điểm (W/2+tx, H/2+ty) làm tâm màn hình, cha có `perspective: persp px`.
// Three.js: mặt bằng nằm trên XZ (x = px ngang, z = px dọc, y hướng lên), 1 đơn vị = 1 px.
// CSS perspective p với zoom z  ⇔  camera cách tâm p/z đơn vị, FOV dọc = 2·atan(H_view/2 / p).
// Mockup đặt tâm mặt bằng ở `top: originY` (vd 55%) còn điểm tụ phối cảnh ở giữa khung (50%):
// tương đương dời camera theo trục "lên" của nó một đoạn (originY − 0,5)·H_view / zoom.
// Nhờ vậy mọi điểm trên mặt bằng hiện đúng vị trí pixel như mockup (xem viewMath.test.js).

export const DEG = Math.PI / 180;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Tâm nhìn trên mặt bằng (px) từ trạng thái view. */
export function viewTarget(view, plane) {
  return [plane.W / 2 + view.tx, 0, plane.H / 2 + view.ty];
}

/**
 * Camera Three.js từ trạng thái view.
 * @returns {{ position: number[], target: number[], up: number[], fov: number, distance: number }}
 */
export function cameraFromView(view, plane, viewportH, persp, originY = 0.5) {
  const r = view.rot * DEG, t = view.tilt * DEG;
  const target = viewTarget(view, plane);
  const distance = persp / view.zoom;
  // Hướng trên mặt bằng ứng với "xuống dưới màn hình" sau rotateZ(rot)
  const back = [Math.sin(r), 0, Math.cos(r)];
  const right = [Math.cos(r), 0, -Math.sin(r)];
  const st = Math.sin(t), ct = Math.cos(t);
  const position = [
    target[0] + distance * st * back[0],
    distance * ct,
    target[2] + distance * st * back[2],
  ];
  // up = right × forward  (forward = từ camera tới tâm)
  const f = [-st * back[0], -ct, -st * back[2]];
  const up = [
    right[1] * f[2] - right[2] * f[1],
    right[2] * f[0] - right[0] * f[2],
    right[0] * f[1] - right[1] * f[0],
  ];
  // Dời song song mặt phẳng ảnh: tâm mặt bằng hiện thấp hơn giữa khung (originY − 0,5)·H px.
  const shift = ((originY - 0.5) * viewportH) / view.zoom;
  for (let i = 0; i < 3; i++) { position[i] += up[i] * shift; target[i] += up[i] * shift; }
  const fov = (2 * Math.atan(viewportH / 2 / persp)) / DEG;
  return { position, target, up, fov, distance };
}

/**
 * Chiếu một điểm mặt bằng ra pixel màn hình đúng như CSS của mockup (dùng làm chuẩn để test,
 * và để đặt nhãn HTML khi cần). Trả về null nếu điểm ở sau camera.
 */
export function cssProject([px, py], view, plane, viewport, persp, originY = 0.5) {
  const r = view.rot * DEG, t = view.tilt * DEG;
  // translate(-tx,-ty) quanh tâm mặt bằng
  let x = px - (plane.W / 2 + view.tx);
  let y = py - (plane.H / 2 + view.ty);
  // rotateZ(rot) (y hướng xuống, quay thuận chiều kim đồng hồ trên màn hình)
  [x, y] = [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  // rotateX(tilt): z hướng về người xem
  const z = y * Math.sin(t);
  y = y * Math.cos(t);
  // scale(zoom)
  const s = view.zoom;
  const X = x * s, Y = y * s, Z = z * s;
  if (Z >= persp) return null;
  const k = persp / (persp - Z);
  // Gốc transform của mặt bằng ở (50%, originY); điểm tụ phối cảnh ở giữa khung.
  const oy = (originY - 0.5) * viewport.h;
  return [viewport.w / 2 + X * k, viewport.h / 2 + (Y + oy) * k];
}

/** Kéo xoay (mockup: rot - dx·0,45 · tilt - dy·0,3, tilt kẹp 5°–88°). */
export function rotateFromDrag(start, dx, dy) {
  return { rot: start.rot - dx * 0.45, tilt: clamp(start.tilt - dy * 0.3, 5, 88) };
}

/** Shift/chuột phải + kéo: dời tâm nhìn theo hướng màn hình, kẹp trong vùng có dữ liệu. */
export function panFromDrag(start, dx, dy, view, limits) {
  const rr = view.rot * DEG;
  const z = view.zoom;
  const ct = Math.max(0.3, Math.cos(view.tilt * DEG));
  const sx = dx / z, sy = dy / (z * ct);
  const lx = sx * Math.cos(rr) + sy * Math.sin(rr);
  const ly = -sx * Math.sin(rr) + sy * Math.cos(rr);
  return {
    tx: clamp(start.tx - lx, -limits.x, limits.x),
    ty: clamp(start.ty - ly, -limits.y, limits.y),
  };
}

/** cubic-bezier(x1,y1,x2,y2) như CSS. */
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      const d = slopeX(t);
      if (Math.abs(err) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sampleY(clamp(t, 0, 1));
  };
}

/** Chuyển cảnh của mockup: `transform .45s cubic-bezier(.2,.8,.2,1)`. */
export const VIEW_EASE = cubicBezier(0.2, 0.8, 0.2, 1);
export const VIEW_TRANSITION_MS = 450;

const KEYS = ['rot', 'tilt', 'zoom', 'tx', 'ty'];

/** Nội suy từng tham số như CSS transition giữa 2 transform cùng cấu trúc. */
export function lerpView(a, b, k) {
  const out = {};
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

export function sameView(a, b, eps = 1e-6) {
  return KEYS.every((key) => Math.abs(a[key] - b[key]) < eps);
}
