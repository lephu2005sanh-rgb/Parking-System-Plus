import { describe, expect, it } from 'vitest';
import twin from '../data/fpt-lot.json';
import {
  applySlotDelta, buildSlots, indexSlots, routeTo, slotInfo, slotStates, zoneStats,
} from './lotModel';

const slots = buildSlots(twin);

describe('lotModel – dữ liệu cấp bãi khớp mockup', () => {
  it('134 ô, tâm hiển thị lệch (+4,5; +6) như hộp 34×62 của mockup', () => {
    expect(slots).toHaveLength(134);
    expect(slots[0]).toMatchObject({ code: 'A-01', short: 'A01', zone: 'A', ev: false, right: true });
    expect(slots[0].x).toBeCloseTo(1899.5 + 4.5);
    expect(slots[0].y).toBeCloseTo(1119.7 + 6);
  });

  it('trạng thái từ API, ô chưa có dữ liệu là L', () => {
    const by = indexSlots([{ id: 1, code: 'A-01', status: 'OCCUPIED', zone: 'A' }, { id: 2, code: 'A-02', status: 'AVAILABLE', zone: 'A' }]);
    const st = slotStates(slots, by);
    expect(st.slice(0, 3)).toEqual(['O', 'A', 'L']);
  });

  it('thống kê zone A/B/C = 38/66/30 và màu thanh theo tỉ lệ trống', () => {
    const all = slots.map(() => 'A');
    const { zones, free, total } = zoneStats(slots, all, 'B');
    expect(zones.map((z) => z.total)).toEqual([38, 66, 30]);
    expect(free).toBe(134);
    expect(total).toBe(134);
    expect(zones[1].ink).toBe('#6366F1');
    const none = zoneStats(slots, slots.map(() => 'O'), null);
    expect(none.zones[0].bar).toBe('#F43F5E');
  });

  it('đường dẫn: ô zone A không rẽ, ô zone C rẽ 2 lần; quãng đường theo công thức mockup', () => {
    const a = routeTo(twin, slots[0]);
    expect(a.turns).toHaveLength(0);
    expect(a.step2).toBe('Ô nằm ngay trên Zone A, không cần rẽ');
    expect(a.distM).toBe(Math.round((1439 - 1300 + 180 + 10) * 0.1));
    expect(a.pts[0]).toEqual([1835, 1439]);
    const c = routeTo(twin, slots.find((s) => s.zone === 'C'));
    expect(c.turns).toHaveLength(2);
    expect(c.step2s).toMatch(/×2/);
  });

  it('thẻ ô chọn: bên phải/trái làn, sát rào, nhãn trạng thái', () => {
    const info = slotInfo(slots[0], 'A');
    expect(info).toMatchObject({ code: 'A-01', side: 'bên phải', status: 'Trống', fence: 'sát hàng rào', free: true });
    expect(slotInfo(slots[1], 'R').status).toBe('Đã đặt');
  });

  it('delta: chỉ ô đổi trạng thái tạo sự kiện, không đổi thì giữ tham chiếu', () => {
    const by = indexSlots([{ id: 1, code: 'A-01', status: 'AVAILABLE', zone: 'A' }]);
    const same = applySlotDelta(by, [{ id: 1, code: 'A-01', status: 'AVAILABLE' }]);
    expect(same.byCode).toBe(by);
    expect(same.events).toEqual([]);
    const next = applySlotDelta(by, [{ id: 1, code: 'A-01', status: 'RESERVED' }], 5);
    expect(next.byCode['A-01'].status).toBe('RESERVED');
    expect(next.events).toEqual([{ code: 'A-01', state: 'R', at: 5 }]);
    expect(by['A-01'].status).toBe('AVAILABLE');
  });
});
