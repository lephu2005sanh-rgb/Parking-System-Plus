import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Clock, CreditCard, ChevronLeft, ChevronRight } from "lucide-react";
import { driverSessionApi } from "../../api/driver/sessionApi";
import { unwrapApiData } from "../../utils/api";
import { formatCurrency } from "./driverPortalUtils";
import CrossfadeVideo from "./CrossfadeVideo";

const STATUS_LABELS = {
  ACTIVE: "Đang đỗ",
  WAITING_PAYMENT: "Chờ thanh toán",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã huỷ",
};

const STATUS_BADGE = {
  ACTIVE: "b-active",
  WAITING_PAYMENT: "b-pending",
  COMPLETED: "b-done",
  CANCELLED: "b-cancel",
};

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "ACTIVE", label: "Đang đỗ" },
  { value: "WAITING_PAYMENT", label: "Chờ thanh toán" },
  { value: "COMPLETED", label: "Hoàn thành" },
  { value: "CANCELLED", label: "Đã huỷ" },
];

const PAGE_SIZE = 5;

function pad(n) {
  return String(n).padStart(2, "0");
}

function shortDateTime(value) {
  const d = new Date(value);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function shortTime(value) {
  const d = new Date(value);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDurationShort(fromValue, toValue) {
  if (!fromValue || !toValue) return "—";
  const start = new Date(fromValue);
  const end = new Date(toValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "—";
  const diffMinutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  return `${Math.floor(diffMinutes / 60)}g ${diffMinutes % 60}p`;
}

function entryExitLabel(session, status) {
  if (!session.entryTime) return "—";
  const entry = shortDateTime(session.entryTime);
  if (status === "ACTIVE") return `${entry} — đang đỗ`;
  if (status === "CANCELLED") return `${entry} — huỷ`;
  if (!session.exitTime) return entry;
  return `${entry} — ${shortTime(session.exitTime)}`;
}

function durationLabel(session, status) {
  if (status === "CANCELLED") return "—";
  if (status === "ACTIVE") return formatDurationShort(session.entryTime, new Date().toISOString());
  return formatDurationShort(session.entryTime, session.exitTime);
}

function feeLabel(session, status) {
  if (status === "ACTIVE") return "—";
  return formatCurrency(session.calculatedFee || 0);
}

// Khop thuat toan rut gon trang cua thiet ke goc (session-history.html):
// <=7 trang hien het, qua 7 trang thi rut gon con 1 2 3 4 5 … N / 1 … page-1
// page page+1 … N / 1 … N-4 N-3 N-2 N-1 N tuy vi tri trang hien tai.
function pageList(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "…", pages];
  if (page >= pages - 3) return [1, "…", pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, "…", page - 1, page, page + 1, "…", pages];
}

export default function ParkingSessionHistoryPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await driverSessionApi.getMySessions();
        setSessions(unwrapApiData(res.data, []));
      } catch (err) {
        console.error("Failed to load session history", err);
        setError(err.response?.data?.message || "Không tải được lịch sử đỗ xe.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const filtered = useMemo(() => {
    if (!statusFilter) return sessions;
    return sessions.filter((s) => (s.status || "").toUpperCase() === statusFilter);
  }, [sessions, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const completedSessions = sessions.filter((s) => (s.status || "").toUpperCase() === "COMPLETED");
  const totalFee = completedSessions.reduce((sum, s) => sum + Number(s.calculatedFee || 0), 0);
  const totalDurationMin = completedSessions.reduce((sum, s) => {
    if (!s.entryTime || !s.exitTime) return sum;
    const diff = (new Date(s.exitTime) - new Date(s.entryTime)) / 60000;
    return sum + Math.max(0, diff);
  }, 0);
  const avgDurationMin = completedSessions.length ? Math.round(totalDurationMin / completedSessions.length) : 0;

  const handleStatusChange = (val) => {
    setStatusFilter(val);
    setPage(1);
  };

  const from = filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(page * PAGE_SIZE, filtered.length);

  return (
    <div className="relative w-full space-y-5">
      <CrossfadeVideo
        className="fixed inset-0 z-0 size-full grayscale contrast-[1.15] brightness-[.6]"
        src="/media/driver/bg-ambient.mp4"
      />
      <div className="relative z-10 space-y-5">
        <div className="relative -mx-8 -mt-[88px] overflow-hidden px-6 pb-10 pt-32 sm:px-10 sm:pt-36">
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="dash-hero-eyebrow font-mono text-xs uppercase tracking-widest">Đỗ xe / Lịch sử đỗ xe</p>
              <h1 className="dash-hero-title mt-3 text-[1.8rem] font-extrabold tracking-tight sm:text-[2.2rem]">Lịch sử đỗ xe</h1>
              <p className="dash-hero-desc mt-1.5 text-sm">Toàn bộ phiên đỗ xe của bạn, kèm thời gian và chi phí từng lần.</p>
            </div>
            <div className="flex gap-2.5">
              <button type="button" onClick={() => navigate("/driver/current-session")} title="Phiên hiện tại"
                className="flex size-11 items-center justify-center dash-hero-icon-btn transition hover:bg-muted">
                <Clock size={18} />
              </button>
              <button type="button" onClick={() => navigate("/driver/payments")} title="Thanh toán"
                className="flex size-11 items-center justify-center dash-hero-icon-btn transition hover:bg-muted">
                <CreditCard size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat">
            <div className="stat-label">Tổng số lần đỗ</div>
            <div className="stat-value">{sessions.length}</div>
            <div className="stat-note">Toàn bộ lịch sử</div>
          </div>
          <div className="stat">
            <div className="stat-label">Tổng phí đã trả</div>
            <div className="stat-value">{formatCurrency(totalFee)}</div>
            <div className="stat-note">Chỉ tính session hoàn thành</div>
          </div>
          <div className="stat">
            <div className="stat-label">Thời gian đỗ TB</div>
            <div className="stat-value">{avgDurationMin}p</div>
            <div className="stat-note">Tính trên session hoàn thành</div>
          </div>
        </div>

        <div className="filter-bar">
          <span className="filter-label">Lọc:</span>
          <div className="chip-group">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleStatusChange(opt.value)}
                className={`chip ${statusFilter === opt.value ? "active" : ""}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {!loading && <span className="count">{filtered.length} phiên</span>}
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="sess-block">
          <div className="sess-head">
            <div>Xe</div><div>Bãi đỗ</div><div>Vào — Ra</div><div>Thời lượng</div><div>Phí</div><div>Trạng thái</div>
          </div>
          <div className="sess-list-body">
            {loading ? (
              <div className="sess-empty">Đang tải lịch sử đỗ xe...</div>
            ) : paged.length === 0 ? (
              <div className="sess-empty">
                <Clock size={36} className="mx-auto" />
                <div>Chưa có phiên đỗ xe nào</div>
              </div>
            ) : (
              paged.map((s) => {
                const status = (s.status || "").toUpperCase();
                return (
                  <div className="sess-row" key={s.sessionId}>
                    <div>
                      <div className="sess-plate">{s.licensePlate || "—"}</div>
                      <div className="sess-sub">{s.vehicleTypeName || "—"}</div>
                    </div>
                    <div>
                      {s.buildingName || "—"}
                      <div className="sess-sub">{s.floorName || "—"} · {s.slotCode || "—"}</div>
                    </div>
                    <div className="sess-mono">{entryExitLabel(s, status)}</div>
                    <div className="sess-mono">{durationLabel(s, status)}</div>
                    <div className="sess-fee">{feeLabel(s, status)}</div>
                    <div>
                      <span className={`badge ${STATUS_BADGE[status] || "b-cancel"}`}>
                        {STATUS_LABELS[status] || status}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {!loading && filtered.length > 0 && (
          <div className="pager">
            <div className="pager-info">{from}–{to} / {filtered.length} phiên</div>
            <div className="pager-pages">
              {pageList(page, totalPages).map((p, i) =>
                p === "…" ? (
                  <div key={`gap-${i}`} className="pager-gap">…</div>
                ) : (
                  <button
                    key={p}
                    type="button"
                    className={`pager-page ${p === page ? "active" : ""}`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                )
              )}
            </div>
            <div className="pager-nav">
              <button
                type="button"
                className="pager-btn"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={12} /> Trước
              </button>
              <button
                type="button"
                className="pager-btn"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Sau <ChevronRight size={12} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
