import { useMap } from '../core/MapContext';

/** Trạng thái kênh trực tiếp – thay cho chữ cố định "Đang cập nhật trực tiếp" của mockup. */
export const LIVE_TEXT = {
  live: { text: 'Đang cập nhật trực tiếp', ink: '#15803D', dot: '#22C55E', ring: 'rgba(34,197,94,.25)' },
  connecting: { text: 'Đang kết nối…', ink: '#92400E', dot: '#F59E0B', ring: 'rgba(245,158,11,.25)' },
  offline: { text: 'Mất kết nối · đang thử lại', ink: '#9F1239', dot: '#F43F5E', ring: 'rgba(244,63,94,.25)' },
};

export function useLive() {
  return LIVE_TEXT[useMap((s) => s.live)] || LIVE_TEXT.connecting;
}

/** Chữ viết tắt người dùng cho ô avatar (mockup "D1"); khách chưa đăng nhập thì không hiện. */
export function userInitials() {
  const name = (localStorage.getItem('username') || '').trim();
  if (!name) return '';
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

export const ATTRIBUTION = {
  country: 'Bản đồ 34 tỉnh/thành sau sắp xếp 2025, minh họa (ranh giới dựng từ geoBoundaries) · Bãi ở các tỉnh ngoài TP.HCM là bãi mẫu',
  map: 'Bản đồ minh họa: đường chính và sông © OpenStreetMap · Vị trí bãi theo dữ liệu hệ thống · Số chỗ trống cập nhật trực tiếp',
  lot: 'Bãi đỗ chữ ∩, ô chéo 60°: thiết kế dự án · Khu xung quanh chỉ mang tính minh họa (dựa trên © OpenStreetMap, Microsoft Building Footprints)',
};
