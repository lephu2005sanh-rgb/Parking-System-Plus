import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowRight, CarFront, CheckCircle2, HeartPulse, RefreshCw, Users, Wallet } from "lucide-react";
import { reportApi } from "../../api/manager/reportApi";
import { userApi } from "../../api/admin/userApi";
import { opsApi } from "../../api/admin/opsApi";
import { Alert, Badge, Bar, Card, Empty, Kpi, PageHead, Segmented } from "../AdminUi";
import { compactVnd, num, roleMeta, normRole, settled, vnd } from "../adminKit";
import { ALERT_META, HEALTH_META, OVERALL_META } from "../opsKit";

const RANGES = [
  { value: 7, label: "7 ngày" },
  { value: 30, label: "30 ngày" },
  { value: 90, label: "90 ngày" },
];

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function fetchOverview(days) {
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 86400000);
  const sources = await Promise.allSettled([
    opsApi.operations(),
    opsApi.health(),
    userApi.getAll(),
    reportApi.getTimeSeries({ from: iso(from), to: iso(to), groupBy: "DAY" }),
  ]);
  const [ops, health, users, series] = sources;
  const failed = sources.filter((r) => r.status === "rejected").length;
  return {
    loading: false,
    error: failed ? `Không tải được ${failed}/4 nguồn dữ liệu, một số số liệu có thể thiếu.` : "",
    ops: settled(ops, null),
    health: settled(health, null),
    users: settled(users, []),
    series: settled(series, {})?.series || [],
  };
}

function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="ad-card" style={{ padding: "8px 12px", fontSize: 12 }}>
      <div className="ad-muted">{label}</div>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{vnd(row.revenue)}</div>
      <div className="ad-muted">{row.sessions} lượt gửi xe</div>
    </div>
  );
}

