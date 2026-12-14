// Thêm lịch hẹn gửi xe vào lịch của khách (thuần JS, dùng chung web/app).
// Cùng nội dung với file .ics backend đính kèm email xác nhận (BookingCalendarUtil.java):
// giờ booking là giờ Việt Nam (+07:00), nhắc trước 30 phút.

export const REMINDER_MINUTES = 30;
const VN_OFFSET = '+07:00';

/** "2026-12-20T08:30:00" (giờ VN, không múi giờ) → Date đúng thời điểm, bất kể máy khách ở múi nào. */
function vnTime(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  const str = String(s);
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(str) ? str : `${str.slice(0, 19)}${VN_OFFSET}`);
}

/** Date → "20261220T013000Z". */
function utcStamp(d) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Booking (như API /bookings trả về) → sự kiện lịch; null nếu chưa có giờ bắt đầu. */
export function bookingEvent(b, origin = '') {
  const start = vnTime(b?.bookingStartTime);
  if (!start || Number.isNaN(start.getTime())) return null;
  const endRaw = vnTime(b.bookingEndTime);
  const end = endRaw && !Number.isNaN(endRaw.getTime()) ? endRaw : new Date(start.getTime() + 3600_000);
  const lines = [`Booking #${b.bookingId}${b.licensePlate ? ` · Biển số ${b.licensePlate}` : ''}${b.slotCode ? ` · Ô ${b.slotCode}` : ''}`,
    'Đưa mã QR trong email xác nhận (hoặc mục Chuyến đi) cho cổng khi vào bãi.'];
  if (origin) lines.push(`Xem booking: ${origin}/account/trips`);
  return {
    uid: `booking-${b.bookingId}@parksmart`,
    title: `Gửi xe ParkSmart${b.slotCode ? ` – ô ${b.slotCode}` : ''}`,
    location: b.buildingName || 'ParkSmart',
    details: lines.join('\n'),
    start,
    end,
  };
}

/** Link mở Google Calendar với sự kiện điền sẵn. */
export function googleCalendarUrl(ev) {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${utcStamp(ev.start)}/${utcStamp(ev.end)}`,
    details: ev.details,
    location: ev.location,
    ctz: 'Asia/Ho_Chi_Minh',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Gập dòng ở 75 byte UTF-8 theo RFC 5545 (không cắt giữa một ký tự). */
function fold(line) {
  const enc = new TextEncoder();
  let out = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 75) { out += '\r\n '; bytes = 1; }
    out += ch;
    bytes += n;
  }
  return out;
}

/** Nội dung file .ics (Outlook, Apple Calendar, điện thoại). */
export function icsText(ev, now = new Date()) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ParkSmart//Booking//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(ev.start)}`,
    `DTEND:${utcStamp(ev.end)}`,
    `SUMMARY:${esc(ev.title)}`,
    `LOCATION:${esc(ev.location)}`,
    `DESCRIPTION:${esc(ev.details)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.title)}`, `TRIGGER:-PT${REMINDER_MINUTES}M`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

/** Web: tải file .ics (trình duyệt/điện thoại mở bằng app lịch mặc định). */
export function downloadIcs(ev, filename = 'parksmart-booking.ics') {
  const url = URL.createObjectURL(new Blob([icsText(ev)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
