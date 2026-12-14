// Định dạng ngắn gọn cho giao diện khách (thuần JS, dùng chung web/app).

export const TYPE_LABEL = { HOURLY: 'Theo giờ', DAILY: 'Ngày', WEEKLY: 'Tuần', MONTHLY: 'Tháng' };
export const UNIT_LABEL = { DAILY: 'ngày', WEEKLY: 'tuần', MONTHLY: 'tháng' };

/** 15000 → "15k", 1000000 → "1tr", 0 → "0đ". */
export function money(v) {
  const n = Number(v || 0);
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}tr`;
  if (n >= 1000) return `${+(n / 1000).toFixed(n % 1000 ? 1 : 0)}k`;
  return `${n}đ`;
}

/** LocalDateTime của backend ("2026-12-13T22:30:00") → Date theo giờ máy. */
export function parseLocal(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  return new Date(String(s).length <= 19 ? String(s) : s);
}

/** Date → "2026-12-13T22:30:00" (không đổi múi giờ) để gửi lên backend. */
export function toLocal(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

/** "22:30" nếu hôm nay, "22:30 · 14/12" nếu ngày khác. */
export function when(s, now = new Date()) {
  const d = parseLocal(s);
  if (!d) return '—';
  const p = (n) => String(n).padStart(2, '0');
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? hm : `${hm} · ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}

/** Số giây còn lại → "4:59" / "1:02:03". */
export function countdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
