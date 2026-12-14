// Xin quyền ghi vào Google Calendar của khách (popup Google Identity Services, luồng "authorization code").
// Mã nhận được gửi lên backend để đổi lấy quyền lâu dài; từ đó lịch gửi xe tự thêm sau mỗi lần thanh toán.

const GSI_SRC = 'https://accounts.google.com/gsi/client';
export const CALENDAR_SCOPE = 'openid email https://www.googleapis.com/auth/calendar.events';

let loading = null;

function loadGsi() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const done = () => (window.google?.accounts?.oauth2 ? resolve() : reject(new Error('Không tải được Google.')));
    const existing = document.querySelector(`script[src='${GSI_SRC}']`);
    if (existing) {
      existing.addEventListener('load', done, { once: true });
      existing.addEventListener('error', () => reject(new Error('Không tải được Google.')), { once: true });
      setTimeout(done, 4000);
      return;
    }
    const s = document.createElement('script');
    s.src = GSI_SRC;
    s.async = true;
    s.defer = true;
    s.onload = done;
    s.onerror = () => reject(new Error('Không tải được Google, kiểm tra mạng rồi thử lại.'));
    document.head.appendChild(s);
  }).finally(() => { loading = null; });
  return loading;
}

/** Mở popup Google, trả về mã uỷ quyền. loginHint: email để Google chọn sẵn tài khoản. */
export async function requestCalendarCode(loginHint) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error('Trang web chưa cấu hình đăng nhập Google.');
  await loadGsi();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initCodeClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      ux_mode: 'popup',
      login_hint: loginHint || undefined,
      callback: (res) => (res?.code ? resolve(res.code) : reject(new Error('Google chưa cho phép truy cập lịch.'))),
      error_callback: (err) => reject(new Error(err?.type === 'popup_closed'
        ? 'Bạn đã đóng cửa sổ Google.'
        : 'Không mở được cửa sổ Google, hãy cho phép cửa sổ bật lên rồi thử lại.')),
    });
    client.requestCode();
  });
}
