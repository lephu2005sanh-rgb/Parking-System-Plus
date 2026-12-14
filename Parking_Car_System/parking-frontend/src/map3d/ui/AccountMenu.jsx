import { useState } from 'react';
import { getBookingFlow, useFlow } from '../../customer/webFlow';
import { userInitials } from './hudText';

// Avatar góc phải bản đồ: chạm để mở menu nhỏ (tên · tài khoản · đăng xuất). Ẩn khi chưa đăng nhập —
// đăng nhập/đăng ký diễn ra ngay trên thẻ ô. Theo dõi flow.authed nên đổi ngay khi đăng nhập/đăng xuất trên thẻ.

const item = {
  display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 12, border: 0,
  background: 'transparent', fontSize: 13.5, fontWeight: 700, color: '#1E2A5A', cursor: 'pointer', textDecoration: 'none',
};

export default function AccountMenu({ size = 44 }) {
  const authed = useFlow((s) => s.authed);
  const [open, setOpen] = useState(false);
  if (!authed) return null;
  const name = localStorage.getItem('username') || '';
  return (
    <div style={{ position: 'relative', pointerEvents: 'auto' }}>
      <button type="button" aria-label="Tài khoản" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        style={{ width: size, height: size, borderRadius: '50%', border: 0, cursor: 'pointer', background: 'linear-gradient(135deg,#FF9F43,#FF6B4A)', color: '#FFF7ED', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: size > 40 ? 14 : 13 }}>
        {userInitials()}
      </button>
      {open && (
        <>
          <div aria-hidden="true" onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div className="pk-glass" role="menu" style={{ position: 'absolute', right: 0, top: size + 8, zIndex: 41, width: 220, padding: 8, borderRadius: 18, boxShadow: '0 20px 50px rgba(79,70,229,.2)' }}>
            <div style={{ padding: '8px 12px 10px', fontSize: 12.5, color: '#5A6690', borderBottom: '1px solid #CBD3F7', marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Đang đăng nhập<br /><b style={{ color: '#1E2A5A', fontSize: 13.5 }}>{name}</b>
            </div>
            <a role="menuitem" href="/account" style={item}>Tài khoản của tôi</a>
            <button type="button" role="menuitem" style={{ ...item, color: '#B42318' }}
              onClick={() => { setOpen(false); getBookingFlow().getState().logout(); }}>
              Đăng xuất
            </button>
          </div>
        </>
      )}
    </div>
  );
}
