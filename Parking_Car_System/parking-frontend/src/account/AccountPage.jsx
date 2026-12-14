import { useEffect } from 'react';
import { NavLink, Navigate, useParams } from 'react-router-dom';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './account.css';
import { getBookingFlow } from '../customer/webFlow';
import { AccountContext, useAccountData } from './useAccountData';
import { Icon } from './ui';
import Overview from './sections/Overview';
import Trips from './sections/Trips';
import Payments from './sections/Payments';
import Vehicles from './sections/Vehicles';
import Notifications from './sections/Notifications';
import Support from './sections/Support';
import Profile from './sections/Profile';
import Settings from './sections/Settings';

// Trang Tài khoản của khách (một trang, sidebar dọc trái – nội dung phải) thay cho ~8 trang /driver/* cũ.
// Đặt chỗ vẫn diễn ra trên bản đồ 3D; trang này để xem lại, quản lý và xử lý sự cố.

const SECTIONS = [
  { id: '', label: 'Tổng quan', icon: 'home', el: Overview },
  { id: 'trips', label: 'Chuyến đi', icon: 'trips', el: Trips },
  { id: 'payments', label: 'Thanh toán', icon: 'pay', el: Payments },
  { id: 'vehicles', label: 'Xe của tôi', icon: 'car', el: Vehicles },
  { id: 'notifications', label: 'Thông báo', icon: 'bell', el: Notifications },
  { id: 'support', label: 'Hỗ trợ', icon: 'help', el: Support },
  { id: 'profile', label: 'Hồ sơ & bảo mật', icon: 'user', el: Profile },
  { id: 'settings', label: 'Cài đặt', icon: 'gear', el: Settings },
];

function initials(me) {
  const name = (me?.fullName || me?.username || localStorage.getItem('username') || '').trim();
  const parts = name.split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : name.slice(0, 2)).toUpperCase();
}

function Sidebar({ data }) {
  const { me, notifications, trips } = data;
  const unread = (notifications || []).filter((n) => !n.isRead).length;
  const open = trips.filter((t) => t.view.group === 'open').length;
  const logout = () => { getBookingFlow().getState().logout(); window.location.replace('/'); };
  return (
    <aside className="ac-side ac-glass">
      <a className="ac-brand" href="/"><span className="ac-logo">P</span>ParkSmart</a>
      <div className="ac-user">
        <span className="ac-avatar">{me?.avatarUrl ? <img src={me.avatarUrl} alt="" /> : initials(me)}</span>
        <span style={{ minWidth: 0 }}><b>{me?.fullName || me?.username || '…'}</b><span>{me?.email || 'Khách hàng'}</span></span>
      </div>
      <nav className="ac-nav" aria-label="Mục tài khoản">
        {SECTIONS.map((s) => (
          <NavLink key={s.id} to={s.id ? `/account/${s.id}` : '/account'} end className={({ isActive }) => (isActive ? 'on' : undefined)}>
            <Icon name={s.icon} />{s.label}
            {s.id === 'notifications' && unread > 0 && <span className="ac-count">{unread}</span>}
            {s.id === 'trips' && open > 0 && <span className="ac-count" style={{ background: '#6366F1' }}>{open}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="ac-side-foot">
        <a className="ac-btn" href="/map3d?level=lot"><Icon name="map" />Đặt chỗ trên bản đồ</a>
        <button type="button" className="ac-logout" onClick={logout}>Đăng xuất</button>
      </div>
    </aside>
  );
}

export default function AccountPage() {
  const { tab = '' } = useParams();
  const data = useAccountData();
  const section = SECTIONS.find((s) => s.id === tab);
  const { reload } = data;

  // Chỗ đang giữ dùng chung store với thẻ trên bản đồ; quay lại tab (vd. sau VNPay) thì làm mới.
  useEffect(() => {
    const flow = getBookingFlow().getState();
    flow.init();
    const onShow = () => { if (document.visibilityState === 'visible') { flow.refresh(); reload(); } };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [reload]);

  useEffect(() => {
    document.title = `${section?.label || 'Tài khoản'} · ParkSmart`;
  }, [section]);

  if (!section) return <Navigate to="/account" replace />;
  const Section = section.el;
  return (
    <AccountContext.Provider value={data}>
      <div className="ac">
        <Sidebar data={data} />
        <main className="ac-main"><Section /></main>
      </div>
    </AccountContext.Provider>
  );
}
