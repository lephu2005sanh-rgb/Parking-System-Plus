import { useEffect, useRef } from 'react';
import { useMapApi } from '../core/MapContext';
import { addDomSync, setStyle } from '../core/domSync';
import fptLot from '../data/fpt-lot.json';

// Mảnh giao diện dùng chung cho bản web và bản app – kiểu chữ, màu, bo góc lấy nguyên từ mockup.

/** Ô số liệu Trống / Mở cửa / Giá. `compact` = cỡ của bản app. */
export function StatGrid({ free, total, hours, price, compact = false }) {
  const cell = { padding: compact ? '9px 10px' : 10, borderRadius: compact ? 14 : 16 };
  const label = { fontSize: compact ? 10.5 : 11, fontWeight: 600 };
  const value = { fontSize: compact ? 14 : 15, fontWeight: 800, marginTop: compact ? 0 : 3 };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: compact ? 0 : 16 }}>
      <div style={{ ...cell, background: '#D7F5E3' }}><div style={{ ...label, color: '#2F6B47' }}>Trống</div><div style={value}>{free}/{total}</div></div>
      <div style={{ ...cell, background: '#DDE4FF' }}><div style={{ ...label, color: '#5A6690' }}>Mở cửa</div><div style={value}>{hours}</div></div>
      <div style={{ ...cell, background: '#FFE4D6' }}><div style={{ ...label, color: '#8A4A2F' }}>Giá</div><div style={value}>{price === '—' ? '—' : `${price}/h`}</div></div>
    </div>
  );
}

export function StatusChip({ item, compact = false }) {
  return (
    <span style={{ padding: compact ? '6px 12px' : '7px 12px', borderRadius: 999, background: item.chipBg, color: item.chipInk, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
      {item.status}
    </span>
  );
}

/** Hàng tỉnh trong danh sách (web: ô 30 px, app: 32 px). */
export function ProvinceRow({ p, on, onPick, compact = false }) {
  const box = compact ? 32 : 30;
  return (
    <button
      type="button"
      className={compact ? 'pk-row' : 'pk-row pk-btn'}
      aria-label={`${p.name}, ${p.free} trên ${p.total} chỗ trống`}
      onClick={onPick}
      style={{ padding: compact ? '6px 4px' : '7px 8px', borderRadius: 14, background: on ? '#DDE4FF' : 'transparent', color: '#1F2A55' }}
    >
      <span style={{ width: box, height: box, flexShrink: 0, borderRadius: compact ? 11 : 10, background: p.dot, color: '#F0FDF4', display: 'grid', placeItems: 'center', fontSize: compact ? 12 : 11.5, fontWeight: 800 }}>{p.free}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: compact ? 14 : 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.short}</span>
      {p.city && <span style={{ padding: '2px 8px', borderRadius: 999, background: '#FFE4D6', color: '#9A3412', fontSize: 10.5, fontWeight: 800 }}>{p.lotCount} BÃI</span>}
      <span style={{ fontSize: compact ? 12 : 11.5, fontWeight: 600, color: '#5A6690' }}>/{p.total}</span>
    </button>
  );
}

/** La bàn kiêm nút "về góc nhìn mặc định": xoay theo góc nhìn đang hiển thị (cập nhật mỗi khung hình). */
export function CompassButton({ size = 60, iconSize = 44, className = 'pk-glass pk-btn', shadow = '0 10px 24px rgba(79,70,229,.18)' }) {
  const store = useMapApi();
  const svg = useRef(null);
  useEffect(() => addDomSync(store, ({ live }) => {
    const north = store.getState().level === 'lot' ? fptLot.north || 0 : 0;
    if (svg.current) setStyle(svg.current, 'transform', `rotate(${(live.rot + north).toFixed(1)}deg)`);
  }), [store]);
  return (
    <button
      type="button"
      aria-label="Về góc nhìn mặc định"
      onClick={() => store.getState().resetView()}
      className={className}
      style={{ width: size, height: size, border: 'none', borderRadius: '50%', boxShadow: shadow, display: 'grid', placeItems: 'center' }}
    >
      <svg ref={svg} width={iconSize} height={iconSize} viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="19" fill="none" stroke="#C7D2FE" strokeWidth="2" />
        <path d="M22 5l5 17h-10z" fill="#F43F5E" />
        <path d="M22 39l5-17h-10z" fill="#A5B4FC" />
        <text x="22" y="15" textAnchor="middle" fontSize="7" fontWeight="800" fill="#FFF1F2" fontFamily="Plus Jakarta Sans">N</text>
      </svg>
    </button>
  );
}

export function BackIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

export function PinIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2a7 7 0 00-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 00-7-7z" fill="#FF6B4A" />
      <circle cx="12" cy="9" r="2.6" fill="#FFF7ED" />
    </svg>
  );
}

const dot = (bg, radius = '50%') => <span style={{ width: 12, height: 12, borderRadius: radius, background: bg }} />;

/** Chú giải đáy giữa (bản web) theo cấp. */
export function Legend({ level }) {
  const item = (icon, text) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{icon}{text}</span>;
  const sep = <span style={{ width: 1, height: 20, background: '#C7D2FE' }} />;
  const avail = (
    <>
      {item(dot('#22C55E'), 'Còn nhiều chỗ')}
      {item(dot('#F59E0B'), 'Sắp đầy')}
      {item(dot('#F43F5E'), 'Gần hết chỗ')}
    </>
  );
  if (level === 'country') {
    return <>{avail}{item(dot('#FF6B4A', 4), 'Có bản đồ chi tiết')}{sep}<span style={{ color: '#4B5583' }}>Kéo xoay · Shift + kéo dời · chạm tỉnh để xem chi tiết</span></>;
  }
  if (level === 'map') {
    return <>{avail}{sep}<span style={{ color: '#4B5583' }}>Chạm bãi để xem · chạm chỗ trống để bỏ chọn · thu nhỏ hết để về toàn quốc</span></>;
  }
  const slot = (style, inner) => <span style={{ width: 18, height: 12, borderRadius: 3, boxSizing: 'border-box', display: 'grid', placeItems: 'center', ...style }}>{inner}</span>;
  return (
    <>
      {item(slot({ background: '#DCFCE7', borderBottom: '3px solid #22C55E' }), 'Trống')}
      {item(slot({ background: 'repeating-linear-gradient(135deg,#FEF3C7 0 3px,#FDE68A 3px 6px)', borderBottom: '3px solid #F59E0B' }), 'Đang giữ')}
      {item(slot({ background: '#DBEAFE', border: '1.2px dashed #3B82F6', borderBottom: '3px solid #3B82F6' }), 'Đã đặt')}
      {item(slot({ background: '#FFE4E6', borderBottom: '3px solid #F43F5E' }, <span style={{ width: 9, height: 5, borderRadius: 1.5, background: '#F97316' }} />), 'Đang đỗ')}
      {item(slot({ background: 'repeating-linear-gradient(135deg,#E2E8F0 0 3px,#CBD5E1 3px 6px)', borderBottom: '3px solid #64748B' }), 'Bảo trì')}
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 14, height: 14, borderRadius: '50%', background: '#0EA5E9', display: 'grid', placeItems: 'center' }}>
          <svg width="8" height="8" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="#F0F9FF" /></svg>
        </span>
        Sạc EV
      </span>
      {sep}
      <span style={{ color: '#4B5583' }}>Chạm ô để chọn · chạm chỗ trống để về toàn khu · thu nhỏ hết để về TP.HCM</span>
    </>
  );
}
