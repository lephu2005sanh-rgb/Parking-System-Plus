import { describe, expect, it, vi } from 'vitest';
import { createBookingFlow } from './bookingFlow';
import { money, countdown } from './format';

const CAR = { id: 2, licensePlate: '51A-999.99' };
const BIKE = { id: 1, licensePlate: '59F1-12345' };
const QUOTE = {
  vehicleId: 2, slotId: 10, slotCode: 'A-01', bookingType: 'HOURLY', durationUnits: null,
  bookingStartTime: '2026-12-14T09:00:00', bookingEndTime: '2026-12-14T11:00:00',
  payNow: 10000, prepaid: false, hourlyRate: 15000, estimatedFee: 30000, availableTypes: ['HOURLY', 'DAILY'],
};
const sizeErr = () => Object.assign(new Error('x'), { response: { data: { message: 'Kích cỡ xe (SMALL) không phù hợp với slot A-01' } } });
const tick = () => new Promise((r) => setTimeout(r, 0));

function setup({ authed = true, api = {} } = {}) {
  const deps = {
    api: {
      vehicles: vi.fn(async () => [BIKE, CAR]),
      quote: vi.fn(async (b) => { if (b.vehicleId === 1) throw sizeErr(); return { ...QUOTE, vehicleId: b.vehicleId }; }),
      book: vi.fn(async () => ({ bookingId: 7, slotCode: 'A-01', status: 'PENDING_PAYMENT', depositAmount: 10000 })),
      myBookings: vi.fn(async () => []),
      pay: vi.fn(async () => ({ redirectUrl: 'https://vnpay.test/pay' })),
      cancel: vi.fn(async () => ({})),
      login: vi.fn(async () => ({ token: 't', role: 'DRIVER' })),
      ...api,
    },
    auth: { isDriver: () => authed, save: vi.fn() },
    redirect: vi.fn(),
  };
  return { flow: createBookingFlow(deps), deps };
}

