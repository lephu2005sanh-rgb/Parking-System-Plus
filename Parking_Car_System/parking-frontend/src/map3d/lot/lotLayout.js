// Vị trí cổng, rào chắn, sảnh (px mặt bằng bãi) – lấy nguyên từ mockup Main.dc.html (isLot).
export const GATES = [
  { key: 'g1', x: 1886, y: 1250, top: '#C2410C', bar: [1803, 1278], pole: [1901, 1265] },
  { key: 'g2', x: 109, y: 1250, top: '#6366F1', bar: [158, 1278], pole: [124, 1265] },
];
// Sảnh chính: cánh phía đông toà nhà (phía Cổng 1), sát mép sân trong.
export const LOBBY = { x: 1567, y: 832 };
/** Chiều cao cột nhãn cổng / sảnh (nhãn nổi gắn ở đỉnh cột). */
export const GATE_POLE = 54;
export const LOBBY_POLE = 125; // nhô lên trên mái toà nhà chính (cao 90)
