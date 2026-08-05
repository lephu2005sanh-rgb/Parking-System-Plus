import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { driverSessionApi } from "../../api/driver/sessionApi";
import { paymentApi } from "../../api/driver/paymentApi";
import axiosClient from "../../api/axiosClient";
import { profileApi } from "../../api/user/profileApi";
import { unwrapApiData } from "../../utils/api";
import { useConfirm } from "../../ui/components/ConfirmDialog";
import { Banner } from "../../ui/components/Banner";
import CrossfadeVideo from "./CrossfadeVideo";

const CITY_OPTIONS = ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Hải Phòng"];

const NOTIF_PREFS_KEY = "pk-notif-prefs";
const DEFAULT_NOTIF_PREFS = { reminder: true, paymentConfirm: true, promo: false };

function loadNotifPrefs() {
  try {
    const raw = localStorage.getItem(NOTIF_PREFS_KEY);
    if (!raw) return { ...DEFAULT_NOTIF_PREFS };
    return { ...DEFAULT_NOTIF_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_NOTIF_PREFS };
  }
}

function initialsOf(name) {
  const parts = String(name || "U").trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "U";
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function toDateInputValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function joinedLabel(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `Tham gia ${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatCompact(value) {
  const n = Number(value || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}tr`;
  if (n >= 1_000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

function emptyProfile() {
  return {
    userId: null,
    username: "",
    fullName: "",
    email: "",
    phone: "",
    dateOfBirth: "",
    city: CITY_OPTIONS[0],
    address: "",
    avatarUrl: "",
    status: "ACTIVE",
    createdAt: "",
  };
}

export default function DriverProfilePage() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(emptyProfile());
  const [savedProfile, setSavedProfile] = useState(emptyProfile());
  const [notifPrefs, setNotifPrefs] = useState(loadNotifPrefs());
  const [savedNotifPrefs, setSavedNotifPrefs] = useState(loadNotifPrefs());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [sessionCount, setSessionCount] = useState(0);
  const [vehicleCount, setVehicleCount] = useState(0);
  const [totalSpend, setTotalSpend] = useState(0);
  const [toast, setToast] = useState({ show: false, msg: "" });
  const toastTimerRef = useRef(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordError, setPasswordError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const showToast = (msg) => {
    setToast({ show: true, msg });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast((prev) => ({ ...prev, show: false })), 2200);
  };

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [profileRes, sessionsRes, vehiclesRes, paymentsRes] = await Promise.allSettled([
          profileApi.getMe(),
          driverSessionApi.getMySessions(),
          axiosClient.get("/vehicles/my"),
          paymentApi.getMyPayments(),
        ]);
        if (cancelled) return;

        if (profileRes.status === "fulfilled") {
          const data = unwrapApiData(profileRes.value.data, null);
          if (data) {
            const next = {
              userId: data.userId,
              username: data.username || "",
              fullName: data.fullName || "",
              email: data.email || "",
              phone: data.phone || "",
              dateOfBirth: toDateInputValue(data.dateOfBirth),
              city: data.city || CITY_OPTIONS[0],
              address: data.address || "",
              avatarUrl: data.avatarUrl || "",
              status: data.status || "ACTIVE",
              createdAt: data.createdAt || "",
            };
            setProfile(next);
            setSavedProfile(next);
            syncNavAvatar(data.avatarUrl || "");
          }
        }

        if (sessionsRes.status === "fulfilled") {
          setSessionCount(unwrapApiData(sessionsRes.value.data, []).length);
        }
        if (vehiclesRes.status === "fulfilled") {
          setVehicleCount(unwrapApiData(vehiclesRes.value.data, []).length);
        }
        if (paymentsRes.status === "fulfilled") {
          const payments = unwrapApiData(paymentsRes.value.data, []);
          const paid = payments.filter(
            (item) => String(item.paymentStatus || item.status || "").toUpperCase() === "PAID"
          );
          setTotalSpend(paid.reduce((sum, item) => sum + Number(item.amount || item.totalAmount || 0), 0));
        }
      } catch (error) {
        console.error("Load driver profile failed:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  function syncNavAvatar(url) {
    if (url) localStorage.setItem("pk-avatar-url", url);
    else localStorage.removeItem("pk-avatar-url");
    window.dispatchEvent(new Event("pk-avatar-changed"));
  }

  const dirty = useMemo(() => {
    const fieldsChanged =
      profile.fullName !== savedProfile.fullName ||
      profile.phone !== savedProfile.phone ||
      profile.email !== savedProfile.email ||
      profile.dateOfBirth !== savedProfile.dateOfBirth ||
      profile.city !== savedProfile.city ||
      profile.address !== savedProfile.address;
    const notifChanged =
      notifPrefs.reminder !== savedNotifPrefs.reminder ||
      notifPrefs.paymentConfirm !== savedNotifPrefs.paymentConfirm ||
      notifPrefs.promo !== savedNotifPrefs.promo;
    return fieldsChanged || notifChanged;
  }, [profile, savedProfile, notifPrefs, savedNotifPrefs]);

  const setField = (field, value) => setProfile((prev) => ({ ...prev, [field]: value }));
  const toggleNotif = (key) => setNotifPrefs((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleCancel = () => {
    setProfile(savedProfile);
    setNotifPrefs(savedNotifPrefs);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await profileApi.updateMe({
        fullName: profile.fullName.trim(),
        email: profile.email.trim(),
        phone: profile.phone.trim() || null,
        dateOfBirth: profile.dateOfBirth || null,
        city: profile.city || null,
        address: profile.address.trim() || null,
      });
      const data = unwrapApiData(res.data, null);
      const next = data
        ? {
          ...profile,
          fullName: data.fullName || "",
          email: data.email || "",
          phone: data.phone || "",
          dateOfBirth: toDateInputValue(data.dateOfBirth),
          city: data.city || CITY_OPTIONS[0],
          address: data.address || "",
        }
        : profile;
      setProfile(next);
      setSavedProfile(next);

      localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(notifPrefs));
      setSavedNotifPrefs(notifPrefs);

      showToast("Đã lưu hồ sơ");
    } catch (error) {
      showToast(error.response?.data?.message || "Lưu hồ sơ thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleFile = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return showToast("Chỉ nhận tệp ảnh");
    if (file.size > 5 * 1024 * 1024) return showToast("Ảnh vượt quá 5 MB");

    setUploadingAvatar(true);
    try {
      const res = await profileApi.uploadAvatar(file);
      const url = unwrapApiData(res.data, "");
      setProfile((prev) => ({ ...prev, avatarUrl: url }));
      setSavedProfile((prev) => ({ ...prev, avatarUrl: url }));
      syncNavAvatar(url);
      showToast("Đã cập nhật ảnh đại diện");
    } catch (error) {
      showToast(error.response?.data?.message || "Tải ảnh lên thất bại");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleClearAvatar = async () => {
    try {
      await profileApi.deleteAvatar();
      setProfile((prev) => ({ ...prev, avatarUrl: "" }));
      setSavedProfile((prev) => ({ ...prev, avatarUrl: "" }));
      syncNavAvatar("");
      showToast("Đã xoá ảnh đại diện");
    } catch (error) {
      showToast(error.response?.data?.message || "Xoá ảnh thất bại");
    }
  };

  const handleExportData = async () => {
    try {
      const [sessionsRes, vehiclesRes, paymentsRes] = await Promise.allSettled([
        driverSessionApi.getMySessions(),
        axiosClient.get("/vehicles/my"),
        paymentApi.getMyPayments(),
      ]);
      const sessions = sessionsRes.status === "fulfilled" ? unwrapApiData(sessionsRes.value.data, []) : [];
      const vehicles = vehiclesRes.status === "fulfilled" ? unwrapApiData(vehiclesRes.value.data, []) : [];
      const payments = paymentsRes.status === "fulfilled" ? unwrapApiData(paymentsRes.value.data, []) : [];

      const lines = ["=== PHIEN DO XE ===", "session_id,bien_so,bai_do,vao_luc,ra_luc,trang_thai,phi"];
      sessions.forEach((s) => lines.push([s.sessionId, s.licensePlate, s.buildingName, s.entryTime, s.exitTime, s.status, s.calculatedFee].map((v) => v ?? "").join(",")));
      lines.push("", "=== XE DA DANG KY ===", "vehicle_id,bien_so,hang_xe,mau_xe,mau_sac");
      vehicles.forEach((v) => lines.push([v.vehicleId || v.id, v.licensePlate, v.brand, v.model, v.color].map((x) => x ?? "").join(",")));
      lines.push("", "=== THANH TOAN ===", "payment_id,so_tien,trang_thai,ngay");
      payments.forEach((p) => lines.push([p.paymentId || p.id, p.amount || p.totalAmount, p.paymentStatus || p.status, p.createdAt || p.paidAt].map((x) => x ?? "").join(",")));

      const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `parksmart-du-lieu-${profile.username || "driver"}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã tải dữ liệu cá nhân");
    } catch (error) {
      console.error("Export data failed", error);
      showToast("Tải dữ liệu thất bại");
    }
  };

  const openPasswordModal = () => {
    setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setPasswordError("");
    setShowPasswordModal(true);
  };

  const handlePasswordSubmit = async (event) => {
    event.preventDefault();
    setPasswordError("");

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp");
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      setPasswordError("Mật khẩu mới phải có ít nhất 6 ký tự");
      return;
    }

    setChangingPassword(true);
    try {
      await profileApi.changePassword(passwordForm);
      setShowPasswordModal(false);
      showToast("Đã đổi mật khẩu");
    } catch (error) {
      setPasswordError(error.response?.data?.message || "Đổi mật khẩu thất bại");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: "Xoá tài khoản?",
      message: "Hành động này không thể hoàn tác. Toàn bộ dữ liệu cá nhân sẽ bị ẩn khỏi hệ thống.",
      confirmLabel: "Xoá tài khoản",
      tone: "danger",
    });
    if (!ok) return;
    // Backend chua co endpoint tu-xoa-tai-khoan (chi co admin doi status cua
    // nguoi khac) — bao that thay vi gia lap xoa thanh cong.
    showToast("Tính năng đang được phát triển, vui lòng liên hệ hỗ trợ");
  };

  const initials = initialsOf(profile.fullName || profile.username);

  return (
    <div className="relative w-full space-y-5">
      <CrossfadeVideo
        className="fixed inset-0 z-0 size-full grayscale contrast-[1.1] brightness-[.78]"
        src="/media/driver/bg-ambient.mp4"
      />
      <div className="relative z-10" style={{ paddingBottom: 96 }}>
        <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
          <div>
            <p className="dash-hero-eyebrow font-mono text-[11px] uppercase tracking-widest">Tài khoản / Hồ sơ</p>
            <h1 className="dash-hero-title mt-2 text-2xl font-extrabold tracking-tight">Hồ sơ</h1>
            <p className="dash-hero-desc mt-1 text-xs">Thông tin cá nhân, ảnh đại diện và thiết lập bảo mật cho tài khoản của bạn.</p>
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => navigate("/driver/requests")} title="Yêu cầu hỗ trợ"
              className="flex size-11 items-center justify-center dash-hero-icon-btn transition hover:bg-muted">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
            </button>
          </div>
        </div>

        <div className="ident">
          <div className="ava-cell">
            <div
              className={`ava-drop ${dragActive ? "drag" : ""}`}
              title="Nhấn hoặc kéo ảnh vào đây"
              onClick={() => fileInputRef.current?.click()}
              onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
              onDrop={(e) => { e.preventDefault(); setDragActive(false); handleFile(e.dataTransfer.files?.[0]); }}
            >
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" />
              ) : (
                <div className="ava-initials">{uploadingAvatar ? "…" : initials}</div>
              )}
              <div className="ava-hint">Nhấn / kéo ảnh vào</div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ""; }}
            />
            <div className="ava-acts">
              <button type="button" className="ava-act" onClick={() => fileInputRef.current?.click()}>Tải ảnh lên</button>
              <button type="button" className="ava-act" onClick={handleClearAvatar}>Xoá</button>
            </div>
            <div className="ava-meta">JPG · PNG · WEBP<br />Tối đa 5 MB · Khuyến nghị 400×400</div>
          </div>

          <div className="ident-body">
            <div className="ident-top">
              <div className="ident-name">{loading ? "Đang tải..." : (profile.fullName || profile.username || "—")}</div>
              <div className="ident-tags">
                {profile.status === "ACTIVE" && <span className="badge b-ok">Đã xác thực</span>}
                {/* Chua co he thong hang thanh vien that trong backend — giu
                    nhan tinh giu dung thiet ke, danh dau la trang tri. */}
                <span className="badge b-tier">Thành viên bạc</span>
                <span className="badge b-plain">ID DRV-{String(profile.userId || 0).padStart(5, "0")}</span>
              </div>
              <div className="ident-contact">
                <span>{profile.email || "—"}</span>
                <span>{profile.phone || "—"}</span>
                <span>{joinedLabel(profile.createdAt)}</span>
              </div>
            </div>
            <div className="ident-stats">
              <div className="ident-stat">
                <div className="stat-label">Phiên đỗ</div>
                <div className="stat-value">{sessionCount}</div>
              </div>
              <div className="ident-stat">
                <div className="stat-label">Xe đã đăng ký</div>
                <div className="stat-value">{String(vehicleCount).padStart(2, "0")}</div>
              </div>
              <div className="ident-stat">
                <div className="stat-label">Tổng chi</div>
                <div className="stat-value">{formatCompact(totalSpend)}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="cols">
          <div>
            <section className="pf-block">
              <div className="block-head">
                <div className="block-title">Thông tin cá nhân</div>
                <div className="block-note">Dùng cho hoá đơn và liên hệ</div>
              </div>
              <div className="fields">
                <div className="pf-field">
                  <label htmlFor="fName">Họ và tên</label>
                  <input id="fName" value={profile.fullName} onChange={(e) => setField("fullName", e.target.value)} />
                </div>
                <div className="pf-field">
                  <label htmlFor="fPhone">Số điện thoại</label>
                  <input id="fPhone" value={profile.phone} onChange={(e) => setField("phone", e.target.value)} />
                </div>
                <div className="pf-field full">
                  <label htmlFor="fEmail">Email</label>
                  <input id="fEmail" type="email" value={profile.email} onChange={(e) => setField("email", e.target.value)} />
                  <div className="field-note">Đổi email cần xác thực lại qua mã OTP.</div>
                </div>
                <div className="pf-field">
                  <label htmlFor="fDob">Ngày sinh</label>
                  <input id="fDob" type="date" value={profile.dateOfBirth} onChange={(e) => setField("dateOfBirth", e.target.value)} />
                </div>
                <div className="pf-field">
                  <label htmlFor="fCity">Tỉnh / Thành phố</label>
                  <select id="fCity" value={profile.city} onChange={(e) => setField("city", e.target.value)}>
                    {CITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="pf-field full">
                  <label htmlFor="fAddr">Địa chỉ</label>
                  <input id="fAddr" value={profile.address} onChange={(e) => setField("address", e.target.value)} />
                </div>
              </div>
            </section>

            <section className="pf-block">
              <div className="block-head">
                <div className="block-title">Bảo mật</div>
              </div>
              <div className="pf-rows">
                <div className="pf-row">
                  <div className="pf-row-text">
                    <strong>Mật khẩu</strong>
                    <span>Đổi định kỳ để giữ tài khoản an toàn</span>
                  </div>
                  <button type="button" className="link-act" onClick={openPasswordModal}>Đổi mật khẩu</button>
                </div>
              </div>
            </section>
          </div>

          <div>
            <section className="pf-block">
              <div className="block-head"><div className="block-title">Thông báo</div></div>
              <div className="pf-rows">
                <div className="pf-row">
                  <div className="pf-row-text"><strong>Nhắc hết giờ đỗ</strong><span>Trước 15 phút</span></div>
                  <button type="button" className={`sw ${notifPrefs.reminder ? "on" : ""}`} onClick={() => toggleNotif("reminder")} aria-label="Nhắc hết giờ đỗ" />
                </div>
                <div className="pf-row">
                  <div className="pf-row-text"><strong>Xác nhận thanh toán</strong><span>Email và trong ứng dụng</span></div>
                  <button type="button" className={`sw ${notifPrefs.paymentConfirm ? "on" : ""}`} onClick={() => toggleNotif("paymentConfirm")} aria-label="Xác nhận thanh toán" />
                </div>
                <div className="pf-row">
                  <div className="pf-row-text"><strong>Ưu đãi và khuyến mại</strong><span>Tối đa 2 tin mỗi tháng</span></div>
                  <button type="button" className={`sw ${notifPrefs.promo ? "on" : ""}`} onClick={() => toggleNotif("promo")} aria-label="Ưu đãi và khuyến mại" />
                </div>
              </div>
            </section>

            <section className="pf-block">
              <div className="block-head"><div className="block-title">Tài khoản</div></div>
              <div className="pf-rows">
                <div className="pf-row">
                  <div className="pf-row-text"><strong>Tải dữ liệu cá nhân</strong><span>Bản CSV toàn bộ lịch sử</span></div>
                  <button type="button" className="link-act" onClick={handleExportData}>Tải xuống</button>
                </div>
                <div className="pf-row">
                  <div className="pf-row-text"><strong>Xoá tài khoản</strong><span>Không thể hoàn tác</span></div>
                  <button type="button" className="link-act" onClick={handleDeleteAccount}>Xoá</button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      <div className={`savebar ${dirty ? "show" : ""}`}>
        <div className="savebar-inner">
          <div className="savebar-msg">Có thay đổi chưa lưu</div>
          <div className="savebar-acts">
            <button type="button" className="pf-btn btn-ghost" onClick={handleCancel}>Hoàn tác</button>
            <button type="button" className="pf-btn btn-solid" onClick={handleSave} disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </div>
      </div>
      <div className={`pf-toast ${toast.show ? "show" : ""}`}>{toast.msg}</div>

      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-semibold text-foreground">Đổi mật khẩu</h3>
              <button onClick={() => setShowPasswordModal(false)} className="rounded-lg p-1.5 transition-colors hover:bg-muted">
                <X size={16} className="text-muted-foreground" />
              </button>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {passwordError && <Banner tone="error">{passwordError}</Banner>}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">Mật khẩu hiện tại</label>
                <input
                  type="password"
                  required
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-muted px-3 py-2.5 text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">Mật khẩu mới</label>
                <input
                  type="password"
                  required
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-muted px-3 py-2.5 text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">Xác nhận mật khẩu mới</label>
                <input
                  type="password"
                  required
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-muted px-3 py-2.5 text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 rounded-xl border border-border py-2.5 text-sm transition-colors hover:bg-muted"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {changingPassword ? "Đang đổi..." : "Đổi mật khẩu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
