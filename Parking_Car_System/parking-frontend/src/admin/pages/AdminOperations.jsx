import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeftRight, Building2, CarFront, CheckCircle2, RefreshCw, Wallet, Wrench } from "lucide-react";
import { opsApi } from "../../api/admin/opsApi";
import { Alert, Badge, Bar, Card, Empty, Kpi, PageHead, Switch } from "../AdminUi";
import { apiError, compactVnd, fmtTime, num, unwrap, vnd } from "../adminKit";
import { ALERT_META, BUILDING_STATUS, ISSUE_TYPES, duration, hm } from "../opsKit";

const REFRESH_MS = 30_000;

export default function AdminOperations() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    opsApi
      .operations()
      .then((r) => {
        if (!alive) return;
        setData(unwrap(r.data, null));
        setError("");
      })
      .catch((err) => alive && setError(apiError(err, "Không lấy được dữ liệu vận hành")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);

  useEffect(() => {
    if (!auto) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, [auto]);

  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };

  const t = data?.totals;
  const alerts = data?.alerts || [];
  const issues = data?.openIssues || [];

  return (
    <>
      <PageHead title="Vận hành" subtitle="Toàn cảnh các bãi theo thời gian thực — chi tiết từng bãi do quản lý bãi xử lý">
        <label className="ad-inline">
          <Switch checked={auto} onChange={setAuto} label="Tự làm mới" />
          Tự làm mới 30s
        </label>
        <button type="button" className="ad-btn icon" onClick={reload} aria-label="Tải lại" disabled={loading}>
          <RefreshCw size={16} className={loading ? "ad-spin" : ""} />
        </button>
      </PageHead>

      {error && <div style={{ marginBottom: 16 }}><Alert>{error}</Alert></div>}

      <div className="ad-stack">
        <div className="ad-grid kpi">
          <Kpi
            label="Xe đang trong bãi"
            value={num(t?.activeSessions)}
            sub={<><b>{t ? `${t.occupancyPercent}%` : "—"}</b> chỗ đã dùng trên {num(t?.totalSlots)}</>}
            icon={CarFront}
            tone="violet"
            loading={!data}
          />
          <Kpi
            label="Lượt vào / ra hôm nay"
            value={t ? `${num(t.entriesToday)} / ${num(t.exitsToday)}` : "—"}
            sub={<><b>{num(t?.staffCheckedIn)}</b> nhân viên đang trong ca</>}
            icon={ArrowLeftRight}
            tone="indigo"
            loading={!data}
          />
          <Kpi
            label="Doanh thu hôm nay"
            value={compactVnd(t?.revenueToday)}
            sub={<>{vnd(t?.revenueToday)}</>}
            icon={Wallet}
            tone="green"
            loading={!data}
          />
          <Kpi
            label="Cần xử lý"
            value={num((t?.critical || 0) + (t?.warnings || 0))}
            sub={<><b>{num(t?.critical)}</b> nghiêm trọng · <b>{num(t?.openExceptions)}</b> sự cố mở</>}
            icon={AlertTriangle}
            tone={t?.critical ? "pink" : "amber"}
            loading={!data}
          />
        </div>

        <Card
          title="Cảnh báo"
          subtitle={data ? `Cập nhật lúc ${fmtTime(data.generatedAt)}` : ""}
          bodyClass={false}
        >
          {alerts.length ? (
            <div style={{ marginTop: 10 }}>
              {alerts.map((a, i) => {
                const m = ALERT_META[a.level] || ALERT_META.INFO;
                return (
                  <div key={`${a.code}-${a.buildingId}-${i}`} className="ad-alert-row">
                    <Badge tone={m.tone} dot>{m.label}</Badge>
                    <b>{a.buildingName || "Không rõ bãi"}</b>
                    <span>{a.message}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty icon={CheckCircle2} title={data ? "Không có cảnh báo nào" : "Đang tải…"}>
              {data && "Mọi bãi đang vận hành bình thường."}
            </Empty>
          )}
        </Card>

        <Card title="Các bãi xe" subtitle="Số liệu hôm nay, tính từ 00:00 — xử lý chi tiết do quản lý từng bãi đảm nhận" bodyClass={false}>
          <div className="ad-table-wrap" style={{ marginTop: 12 }}>
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Bãi xe</th>
                  <th style={{ minWidth: 150 }}>Lấp đầy</th>
                  <th className="right">Đang gửi</th>
                  <th className="right">Vào / Ra</th>
                  <th className="right">Doanh thu</th>
                  <th className="right">Cổng</th>
                  <th className="right">Nhân viên</th>
                  <th className="right">Sự cố</th>
                </tr>
              </thead>
              <tbody>
                {(data?.buildings || []).map((b) => {
                  const st = BUILDING_STATUS[b.status] || BUILDING_STATUS.OK;
                  return (
                    <tr key={b.buildingId}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <b style={{ fontWeight: 600 }}>{b.name}</b>
                          <Badge tone={st.tone} dot>{st.label}</Badge>
                        </div>
                        <small className="ad-muted">
                          {b.openTime && b.closeTime ? `${hm(b.openTime)}–${hm(b.closeTime)}` : "Mở 24/7"}
                          {b.upcomingBookings ? ` · ${b.upcomingBookings} booking trong 2 giờ tới` : ""}
                        </small>
                      </td>
                      <td>
                        <div className="num" style={{ fontSize: 12, marginBottom: 4 }}>
                          {b.occupied + b.reserved}/{b.totalSlots - b.maintenance} · {b.occupancyPercent}%
                          {b.maintenance ? <span className="ad-muted"> · {b.maintenance} bảo trì</span> : null}
                        </div>
                        <Bar value={b.occupancyPercent} />
                      </td>
                      <td className="right num">
                        {b.activeSessions + b.waitingPayment}
                        {b.waitingPayment > 0 && (
                          <div className="ad-muted" style={{ fontSize: 11.5, color: b.waitingPaymentLong ? "var(--ad-warn)" : undefined }}>
                            {b.waitingPayment} chờ trả tiền
                          </div>
                        )}
                      </td>
                      <td className="right num">{b.entriesToday} / {b.exitsToday}</td>
                      <td className="right num">{vnd(b.revenueToday)}</td>
                      <td className="right num" style={b.entryGatesActive === 0 && b.active ? { color: "var(--ad-bad)", fontWeight: 600 } : undefined}>
                        {b.gatesActive}/{b.gatesTotal}
                      </td>
                      <td className="right num">
                        {b.staffCheckedIn}/{b.staffScheduled}
                        <div className="ad-muted" style={{ fontSize: 11.5 }}>đã vào ca</div>
                      </td>
                      <td className="right num" style={b.openExceptions ? { color: "var(--ad-warn)", fontWeight: 600 } : undefined}>
                        {b.openExceptions}
                      </td>
                    </tr>
                  );
                })}
                {data && !data.buildings.length && (
                  <tr><td colSpan={8}><Empty icon={Building2} title="Chưa có bãi xe nào" /></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Sự cố chưa xử lý" subtitle="Cũ nhất lên đầu — quản lý/nhân viên bãi xử lý trong cổng của họ" bodyClass={false}>
          {issues.length ? (
            <div className="ad-table-wrap" style={{ marginTop: 12 }}>
              <table className="ad-table">
                <thead>
                  <tr><th>#</th><th>Loại</th><th>Bãi xe</th><th>Mô tả</th><th className="right">Đã chờ</th></tr>
                </thead>
                <tbody>
                  {issues.map((i) => (
                    <tr key={i.id}>
                      <td className="ad-mono">#{i.id}</td>
                      <td><Badge tone={i.ageMinutes >= 120 ? "red" : "amber"}>{ISSUE_TYPES[i.type] || i.type}</Badge></td>
                      <td>{i.buildingName || <span className="ad-muted">—</span>}</td>
                      <td className="ad-muted" style={{ maxWidth: 360 }}>{i.description || "—"}</td>
                      <td className="right num">{duration(i.ageMinutes * 60)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={Wrench} title={data ? "Không có sự cố nào đang mở" : "Đang tải…"} />
          )}
        </Card>
      </div>
    </>
  );
}
