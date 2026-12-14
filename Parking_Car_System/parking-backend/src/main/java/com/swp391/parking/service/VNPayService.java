package com.swp391.parking.service;

import com.swp391.parking.config.VNPayConfig;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Cổng VNPay (API 2.1.0).
 * <ul>
 *   <li>Khách chọn cách trả qua {@code vnp_BankCode}: VNPAYQR (quét QR bằng app ngân hàng / ví), VNBANK (thẻ ATM –
 *       tài khoản nội địa), INTCARD (thẻ quốc tế). Bỏ trống → VNPay cho khách tự chọn trên trang của họ.</li>
 *   <li>Chế độ thử (app.dev.mock-payment=true và CHƯA có mã merchant): URL thanh toán trỏ về trang giả lập của frontend
 *       (/payment/mock), kết quả trả về được ký bằng khoá dev nên đi đúng luồng return/IPN thật. Có mã merchant thì
 *       chế độ thử tự tắt.</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class VNPayService {

    private static final DateTimeFormatter VNP_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    /** VNPay tính giờ theo GMT+7, không theo múi giờ của máy chủ (container thường là UTC). */
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    /** Thời hạn hoàn tất trên trang VNPay. */
    private static final int EXPIRE_MINUTES = 15;
    public static final Set<String> BANK_CODES = Set.of("VNPAYQR", "VNBANK", "INTCARD");

    private static final String MOCK_TMN = "DEVMOCK";
    private static final String MOCK_SECRET = "parksmart-dev-mock-payment-secret";

    private final VNPayConfig config;

    @Value("${app.dev.mock-payment:false}")
    private boolean mockEnabled;

    @Value("${app.frontend-base-url:http://localhost:5173}")
    private String frontendBaseUrl;

    /** Đã có đủ mã merchant + khoá ký chưa (máy dev thường để trống trong .env). */
    public boolean isConfigured() {
        return config.getTmnCode() != null && !config.getTmnCode().isBlank()
                && config.getHashSecret() != null && !config.getHashSecret().isBlank();
    }

    /** Chế độ thử: chỉ khi bật cờ dev và chưa có mã merchant thật. */
    public boolean isMock() {
        return mockEnabled && !isConfigured();
    }

    /** Có tạo được thanh toán không (VNPay thật hoặc cổng thử). */
    public boolean isAvailable() {
        return isConfigured() || isMock();
    }

    /** Chuẩn hoá lựa chọn cách trả của khách; giá trị lạ → null (để VNPay tự hỏi). */
    public static String normalizeBankCode(String method) {
        if (method == null) return null;
        String m = method.trim().toUpperCase(Locale.ROOT);
        return BANK_CODES.contains(m) ? m : null;
    }

    public String createPaymentUrl(Integer paymentId, BigDecimal amount, String orderInfo, String ipAddr) {
        return createPaymentUrl(paymentId, amount, orderInfo, ipAddr, null);
    }

    /**
     * Tạo URL thanh toán VNPay.
     * @param paymentId  ID của Payment record trong DB — dùng làm vnp_TxnRef
     * @param amount     Số tiền VND (không nhân 100 ở đây, sẽ nhân bên trong)
     * @param orderInfo  Mô tả đơn hàng (hiển thị trên trang VNPay)
     * @param ipAddr     IP của client
     * @param bankCode   VNPAYQR | VNBANK | INTCARD | null
     */
    public String createPaymentUrl(Integer paymentId, BigDecimal amount, String orderInfo, String ipAddr, String bankCode) {
        String txnRef = paymentId + "-" + System.currentTimeMillis();
        ZonedDateTime now = ZonedDateTime.now(VN_ZONE);

        // VNPay nhận số tiền * 100 (đơn vị: đồng x100)
        long vnpAmount = amount.multiply(BigDecimal.valueOf(100)).longValue();

        TreeMap<String, String> params = new TreeMap<>();
        params.put("vnp_Version",   "2.1.0");
        params.put("vnp_Command",   "pay");
        params.put("vnp_TmnCode",   isConfigured() ? config.getTmnCode() : MOCK_TMN);
        params.put("vnp_Amount",    String.valueOf(vnpAmount));
        params.put("vnp_CurrCode",  "VND");
        params.put("vnp_TxnRef",    txnRef);
        params.put("vnp_OrderInfo", orderInfo);
        params.put("vnp_OrderType", "other");
        params.put("vnp_Locale",    "vn");
        params.put("vnp_ReturnUrl", config.getReturnUrl());
        params.put("vnp_CreateDate", now.format(VNP_DATE_FMT));
        params.put("vnp_ExpireDate", now.plusMinutes(EXPIRE_MINUTES).format(VNP_DATE_FMT));
        params.put("vnp_IpAddr",    ipAddr != null ? ipAddr : "127.0.0.1");
        String code = normalizeBankCode(bankCode);
        if (code != null) params.put("vnp_BankCode", code);

        params.put("vnp_SecureHash", hmacSHA512(secret(), buildQuery(params)));

        String base = isConfigured() ? config.getPayUrl() : trimSlash(frontendBaseUrl) + "/payment/mock";
        log.info("VNPay{} URL created for payment #{}: txnRef={}, bankCode={}",
                isConfigured() ? "" : " (mock)", paymentId, txnRef, code);
        return base + "?" + buildQuery(params);
    }

    /**
     * Cổng thử: dựng URL quay về (ReturnUrl) giống hệt VNPay sau khi khách bấm "Đã thanh toán" / "Huỷ" trên trang giả lập.
     * Số tiền lấy từ DB (không tin số tiền phía trình duyệt gửi lên).
     */
    public String buildMockReturnUrl(String txnRef, BigDecimal amount, String orderInfo, String bankCode, boolean success) {
        if (!isMock()) throw new IllegalStateException("Cổng thử không bật");
        String code = normalizeBankCode(bankCode);
        TreeMap<String, String> params = new TreeMap<>();
        params.put("vnp_TmnCode", MOCK_TMN);
        params.put("vnp_Amount", String.valueOf(amount.multiply(BigDecimal.valueOf(100)).longValue()));
        params.put("vnp_BankCode", code != null ? code : "NCB");
        params.put("vnp_CardType", "VNPAYQR".equals(code) ? "QRCODE" : "ATM");
        params.put("vnp_OrderInfo", orderInfo);
        params.put("vnp_PayDate", ZonedDateTime.now(VN_ZONE).format(VNP_DATE_FMT));
        params.put("vnp_ResponseCode", success ? "00" : "24");
        params.put("vnp_TransactionStatus", success ? "00" : "02");
        params.put("vnp_TransactionNo", success ? "MOCK" + ThreadLocalRandom.current().nextInt(10_000_000, 99_999_999) : "0");
        params.put("vnp_TxnRef", txnRef);
        params.put("vnp_SecureHash", hmacSHA512(secret(), buildQuery(params)));
        return config.getReturnUrl() + "?" + buildQuery(params);
    }

    /**
     * Xác minh chữ ký từ IPN / ReturnUrl của VNPay.
     * @param params  Tất cả query params VNPay gửi về (Map có thể mutate)
     * @return true nếu hash hợp lệ
     */
    public boolean verifyIpn(Map<String, String> params) {
        if (!isAvailable()) return false;
        String receivedHash = params.remove("vnp_SecureHash");
        params.remove("vnp_SecureHashType");
        if (receivedHash == null) return false;

        TreeMap<String, String> sorted = new TreeMap<>(params);
        String expectedHash = hmacSHA512(secret(), buildQuery(sorted));
        return expectedHash.equalsIgnoreCase(receivedHash);
    }

    /**
     * Parse paymentId từ vnp_TxnRef (format: "paymentId-timestamp")
     */
    public Integer parsePaymentId(String txnRef) {
        if (txnRef == null || !txnRef.contains("-")) {
            throw new IllegalArgumentException("vnp_TxnRef không hợp lệ: " + txnRef);
        }
        try {
            return Integer.parseInt(txnRef.split("-")[0]);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Không parse được paymentId từ txnRef: " + txnRef);
        }
    }

    // ─── Private helpers ───────────────────────────────────────────────────────

    private String secret() {
        return isConfigured() ? config.getHashSecret() : MOCK_SECRET;
    }

    private static String trimSlash(String s) {
        return s.endsWith("/") ? s.substring(0, s.length() - 1) : s;
    }

    /** Chuỗi ký và query string của VNPay giống nhau: key sắp xếp, giá trị URL-encode (US-ASCII), bỏ giá trị rỗng. */
    private String buildQuery(TreeMap<String, String> params) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (entry.getValue() != null && !entry.getValue().isEmpty()) {
                if (sb.length() > 0) sb.append('&');
                sb.append(URLEncoder.encode(entry.getKey(), StandardCharsets.US_ASCII))
                  .append('=')
                  .append(URLEncoder.encode(entry.getValue(), StandardCharsets.US_ASCII));
            }
        }
        return sb.toString();
    }

    private String hmacSHA512(String key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            byte[] hash = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (Exception e) {
            throw new RuntimeException("Lỗi tạo HMAC-SHA512", e);
        }
    }
}