describe('bookingFlow', () => {
  it('chọn ô → tự thử xe đến khi báo giá được (bỏ qua xe sai kích cỡ)', async () => {
    const { flow, deps } = setup();
    flow.getState().pick({ id: 10, code: 'A-01' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('ready'));
    expect(deps.api.quote).toHaveBeenCalledTimes(2);
    expect(flow.getState().vehicleId).toBe(2);
    expect(flow.getState().quote.payNow).toBe(10000);
  });

  it('chưa đăng nhập → hỏi đăng nhập ngay trên thẻ, xong thì báo giá tiếp ô đang chọn', async () => {
    const { flow, deps } = setup({ authed: false });
    flow.getState().pick({ id: 10, code: 'A-01' });
    expect(flow.getState().phase).toBe('login');
    await flow.getState().login('driver1', 'pw');
    expect(deps.auth.save).toHaveBeenCalled();
    await vi.waitFor(() => expect(flow.getState().phase).toBe('ready'));
  });

  it('tài khoản không phải khách → báo lỗi, không lưu phiên', async () => {
    const { flow, deps } = setup({ authed: false, api: { login: vi.fn(async () => ({ token: 't', role: 'STAFF' })) } });
    flow.getState().pick({ id: 10, code: 'A-01' });
    await flow.getState().login('staff1', 'pw');
    expect(deps.auth.save).not.toHaveBeenCalled();
    expect(flow.getState().error).toMatch(/không phải tài khoản khách/);
  });

  it('giữ chỗ dùng đúng tham số báo giá rồi mở VNPay', async () => {
    const { flow, deps } = setup();
    flow.getState().pick({ id: 10, code: 'A-01' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('ready'));
    await flow.getState().hold();
    expect(deps.api.book).toHaveBeenCalledWith(expect.objectContaining({
      vehicleId: 2, slotId: 10, bookingType: 'HOURLY', bookingStartTime: QUOTE.bookingStartTime, bookingEndTime: QUOTE.bookingEndTime,
    }));
    expect(deps.redirect).toHaveBeenCalledWith('https://vnpay.test/pay');
    expect(flow.getState().active.bookingId).toBe(7);
  });

  it('thanh toán theo cách khách chọn (mặc định quét QR) và nhớ lựa chọn', async () => {
    const { flow, deps } = setup();
    expect(flow.getState().payMethod).toBe('VNPAYQR');
    flow.getState().setPayMethod('INTCARD');
    flow.getState().setPayMethod('BITCOIN'); // không hợp lệ → bỏ qua
    flow.getState().pick({ id: 10, code: 'A-01' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('ready'));
    await flow.getState().hold();
    expect(deps.api.pay).toHaveBeenCalledWith(expect.objectContaining({ bookingId: 7 }), 'INTCARD');
  });

  it('đang chờ trả phí ra bãi → trả ngay trên thẻ qua VNPay', async () => {
    const parked = { bookingId: 9, slotCode: 'B-02', status: 'WAITING_PAYMENT' };
    const payExit = vi.fn(async () => ({ redirectUrl: 'https://vnpay.test/exit' }));
    const { flow, deps } = setup({ api: { myBookings: vi.fn(async () => [parked]), payExit } });
    await flow.getState().init();
    await flow.getState().payExit();
    expect(payExit).toHaveBeenCalledWith(parked, 'VNPAYQR');
    expect(deps.redirect).toHaveBeenCalledWith('https://vnpay.test/exit');
  });

  it('bỏ chọn ô giữa chừng → phản hồi báo giá cũ bị bỏ qua', async () => {
    let release;
    const { flow } = setup({ api: { quote: vi.fn(() => new Promise((r) => { release = () => r(QUOTE); })) } });
    flow.getState().pick({ id: 10, code: 'A-01' });
    await tick(); await tick();
    flow.getState().pick(null);
    release();
    await tick();
    expect(flow.getState().phase).toBe('idle');
    expect(flow.getState().quote).toBeNull();
  });

  it('chưa có xe → hiện form thêm xe ngay trên thẻ', async () => {
    const { flow } = setup({ api: { vehicles: vi.fn(async () => []), vehicleTypes: vi.fn(async () => []) } });
    flow.getState().pick({ id: 10, code: 'A-01' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('vehicle'));
  });

  it('tải booking còn hiệu lực mới nhất', async () => {
    const { flow } = setup({ api: { myBookings: vi.fn(async () => [
      { bookingId: 1, status: 'CANCELLED', createdAt: '2026-12-14T08:00:00' },
      { bookingId: 2, status: 'CONFIRMED', createdAt: '2026-12-13T08:00:00' },
    ]) } });
    await flow.getState().init();
    expect(flow.getState().active.bookingId).toBe(2);
  });
});

describe('format', () => {
  it('tiền gọn', () => {
    expect(money(15000)).toBe('15k');
    expect(money(1200000)).toBe('1.2tr');
    expect(money(0)).toBe('0đ');
  });
  it('đếm ngược', () => {
    expect(countdown(299)).toBe('4:59');
    expect(countdown(3723)).toBe('1:02:03');
  });
});

describe('phiên hết hạn', () => {
  it('401 khi báo giá → xoá phiên, hiện form đăng nhập trên thẻ', async () => {
    const e401 = Object.assign(new Error('Request failed with status code 401'), { response: { status: 401 } });
    const { flow, deps } = setup({ api: { vehicles: vi.fn(async () => { throw e401; }) } });
    deps.auth.clear = vi.fn();
    flow.getState().pick({ id: 10, code: 'A-01' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('login'));
    expect(flow.getState().authed).toBe(false);
    expect(flow.getState().error).toMatch(/hết hạn/);
  });
});

describe('đăng ký ngay trên thẻ', () => {
  it('đăng ký → nhập OTP → chưa có xe → thêm xe → báo giá', async () => {
    let vehicles = [];
    const { flow, deps } = setup({
      authed: false,
      api: {
        register: vi.fn(async () => ({ username: 'a@b.vn', devOtp: '123456' })),
        verifyEmail: vi.fn(async () => ({ token: 't', role: 'DRIVER' })),
        vehicles: vi.fn(async () => vehicles),
        vehicleTypes: vi.fn(async () => [{ id: 2, name: 'CAR', description: 'Ô tô' }]),
        addVehicle: vi.fn(async (b) => { vehicles = [{ id: 9, licensePlate: b.licensePlate }]; return vehicles[0]; }),
      },
    });
    flow.getState().pick({ id: 10, code: 'A-01' });
    flow.getState().showRegister();
    await flow.getState().register({ fullName: 'An', email: ' A@B.vn ', phone: '', password: '123456' });
    expect(deps.api.register).toHaveBeenCalledWith(expect.objectContaining({ username: 'a@b.vn', email: 'a@b.vn' }));
    expect(flow.getState().phase).toBe('verify');
    expect(flow.getState().pending.devOtp).toBe('123456');
    await flow.getState().verify('123456');
    await vi.waitFor(() => expect(flow.getState().phase).toBe('vehicle'));
    await vi.waitFor(() => expect(flow.getState().vehicleTypes).toHaveLength(1));
    await flow.getState().addVehicle({ vehicleTypeId: 2, licensePlate: '51k-123.45' });
    expect(deps.api.addVehicle).toHaveBeenCalledWith({ vehicleTypeId: 2, licensePlate: '51K-123.45' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('ready'));
    expect(flow.getState().quote.vehicleId).toBe(9);
  });

  it('đăng nhập tài khoản chưa xác thực → chuyển sang nhập OTP', async () => {
    const err = Object.assign(new Error('x'), { response: { status: 403, data: { message: 'Tài khoản chưa xác thực email' } } });
    const { flow } = setup({ authed: false, api: { login: vi.fn(async () => { throw err; }) } });
    flow.getState().pick({ id: 10, code: 'A-01' });
    await flow.getState().login('a@b.vn', 'pw');
    expect(flow.getState().phase).toBe('verify');
    expect(flow.getState().pending.username).toBe('a@b.vn');
  });
});

describe('đăng xuất', () => {
  it('xoá phiên + chỗ đang giữ; ô đang chọn quay về bước đăng nhập', async () => {
    const { flow, deps } = setup();
    deps.auth.clear = vi.fn();
    flow.getState().pick({ id: 10, code: 'A-01' });
    await vi.waitFor(() => expect(flow.getState().phase).toBe('ready'));
    flow.getState().logout();
    expect(deps.auth.clear).toHaveBeenCalled();
    expect(flow.getState()).toMatchObject({ authed: false, quote: null, active: null, phase: 'login' });
  });
});
