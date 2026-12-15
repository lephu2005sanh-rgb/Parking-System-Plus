// Dữ liệu trang Tài khoản của khách (thuần JS, dùng chung web/app): gộp booking + lượt gửi + thanh toán
// thành "chuyến" để khách xem một dòng là hiểu, thay vì 3 trang lịch sử rời như bản cũ.
import { parseLocal } from './format';

export const TRIP_GROUP = { open: 'Đang mở', done: 'Hoàn tất', cancelled: 'Đã huỷ' };

/** Trạng thái hiển thị của chuyến: [nhãn, nhóm, tông màu]. */
const TRIP_STATUS = {
  PENDING_PAYMENT: ['Chờ thanh toán', 'open', 'warn'],
  CONFIRMED: ['Đã giữ chỗ', 'open', 'info'],
  CHECKED_IN: ['Đang đỗ', 'open', 'info'],
  ACTIVE: ['Đang đỗ', 'open', 'info'],
  WAITING_PAYMENT: ['Chờ trả phí', 'open', 'warn'],
  COMPLETED: ['Hoàn tất', 'done', 'ok'],
  EXPIRED: ['Hết hạn giữ', 'cancelled', 'muted'],
  CANCELLED: ['Đã huỷ', 'cancelled', 'muted'],
};

export function tripStatus(status) {
  const [label, group, tone] = TRIP_STATUS[status] || [status || '—', 'done', 'muted'];
  return { label, group, tone };
}

export const PAY_TYPE = { DEPOSIT: 'Trả trước', PARKING_FEE: 'Phí gửi xe' };
export const PAY_METHOD = { CASH: 'Tiền mặt', VNPAY: 'VNPay' };
export const PAY_STATUS = {
  PENDING: ['Chưa thanh toán', 'warn'],
  PAID: ['Đã thanh toán', 'ok'],
  FAILED: ['Thất bại', 'bad'],
  REFUNDED: ['Đã hoàn tiền', 'info'],
};

export const REQUEST_TYPE = {
  LOST_QR: 'Mất / lỗi mã QR',
  WRONG_FEE: 'Tính phí sai',
  CANNOT_FIND_CAR: 'Không tìm thấy xe',
  OTHER: 'Khác',
};
export const REQUEST_STATUS = {
  OPEN: ['Đã gửi', 'warn'],
  IN_PROGRESS: ['Đang xử lý', 'info'],
  RESOLVED: ['Đã giải quyết', 'ok'],
  CLOSED: ['Đã đóng', 'muted'],
};

const time = (s) => parseLocal(s)?.getTime() ?? 0;
const num = (v) => Number(v || 0);

/**
 * Gộp dữ liệu thành danh sách chuyến (mới nhất trước).
 * Lượt gửi có bookingId gắn vào booking đó; lượt vãng lai (không đặt trước) thành chuyến riêng.
 */
export function buildTrips(bookings = [], sessions = [], payments = []) {
  const byBooking = new Map();
  const trips = [];

  for (const b of bookings) {
    const t = {
      key: `b${b.bookingId}`,
      bookingId: b.bookingId,
      sessionId: null,
      slotCode: b.slotCode,
      zoneName: b.zoneName,
      buildingName: b.buildingName,
      licensePlate: b.licensePlate,
      bookingType: b.bookingType,
      reservedAt: b.reservedAt || b.createdAt,
      plannedStart: b.bookingStartTime,
      plannedEnd: b.bookingEndTime,
      entryTime: null,
      exitTime: null,
      deposit: num(b.depositAmount),
      // Hoàn tiền theo quy tắc khi huỷ / không đến (backend ghi nhận, null nếu chưa có).
      refund: b.refundPercent != null ? { amount: num(b.refundAmount), percent: b.refundPercent, reason: b.refundReason || '' } : null,
      fee: null,
      status: b.status,
      booking: b,
      session: null,
      payments: [],
    };
    byBooking.set(b.bookingId, t);
    trips.push(t);
  }

  for (const s of sessions) {
    let t = s.bookingId != null ? byBooking.get(s.bookingId) : null;
    if (!t) {
      t = {
        key: `s${s.sessionId}`,
        bookingId: s.bookingId ?? null,
        slotCode: s.slotCode,
        zoneName: s.zoneName,
        buildingName: s.buildingName,
        licensePlate: s.licensePlate,
        bookingType: s.bookingType,
        reservedAt: null,
        plannedStart: null,
        plannedEnd: s.bookingEndTime,
        deposit: num(s.depositAmount),
        booking: null,
        payments: [],
        status: s.status,
      };
      trips.push(t);
    }
    t.sessionId = s.sessionId;
    t.session = s;
    t.entryTime = s.entryTime;
    t.exitTime = s.exitTime;
    t.fee = s.calculatedFee != null ? num(s.calculatedFee) : null;
    // Lượt gửi phản ánh thực tế mới hơn booking (vd. booking CHECKED_IN, lượt đã COMPLETED).
    if (s.status === 'COMPLETED' || !t.booking) t.status = s.status;
  }

  const bySession = new Map(trips.filter((t) => t.sessionId != null).map((t) => [t.sessionId, t]));
  for (const p of payments) {
    const t = (p.sessionId != null && bySession.get(p.sessionId)) || (p.bookingId != null && byBooking.get(p.bookingId));
    if (t) t.payments.push(p);
  }

  for (const t of trips) {
    t.payments.sort((a, b) => time(a.createdAt) - time(b.createdAt));
    t.paid = t.payments.filter((p) => p.paymentStatus === 'PAID').reduce((sum, p) => sum + num(p.totalAmount), 0);
    t.at = t.entryTime || t.plannedStart || t.reservedAt;
    t.view = tripStatus(t.status);
  }
  return trips.sort((a, b) => time(b.at) - time(a.at));
}

