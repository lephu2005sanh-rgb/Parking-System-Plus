import { describe, expect, it } from 'vitest';
import { buildTrips, duration, filterTrips, summarize, tripTimeline } from './account';

const bookings = [
  { bookingId: 1, slotCode: 'B-34', licensePlate: '51K-111.11', bookingType: 'HOURLY', reservedAt: '2026-12-01T08:00:00', bookingStartTime: '2026-12-01T08:30:00', bookingEndTime: '2026-12-01T10:30:00', depositAmount: 10000, status: 'CHECKED_IN' },
  { bookingId: 2, slotCode: 'C-12', licensePlate: '51K-111.11', reservedAt: '2026-12-05T09:00:00', bookingStartTime: '2026-12-05T09:20:00', expiredAt: '2026-12-05T09:15:00', depositAmount: 10000, status: 'CANCELLED' },
];
const sessions = [
  { sessionId: 10, bookingId: 1, slotCode: 'B-34', entryTime: '2026-12-01T08:25:00', exitTime: '2026-12-01T10:40:00', entryGateCode: 'G1', exitGateCode: 'G2', calculatedFee: 50000, status: 'COMPLETED' },
  { sessionId: 11, bookingId: null, slotCode: 'A-02', licensePlate: '30A-222.22', entryTime: '2026-12-10T07:00:00', status: 'ACTIVE' },
];
const payments = [
  { paymentId: 100, bookingId: 1, paymentType: 'DEPOSIT', paymentMethod: 'VNPAY', paymentStatus: 'PAID', totalAmount: 10000, createdAt: '2026-12-01T08:01:00', paidAt: '2026-12-01T08:02:00' },
  { paymentId: 101, sessionId: 10, bookingId: 1, paymentType: 'PARKING_FEE', paymentMethod: 'CASH', paymentStatus: 'PAID', totalAmount: 40000, createdAt: '2026-12-01T10:39:00', paidAt: '2026-12-01T10:39:30' },
  { paymentId: 102, bookingId: 2, paymentType: 'DEPOSIT', paymentMethod: 'VNPAY', paymentStatus: 'PENDING', totalAmount: 10000, createdAt: '2026-12-05T09:01:00' },
];

describe('buildTrips', () => {
  const trips = buildTrips(bookings, sessions, payments);

  it('gộp booking + lượt gửi + thanh toán, lượt vãng lai thành chuyến riêng, mới nhất trước', () => {
    expect(trips.map((t) => t.key)).toEqual(['s11', 'b2', 'b1']);
    const t1 = trips.find((t) => t.key === 'b1');
    expect(t1.sessionId).toBe(10);
    expect(t1.payments.map((p) => p.paymentId)).toEqual([100, 101]);
    expect(t1.paid).toBe(50000);
    expect(t1.fee).toBe(50000);
  });

  it('lượt gửi COMPLETED thắng trạng thái booking cũ', () => {
    expect(trips.find((t) => t.key === 'b1').view).toEqual({ label: 'Hoàn tất', group: 'done', tone: 'ok' });
    expect(trips.find((t) => t.key === 's11').view.group).toBe('open');
    expect(trips.find((t) => t.key === 'b2').view.group).toBe('cancelled');
  });

  it('dòng thời gian theo thứ tự, chỉ tính khoản đã trả', () => {
    const steps = tripTimeline(trips.find((t) => t.key === 'b1'));
    expect(steps.map((s) => s.text)).toEqual([
      'Giữ ô B-34', 'Tiền giữ chỗ · VNPay', 'Vào bãi · G1', 'Phí gửi xe · Tiền mặt', 'Ra bãi · G2',
    ]);
    expect(tripTimeline(trips.find((t) => t.key === 'b2')).at(-1).text).toBe('Đã huỷ');
  });

  it('tổng quan + lọc', () => {
    expect(summarize(trips, payments)).toEqual({ trips: 1, spent: 50000, favorite: 'B-34', open: 1 });
    expect(filterTrips(trips, 'cancelled').map((t) => t.key)).toEqual(['b2']);
    expect(filterTrips(trips, 'all', '30a 222').map((t) => t.key)).toEqual(['s11']);
    expect(filterTrips(trips, 'all', 'b-34').map((t) => t.key)).toEqual(['b1']);
  });
});

describe('duration', () => {
  it('định dạng khoảng thời gian', () => {
    expect(duration('2026-12-01T08:25:00', '2026-12-01T10:40:00')).toBe('2 giờ 15 phút');
    expect(duration('2026-12-01T08:00:00', '2026-12-03T08:00:00')).toBe('2 ngày');
    expect(duration('2026-12-01T08:00:00', '2026-12-01T08:00:00')).toBe('0 phút');
    expect(duration('2026-12-01T08:00:00', null)).toBeNull();
  });
});
