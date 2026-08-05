import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, Clock3 } from "lucide-react";
import { bookingApi } from "../../api/driver/bookingApi";
import { driverSessionApi } from "../../api/driver/sessionApi";
import { paymentApi } from "../../api/driver/paymentApi";
import { buildingApi } from "../../api/manager/buildingApi";
import axiosClient from "../../api/axiosClient";
import { getUsername } from "../../utils/auth";
import { unwrapApiData } from "../../utils/api";
import { formatCurrency, formatDateTime, formatDuration } from "./driverPortalUtils";
import CrossfadeVideo from "./CrossfadeVideo";
import "leaflet/dist/leaflet.css";

// Dashboard chi giu dung thu can biet NGAY khi mo app: viec can xu ly (chua
// thanh toan, booking chua hoan tat) uu tien tren cung, roi moi den phien
// dang do (thong tin, khong khan). Cac so lieu phu (so xe, chi tieu thang,
// lich su booking/thong bao) chuyen sang dung trang cua no thay vi nhoi het
// len trang chinh — tranh cam giac "qua nhieu thong tin".

function isOpenBooking(item) {
  const status = String(item?.status || item?.bookingStatus || "").toUpperCase();
  const qrUsed = item?.qrUsed === true || Boolean(item?.qrUsedAt);
  return status === "PENDING_PAYMENT" || (status === "CONFIRMED" && !qrUsed);
}

function resolveBookingStart(item) {
  return item?.bookingStartTime || item?.reservedAt || item?.createdAt || null;
}

function bookingPriority(item) {
  const status = String(item?.status || item?.bookingStatus || "").toUpperCase();
  if (status === "PENDING_PAYMENT") return 0;
  if (status === "CONFIRMED") return 1;
  return 2;
}

function pickActiveBooking(bookings) {
  const openBookings = bookings.filter(isOpenBooking);
  if (!openBookings.length) return null;
  return [...openBookings].sort((a, b) => {
    const priorityDiff = bookingPriority(a) - bookingPriority(b);
    if (priorityDiff !== 0) return priorityDiff;
    const startA = resolveBookingStart(a) ? new Date(resolveBookingStart(a)).getTime() : Number.MAX_SAFE_INTEGER;
    const startB = resolveBookingStart(b) ? new Date(resolveBookingStart(b)).getTime() : Number.MAX_SAFE_INTEGER;
    return startA - startB;
  })[0];
}

const WEEKDAY_LABELS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

