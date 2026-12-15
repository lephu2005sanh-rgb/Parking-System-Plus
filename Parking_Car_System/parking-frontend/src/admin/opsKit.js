// Nhãn và định dạng cho trang Tình trạng hệ thống / Vận hành.

export const HEALTH_META = {
  UP: { label: "Hoạt động", tone: "green", icon: "green" },
  WARN: { label: "Cảnh báo", tone: "amber", icon: "amber" },
  DOWN: { label: "Lỗi", tone: "red", icon: "pink" },
  DISABLED: { label: "Đang tắt", tone: "", icon: "sky" },
};

export const OVERALL_META = {
  UP: { label: "Hệ thống hoạt động tốt", short: "Hoạt động tốt", tone: "green" },
  DEGRADED: { label: "Hệ thống đang suy giảm", short: "Suy giảm", tone: "amber" },
  DOWN: { label: "Hệ thống gián đoạn", short: "Gián đoạn", tone: "red" },
  UNKNOWN: { label: "Chưa rõ tình trạng", short: "Chưa rõ", tone: "" },
};

export const BUILDING_STATUS = {
  OK: { label: "Bình thường", tone: "green" },
  WARNING: { label: "Cần chú ý", tone: "amber" },
  CRITICAL: { label: "Nghiêm trọng", tone: "red" },
  CLOSED: { label: "Ngoài giờ", tone: "" },
  INACTIVE: { label: "Ngừng hoạt động", tone: "" },
};

export const ALERT_META = {
  CRITICAL: { label: "Nghiêm trọng", tone: "red" },
  WARNING: { label: "Cảnh báo", tone: "amber" },
  INFO: { label: "Thông tin", tone: "sky" },
};

export const ISSUE_TYPES = {
  LOST_QR: "Mất QR",
  WRONG_FEE: "Sai phí",
  CANNOT_FIND_CAR: "Không tìm thấy xe",
  SYSTEM_ERROR: "Lỗi hệ thống",
  OTHER: "Khác",
  PLATE_UNVERIFIED: "Biển số chưa xác minh",
  BOOKING_MISMATCH: "Booking không khớp",
  EXIT_VERIFICATION_FAILED: "Xác minh ra cổng lỗi",
  SESSION_CONFLICT: "Trùng phiên gửi",
};

export function duration(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} ngày ${h} giờ`;
  if (h) return `${h} giờ ${m} phút`;
  return `${m} phút`;
}

export function mb(bytes, gb = false) {
  const n = Number(bytes) || 0;
  if (gb || n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.round(n / 1024 ** 2)} MB`;
}

export function hm(time) {
  if (!time) return "";
  if (Array.isArray(time)) return `${String(time[0]).padStart(2, "0")}:${String(time[1] || 0).padStart(2, "0")}`;
  return String(time).slice(0, 5);
}
