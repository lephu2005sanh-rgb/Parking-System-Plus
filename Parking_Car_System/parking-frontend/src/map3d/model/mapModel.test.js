import { describe, expect, it } from 'vitest';
import city from '../data/city-hcm.json';
import provinces from '../data/provinces.json';
import {
  applySummary, availability, cityStats, formatHours, formatPrice, projectLatLng, toLots, toProvinces,
} from './mapModel';
import { wsUrlFrom } from '../data/liveData';

const API = [
  { id: 5, name: 'Bãi xe Lê Văn Tám', shortName: 'Lê Văn Tám', address: 'Q1', latitude: 10.7873, longitude: 106.7001, openTime: '06:00:00', closeTime: '22:00:00', available: 5, total: 72, floors: 2, kind: 'MULTI_LEVEL', hasTwin: false, twinKey: null, priceFrom: 12000 },
  { id: 1, name: 'Bãi xe FPT HCM', shortName: 'FPT HCM', address: 'Thủ Đức', latitude: 10.8413, longitude: 106.8098, openTime: '06:30:00', closeTime: '21:00:00', available: 100, total: 134, floors: 1, kind: 'GROUND', hasTwin: true, twinKey: 'fpt-hcm', priceFrom: 15000 },
];

describe('projectLatLng', () => {
  it('trùng vị trí bãi mà công cụ dựng bản đồ đã chiếu (city-hcm.json)', () => {
    for (const l of city.LOTS) {
      const p = projectLatLng(l.lat, l.lon);
      expect(Math.abs(p.x - l.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y - l.y)).toBeLessThanOrEqual(1);
    }
  });
});

describe('availability – ngưỡng màu của mockup', () => {
  it('> 35% xanh, > 12% vàng, còn lại đỏ; tổng 0 không lỗi', () => {
    expect(availability(36, 100).status).toBe('Còn nhiều chỗ');
    expect(availability(35, 100).status).toBe('Sắp đầy');
    expect(availability(12, 100).status).toBe('Gần hết chỗ');
    expect(availability(0, 0).dot).toBe('#F43F5E');
  });
});

describe('định dạng', () => {
  it('giờ mở cửa và giá', () => {
    expect(formatHours('06:00:00', '22:00:00')).toBe('6h–22h');
    expect(formatHours('06:30:00', '21:00:00')).toBe('6h30–21h');
    expect(formatPrice(15000)).toBe('15k');
    expect(formatPrice(12500)).toBe('12,5k');
    expect(formatPrice(null)).toBe('—');
  });
});

describe('toLots / applySummary', () => {
  const lots = toLots(API, { 'fpt-hcm': { kind: 'Bãi mặt đất · 3 zone · ô chéo' } });

  it('bãi có mô hình 3D đứng đầu, toạ độ chiếu từ lat/lng, nhãn loại bãi', () => {
    expect(lots.map((l) => l.id)).toEqual([1, 5]);
    expect(lots[0]).toMatchObject({ twin: true, h: 18, kind: 'Bãi mặt đất · 3 zone · ô chéo', x: 3447, y: 991, price: '15k' });
    expect(lots[1]).toMatchObject({ twin: false, h: 46, kind: 'Bãi 2 tầng ô tô', hours: '6h–22h' });
  });

  it('chỉ đổi bãi có số liệu khác, giữ nguyên tham chiếu khi không đổi', () => {
    expect(applySummary(lots, [{ buildingId: 1, available: 100, total: 134 }])).toBe(lots);
    const next = applySummary(lots, [{ buildingId: 5, available: 4, total: 72 }]);
    expect(next).not.toBe(lots);
    expect(next[0]).toBe(lots[0]);
    expect(next[1].free).toBe(4);
  });

  it('thống kê thành phố và bãi sắp đầy', () => {
    const s = cityStats(lots);
    expect(s).toMatchObject({ free: 105, total: 206, count: 2 });
    expect(s.nearFull.id).toBe(5);
  });

  it('TP.HCM gộp số liệu thật, các tỉnh khác giữ số liệu mẫu', () => {
    const list = toProvinces(provinces.PROV, lots);
    const hcm = list.find((p) => p.city);
    expect(hcm).toMatchObject({ short: 'TP.HCM', free: 105, total: 206, lotCount: 2, price: '12k', hours: '6h–22h' });
    const other = list.find((p) => !p.city);
    const src = provinces.PROV.find((p) => p.name === other.name);
    expect(other).toMatchObject({ free: src.free, total: src.total, mock: true, price: '—' });
    expect(list).toHaveLength(34);
  });
});

describe('wsUrlFrom', () => {
  const loc = { href: 'http://192.168.1.5:5173/map3d' };
  it('suy ra địa chỉ STOMP từ địa chỉ API', () => {
    expect(wsUrlFrom('http://localhost:8080/api/v1', loc)).toBe('ws://localhost:8080/ws');
    expect(wsUrlFrom('https://api.example.com/api/v1', loc)).toBe('wss://api.example.com/ws');
    expect(wsUrlFrom('/api/v1', loc)).toBe('ws://192.168.1.5:5173/ws');
  });
});