function heroDateLabel(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${WEEKDAY_LABELS[date.getDay()]}, ${p(date.getDate())} Tháng ${p(date.getMonth() + 1)} — ${p(date.getHours())}:${p(date.getMinutes())}`;
}

// Ban do that (Leaflet + OpenStreetMap) lam nen cho khoi "Xe dang do", ghim
// dung vi tri toa nha dang gui xe — thay cho nen gradient/luoi trang tri
// truoc day (khong the hien vi tri that). Chi hien thi (khong tuong tac:
// khoa keo/zoom/click) de khong xung dot voi cac nut/text phu tren no.
function SessionLocationMap({ lat, lng }) {
  const mapEl = useRef(null);
  const mapInstance = useRef(null);

  useEffect(() => {
    if (lat == null || lng == null || !mapEl.current) return;
    let cancelled = false;

    import("leaflet").then((leafletModule) => {
      if (cancelled || !mapEl.current || mapInstance.current) return;
      const leaflet = leafletModule.default || leafletModule;
      const map = leaflet.map(mapEl.current, {
        center: [lat, lng],
        zoom: 16,
        zoomControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        touchZoom: false,
        attributionControl: false,
      });
      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 })
        .addTo(map);
      const icon = leaflet.divIcon({
        html: `<div style="width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid #111;box-shadow:0 2px 8px rgba(0,0,0,.5);"></div>`,
        className: "",
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      leaflet.marker([lat, lng], { icon }).addTo(map);
      mapInstance.current = map;
    });

    return () => {
      cancelled = true;
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, [lat, lng]);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none" style={{ zoom: 0.8 }}>
      <div ref={mapEl} className="size-full grayscale contrast-125" />
    </div>
  );
}

export default function DriverDashboard() {
  const navigate = useNavigate();
  const [activeBooking, setActiveBooking] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [unpaidSession, setUnpaidSession] = useState(null);
  const [recentSessions, setRecentSessions] = useState([]);
  const [myVehicles, setMyVehicles] = useState([]);
  const [buildings, setBuildings] = useState([]);
  const [monthlyCount, setMonthlyCount] = useState(0);
  const [monthlySpend, setMonthlySpend] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      try {
        const [bookingsRes, sessionsRes, , vehiclesRes, buildingsRes] = await Promise.allSettled([
          bookingApi.getMyBookings(),
          driverSessionApi.getMySessions(),
          paymentApi.getMyPayments(),
          axiosClient.get("/vehicles/my"),
          buildingApi.getAll(),
        ]);
        if (cancelled) return;

        const bookings = bookingsRes.status === "fulfilled" ? unwrapApiData(bookingsRes.value.data, []) : [];
        const sessions = sessionsRes.status === "fulfilled" ? unwrapApiData(sessionsRes.value.data, []) : [];
        const vehicles = vehiclesRes.status === "fulfilled" ? unwrapApiData(vehiclesRes.value.data, []) : [];
        setBuildings(buildingsRes.status === "fulfilled" ? unwrapApiData(buildingsRes.value.data, []) : []);

        setActiveBooking(pickActiveBooking(bookings));
        setActiveSession(sessions.find((s) => String(s.status || "").toUpperCase() === "ACTIVE") || null);
        setUnpaidSession(sessions.find((s) => String(s.status || "").toUpperCase() === "WAITING_PAYMENT") || null);
        setRecentSessions(
          [...sessions]
            .sort((a, b) => new Date(b.entryTime || 0) - new Date(a.entryTime || 0))
            .slice(0, 3)
        );
        setMyVehicles(vehicles.slice(0, 3));

        const now = new Date();
        const thisMonthSessions = sessions.filter((s) => {
          if (!s.entryTime) return false;
          const d = new Date(s.entryTime);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        });
        setMonthlyCount(thisMonthSessions.length);
        setMonthlySpend(
          thisMonthSessions.reduce((sum, s) => sum + Number(s.calculatedFee || 0), 0)
        );
      } catch (error) {
        console.error("Load driver dashboard failed:", error);
      }
    }

    void loadDashboard();
    return () => { cancelled = true; };
  }, []);

  // Counter "tong luot do toan he thong" trong thiet ke goc la so trang tri
  // tu tang ngau nhien (khong co endpoint backend tuong ung) — giu dung
  // hieu ung nhu ban thiet ke, danh dau ro la mock trong comment de sau nay
  // de thay bang so that neu co API.
  const [systemCounter, setSystemCounter] = useState(128430);
  useEffect(() => {
    const intervalId = setInterval(() => {
      setSystemCounter((prev) => prev + Math.floor(Math.random() * 3) + 1);
    }, 2200);
    return () => clearInterval(intervalId);
  }, []);

  const hasAttention = Boolean(unpaidSession || activeBooking);
  const todayLabel = heroDateLabel(new Date());
  const activeBuilding = activeSession
    ? buildings.find((b) => (b.id ?? b.buildingId) === activeSession.buildingId)
    : null;

  return (
    <div className="relative w-full space-y-5">
      {/* Video nen fixed phu toan man hinh (dong bo voi Vehicles/Booking/
          Payments/Session History) — khong con confine trong khoi hero nua,
          de khong bi hep lai theo .dashboard-content khi noi dung duoc gioi
          han chieu rong. */}
      {/* -scale-x-100: video co diem nhan (toa nha sang) lech ve nua ben
          phai khung hinh, trong khi ben trai (noi text hero nam) trong; lat
          ngang de diem nhan doi sang ben trai, lap khoang trong sau text. */}
      {/* object-position 100% (bottom): khuc duong xe chay (vet sang phoi
          sang) nam o nua duoi khung hinh goc — day crop xuong duoi de lo ro
          doan duong thay vi chi thay toa nha/bau troi. brightness tang tu
          .6 len .78 cho video ro/sang hon theo yeu cau. */}
      <CrossfadeVideo
        className="fixed inset-0 z-0 size-full -scale-x-100 grayscale contrast-[1.1] brightness-[.78]"
        objectPosition="center 100%"
        src="/media/driver/hero-dashboard.mp4"
      />
      {/* Phu mo dan tu video (tren) sang nen dac --background (duoi) — het
          canh cung giua vung co video va vung noi dung, khop dung chieu
          rong nav (khong bi gioi han theo .dashboard-content). */}
      <div
        className="fixed inset-0 z-[1] size-full pointer-events-none"
        style={{ background: "linear-gradient(to bottom, transparent 0%, var(--background) 78%, var(--background) 100%)" }}
      />
      <div className="relative z-10 space-y-5">
      <div className="relative overflow-hidden px-6 pb-16 pt-16 sm:px-0">
        <div className="relative z-10">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">{todayLabel}</p>
          <h1 className="mt-4 text-[2rem] font-extrabold leading-[1.02] tracking-tight text-foreground sm:text-[2.6rem] lg:text-[3.2rem]">
            Chào {getUsername() || "bạn"},
            {activeSession ? (
              <span className="font-normal text-muted-foreground">
                {" "}— xe bạn đang đỗ tại {activeSession.slotCode || "bãi xe"}.
              </span>
            ) : null}
          </h1>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => navigate("/driver/find-parking")}
              className="inline-flex items-center gap-2 bg-primary px-6 py-3.5 font-mono text-sm font-semibold uppercase tracking-wide text-primary-foreground transition hover:opacity-90">
              Tìm chỗ đỗ <ArrowRight size={14} />
            </button>
            <button type="button" onClick={() => navigate("/driver/bookings")}
              className="inline-flex items-center gap-2 border border-border bg-background/60 px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wide text-foreground transition hover:bg-muted">
              Đặt chỗ mới
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-border/60 pt-6 sm:grid-cols-3">
            <div>
              <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                <span className="size-2 bg-foreground" /> Trạng thái
              </p>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {activeSession ? "Đang đỗ" : "Chưa đỗ xe"}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Lượt đỗ / tháng</p>
              <p className="mt-2 text-2xl font-bold text-foreground">{monthlyCount}</p>
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Chi phí / tháng</p>
              <p className="mt-2 text-2xl font-bold text-foreground">{formatCurrency(monthlySpend)}</p>
            </div>
          </div>

          <div className="mt-6 flex items-baseline gap-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Tổng lượt đỗ toàn hệ thống
            </span>
            <span className="font-mono text-sm font-bold text-foreground tabular-nums">
              {systemCounter.toLocaleString("vi-VN")}
            </span>
          </div>
        </div>
      </div>

      {hasAttention && (
        <div className="space-y-3">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-muted-foreground">Cần chú ý</p>

          {unpaidSession && (
            <div className="flex items-start gap-4 border border-rose-300/40 bg-rose-500/5 p-5">
              <span className="grid size-11 shrink-0 place-items-center bg-rose-600 text-white">
                <AlertTriangle size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-rose-700 dark:text-rose-300">
                  Chưa thanh toán {formatCurrency(unpaidSession.calculatedFee || unpaidSession.totalAmount || 0)}
                </p>
                <p className="text-sm text-rose-700/80 dark:text-rose-300/70 mt-1">
                  Phiên đỗ tại {unpaidSession.slotCode || "chỗ đã đỗ"} · {unpaidSession.buildingName || "đã kết thúc"}
                </p>
              </div>
              <button type="button" onClick={() => navigate("/driver/payments")}
                className="shrink-0 bg-rose-600 px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-rose-700">
                Thanh toán ngay
              </button>
            </div>
          )}

          {activeBooking && (
            <div className="flex items-start gap-4 border border-amber-300/40 bg-amber-500/5 p-5">
              <span className="grid size-11 shrink-0 place-items-center bg-amber-600 text-white">
                <Clock3 size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-amber-800 dark:text-amber-300">Booking chưa hoàn tất</p>
                <p className="text-sm text-amber-800/80 dark:text-amber-300/70 mt-1">
                  {activeBooking.buildingName || activeBooking.parkingBuildingName || "Bãi xe"} ·{" "}
                  {String(activeBooking.status || "").toUpperCase() === "PENDING_PAYMENT" ? "Chờ đặt cọc" : "Chờ vào bãi"}
                </p>
              </div>
              <button type="button" onClick={() => navigate("/driver/bookings")}
                className="shrink-0 bg-amber-600 px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wide text-white transition hover:bg-amber-700">
                Xem chi tiết
              </button>
            </div>
          )}
        </div>
      )}

      {activeSession ? (
        <div className="space-y-3">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-muted-foreground">Xe đang đỗ</p>
          <div className="relative min-h-[300px] overflow-hidden bg-muted">
            {activeBuilding?.latitude != null && activeBuilding?.longitude != null && (
              <SessionLocationMap lat={Number(activeBuilding.latitude)} lng={Number(activeBuilding.longitude)} />
            )}
            <div className="relative z-[2] flex h-full min-h-[300px] flex-col justify-between bg-gradient-to-b from-background/70 via-background/15 to-background/90 p-9 text-foreground">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="mb-3.5 inline-flex items-center gap-2 border border-foreground/50 bg-background/35 px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest">
                    <span className="size-1.5 rounded-full bg-foreground" /> Đang đỗ
                  </p>
                  <h2 className="text-[1.8rem] font-extrabold leading-tight tracking-tight [text-shadow:0_2px_16px_rgba(0,0,0,0.5)]">
                    {activeSession.buildingName || "Bãi xe"} — {activeSession.slotCode || ""}
                  </h2>
                  <p className="mt-2 font-mono text-xs text-foreground/85 [text-shadow:0_1px_8px_rgba(0,0,0,0.5)]">
                    Xe {activeSession.licensePlate || activeSession.vehiclePlate || "—"}
                    {activeSession.hourlyRate != null ? ` · ${formatCurrency(activeSession.hourlyRate)}/giờ` : ""}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-12">
                <div>
                  <span className="mb-2 block font-mono text-[11px] uppercase tracking-widest text-foreground/80">Thời gian đỗ</span>
                  <span className="font-mono text-[3.4rem] font-black leading-none tracking-tight tabular-nums [text-shadow:0_2px_20px_rgba(0,0,0,0.6)]">
                    {formatDuration(activeSession.entryTime || activeSession.startTime, new Date().toISOString())}
                  </span>
                </div>
                <div>
                  <span className="mb-2 block font-mono text-[11px] uppercase tracking-widest text-foreground/80">Chi phí tạm tính</span>
                  <span className="text-[1.8rem] font-extrabold [text-shadow:0_2px_16px_rgba(0,0,0,0.6)]">
                    {activeSession.calculatedFee != null ? formatCurrency(activeSession.calculatedFee) : "—"}
                  </span>
                </div>
                <button type="button" onClick={() => navigate("/driver/current-session")}
                  className="ml-auto bg-foreground px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wide text-background transition hover:opacity-90">
                  Xem chi tiết
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : !hasAttention && (
        <div className="border border-dashed border-border bg-card p-10 text-center">
          <p className="text-base text-muted-foreground mb-4">Bạn chưa có xe nào đang đỗ.</p>
          <button type="button" onClick={() => navigate("/driver/find-parking")}
            className="bg-primary px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wide text-primary-foreground transition hover:opacity-90">
            Tìm chỗ đỗ gần bạn
          </button>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="border border-border bg-card">
          <div className="flex items-baseline gap-4 border-b border-border px-6 py-4">
            <h3 className="text-base font-bold text-foreground">Hoạt động gần đây</h3>
            <button type="button" onClick={() => navigate("/driver/session-history")}
              className="ml-auto flex items-center gap-1 font-mono text-[11px] uppercase tracking-wide text-muted-foreground transition hover:text-foreground">
              Xem tất cả <ArrowRight size={12} />
            </button>
          </div>
          {recentSessions.length === 0 ? (
            <p className="px-6 py-6 text-sm text-muted-foreground">Chưa có lịch sử đỗ xe.</p>
          ) : (
            recentSessions.map((s, index) => {
              const status = String(s.status || "").toUpperCase();
              const statusLabel = status === "ACTIVE" ? "Đang đỗ" : status === "COMPLETED" ? "Hoàn tất" : status === "WAITING_PAYMENT" ? "Chờ thanh toán" : status;
              return (
                <div key={s.sessionId || index} className="flex items-center gap-4 border-b border-border px-6 py-4 text-sm last:border-b-0 hover:bg-muted/30">
                  <span className="font-mono text-xs text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{s.buildingName || "Bãi xe"}</p>
                    <p className="text-xs text-muted-foreground">{s.slotCode || "—"}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(s.entryTime)}</span>
                  <span className={`badge shrink-0 ${status === "ACTIVE" ? "b-active" : ""}`}>{statusLabel}</span>
                  <span className="shrink-0 font-mono text-xs font-semibold text-foreground">
                    {s.calculatedFee != null ? formatCurrency(s.calculatedFee) : "—"}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="border border-border bg-card">
          <div className="flex items-baseline gap-4 border-b border-border px-6 py-4">
            <h3 className="text-base font-bold text-foreground">Xe của tôi</h3>
            <button type="button" onClick={() => navigate("/driver/vehicles")}
              className="ml-auto flex items-center gap-1 font-mono text-[11px] uppercase tracking-wide text-muted-foreground transition hover:text-foreground">
              Tất cả <ArrowRight size={12} />
            </button>
          </div>
          {myVehicles.length === 0 ? (
            <p className="px-6 py-6 text-sm text-muted-foreground">Chưa có xe nào được đăng ký.</p>
          ) : (
            myVehicles.map((v) => {
              const isCurrent = activeSession && (activeSession.licensePlate === v.licensePlate);
              return (
                <div key={v.vehicleId || v.id} className="flex items-center justify-between gap-4 border-b border-border px-6 py-4 text-sm last:border-b-0 hover:bg-muted/30">
                  <div>
                    <p className="font-mono font-semibold text-foreground">{v.licensePlate}</p>
                    <p className="text-xs text-muted-foreground">{[v.brand, v.model].filter(Boolean).join(" ") || "Xe"} — {v.color || "—"}</p>
                  </div>
                  {isCurrent && (
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-foreground">Đang dùng</span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
