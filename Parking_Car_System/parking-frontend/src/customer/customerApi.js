// API khách hàng cho luồng 3D — chỉ phụ thuộc một client kiểu axios (get/post/put trả { data }),
// để web (axiosClient) và app sau này (Capacitor hay React Native) đều dùng lại được.

/** Gỡ vỏ ApiResponse { success, message, data } của backend. */
export function unwrap(res, fallback = null) {
  const body = res?.data;
  if (body && typeof body === 'object' && ('data' in body || 'success' in body)) return body.data ?? fallback;
  return body ?? fallback;
}

/** Thông điệp lỗi hiển thị được cho khách (ưu tiên message của backend). */
export function errorText(err, fallback = 'Có lỗi xảy ra, thử lại sau.') {
  return err?.response?.data?.message || err?.message || fallback;
}

/** Lấy role / token từ phản hồi đăng nhập (backend trả nhiều dạng khác nhau qua các phiên bản). */
export function readAuth(data) {
  const roles = Array.isArray(data?.roles) ? data.roles : Array.isArray(data?.user?.roles) ? data.user.roles : [];
  const raw = data?.role || data?.roleName || roles[0] || data?.user?.role || 'DRIVER';
  return {
    token: data?.token || data?.accessToken || data?.jwt || null,
    role: String(raw).replace('ROLE_', '').toUpperCase(),
    userId: data?.userId || data?.user?.userId || data?.user?.id || null,
    username: data?.username || data?.user?.username || null,
  };
}

export function createCustomerApi(http) {
  return {
    login: (username, password) => http.post('/auth/login', { username, password }).then((r) => readAuth(unwrap(r, {}))),
    /** Đăng ký khách: trả { username, devOtp? } — tài khoản ở trạng thái chờ xác thực email. */
    register: (body) => http.post('/auth/register', body).then((r) => unwrap(r, {})),
    /** Xác thực OTP email → đăng nhập luôn (trả như login). */
    verifyEmail: (username, otp) => http.post('/auth/verify-email', { username, otp }).then((r) => readAuth(unwrap(r, {}))),
    resendOtp: (username) => http.post('/auth/resend-verification', { username }).then((r) => unwrap(r)),
    vehicleTypes: () => http.get('/vehicle-types').then((r) => (unwrap(r, []) || []).filter((t) => t.isActive !== false)),
    addVehicle: (body) => http.post('/vehicles', body).then((r) => unwrap(r)),
    vehicles: () => http.get('/vehicles/my').then((r) => (unwrap(r, []) || []).filter((v) => v.isActive !== false)),
    quote: (body) => http.post('/bookings/quote', body).then((r) => unwrap(r)),
    book: (body) => http.post('/bookings', body).then((r) => unwrap(r)),
    myBookings: () => http.get('/bookings/my').then((r) => unwrap(r, []) || []),
    cancel: (id) => http.put(`/bookings/${id}/cancel`).then((r) => unwrap(r)),

    // ---------- trang Tài khoản ----------
    mySessions: () => http.get('/sessions/my').then((r) => unwrap(r, []) || []),
    myPayments: () => http.get('/payments/my').then((r) => unwrap(r, []) || []),
    me: () => http.get('/users/me').then((r) => unwrap(r, {})),
    updateMe: (body) => http.put('/users/me', body).then((r) => unwrap(r, {})),
    /** Cài đặt thông báo: { emailBooking, emailReceipt, calendarInvite, reminderMinutes }. */
    notificationSettings: () => http.get('/users/me/notification-settings').then((r) => unwrap(r, {})),
    saveNotificationSettings: (body) => http.put('/users/me/notification-settings', body).then((r) => unwrap(r, {})),
    googleCalendar: () => http.get('/users/me/google-calendar').then((r) => unwrap(r, {})),
    connectGoogleCalendar: (code) => http.post('/users/me/google-calendar', { code }).then((r) => unwrap(r, {})),
    disconnectGoogleCalendar: () => http.delete('/users/me/google-calendar').then((r) => unwrap(r, {})),
    changePassword: (body) => http.put('/users/me/password', body).then((r) => unwrap(r)),
    removeVehicle: (id) => http.delete(`/vehicles/${id}`).then((r) => unwrap(r)),
    myRequests: () => http.get('/requests/my').then((r) => unwrap(r, []) || []),
    createRequest: (body) => http.post('/requests', body).then((r) => unwrap(r)),
    notifications: (userId) => http.get(`/notifications/user/${userId}`).then((r) => unwrap(r, []) || []),
    readNotification: (id) => http.patch(`/notifications/${id}/read`).then((r) => unwrap(r)),
    readAllNotifications: (userId) => http.patch(`/notifications/user/${userId}/read-all`).then((r) => unwrap(r)),
    /**
     * Thanh toán số tiền trả trước: > 0 → URL VNPay; = 0 → xác nhận luôn (không cần cổng thanh toán).
     * @param method 'VNPAYQR' (quét QR) | 'VNBANK' (thẻ ATM) | 'INTCARD' (thẻ quốc tế)
     */
    pay: async (booking, method) => {
      const amount = Number(booking.depositAmount || 0);
      if (amount > 0) {
        const data = unwrap(await http.post(`/payments/vnpay/create-deposit/${booking.bookingId}`, null, { params: { method } }));
        if (!data?.paymentUrl) throw new Error('Không tạo được liên kết thanh toán VNPay.');
        return { redirectUrl: data.paymentUrl };
      }
      const dep = unwrap(await http.post('/payments/deposit', null, {
        params: { bookingId: booking.bookingId, depositAmount: 0, paymentMethod: 'CASH' },
      }));
      if (dep?.paymentId) await http.put(`/payments/deposit/${dep.paymentId}/confirm`);
      return { confirmed: true };
    },
    /** Phí gửi xe khi ra bãi (lượt đang chờ thanh toán của booking này): URL VNPay, hoặc 0 đ → tự xác nhận. */
    payExit: async (booking, method) => {
      const sessions = unwrap(await http.get('/sessions/my'), []) || [];
      const s = sessions.find((x) => Number(x.bookingId) === Number(booking.bookingId) && x.status === 'WAITING_PAYMENT');
      if (!s) throw new Error('Chưa có lượt ra bãi nào chờ thanh toán.');
      const data = unwrap(await http.post(`/payments/vnpay/create-parking-fee/${s.sessionId}`, null, { params: { method } }));
      if (data?.paymentUrl) return { redirectUrl: data.paymentUrl };
      return { confirmed: true };
    },
    /** Cổng thử (máy dev chưa có mã VNPay): trả URL kết quả giống VNPay gửi về. */
    mockComplete: (txnRef, success, method) => http.post('/payments/vnpay/mock/complete', null, { params: { txnRef, success, method } })
      .then((r) => unwrap(r, {}).returnUrl),
  };
}
