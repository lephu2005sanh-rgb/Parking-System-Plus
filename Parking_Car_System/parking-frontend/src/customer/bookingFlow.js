// Luồng đặt chỗ của khách trên mô hình 3D — state machine thuần (zustand/vanilla), không React/DOM,
// để web và app dùng chung. Mọi thứ phụ thuộc môi trường (API, lưu phiên, chuyển hướng thanh toán)
// được truyền vào qua `deps`.
//
//   idle ──pick──▶ (chưa đăng nhập) login ──login──▶ loading ──▶ ready ──hold──▶ saving ──▶ paying ──▶ (VNPay)
//                                                       ▲   └─ error           │
//                        setVehicle/setType/... ────────┘                       └─▶ active (QR / chờ thanh toán)
import { createStore } from 'zustand/vanilla';
import { errorText } from './customerApi';
import { toLocal } from './format';

/** Cách trả qua VNPay: quét QR bằng app ngân hàng / ví, thẻ ATM nội địa, thẻ quốc tế. */
export const PAY_METHODS = [
  { key: 'VNPAYQR', label: 'Quét QR', hint: 'Quét bằng app ngân hàng hoặc ví điện tử' },
  { key: 'VNBANK', label: 'Thẻ ATM', hint: 'Thẻ ATM / tài khoản ngân hàng nội địa' },
  { key: 'INTCARD', label: 'Visa/Master', hint: 'Thẻ quốc tế Visa, Mastercard, JCB' },
];