/** Các mốc của một chuyến cho dòng thời gian chi tiết. */
export function tripTimeline(t) {
  const steps = [];
  if (t.reservedAt) steps.push({ at: t.reservedAt, text: `Giữ ô ${t.slotCode}` });
  for (const p of t.payments) {
    if (p.paymentStatus === 'PAID') steps.push({ at: p.paidAt || p.createdAt, text: `${PAY_TYPE[p.paymentType] || 'Thanh toán'} · ${PAY_METHOD[p.paymentMethod] || ''}`.trim(), amount: num(p.totalAmount) });
  }
  if (t.entryTime) steps.push({ at: t.entryTime, text: `Vào bãi${t.session?.entryGateCode ? ` · ${t.session.entryGateCode}` : ''}` });
  if (t.exitTime) steps.push({ at: t.exitTime, text: `Ra bãi${t.session?.exitGateCode ? ` · ${t.session.exitGateCode}` : ''}` });
  if (t.view.group === 'cancelled') {
    const r = t.refund;
    const text = r ? `${t.view.label} · ${r.amount > 0 ? `hoàn ${r.percent}%` : 'không hoàn tiền'}` : t.view.label;
    steps.push({ at: t.booking?.expiredAt, text, amount: r && r.amount > 0 ? r.amount : undefined });
  }
  return steps.filter((s) => s.at).sort((a, b) => time(a.at) - time(b.at));
}

/** "2 giờ 15 phút" giữa hai mốc (null nếu thiếu). */
export function duration(from, to) {
  const a = time(from);
  const b = time(to);
  if (!a || !b || b < a) return null;
  const min = Math.round((b - a) / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  return [d && `${d} ngày`, h && `${h} giờ`, (m || (!d && !h)) && `${m} phút`].filter(Boolean).join(' ');
}

/** Số liệu cho trang Tổng quan. */
export function summarize(trips, payments = []) {
  const done = trips.filter((t) => t.view.group === 'done');
  const spent = payments.filter((p) => p.paymentStatus === 'PAID').reduce((s, p) => s + num(p.totalAmount), 0);
  const slots = {};
  for (const t of done) if (t.slotCode) slots[t.slotCode] = (slots[t.slotCode] || 0) + 1;
  const favorite = Object.entries(slots).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { trips: done.length, spent, favorite, open: trips.filter((t) => t.view.group === 'open').length };
}

/** Lọc chuyến theo nhóm ('all' | 'open' | 'done' | 'cancelled') và chuỗi tìm (biển số / mã ô). */
export function filterTrips(trips, group = 'all', q = '') {
  const needle = q.trim().toLowerCase().replace(/[\s.-]/g, '');
  return trips.filter((t) => (group === 'all' || t.view.group === group)
    && (!needle || [t.licensePlate, t.slotCode].some((v) => String(v || '').toLowerCase().replace(/[\s.-]/g, '').includes(needle))));
}
