package com.swp391.parking.pricing;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Danh mục quy tắc giá. Mỗi quy tắc có giá trị mặc định trong code; admin ghi đè chung (building null)
 * hoặc manager ghi đè riêng cho toà nhà qua bảng pricing_rule. Thứ tự tìm: toà nhà → chung → mặc định.
 */
public enum PricingRuleKey {

    PREPAY(true, "Trả trước khi đặt",
            "Khách trả trước % phí của khung giờ đã đặt để nhận QR. Tắt = quay về mức cọc cũ theo thời gian đặt trước.",
            params("percent", 100)),
    OVERSTAY(true, "Phụ thu quá giờ",
            "Ra trễ hơn giờ kết thúc quá số phút miễn phí thì tính theo block, nhân hệ số.",
            params("freeMinutes", 15, "blockMinutes", 30, "multiplier", 1.2)),
    DAILY_CAP(true, "Trần phí theo ngày",
            "Tổng phí không vượt giá gói ngày × số ngày (nếu toà nhà có bảng giá gói ngày).",
            params()),
    EARLY_ARRIVAL(true, "Đến sớm",
            "Vào trước giờ bắt đầu trong số phút này thì miễn phí, sớm hơn tính theo giờ thường.",
            params("freeMinutes", 15)),
    CANCEL_REFUND(true, "Hoàn tiền khi huỷ",
            "Huỷ trong thời gian cân nhắc sau khi trả tiền: hoàn 100%. Ngoài ra hoàn theo số phút còn lại trước giờ bắt đầu.",
            params("coolingOffMinutes", 10, "fullRefundMinutesBefore", 60,
                    "partialRefundMinutesBefore", 15, "partialPercent", 50)),
    NO_SHOW(true, "Không đến",
            "Không đến trong thời hạn giữ chỗ: giữ lại % số tiền đã trả, phần còn lại được hoàn.",
            params("keepPercent", 100)),
    EARLY_EXIT_REFUND(false, "Hoàn tiền ra sớm",
            "Ra sớm hơn giờ kết thúc: hoàn % phần thời gian chưa dùng.",
            params("percent", 50)),
    MIN_CHARGE(false, "Phí tối thiểu",
            "Mỗi lượt gửi có phí (sau miễn phí ban đầu) không thấp hơn mức này.",
            params("amount", 10000)),
    HOLIDAY_SURCHARGE(false, "Phụ thu ngày lễ",
            "Lượt gửi bắt đầu vào ngày lễ (yyyy-MM-dd hoặc MM-dd) cộng thêm %.",
            params("percent", 20, "dates", List.of("01-01", "04-30", "05-01", "09-02"))),
    OFFPEAK_DISCOUNT(false, "Giảm giá giờ thấp điểm",
            "Lượt gửi bắt đầu trong khung giờ này được giảm %.",
            params("percent", 20, "startHour", 22, "endHour", 6)),
    LONGSTAY_DISCOUNT(false, "Giảm giá gửi lâu",
            "Gửi từ số giờ này trở lên được giảm %.",
            params("minHours", 8, "percent", 10)),
    VIOLATION_FINE(false, "Phạt vi phạm",
            "Mức phạt mặc định khi nhân viên ghi nhận vi phạm (đỗ sai chỗ, mất vé...).",
            params("amount", 100000));

    private final boolean defaultEnabled;
    private final String label;
    private final String description;
    private final Map<String, Object> defaultParams;

    PricingRuleKey(boolean defaultEnabled, String label, String description, Map<String, Object> defaultParams) {
        this.defaultEnabled = defaultEnabled;
        this.label = label;
        this.description = description;
        this.defaultParams = defaultParams;
    }

    public boolean defaultEnabled() { return defaultEnabled; }
    public String label() { return label; }
    public String description() { return description; }
    public Map<String, Object> defaultParams() { return defaultParams; }

    public static PricingRuleKey parse(String raw) {
        try {
            return valueOf(raw.trim().toUpperCase());
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private static Map<String, Object> params(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return java.util.Collections.unmodifiableMap(m);
    }
}
