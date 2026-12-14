import { describe, expect, it } from 'vitest';
import { bookingEvent, googleCalendarUrl, icsText } from './calendar';

const BOOKING = {
  bookingId: 42, slotCode: 'A-01', licensePlate: '51A-123.45', buildingName: 'FPT HCM',
  bookingStartTime: '2026-12-20T08:30:00', bookingEndTime: '2026-12-20T11:00:00',
};

describe('calendar', () => {
  it('giờ booking là giờ VN → lịch ghi theo UTC, nhắc trước 30 phút', () => {
    const ev = bookingEvent(BOOKING, 'http://localhost:5173');
    const ics = icsText(ev, new Date('2026-12-14T02:00:00Z'));
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('DTSTART:20261220T013000Z');
    expect(unfolded).toContain('DTEND:20261220T040000Z');
    expect(unfolded).toContain('UID:booking-42@parksmart');
    expect(unfolded).toContain('TRIGGER:-PT30M');
    expect(unfolded).toContain('SUMMARY:Gửi xe ParkSmart – ô A-01');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it('link Google Calendar mang đúng giờ', () => {
    const url = new URL(googleCalendarUrl(bookingEvent(BOOKING)));
    expect(url.searchParams.get('dates')).toBe('20261220T013000Z/20261220T040000Z');
    expect(url.searchParams.get('text')).toBe('Gửi xe ParkSmart – ô A-01');
  });

  it('chưa có giờ bắt đầu → không có lịch; thiếu giờ kết thúc → mặc định 1 giờ', () => {
    expect(bookingEvent({ bookingId: 1 })).toBeNull();
    const ev = bookingEvent({ ...BOOKING, bookingEndTime: null });
    expect(ev.end.getTime() - ev.start.getTime()).toBe(3600_000);
  });
});
