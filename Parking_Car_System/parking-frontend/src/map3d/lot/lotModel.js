// Mô hình dữ liệu cấp bãi FPT HCM (FRS-20/FRS-30) – hàm thuần, lấy nguyên công thức của mockup
// (tools/map3d/mockup/Main.dc.html: SLOTS, LANE, route, zones, selInfo). Trạng thái ô là dữ liệu thật
// từ GET /buildings/{id}/slots + /topic/buildings/{id}/slots; vị trí/góc ô là thiết kế twin (fpt-lot.json).

/** 1 px mặt bằng = 0,1 m. */
export const M_PER_PX = 0.1;

/** Trạng thái API → mã trạng thái của mockup. HOLD dành cho giữ chỗ (FRS-22) khi backend có. */
export const STATE_OF = {
  AVAILABLE: 'A', HOLD: 'H', HELD: 'H', RESERVED: 'R', OCCUPIED: 'O', MAINTENANCE: 'M', INACTIVE: 'M',
};

/** Màu từng trạng thái (mockup ST). L = chưa có dữ liệu (đang tải). */
export const ST = {
  A: { bg: '#DCFCE7', line: '#86EFAC', strip: '#22C55E', ink: '#14532D', name: 'Trống', chip: ['#BBF7D0', '#166534'] },
  H: { bg: '#FEF3C7', hatch: '#FDE68A', line: '#FCD34D', strip: '#F59E0B', ink: '#78350F', name: 'Đang giữ', chip: ['#FDE68A', '#92400E'] },
  R: { bg: '#DBEAFE', line: '#93C5FD', strip: '#3B82F6', ink: '#1E3A8A', name: 'Đã đặt', chip: ['#BFDBFE', '#1E40AF'] },
  O: { bg: '#FFE4E6', line: '#FDA4AF', strip: '#F43F5E', ink: '#881337', name: 'Đang đỗ', chip: ['#FECDD3', '#9F1239'] },
  M: { bg: '#E2E8F0', hatch: '#CBD5E1', line: '#94A3B8', strip: '#64748B', ink: '#334155', name: 'Bảo trì', chip: ['#E2E8F0', '#334155'] },
  L: { bg: '#EEF1FB', line: '#C7D2FE', strip: '#C7D2FE', ink: '#5A6690', name: 'Đang tải', chip: ['#E4E8FB', '#4B5583'] },
};
export const STATE_KEYS = ['A', 'H', 'R', 'O', 'M', 'L'];

/** Màu xe đang đỗ [nóc, đầu/đuôi, hai bên] (mockup CARS, chọn theo (i·3) mod 7). */
export const CARS = [
  ['#F97316', '#C2410C', '#EA580C'], ['#06B6D4', '#0E7490', '#0891B2'], ['#A855F7', '#7E22CE', '#9333EA'],
  ['#EF4444', '#B91C1C', '#DC2626'], ['#10B981', '#047857', '#059669'], ['#3B82F6', '#1D4ED8', '#2563EB'],
  ['#EC4899', '#BE185D', '#DB2777'],
];

export const ZONES = ['A', 'B', 'C'];
export const ZNAME = { A: 'cạnh phải', B: 'cạnh trên', C: 'cạnh trái' };

/** Kích thước ô hiển thị (px) – mockup v3.2.2: 3,4 × 6,2 m. */
export const SLOT_W = 34;
export const SLOT_H = 62;

/**
 * Ô tĩnh từ twin. Mockup đặt hộp 34×62 tại (cx−12,5, cy−25) rồi xoay quanh tâm hộp, nên tâm hiển thị
 * là (cx+4,5, cy+6); giữ đúng như vậy để khớp hình mockup.
 */
export function buildSlots(twin) {
  return twin.SLOTS.map((d, i) => {
    const [cx, cy, a, code, seg, outer, station, , ev, right] = d;
    return {
      i, code, short: code.replace('-', ''), zone: code[0], cx, cy, a, seg, outer: !!outer, station,
      ev: !!ev, right: !!right, x: cx - 12.5 + SLOT_W / 2, y: cy - 25 + SLOT_H / 2,
    };
  });
}

/** Trạng thái hiện tại của từng ô (mảng mã A/H/R/O/M/L theo thứ tự ô). */
export function slotStates(slots, byCode) {
  return slots.map((s) => {
    const live = byCode?.[s.code];
    return live ? STATE_OF[live.status] || 'M' : 'L';
  });
}

/** Thống kê theo zone + tổng chỗ trống (mockup zones/bFree). */
export function zoneStats(slots, states, selZone) {
  const z = { A: [0, 0], B: [0, 0], C: [0, 0] };
  slots.forEach((s, i) => {
    if (!z[s.zone]) return;
    z[s.zone][1]++;
    if (states[i] === 'A') z[s.zone][0]++;
  });
  let free = 0;
  const zones = ZONES.map((k) => {
    const [f, t] = z[k];
    free += f;
    const r = t ? f / t : 0;
    return {
      key: k, name: 'Zone ' + k, edge: ZNAME[k], free: f, total: t, pct: t ? Math.round(r * 100) : 0,
      bar: r > 0.4 ? '#22C55E' : r > 0.15 ? '#F59E0B' : '#F43F5E', ink: k === selZone ? '#6366F1' : '#1F2A55',
    };
  });
  return { zones, free, total: slots.length };
}

