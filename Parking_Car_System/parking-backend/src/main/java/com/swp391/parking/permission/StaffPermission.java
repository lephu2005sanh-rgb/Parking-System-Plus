package com.swp391.parking.permission;

/**
 * Quyền phụ của nhân viên (role STAFF). Role vẫn cố định 4 loại; quản lý bãi / admin chỉ bật tắt
 * từng việc nhạy cảm cho từng nhân viên. Mặc định bật hết để nhân viên cũ không bị đổi hành vi.
 * MANAGER / ADMIN luôn có đủ quyền.
 */
public enum StaffPermission {
    /** Cho xe vào / ra cổng: quét QR, quét / nhập biển số, ghi nhận vào ra. */
    GATE_OPERATE,
    /** Thu tiền: tạo và xác nhận khoản phí gửi xe, tiền cọc. */
    COLLECT_PAYMENT,
    /** Hoàn tiền cho khoản đã thanh toán. */
    REFUND,
    /** Xử lý ngoại lệ: tạo / nhận / giải quyết sự cố, sửa biển số OCR, cho xe ra thủ công. */
    HANDLE_EXCEPTION,
    /** Xử lý yêu cầu hỗ trợ của khách. */
    HANDLE_REQUEST;

    /** Tên authority Spring Security, dùng trong @PreAuthorize: hasAuthority('PERM_REFUND'). */
    public String authority() {
        return "PERM_" + name();
    }

    public boolean defaultGranted() {
        return true;
    }
}