export default function AdminOverview() {
  const [range, setRange] = useState(30);
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ loading: true, error: "", ops: null, health: null, users: [], series: [] });

  useEffect(() => {
    let alive = true;
    fetchOverview(range).then((next) => alive && setState(next));
    return () => {
      alive = false;
    };
  }, [range, tick]);

  const reload = (days = range) => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    if (days !== range) setRange(days);
    else setTick((t) => t + 1);
  };

  const { ops, health, users, series, loading, error } = state;
  const t = ops?.totals;

  const userStats = useMemo(() => {
    const byRole = {};
    let locked = 0;
    users.forEach((u) => {
      const r = normRole(u.role);
      byRole[r] = (byRole[r] || 0) + 1;
      if (String(u.status).toUpperCase() === "LOCKED") locked += 1;
    });
    return { total: users.length, byRole, locked, staff: (byRole.STAFF || 0) + (byRole.MANAGER || 0) };
  }, [users]);

  const chart = useMemo(
    () =>
      series.map((p) => ({
        label: String(p.period || "").slice(5).split("-").reverse().join("/"),
        revenue: Number(p.revenue) || 0,
        sessions: Number(p.sessions) || 0,
      })),
    [series]
  );
  const revenueTotal = chart.reduce((s, p) => s + p.revenue, 0);
  const sessionTotal = chart.reduce((s, p) => s + p.sessions, 0);

  const overall = OVERALL_META[health?.status] || OVERALL_META.UNKNOWN;
  const badJobs = (health?.jobs || []).filter((j) => j.status !== "UP").length;
  const alerts = ops?.alerts || [];

  return (
    <>
      <PageHead title="Bảng điều khiển" subtitle="Tình hình toàn hệ thống ParkSmart">
        <Segmented options={RANGES} value={range} onChange={reload} label="Khoảng thời gian" />
        <button type="button" className="ad-btn icon" onClick={() => reload()} aria-label="Tải lại" disabled={loading}>
          <RefreshCw size={16} />
        </button>
      </PageHead>

      {error && <div style={{ marginBottom: 16 }}><Alert tone="warn">{error}</Alert></div>}

      <div className="ad-stack">
        <div className="ad-grid kpi">
          <Kpi
            label={`Doanh thu ${range} ngày`}
            value={compactVnd(revenueTotal)}
            sub={<><b>{num(sessionTotal)}</b> lượt gửi · hôm nay <b>{compactVnd(t?.revenueToday)}</b></>}
            icon={Wallet}
            tone="indigo"
            loading={loading}
          />
          <Kpi
            label="Lấp đầy hiện tại"
            value={t ? `${t.occupancyPercent}%` : "—"}
            sub={<><b>{num(t?.occupied)}</b> / {num(t?.totalSlots)} chỗ · {num(t?.activeBuildings)} bãi hoạt động</>}
            icon={CarFront}
            tone="violet"
            loading={loading}
          />
          <Kpi
            label="Cảnh báo vận hành"
            value={num((t?.critical || 0) + (t?.warnings || 0))}
            sub={<><b>{num(t?.critical)}</b> nghiêm trọng · <b>{num(t?.openExceptions)}</b> sự cố mở</>}
            icon={AlertTriangle}
            tone={t?.critical ? "pink" : "amber"}
            loading={loading}
          />
          <Kpi
            label="Người dùng"
            value={num(userStats.total)}
            sub={<><b>{num(userStats.staff)}</b> nội bộ{userStats.locked ? <> · <b>{userStats.locked}</b> bị khoá</> : null}</>}
            icon={Users}
            tone="green"
            loading={loading}
          />
        </div>

        <div className="ad-grid two">
          <Card title="Doanh thu theo ngày" subtitle={`${vnd(revenueTotal)} trong ${range} ngày qua`}>
            <div style={{ height: 260 }}>
              {chart.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chart} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="adRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#eef0f6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#8a8fa6" }} tickLine={false} axisLine={false} minTickGap={18} />
                    <YAxis tickFormatter={compactVnd} tick={{ fontSize: 11, fill: "#8a8fa6" }} tickLine={false} axisLine={false} width={48} />
                    <Tooltip content={<ChartTip />} cursor={{ stroke: "#c7c9f5" }} />
                    <Area type="monotone" dataKey="revenue" stroke="#4f46e5" strokeWidth={2.2} fill="url(#adRev)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <Empty icon={Wallet} title={loading ? "Đang tải…" : "Chưa có doanh thu trong khoảng này"} />
              )}
            </div>
          </Card>

          <Card
            title="Tình trạng hệ thống"
            subtitle={health ? overall.label : "Đang kiểm tra…"}
            action={<Link to="/admin/health" className="ad-btn sm ghost">Chi tiết <ArrowRight size={14} /></Link>}
          >
            {health ? (
              <>
                {health.components.map((c) => {
                  const m = HEALTH_META[c.status] || HEALTH_META.DISABLED;
                  return (
                    <div key={c.key} className="ad-occ-row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                      <b style={{ fontWeight: 500 }}>{c.name}</b>
                      <Badge tone={m.tone} dot>{m.label}</Badge>
                    </div>
                  );
                })}
                <div className="ad-occ-row" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
                  <b style={{ fontWeight: 500 }}>Job chạy nền ({health.jobs.length})</b>
                  <Badge tone={badJobs ? "amber" : "green"} dot>{badJobs ? `${badJobs} bất thường` : "Ổn định"}</Badge>
                </div>
              </>
            ) : (
              <Empty icon={HeartPulse} title={loading ? "Đang kiểm tra…" : "Không lấy được tình trạng"} />
            )}
          </Card>
        </div>

        <div className="ad-grid halves">
          <Card
            title="Cảnh báo vận hành"
            action={<Link to="/admin/operations" className="ad-btn sm ghost">Vận hành <ArrowRight size={14} /></Link>}
            bodyClass={false}
          >
            {alerts.length ? (
              <div style={{ marginTop: 8 }}>
                {alerts.slice(0, 6).map((a, i) => {
                  const m = ALERT_META[a.level] || ALERT_META.INFO;
                  return (
                    <div key={`${a.code}-${a.buildingId}-${i}`} className="ad-alert-row" style={{ gridTemplateColumns: "110px 1fr" }}>
                      <Badge tone={m.tone} dot>{m.label}</Badge>
                      <span><b>{a.buildingName || "Không rõ bãi"}</b> · {a.message}</span>
                    </div>
                  );
                })}
                {alerts.length > 6 && <div className="ad-table-foot">Còn {alerts.length - 6} cảnh báo khác</div>}
              </div>
            ) : (
              <Empty icon={CheckCircle2} title={loading ? "Đang tải…" : "Không có cảnh báo"}>
                {!loading && "Mọi bãi đang vận hành bình thường."}
              </Empty>
            )}
          </Card>

          <Card
            title="Cơ cấu tài khoản"
            action={<Link to="/admin/users" className="ad-btn sm ghost">Quản lý <ArrowRight size={14} /></Link>}
          >
            {["ADMIN", "MANAGER", "STAFF", "DRIVER"].map((r) => {
              const count = userStats.byRole[r] || 0;
              const meta = roleMeta(r);
              return (
                <div key={r} className="ad-occ-row">
                  <b><Badge tone={meta.tone}>{meta.label}</Badge></b>
                  <small className="num">{count} tài khoản</small>
                  <Bar plain value={userStats.total ? (count / userStats.total) * 100 : 0} />
                </div>
              );
            })}
          </Card>
        </div>
      </div>
    </>
  );
}
