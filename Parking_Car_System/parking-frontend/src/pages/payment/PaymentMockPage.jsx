import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { customerApi } from "../../customer/webFlow";
import { errorText } from "../../customer/customerApi";
import { money } from "../../customer/format";

// Cổng thanh toán THỬ — chỉ xuất hiện khi máy chủ chưa có mã merchant VNPay (APP_DEV_MOCKPAYMENT=true).
// Nhận đúng tham số như trang VNPay, khách bấm "Đã thanh toán" / "Huỷ" → máy chủ ký kết quả như VNPay
// rồi chuyển về /payment/result, nên phần xác nhận booking / phiên đỗ chạy y hệt khi dùng VNPay thật.

const METHOD = {
  VNPAYQR: "Quét QR",
  VNBANK: "Thẻ ATM nội địa",
  INTCARD: "Thẻ quốc tế",
};

const page = {
  minHeight: "100vh", display: "grid", placeItems: "center", padding: 20,
  background: "radial-gradient(1200px 600px at 20% 0%, #E0E7FF 0%, #F5F3FF 45%, #EEF2FF 100%)",
  fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", color: "#1E2A5A",
};
const card = {
  width: "min(420px, 100%)", background: "rgba(255,255,255,.88)", borderRadius: 24, padding: 24,
  boxShadow: "0 24px 60px rgba(79,70,229,.18)", border: "1px solid rgba(199,210,254,.8)",
  display: "flex", flexDirection: "column", gap: 14,
};
const btn = (primary) => ({
  width: "100%", padding: "13px 16px", borderRadius: 14, fontSize: 15, fontWeight: 800, cursor: "pointer",
  border: primary ? 0 : "1.5px solid #CBD3F7", color: primary ? "#fff" : "#4F46E5",
  background: primary ? "linear-gradient(90deg,#6366F1,#A855F7)" : "rgba(255,255,255,.8)",
});
const row = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13.5 };

export default function PaymentMockPage() {
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const txnRef = params.get("vnp_TxnRef");
  const amount = Number(params.get("vnp_Amount") || 0) / 100;
  const orderInfo = params.get("vnp_OrderInfo") || "";
  const method = params.get("vnp_BankCode") || "VNPAYQR";
  const isExit = /session/i.test(orderInfo);

  const finish = async (success) => {
    setBusy(true);
    setError("");
    try {
      const url = await customerApi.mockComplete(txnRef, success, method);
      if (!url) throw new Error("Máy chủ không trả kết quả thanh toán.");
      window.location.href = url;
    } catch (err) {
      setError(errorText(err, "Không hoàn tất được giao dịch thử."));
      setBusy(false);
    }
  };

  if (!txnRef) {
    return <div style={page}><div style={card}>Thiếu mã giao dịch.</div></div>;
  }

  return (
    <div style={page}>
      <div style={card}>
        <div style={{ padding: "8px 12px", borderRadius: 12, background: "#FEF3C7", color: "#92400E", fontSize: 12.5, fontWeight: 700, lineHeight: 1.45 }}>
          Cổng thanh toán thử nghiệm — không trừ tiền thật. Máy chủ chưa có mã VNPay nên dùng trang này thay cho VNPay.
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".08em", color: "#6366F1" }}>PARKSMART · {isExit ? "PHÍ GỬI XE" : "TIỀN GIỮ CHỖ"}</div>
          <div style={{ fontSize: 34, fontWeight: 800, marginTop: 4 }}>{money(amount)}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "12px 14px", borderRadius: 16, background: "#EEF2FF" }}>
          <div style={row}><span style={{ color: "#5A6690" }}>Nội dung</span><b>{orderInfo}</b></div>
          <div style={row}><span style={{ color: "#5A6690" }}>Cách trả</span><b>{METHOD[method] || method}</b></div>
          <div style={row}><span style={{ color: "#5A6690" }}>Mã giao dịch</span><span style={{ fontFamily: "monospace" }}>{txnRef}</span></div>
        </div>

        {method === "VNPAYQR" ? (
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <div style={{ background: "#fff", padding: 8, borderRadius: 14, boxShadow: "0 6px 18px rgba(31,42,85,.1)" }}>
              <QRCodeSVG value={`PARKSMART-TEST|${txnRef}|${amount}`} size={132} level="M" />
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.55, color: "#3B4675" }}>
              Với VNPay thật, khách mở app ngân hàng / ví → <b>Quét QR</b> → xác nhận.<br />
              Ở bản thử, bấm <b>Đã thanh toán</b> bên dưới.
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 13, lineHeight: 1.55, color: "#3B4675" }}>
            Với VNPay thật, khách nhập số thẻ và mã OTP ngân hàng gửi về. Ở bản thử, bấm <b>Đã thanh toán</b>.
          </div>
        )}

        {error && <div style={{ padding: "9px 12px", borderRadius: 12, background: "#FDE2E2", color: "#9B1C1C", fontSize: 13, fontWeight: 600 }}>{error}</div>}
        <button type="button" style={{ ...btn(true), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={() => finish(true)}>
          {busy ? "Đang xử lý…" : "Đã thanh toán"}
        </button>
        <button type="button" style={btn(false)} disabled={busy} onClick={() => finish(false)}>Huỷ giao dịch</button>
      </div>
    </div>
  );
}
