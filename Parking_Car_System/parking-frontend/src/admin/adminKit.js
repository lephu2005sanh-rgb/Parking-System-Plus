// Hàm thuần dùng chung cho các trang admin (định dạng, nhãn, bóc dữ liệu API).
import { unwrapApiData } from "../utils/api";

export const unwrap = unwrapApiData;

export function settled(result, fallback) {
  return result.status === "fulfilled" ? unwrapApiData(result.value?.data, fallback) : fallback;
}

export function apiError(err, fallback = "Có lỗi xảy ra, thử lại sau.") {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  return data?.message || data?.error || err?.message || fallback;
}

const VND = new Intl.NumberFormat("vi-VN");
export function vnd(value) {
  const n = Number(value);
  return Number.isFinite(n) ? `${VND.format(Math.round(n))} đ` : "—";
}

export function compactVnd(value) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, "")} tỷ`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")} tr`;
  if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(Math.round(n));
}

export function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? VND.format(n) : "—";
}

export function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] || "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export function toDate(value) {
  if (!value) return null;
  if (Array.isArray(value)) {
    const [y, m = 1, d = 1, h = 0, mi = 0, s = 0] = value;
    return new Date(y, m - 1, d, h, mi, s);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function fmtDateTime(value) {
  const d = toDate(value);
  return d ? d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
}

export function fmtTime(value) {
  const d = toDate(value);
  return d ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—";
}

export function dayLabel(value, now = new Date()) {
  const d = toDate(value);
  if (!d) return "Không rõ ngày";
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86400000);
  if (diff === 0) return "Hôm nay";
  if (diff === 1) return "Hôm qua";
  return d.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
}

export function timeAgo(value, now = Date.now()) {
  const d = toDate(value);
  if (!d) return "—";
  const sec = Math.max(0, Math.round((now - d.getTime()) / 1000));
  if (sec < 60) return "vừa xong";
  if (sec < 3600) return `${Math.floor(sec / 60)} phút trước`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} giờ trước`;
  if (sec < 86400 * 7) return `${Math.floor(sec / 86400)} ngày trước`;
  return d.toLocaleDateString("vi-VN");
}

export const normRole = (r) => String(r || "").replace(/^ROLE_/, "").toUpperCase();

export const ROLE_META = {
  ADMIN: { label: "Quản trị", tone: "pink" },
  MANAGER: { label: "Quản lý", tone: "violet" },
  STAFF: { label: "Nhân viên", tone: "indigo" },
  DRIVER: { label: "Khách hàng", tone: "sky" },
};
export const roleMeta = (r) => ROLE_META[normRole(r)] || { label: normRole(r) || "—", tone: "" };

export const STATUS_META = {
  ACTIVE: { label: "Hoạt động", tone: "green" },
  PENDING: { label: "Chờ xác thực", tone: "amber" },
  INACTIVE: { label: "Ngừng", tone: "" },
  LOCKED: { label: "Đã khoá", tone: "red" },
};
export const statusMeta = (s) => STATUS_META[String(s || "").toUpperCase()] || { label: s || "—", tone: "" };

export function matches(haystack, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  return haystack.some((v) => String(v ?? "").toLowerCase().includes(q));
}
