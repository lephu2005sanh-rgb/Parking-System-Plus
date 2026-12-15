// Khung cổng quản trị: sidebar nhóm chức năng + thanh trên (breadcrumb, tài khoản).
// Tách riêng khỏi RolePortalLayout để admin có giao diện riêng, không ảnh hưởng staff/manager.
import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Building2,
  Gauge,
  HeartPulse,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Settings,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { getUsername } from "../utils/auth";
import { initials, unwrap } from "./adminKit";
import { OVERALL_META } from "./opsKit";
import { opsApi } from "../api/admin/opsApi";
import "../assets/css/admin.css";

const ADMIN_NAV = [
  {
    group: "Tổng quan",
    items: [{ to: "/admin", label: "Bảng điều khiển", icon: LayoutDashboard, end: true }],
  },
  {
    group: "Quản trị",
    items: [
      { to: "/admin/users", label: "Người dùng", icon: Users },
      { to: "/admin/buildings", label: "Bãi xe", icon: Building2 },
      { to: "/admin/global-settings", label: "Thông số chung", icon: SlidersHorizontal },
    ],
  },
  {
    group: "Giám sát",
    items: [
      { to: "/admin/operations", label: "Vận hành", icon: Gauge },
      { to: "/admin/health", label: "Tình trạng hệ thống", icon: HeartPulse, status: true },
      { to: "/admin/activity-logs", label: "Nhật ký hoạt động", icon: Activity },
    ],
  },
];

function currentTitle(pathname) {
  for (const g of ADMIN_NAV) {
    for (const item of g.items) {
      const hit = item.end ? pathname === item.to || pathname === `${item.to}/` : pathname.startsWith(item.to);
      if (hit) return { group: g.group, label: item.label };
    }
  }
  return { group: "Quản trị", label: "" };
}

export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const username = getUsername() || "admin";
  const crumb = currentTitle(pathname);
  const [health, setHealth] = useState("UNKNOWN");

  // Trạng thái hệ thống cho chip trên thanh trên và chấm màu ở menu (làm mới mỗi phút).
  useEffect(() => {
    let alive = true;
    const poll = () =>
      opsApi
        .health()
        .then((r) => alive && setHealth(unwrap(r.data, null)?.status || "UNKNOWN"))
        .catch(() => alive && setHealth("UNKNOWN"));
    poll();
    const id = setInterval(poll, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  const healthMeta = OVERALL_META[health] || OVERALL_META.UNKNOWN;

  // Cổng admin luôn dùng nền sáng: tạm gỡ class dark của theme chung khi đang ở đây.
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains("dark");
    root.classList.remove("dark");
    // Ẩn trợ lý chat dành cho khách trong cổng quản trị.
    document.body.classList.add("ad-page");
    return () => {
      if (hadDark) root.classList.add("dark");
      document.body.classList.remove("ad-page");
    };
  }, []);

  useEffect(() => {
    document.title = crumb.label ? `${crumb.label} · ParkSmart Admin` : "ParkSmart Admin";
  }, [crumb.label]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function logout() {
    localStorage.clear();
    navigate("/portal/login", { replace: true, state: { notice: "Bạn đã đăng xuất khỏi cổng quản trị." } });
  }

  return (
    <div className={`ad-root ${navOpen ? "nav-open" : ""}`}>
      <aside className="ad-side" aria-label="Điều hướng quản trị">
        <NavLink to="/admin" className="ad-brand" onClick={() => setNavOpen(false)}>
          <span className="ad-brand-mark">P</span>
          <span>
            <b>ParkSmart</b>
            <small>Quản trị</small>
          </span>
        </NavLink>

        <nav className="ad-nav">
          {ADMIN_NAV.map((g) => (
            <div key={g.group} className="ad-nav-group">
              <span>{g.group}</span>
              {g.items.map(({ to, label, icon: Icon, end, badge, status }) => (
                <NavLink key={to} to={to} end={end} onClick={() => setNavOpen(false)}>
                  <Icon size={18} />
                  {label}
                  {badge && <em>{badge}</em>}
                  {status && <i className={`ad-dot ${healthMeta.tone}`} title={healthMeta.short} />}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="ad-side-foot">
          <NavLink to="/admin/settings" onClick={() => setNavOpen(false)}>
            <Settings size={16} /> Tài khoản
          </NavLink>
          <a href="/map3d" target="_blank" rel="noreferrer">
            <Map size={16} /> Xem bản đồ khách
          </a>
          <button type="button" className="danger" onClick={logout}>
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      </aside>
      {navOpen && <div className="ad-scrim" onClick={() => setNavOpen(false)} />}

      <div className="ad-main">
        <header className="ad-top">
          <button type="button" className="ad-btn ghost icon ad-burger" aria-label="Mở menu" onClick={() => setNavOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="ad-crumbs">
            <span>{crumb.group}</span>
            {crumb.label && (
              <>
                <ChevronRight size={14} />
                <b>{crumb.label}</b>
              </>
            )}
          </div>
          <div className="ad-top-right">
            <NavLink to="/admin/health" className={`ad-env ${healthMeta.tone}`} title="Xem tình trạng hệ thống">
              {healthMeta.short}
            </NavLink>
            <div className="ad-me" ref={menuRef}>
              <button
                type="button"
                className="ad-me-btn"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="ad-avatar">{initials(username)}</span>
                <span>{username}</span>
              </button>
              {menuOpen && (
                <div className="ad-menu" role="menu">
                  <div className="ad-menu-head">
                    <b>{username}</b>
                    <small>Quản trị viên</small>
                  </div>
                  <NavLink to="/admin/settings" role="menuitem" onClick={() => setMenuOpen(false)}>
                    <Settings size={15} /> Tài khoản
                  </NavLink>
                  <button type="button" role="menuitem" className="danger" onClick={logout}>
                    <LogOut size={15} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="ad-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
