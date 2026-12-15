// Khung cổng Quản lý bãi / Nhân viên — dùng chung ngôn ngữ giao diện với cổng quản trị
// (sidebar nhóm chức năng, thanh trên có breadcrumb, thông báo, tài khoản).
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  ChevronRight,
  CreditCard,
  Layers,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Map,
  MapPin,
  Menu,
  ReceiptText,
  ScanLine,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { notificationApi } from "../../api/notificationApi";
import { getAssignedBuildingName, getUserId, getUsername } from "../../utils/auth";
import { unwrapApiData } from "../../utils/api";
import { staffPermissionApi } from "../../api/staffPermissionApi";
import { storeStaffPermissions, useStaffPermissions } from "../../utils/staffPermissions";
import "../../assets/css/admin.css";

const CONFIG = {
  staff: {
    basePath: "/staff",
    label: "Nhân viên",
    roleLabel: "Nhân viên vận hành",
    nav: [
      { group: "Tổng quan", items: [{ id: "", label: "Trang chủ", icon: LayoutDashboard }] },
      {
        group: "Vận hành",
        items: [
          { id: "scan", label: "Quét vé / biển số", icon: ScanLine, perm: "GATE_OPERATE" },
          { id: "gate", label: "Bản đồ bãi", icon: Map },
          { id: "sessions", label: "Phiên đỗ xe", icon: ListOrdered },
          { id: "payments", label: "Thanh toán", icon: CreditCard, perm: "COLLECT_PAYMENT" },
        ],
      },
      {
        group: "Xử lý",
        items: [
          { id: "exceptions", label: "Ngoại lệ", icon: AlertTriangle, perm: "HANDLE_EXCEPTION" },
          { id: "floor-occupancy", label: "Lấp đầy theo tầng", icon: Layers },
          { id: "notifications", label: "Thông báo & Yêu cầu", icon: Bell, unread: true },
        ],
      },
    ],
  },
  manager: {
    basePath: "/manager",
    label: "Quản lý bãi",
    roleLabel: "Quản lý bãi",
    nav: [
      { group: "Tổng quan", items: [{ id: "", label: "Trang chủ", icon: LayoutDashboard }] },
      {
        group: "Bãi xe",
        items: [
          { id: "parking-structure", label: "Cấu trúc bãi xe", icon: Building2 },
          { id: "floor-occupancy", label: "Lấp đầy theo tầng", icon: Layers, hidden: true },
          { id: "staff-shifts", label: "Ca làm việc", icon: CalendarClock },
        ],
      },
      {
        group: "Giá",
        items: [
          { id: "pricing-policies", label: "Bảng giá", icon: ReceiptText },
          { id: "pricing-rules", label: "Quy tắc giá", icon: SlidersHorizontal },
        ],
      },
      {
        group: "Theo dõi",
        items: [
          { id: "reports", label: "Báo cáo & Thống kê", icon: BarChart3 },
          { id: "notifications", label: "Thông báo", icon: Bell, unread: true },
        ],
      },
    ],
  },
};

function initials(name) {
  const parts = String(name || "U").trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "U";
}

function pathFor(base, id) {
  return id ? `${base}/${id}` : base;
}

