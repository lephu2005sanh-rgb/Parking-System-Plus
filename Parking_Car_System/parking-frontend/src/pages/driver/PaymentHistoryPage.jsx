import { useEffect, useMemo, useState } from "react";
import { paymentApi } from "../../api/driver/paymentApi";
import { unwrapApiData } from "../../utils/api";
import { formatCurrency, formatDateTime, getStatusClasses, getStatusLabel } from "./driverPortalUtils";
import CrossfadeVideo from "./CrossfadeVideo";

function describePayment(item) {
  if (item.paymentType === "DEPOSIT") {
    return `Cọc booking #${item.bookingId || "-"}`;
  }
  if (item.paymentType === "PARKING_FEE") {
    return `Phí đỗ xe session #${item.sessionId || "-"}`;
  }
  return item.bookingCode || item.bookingId || "Thanh toán liên kết";
}

export default function PaymentHistoryPage() {
  const [payments, setPayments] = useState([]);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  useEffect(() => {
    async function loadPayments() {
      try {
        const res = await paymentApi.getMyPayments();
        setPayments(unwrapApiData(res.data, []));
      } catch (error) {
        console.error("Failed to load payments", error);
        setPayments([]);
      }
    }

    void loadPayments();
  }, []);

  const paidPayments = payments.filter(
    (item) => String(item.paymentStatus || item.status || "").toUpperCase() === "PAID"
  );
  const totalSpent = paidPayments.reduce(
    (sum, item) => sum + Number(item.amount || item.totalAmount || 0),
    0
  );
  const averagePerVisit = paidPayments.length ? totalSpent / paidPayments.length : 0;
  const paged = useMemo(() => payments.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [payments, page]);
  const totalPages = Math.max(1, Math.ceil(payments.length / PAGE_SIZE));

  return (
    <div className="relative w-full space-y-5">
      <CrossfadeVideo
        className="fixed inset-0 z-0 size-full grayscale contrast-[1.15] brightness-[.6]"
        src="/media/driver/bg-ambient.mp4"
      />
      <div className="relative z-10 space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Tổng chi tiêu", value: formatCurrency(totalSpent), sub: "Chỉ tính giao dịch PAID" },
          { label: "Giao dịch thành công", value: String(paidPayments.length), sub: `${payments.length} bản ghi tổng cộng` },
          { label: "Trung bình / lần", value: formatCurrency(averagePerVisit), sub: "Trên giao dịch PAID" },
        ].map((item) => (
          <div key={item.label} className="border border-border bg-card p-5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{item.label}</p>
            <p className="mt-3 font-mono text-2xl font-bold text-foreground">{item.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{item.sub}</p>
          </div>
        ))}
      </div>

      <div className="border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h3 className="text-sm font-semibold text-foreground">Lịch sử giao dịch</h3>
          <button className="font-mono text-xs uppercase tracking-wide text-primary hover:underline">Tải CSV</button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead>
              <tr className="bg-muted/40">
                <th className="px-5 py-3 text-left font-mono text-[10.5px] uppercase tracking-widest text-muted-foreground">Giao dịch</th>
                <th className="px-5 py-3 text-left font-mono text-[10.5px] uppercase tracking-widest text-muted-foreground">Mô tả</th>
                <th className="px-5 py-3 text-left font-mono text-[10.5px] uppercase tracking-widest text-muted-foreground">Phương thức</th>
                <th className="px-5 py-3 text-right font-mono text-[10.5px] uppercase tracking-widest text-muted-foreground">Số tiền</th>
                <th className="px-5 py-3 text-right font-mono text-[10.5px] uppercase tracking-widest text-muted-foreground">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paged.map((item) => (
                <tr key={item.paymentId || item.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3.5">
                    <p className="text-sm font-mono font-medium text-foreground">
                      {item.paymentId || item.id}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(item.paidAt || item.createdAt)}
                    </p>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-muted-foreground">
                    {describePayment(item)}
                  </td>
                  <td className="px-5 py-3.5 text-sm text-foreground">
                    {item.method || item.paymentMethod || "-"}
                  </td>
                  <td className="px-5 py-3.5 text-right text-sm font-semibold text-foreground">
                    {formatCurrency(item.amount || item.totalAmount || 0)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <span
                      className={`badge ${getStatusClasses(
                        item.status || item.paymentStatus || "paid"
                      )}`}
                    >
                      {getStatusLabel(item.status || item.paymentStatus || "paid")}
                    </span>
                  </td>
                </tr>
              ))}
              {payments.length > 0 && Array.from({ length: Math.max(0, PAGE_SIZE - paged.length) }, (_, index) => (
                <tr key={`filler-${index}`} aria-hidden="true">
                  <td colSpan="5" className="px-5 py-3.5">&nbsp;</td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr>
                  <td colSpan="5" className="px-5 py-10 text-center text-sm text-muted-foreground">
                    Chưa có lịch sử thanh toán nào từ hệ thống.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Trước
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={`size-8 rounded-lg text-xs font-bold transition ${p === page ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"}`}
              >
                {p}
              </button>
            ))}
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Sau
            </button>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
