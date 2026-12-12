// Thông số camera từng cấp, lấy nguyên từ mockup đã duyệt
// (tools/map3d/mockup/Main.dc.html = web, Mobile.dc.html = app).
import { clamp } from './viewMath';

export const LEVELS = ['country', 'map', 'lot'];

/** Cấp cha → cấp con và ngược lại (không bao giờ nhảy cóc, FRS-30 mục 9). */
export const CHILD = { country: 'map', map: 'lot', lot: null };
export const PARENT = { country: null, map: 'country', lot: 'map' };

/** Kích thước mặt bằng (px) của từng cấp. */
export const PLANES = {
  country: { W: 2568, H: 2969 }, // 1 px = 600 m
  map: { W: 4800, H: 3000 },     // 1 px = 7,5 m (TP.HCM)
  lot: { W: 2000, H: 1340 },     // 1 px = 0,1 m (bãi FPT HCM)
};

/** Giới hạn kéo dời tâm nhìn (px quanh tâm mặt bằng). */
export const PAN_LIMITS = {
  country: { x: 1000, y: 1200 },
  map: { x: 1700, y: 1100 },
  lot: { x: 1400, y: 1100 },
};

const PRESETS = {
  web: {
    country: {
      home: { rot: 0, tilt: 26, zoom: 0.27, tx: 20, ty: 230 },
      zMin: 0.2, zMax: 1.4, pickZoom: 0.62, diveMax: 1.4,
      persp: () => 4200, bbMax: 4, bbK: 1, nameAt: 0.5, originY: 0.55, mkK: 0.42, mkMax: 2.4,
    },
    map: {
      home: { rot: -18, tilt: 38, zoom: 0.36, tx: -11, ty: -98 },
      zMin: 0.3, zMax: 1.8, pickZoom: 0.8, diveMax: 1.8,
      persp: () => 4200, bbMax: 3, bbK: 1, originY: 0.56, mkK: 0.6, mkMax: 2,
    },
    lot: {
      home: { rot: -6, tilt: 50, zoom: 0.52, tx: 0, ty: -40 },
      zMin: 0.3, zMax: 2.6, pickZoom: 1.3,
      persp: (eff) => 2600 + 2400 * clamp((1 - eff) / 0.5, 0, 1), bbMax: 3, bbK: 1, originY: 0.56,
      ctxMax: 1.45, compactAt: 1.45,
    },
  },
  mobile: {
    country: {
      home: { rot: 0, tilt: 26, zoom: 0.82, tx: 20, ty: -10 },
      zMin: 0.6, zMax: 6, pickZoom: 2.2, diveMax: 6,
      persp: () => 2400, bbMax: 9, bbK: 0.85, nameAt: 0.36, originY: 0.52, mkK: 0.4, mkMax: 4, bbScreenMax: 1.5,
    },
    map: {
      home: { rot: -18, tilt: 40, zoom: 0.62, tx: -56, ty: -112 },
      zMin: 0.45, zMax: 4, pickZoom: 1.4, diveMax: 4,
      persp: () => 2400, bbMax: 9, bbK: 0.85, originY: 0.56, mkK: 0.5, mkMax: 4.5, bbScreenMax: 1.5,
    },
    lot: {
      home: { rot: -6, tilt: 50, zoom: 1, tx: 0, ty: -40 },
      zMin: 0.8, zMax: 6, pickZoom: 3.2,
      persp: (eff) => 1500 + 1500 * clamp((0.6 - eff) / 0.4, 0, 1), bbMax: 4.5, bbK: 0.85, originY: 0.58,
      ctxMax: 0.7, compactAt: Infinity,
    },
  },
};

/** Mockup app thiết kế cho khung điện thoại; màn hẹp hơn ngưỡng này dùng bộ thông số app. */
export const MOBILE_MAX_WIDTH = 768;

export function deviceFor(width) {
  return width < MOBILE_MAX_WIDTH ? 'mobile' : 'web';
}

export function preset(device, level) {
  return PRESETS[device][level];
}

/**
 * Tỉ lệ hiển thị thật từ mức zoom (mockup SCALE_OF): web eff = zoom, app eff = 0,2 × zoom – bản app
 * dùng thang zoom lớn hơn (0,6–6) cho cùng khung nhìn. Camera, phối cảnh, nhãn, khối và kéo dời đều
 * tính theo eff; số % trên nút zoom vẫn là zoom.
 */
const SCALE_OF = { web: 1, mobile: 0.2 };

export function effScale(device, zoom) {
  return zoom * SCALE_OF[device];
}

/** Hệ số phóng nhãn nổi để giữ cỡ chữ đọc được khi thu nhỏ (mockup: bbS). */
export function billboardScale(device, level, zoom) {
  const p = preset(device, level);
  return clamp(p.bbK / effScale(device, zoom), 0.9, p.bbMax);
}

/**
 * Trần cỡ nhãn nổi trên màn hình (chỉ App): công thức mockup cho App phóng nhãn tới ~3,4× ở cấp TP.HCM,
 * rộng hơn cả màn điện thoại và che nhau. Người dùng duyệt (2026-12-12) giới hạn hệ số phóng ngang trên
 * màn hình ở bbScreenMax, thu đều cả hai chiều để giữ tỉ lệ nhãn. Trả hệ số nhân (≤ 1).
 */
export function billboardCap(device, level, screenScaleX) {
  const max = preset(device, level).bbScreenMax;
  return max && screenScaleX > max ? max / screenScaleX : 1;
}

/**
 * Hệ số phóng khối đánh dấu (tỉnh: ck, bãi: mk) khi thu nhỏ – chỉ phóng mặt đáy, không phóng chiều cao
 * (CSS scale() 2 chiều của mockup). Cấp bãi không dùng (trả 1).
 */
export function markerScale(device, level, zoom) {
  const p = preset(device, level);
  return p.mkK ? clamp(p.mkK / effScale(device, zoom), 1, p.mkMax) : 1;
}

/** Lao xuống khi đi sâu: zoom ×2,6, không vượt diveMax (mockup enterCity/enterLot). */
export const DIVE_FACTOR = 2.6;
/** Cấp mới nở ra từ zoom × 0,5; cấp cha hiện lại từ pickZoom × 2,2. */
export const CHILD_START = 0.5;
export const PARENT_START = 2.2;
/** Thời gian lao xuống trước khi đổi cấp, và nhịp tắt chuyển cảnh để "nở" (mockup 420 ms / 40 ms). */
export const DIVE_MS = 420;
export const SNAP_MS = 40;