/** Lý trình tích luỹ dọc làn và điểm tại lý trình st (mockup cum/atStation). */
export function laneStations(lane) {
  const cum = [0];
  for (let i = 1; i < lane.length; i++) cum.push(cum[i - 1] + Math.hypot(lane[i][0] - lane[i - 1][0], lane[i][1] - lane[i - 1][1]));
  const at = (st) => {
    let i = 0;
    while (i < lane.length - 2 && st > cum[i + 1]) i++;
    const t = (st - cum[i]) / (cum[i + 1] - cum[i]);
    return [lane[i][0] + (lane[i + 1][0] - lane[i][0]) * t, lane[i][1] + (lane[i + 1][1] - lane[i][1]) * t];
  };
  return { cum, at };
}

/**
 * Đường dẫn từ Cổng 1 tới ô (mockup route): theo làn một chiều tới đoạn của ô, rời tim làn sớm ~3,5 m rồi
 * tiến chéo vào giữa mép ô. Trả điểm đường đi, các điểm rẽ, quãng đường và lời chỉ dẫn.
 */
export function routeTo(twin, slot) {
  const { LANE, g1: GATE1, turnDir: TURN } = twin;
  const { cum, at } = laneStations(LANE);
  const P = at(slot.station - 35);
  const ra = (slot.a * Math.PI) / 180;
  const E = [slot.cx - 22 * Math.sin(ra), slot.cy + 22 * Math.cos(ra)];
  const pts = [GATE1, ...LANE.slice(0, slot.seg + 1), P, E];
  const gateRun = GATE1[1] - LANE[0][1];
  const runA = Math.round((gateRun + (slot.seg === 0 ? slot.station : cum[1])) * M_PER_PX);
  const runB = Math.round((slot.station - cum[Math.min(slot.seg, 1)]) * M_PER_PX);
  const distM = Math.round((gateRun + slot.station + 10) * M_PER_PX);
  const step2 = slot.seg === 0
    ? 'Ô nằm ngay trên Zone A, không cần rẽ'
    : slot.seg === 1
      ? `Rẽ ${TURN[0]} sang Zone B (cạnh trên), chạy ≈ ${runB} m`
      : `Rẽ ${TURN[0]} 2 lần sang Zone C (cạnh trái), chạy ≈ ${runB} m`;
  const step2s = slot.seg === 0 ? 'Zone A' : slot.seg === 1 ? `Rẽ ${TURN[0]} ${runB} m` : `Rẽ ${TURN[0]} ×2 · ${runB} m`;
  return {
    pts: dedupe(pts.map(([x, y]) => [Math.round(x), Math.round(y)])),
    turns: LANE.slice(1, slot.seg + 1),
    start: GATE1, distM, runA, runB, step2, step2s,
  };
}

function dedupe(pts) {
  return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
}

/** Thông tin thẻ "Chỗ bạn chọn" (mockup selInfo). */
export function slotInfo(slot, state) {
  const st = ST[state] || ST.L;
  return {
    code: slot.code, zone: slot.zone, edge: ZNAME[slot.zone], side: slot.right ? 'bên phải' : 'bên trái',
    status: st.name, chipBg: st.chip[0], chipInk: st.chip[1], kind: slot.ev ? 'Ô tô · sạc EV' : 'Ô tô',
    fence: slot.outer ? 'sát hàng rào' : 'phía trong khuôn viên', free: state === 'A',
  };
}

/** Câu thông báo cho một thay đổi trạng thái ô (panel "Vừa cập nhật" + toast). */
export const FEED_TEXT = {
  A: { text: 'vừa trống', dot: '#22C55E' },
  H: { text: 'đang được giữ', dot: '#F59E0B' },
  R: { text: 'vừa được đặt', dot: '#3B82F6' },
  O: { text: 'xe vừa vào', dot: '#F43F5E' },
  M: { text: 'đang bảo trì', dot: '#64748B' },
};

/**
 * Áp bản tin delta vào bảng trạng thái theo mã ô. Trả { byCode, events } – events chỉ gồm ô thực sự đổi
 * trạng thái (để làm feed/toast), byCode giữ nguyên tham chiếu nếu không có gì đổi.
 */
export function applySlotDelta(byCode, items, now = Date.now()) {
  if (!byCode || !items?.length) return { byCode, events: [] };
  let next = byCode;
  const events = [];
  for (const it of items) {
    const prev = next[it.code];
    if (prev && prev.status === it.status) continue;
    if (next === byCode) next = { ...byCode };
    next[it.code] = { id: it.id, status: it.status, zone: prev?.zone ?? it.code[0] };
    const state = STATE_OF[it.status] || 'M';
    if (FEED_TEXT[state]) events.push({ code: it.code, state, at: now });
  }
  return { byCode: next, events };
}

/** Bảng trạng thái theo mã ô từ snapshot REST. */
export function indexSlots(items) {
  const out = {};
  for (const it of items || []) out[it.code] = { id: it.id, status: it.status, zone: it.zone };
  return out;
}