function fmtTime(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// Trang hiện tại -> breadcrumb + tiêu đề tab.
function crumbFor(config, pathname) {
  const rest = pathname.replace(config.basePath, "").replace(/^\/+/, "").split("/")[0] || "";
  for (const g of config.nav) {
    const hit = g.items.find((i) => i.id === rest);
    if (hit) return { group: g.group, label: hit.label };
  }
  if (rest === "settings") return { group: "Tài khoản", label: "Cài đặt" };
  return { group: config.label, label: "" };
}

export default function RolePortalLayout({ portal }) {
  const config = CONFIG[portal] || CONFIG.staff;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const username = getUsername() || "User";
  const userId = getUserId();
  const buildingName = getAssignedBuildingName();

  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [avatarUrl, setAvatarUrl] = useState(() => localStorage.getItem("pk-avatar-url") || "");
  const menuRef = useRef(null);
  const notifRef = useRef(null);

  const crumb = crumbFor(config, pathname);
  const { can } = useStaffPermissions();

  // Quyền phụ của tài khoản (nhân viên có thể bị tắt bớt việc). Tải lại khi đổi trang để
  // quản lý vừa bật/tắt thì menu cập nhật theo mà không cần đăng nhập lại.
  useEffect(() => {
    let alive = true;
    staffPermissionApi
      .mine()
      .then((r) => alive && storeStaffPermissions(unwrapApiData(r.data, {})))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [pathname]);

  useEffect(() => {
    document.title = crumb.label ? `${crumb.label} · ParkSmart ${config.label}` : `ParkSmart ${config.label}`;
  }, [crumb.label, config.label]);

  // Cổng nội bộ dùng nền sáng như admin; ẩn trợ lý chat dành cho khách.
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains("dark");
    root.classList.remove("dark");
    document.body.classList.add("ad-page");
    return () => {
      if (hadDark) root.classList.add("dark");
      document.body.classList.remove("ad-page");
    };
  }, []);

  // Ảnh đại diện được trang cài đặt đồng bộ qua localStorage + event.
  useEffect(() => {
    const sync = () => setAvatarUrl(localStorage.getItem("pk-avatar-url") || "");
    window.addEventListener("pk-avatar-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pk-avatar-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    const load = () =>
      notificationApi
        .getByUser(userId)
        .then((r) => alive && setNotifications(unwrapApiData(r.data, [])))
        .catch(() => alive && setNotifications([]));
    load();
    const id = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [userId, pathname]);

  // Đóng menu khi bấm ra ngoài / Esc / đổi trang.
  useEffect(() => {
    if (!menuOpen && !notifOpen) return undefined;
    const close = (e) => {
      if (menuRef.current?.contains(e.target) || notifRef.current?.contains(e.target)) return;
      setMenuOpen(false);
      setNotifOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen, notifOpen]);

  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setNavOpen(false);
    setMenuOpen(false);
    setNotifOpen(false);
  }

  const unread = notifications.filter((n) => !n.isRead).length;
  const today = useMemo(() => {
    const key = new Date().toDateString();
    return notifications
      .filter((n) => n.createdAt && new Date(n.createdAt).toDateString() === key)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [notifications]);

  function markRead(n) {
    if (n.isRead) return;
    setNotifications((prev) => prev.map((x) => (x.notificationId === n.notificationId ? { ...x, isRead: true } : x)));
    notificationApi.markAsRead(n.notificationId).catch(() => {});
  }

  function logout() {
    localStorage.clear();
    navigate("/portal/login", { replace: true });
  }

  const avatar = (
    <span className="ad-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : initials(username)}</span>
  );

  return (
    <div className={`ad-root ad-portal portal-${portal} ${navOpen ? "nav-open" : ""}`}>
      <aside className="ad-side" aria-label={`Điều hướng ${config.label}`}>
        <NavLink to={config.basePath} className="ad-brand">
          <span className="ad-brand-mark">P</span>
          <span>
            <b>ParkSmart</b>
            <small>{config.label}</small>
          </span>
        </NavLink>

        {buildingName && (
          <div className="ad-side-site" title={buildingName}>
            <MapPin size={15} />
            <span>{buildingName}</span>
          </div>
        )}

        <nav className="ad-nav">
          {config.nav.map((g) => (
            <div key={g.group} className="ad-nav-group">
              <span>{g.group}</span>
              {g.items
                .filter((i) => !i.hidden && (!i.perm || can(i.perm)))
                .map(({ id, label, icon: Icon, unread: showUnread }) => (
                  <NavLink key={id || "home"} to={pathFor(config.basePath, id)} end={!id}>
                    <Icon size={18} />
                    {label}
                    {showUnread && unread > 0 && <em>{unread > 9 ? "9+" : unread}</em>}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>

        <div className="ad-side-foot">
          <NavLink to={`${config.basePath}/settings`}>
            <Settings size={16} /> Cài đặt tài khoản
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
            <div className="ad-me" ref={notifRef}>
              <button
                type="button"
                className="ad-btn ghost icon ad-bell"
                aria-label="Thông báo hôm nay"
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setMenuOpen(false);
                }}
              >
                <Bell size={18} />
                {unread > 0 && <i className="ad-bell-dot" />}
              </button>
              {notifOpen && (
                <div className="ad-menu ad-notif" role="menu">
                  <div className="ad-menu-head">
                    <b>Thông báo hôm nay</b>
                    <small>{today.length ? `${today.length} thông báo` : "Chưa có thông báo nào"}</small>
                  </div>
                  <div className="ad-notif-list">
                    {today.length === 0 ? (
                      <p className="ad-notif-empty">Không có thông báo nào phát sinh hôm nay.</p>
                    ) : (
                      today.slice(0, 8).map((n) => (
                        <button
                          key={n.notificationId}
                          type="button"
                          className={`ad-notif-item ${n.isRead ? "" : "unread"}`}
                          onClick={() => markRead(n)}
                        >
                          <b>{n.title}</b>
                          {n.body && <span>{n.body}</span>}
                          <small>{fmtTime(n.createdAt)}</small>
                        </button>
                      ))
                    )}
                  </div>
                  <NavLink to={`${config.basePath}/notifications`} className="ad-notif-all">
                    Xem tất cả thông báo
                  </NavLink>
                </div>
              )}
            </div>

            <div className="ad-me" ref={menuRef}>
              <button
                type="button"
                className="ad-me-btn"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => {
                  setMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
              >
                {avatar}
                <span>{username}</span>
              </button>
              {menuOpen && (
                <div className="ad-menu" role="menu">
                  <div className="ad-menu-head">
                    <b>{username}</b>
                    <small>{config.roleLabel}{buildingName ? ` · ${buildingName}` : ""}</small>
                  </div>
                  <NavLink to={`${config.basePath}/settings`} role="menuitem">
                    <Settings size={15} /> Cài đặt tài khoản
                  </NavLink>
                  <button type="button" role="menuitem" className="danger" onClick={logout}>
                    <LogOut size={15} /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="ad-content ad-portal-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