/** Booking còn hiệu lực với khách: chờ thanh toán, đã giữ (có QR), đang đỗ. */
export const OPEN_STATUSES = ['PENDING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'WAITING_PAYMENT'];

/**
 * @param {object} deps
 * @param {ReturnType<import('./customerApi').createCustomerApi>} deps.api
 * @param {{ isDriver: () => boolean, save: (auth: object) => void, clear?: () => void }} deps.auth
 * @param {(url: string) => void} deps.redirect  mở cổng thanh toán
 * @param {{ get: (k: string) => string|null, set: (k: string, v: string) => void }} [deps.memory]
 */
export function createBookingFlow({ api, auth, redirect, memory }) {
  let seq = 0; // bỏ qua phản hồi báo giá cũ khi khách đổi lựa chọn liên tục

  return createStore((set, get) => {
    /** Phiên đăng nhập hết hạn/không hợp lệ (401) → coi như chưa đăng nhập, hỏi lại ngay trên thẻ. */
    const expired = (err) => {
      if (err?.response?.status !== 401) return false;
      auth.clear?.();
      seq++;
      set({
        authed: false, vehicles: null, vehicleId: null, quote: null, active: null, busy: false,
        phase: get().slot ? 'login' : 'idle', error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
      });
      return true;
    };
    const fail = (err, fallback) => {
      if (expired(err)) return;
      set({ phase: 'error', error: errorText(err, fallback) });
    };

    /** Báo giá với xe chỉ định, hoặc thử lần lượt các xe để tự chọn xe hợp với ô. */
    const requote = async () => {
      const s = get();
      if (!s.slot || !s.authed) return;
      const my = ++seq;
      set({ phase: 'loading', error: null });
      try {
        let vehicles = s.vehicles;
        if (!vehicles) {
          vehicles = await api.vehicles();
          if (my !== seq) return;
          set({ vehicles });
        }
        if (!vehicles.length) {
          // Khách mới: thêm xe ngay trên thẻ rồi báo giá tiếp.
          set({ phase: 'vehicle', error: null, quote: null });
          loadTypes();
          return;
        }
        const base = { slotId: s.slot.id, bookingType: s.type, durationUnits: s.units, bookingStartTime: s.start, bookingEndTime: s.end };
        const remembered = memory?.get('pk.vehicleId');
        const order = s.vehicleId
          ? [s.vehicleId]
          : [...vehicles].sort((a, b) => (String(b.id) === remembered) - (String(a.id) === remembered)).map((v) => v.id);
        let lastErr = null;
        for (const vehicleId of order) {
          try {
            const quote = await api.quote({ ...base, vehicleId });
            if (my !== seq) return;
            set({ phase: 'ready', quote, vehicleId, type: quote.bookingType, error: null });
            return;
          } catch (err) {
            lastErr = err;
            // Lỗi không phụ thuộc xe (ô vừa bị giữ, bãi chưa có giá…) → dừng thử.
            if (!/kích cỡ|không phù hợp|loại xe/i.test(errorText(err))) break;
          }
        }
        if (my !== seq) return;
        set({ quote: null });
        fail(lastErr, 'Không báo giá được cho ô này.');
      } catch (err) {
        if (my === seq) fail(err, 'Không tải được danh sách xe.');
      }
    };

    const loadTypes = async () => {
      if (get().vehicleTypes) return;
      try { set({ vehicleTypes: await api.vehicleTypes() }); } catch { set({ vehicleTypes: [] }); }
    };

    /** Có phiên khách hàng (đăng nhập hoặc vừa xác thực email) → tải chỗ đang giữ + báo giá ô đang chọn. */
    const signedIn = async (a) => {
      if (!a.token) throw new Error('Không nhận được phiên đăng nhập.');
      if (a.role !== 'DRIVER') throw new Error('Tài khoản này không phải tài khoản khách hàng.');
      auth.save(a);
      set({ authed: true, busy: false, pending: null, error: null });
      await loadActive();
      if (get().slot) requote(); else set({ phase: 'idle' });
    };

    const loadActive = async () => {
      if (!get().authed) return;
      try {
        const list = await api.myBookings();
        const open = list
          .filter((b) => OPEN_STATUSES.includes(b.status))
          .sort((a, b) => String(b.createdAt || b.reservedAt).localeCompare(String(a.createdAt || a.reservedAt)));
        set({ active: open[0] || null });
      } catch (err) { expired(err); /* lỗi khác: giữ nguyên, lần sau thử lại */ }
    };

    return {
      authed: auth.isDriver(),
      phase: 'idle',
      error: null,
      slot: null,          // { id, code } ô đang chọn trên mô hình
      vehicles: null,
      vehicleId: null,
      type: null,          // null = để server chọn (HOURLY nếu bãi có)
      units: 1,
      start: null,         // null = sớm nhất có thể
      end: null,           // chỉ HOURLY; null = bắt đầu + 2 giờ
      quote: null,
      active: null,        // booking còn hiệu lực của khách (hiện thay cho form)
      pending: null,       // { username, email, devOtp } đang chờ nhập OTP đăng ký
      vehicleTypes: null,
      payMethod: PAY_METHODS.some((m) => m.key === memory?.get('pk.payMethod')) ? memory.get('pk.payMethod') : 'VNPAYQR',

      init: () => loadActive(),
      refresh: () => loadActive(),

      pick: (slot) => {
        if (get().slot?.id === slot?.id) return;
        set({ slot, quote: null, error: null, start: null, end: null });
        if (!slot) { seq++; set({ phase: 'idle' }); return; }
        if (!get().authed) {
          const ph = get().phase;
          set({ phase: get().pending ? 'verify' : ph === 'register' ? 'register' : 'login' });
          return;
        }
        requote();
      },

      login: async (username, password) => {
        set({ phase: 'login', error: null, busy: true });
        try {
          await signedIn(await api.login(username, password));
        } catch (err) {
          const msg = errorText(err, 'Sai tên đăng nhập hoặc mật khẩu.');
          // Đăng ký rồi nhưng chưa nhập OTP → chuyển thẳng sang bước nhập mã.
          if (/chưa xác thực email/i.test(msg)) {
            set({ phase: 'verify', busy: false, pending: { username, email: null, devOtp: null }, error: null });
            return;
          }
          set({ phase: 'login', busy: false, error: msg });
        }
      },

      /** Đăng xuất ngay trên bản đồ: xoá phiên, quên xe/chỗ đang giữ; ô đang chọn quay về bước đăng nhập. */
      logout: () => {
        auth.clear?.();
        seq++;
        set({
          authed: false, vehicles: null, vehicleId: null, quote: null, active: null, pending: null,
          error: null, busy: false, phase: get().slot ? 'login' : 'idle',
        });
      },

      showLogin: () => set({ phase: 'login', error: null }),
      showRegister: () => set({ phase: 'register', error: null }),

      /** Đăng ký gọn: họ tên + email + SĐT + mật khẩu; tên đăng nhập = email. */
      register: async ({ fullName, email, phone, password }) => {
        set({ phase: 'register', error: null, busy: true });
        try {
          const mail = String(email || '').trim().toLowerCase();
          const r = await api.register({ username: mail, fullName: String(fullName || '').trim(), email: mail, phone: phone || null, password });
          set({ phase: 'verify', busy: false, pending: { username: r?.username || mail, email: mail, devOtp: r?.devOtp || null } });
        } catch (err) {
          set({ phase: 'register', busy: false, error: errorText(err, 'Chưa đăng ký được, thử lại.') });
        }
      },

      verify: async (otp) => {
        const p = get().pending;
        if (!p) return;
        set({ error: null, busy: true });
        try {
          await signedIn(await api.verifyEmail(p.username, String(otp).trim()));
        } catch (err) {
          set({ phase: 'verify', busy: false, error: errorText(err, 'Mã không đúng.') });
        }
      },

      resendOtp: async () => {
        const p = get().pending;
        if (!p) return;
        set({ error: null, busy: true });
        try {
          await api.resendOtp(p.username);
          set({ busy: false, error: null, notice: 'Đã gửi lại mã.' });
        } catch (err) {
          set({ busy: false, error: errorText(err, 'Chưa gửi lại được mã.') });
        }
      },

      showAddVehicle: () => { set({ phase: 'vehicle', error: null }); loadTypes(); },

      /** Thêm xe ngay trên thẻ → dùng luôn xe đó để báo giá ô đang chọn. */
      addVehicle: async ({ vehicleTypeId, licensePlate }) => {
        set({ error: null, busy: true });
        try {
          const v = await api.addVehicle({ vehicleTypeId, licensePlate: String(licensePlate || '').trim().toUpperCase() });
          if (v?.id) memory?.set('pk.vehicleId', String(v.id));
          set({ busy: false, vehicles: null, vehicleId: v?.id ?? null });
          requote();
        } catch (err) {
          set({ phase: 'vehicle', busy: false, error: errorText(err, 'Chưa thêm được xe.') });
        }
      },

      setVehicle: (vehicleId) => { memory?.set('pk.vehicleId', String(vehicleId)); set({ vehicleId }); requote(); },
      setType: (type) => { set({ type, units: 1, end: null }); requote(); },
      setUnits: (units) => { set({ units: Math.max(1, units) }); requote(); },
      /** Đổi giờ đến (Date) — HOURLY giữ nguyên thời lượng đang chọn. */
      setStart: (date) => {
        const q = get().quote;
        const dur = q && q.bookingType === 'HOURLY'
          ? new Date(q.bookingEndTime) - new Date(q.bookingStartTime) : null;
        set({ start: toLocal(date), end: dur ? toLocal(new Date(date.getTime() + dur)) : null });
        requote();
      },
      /** Thời lượng gửi (giờ) cho HOURLY. */
      setHours: (hours) => {
        const q = get().quote;
        if (!q) return;
        const start = new Date(q.bookingStartTime);
        set({ start: q.bookingStartTime, end: toLocal(new Date(start.getTime() + hours * 3600_000)) });
        requote();
      },

      /** Giữ chỗ theo đúng báo giá đang hiện, rồi chuyển sang thanh toán. */
      hold: async () => {
        const { quote, phase } = get();
        if (!quote || phase !== 'ready') return;
        set({ phase: 'saving', error: null });
        try {
          const booking = await api.book({
            vehicleId: quote.vehicleId,
            slotId: quote.slotId,
            bookingStartTime: quote.bookingStartTime,
            bookingEndTime: quote.bookingType === 'HOURLY' ? quote.bookingEndTime : null,
            bookingType: quote.bookingType,
            durationUnits: quote.durationUnits,
          });
          set({ active: booking, slot: null, quote: null, phase: 'idle' });
          await get().pay();
        } catch (err) {
          fail(err, 'Không giữ được chỗ, thử ô khác.');
        }
      },

      pay: async () => {
        const b = get().active;
        if (!b || b.status !== 'PENDING_PAYMENT') return;
        set({ phase: 'paying', error: null });
        try {
          const r = await api.pay(b, get().payMethod);
          if (r.redirectUrl) { redirect(r.redirectUrl); return; }
          await loadActive();
          set({ phase: 'idle' });
        } catch (err) {
          fail(err, 'Thanh toán chưa thực hiện được.');
        }
      },

      setPayMethod: (payMethod) => {
        if (!PAY_METHODS.some((m) => m.key === payMethod)) return;
        memory?.set('pk.payMethod', payMethod);
        set({ payMethod });
      },

      /** Trả phí gửi xe khi ra bãi (booking ở WAITING_PAYMENT) ngay trên thẻ, không cần qua quầy. */
      payExit: async () => {
        const b = get().active;
        if (!b || b.status !== 'WAITING_PAYMENT') return;
        set({ phase: 'paying', error: null });
        try {
          const r = await api.payExit(b, get().payMethod);
          if (r.redirectUrl) { redirect(r.redirectUrl); return; }
          await loadActive();
          set({ phase: 'idle' });
        } catch (err) {
          fail(err, 'Chưa tạo được thanh toán phí gửi xe.');
        }
      },

      cancel: async () => {
        const b = get().active;
        if (!b) return;
        set({ phase: 'saving', error: null });
        try {
          await api.cancel(b.bookingId);
          set({ active: null, phase: 'idle' });
          await loadActive();
        } catch (err) {
          fail(err, 'Không huỷ được.');
        }
      },

      dismissError: () => set({ error: null, phase: get().quote ? 'ready' : get().slot ? 'idle' : 'idle' }),
    };
  });
}
