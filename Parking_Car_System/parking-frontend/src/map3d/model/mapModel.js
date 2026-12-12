// Mô hình hiển thị cho cấp Toàn quốc và TP.HCM – hàm thuần, công thức lấy nguyên từ mockup đã duyệt.

/** Mặt bằng TP.HCM: 4800×3000 px, 1 px = 7,5 m, tâm (106.738, 10.807) – như tools/map3d/city/build.js. */
export const CITY_PROJ = { W: 4800, H: 3000, lon0: 106.738, lat0: 10.807, mPerPx: 7.5 };
const M_PER_DEG = 111320;

export function projectLatLng(lat, lng, p = CITY_PROJ) {
  const kx = (M_PER_DEG * Math.cos((p.lat0 * Math.PI) / 180)) / p.mPerPx;
  const ky = M_PER_DEG / p.mPerPx;
  return { x: Math.round(p.W / 2 + (lng - p.lon0) * kx), y: Math.round(p.H / 2 - (lat - p.lat0) * ky) };
}

/** Mức trống (mockup AV): > 35% còn nhiều, > 12% sắp đầy, còn lại gần hết. */
export function availability(free, total) {
  const r = total > 0 ? free / total : 0;
  if (r > 0.35) return { dot: '#22C55E', halo: 'rgba(34,197,94,.22)', status: 'Còn nhiều chỗ', chipBg: '#BBF7D0', chipInk: '#166534' };
  if (r > 0.12) return { dot: '#F59E0B', halo: 'rgba(245,158,11,.24)', status: 'Sắp đầy', chipBg: '#FDE68A', chipInk: '#92400E' };
  return { dot: '#F43F5E', halo: 'rgba(244,63,94,.22)', status: 'Gần hết chỗ', chipBg: '#FECDD3', chipInk: '#9F1239' };
}

/** "06:00:00" → "6h", "06:30:00" → "6h30". */
export function formatHour(t) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  return `${h}h${m ? String(m).padStart(2, '0') : ''}`;
}

export function formatHours(open, close) {
  return open && close ? `${formatHour(open)}–${formatHour(close)}` : '6h–22h';
}

/** 15000 → "15k", 12500 → "12,5k". */
export function formatPrice(v) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  const n = Number(v);
  if (n < 1000) return `${n}đ`;
  return `${String(Math.round(n / 100) / 10).replace('.', ',')}k`;
}

/** Độ cao khối bãi trên bản đồ (mockup: bãi mặt đất 18, bãi 2 tầng 46). */
function lotHeight(item) {
  return item.kind === 'GROUND' ? 18 : 23 * Math.max(2, item.floors || 2);
}

function kindLabel(item, twinMeta) {
  if (item.hasTwin && twinMeta?.[item.twinKey]) return twinMeta[item.twinKey].kind;
  return item.kind === 'GROUND' ? 'Bãi mặt đất ô tô' : `Bãi ${item.floors || 2} tầng ô tô`;
}

/**
 * Danh sách bãi TP.HCM từ GET /api/v1/buildings/map. Bãi có mô hình 3D đứng đầu (đúng thứ tự mockup)
 * nên chỉ số chọn ổn định khi số liệu cập nhật trực tiếp.
 */
export function toLots(items, twinMeta) {
  return [...(items || [])]
    .filter((b) => Number.isFinite(b.latitude) && Number.isFinite(b.longitude))
    .sort((a, b) => Number(b.hasTwin) - Number(a.hasTwin) || a.id - b.id)
    .map((b) => {
      const { x, y } = projectLatLng(b.latitude, b.longitude);
      return {
        id: b.id, name: b.name, short: b.shortName || b.name, addr: b.address || '',
        x, y, h: lotHeight(b), free: b.available ?? 0, total: b.total ?? 0,
        twin: !!b.hasTwin, twinKey: b.twinKey, kind: kindLabel(b, twinMeta),
        hours: formatHours(b.openTime, b.closeTime), price: formatPrice(b.priceFrom), priceFrom: b.priceFrom,
      };
    });
}

/** Áp bản tin CITY_SUMMARY (chỉ các bãi đổi) vào danh sách bãi. */
export function applySummary(lots, items) {
  if (!items?.length) return lots;
  const byId = new Map(items.map((i) => [i.buildingId, i]));
  let changed = false;
  const next = lots.map((l) => {
    const u = byId.get(l.id);
    if (!u || (u.available === l.free && u.total === l.total)) return l;
    changed = true;
    return { ...l, free: u.available, total: u.total };
  });
  return changed ? next : lots;
}

export function cityStats(lots) {
  let free = 0, total = 0;
  for (const l of lots) { free += l.free; total += l.total; }
  const nearFull = lots.find((l) => l.total > 0 && l.free / l.total <= 0.12) || null;
  return { free, total, nearFull, count: lots.length };
}

const shortProvince = (name) => name.replace('TP. Hồ Chí Minh', 'TP.HCM');

/**
 * 34 tỉnh/thành: mỗi tỉnh 1 bãi mẫu (số liệu mock của provinces.json); TP.HCM gộp số liệu thật các bãi.
 */
export function toProvinces(provs, lots) {
  const city = cityStats(lots);
  const minPrice = lots.reduce((m, l) => (l.priceFrom != null && (m == null || l.priceFrom < m) ? l.priceFrom : m), null);
  return provs.map((p) => {
    const free = p.city ? city.free : p.free;
    const total = p.city ? city.total : p.total;
    const short = shortProvince(p.name);
    return {
      name: p.name, short, region: p.region, x: p.x, y: p.y, city: !!p.city, mock: !p.city,
      free, total, lotCount: p.city ? city.count : 1,
      lotName: p.city ? `Cụm ${city.count} bãi ParkSmart` : `Bãi xe trung tâm ${short}`,
      hours: p.city && lots.length ? spanHours(lots) : '6h–22h',
      price: p.city ? formatPrice(minPrice) : '—',
      ...availability(free, total),
    };
  });
}

function spanHours(lots) {
  const parse = (h) => {
    const m = h.match(/^(\d+)h(\d*)–(\d+)h(\d*)$/);
    return m ? [Number(m[1]) * 60 + Number(m[2] || 0), Number(m[3]) * 60 + Number(m[4] || 0)] : null;
  };
  let lo = Infinity, hi = -Infinity;
  for (const l of lots) {
    const r = parse(l.hours);
    if (r) { lo = Math.min(lo, r[0]); hi = Math.max(hi, r[1]); }
  }
  if (!Number.isFinite(lo)) return '6h–22h';
  const fmt = (m) => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
  return `${fmt(lo)}–${fmt(hi)}`;
}

export function countryStats(provinces) {
  let free = 0, total = 0;
  for (const p of provinces) { free += p.free; total += p.total; }
  return { free, total, count: provinces.length };
}

/** Thứ tự nhóm miền ở danh sách tỉnh (mockup: Nam → Trung → Bắc). */
export const REGIONS = [
  { key: 'N', label: 'MIỀN NAM' },
  { key: 'T', label: 'MIỀN TRUNG' },
  { key: 'B', label: 'MIỀN BẮC' },
];
