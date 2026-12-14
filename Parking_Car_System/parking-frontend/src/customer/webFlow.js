// Gắn luồng đặt chỗ dùng chung vào môi trường web (axios, localStorage, chuyển trang VNPay).
// App mobile sẽ có một file tương tự với client/lưu trữ của nó; bookingFlow.js giữ nguyên.
import { useStore } from 'zustand';
import axiosClient from '../api/axiosClient';
import { getRole, getToken, logout } from '../utils/auth';
import { createCustomerApi } from './customerApi';
import { createBookingFlow } from './bookingFlow';

const safe = (fn, fallback = null) => { try { return fn(); } catch { return fallback; } };

export const customerApi = createCustomerApi(axiosClient);

let flow = null;

/** Một store cho cả trang bản đồ (tạo lười để không đọc localStorage lúc import). */
export function getBookingFlow() {
  if (flow) return flow;
  flow = createBookingFlow({
    api: customerApi,
    auth: {
      isDriver: () => !!getToken() && String(getRole() || '').replace('ROLE_', '').toUpperCase() === 'DRIVER',
      save: (a) => {
        localStorage.setItem('token', a.token);
        localStorage.setItem('role', a.role);
        if (a.userId) localStorage.setItem('userId', String(a.userId));
        if (a.username) localStorage.setItem('username', a.username);
      },
      clear: () => logout(),
    },
    redirect: (url) => {
      // Thanh toán xong (PaymentResultPage) sẽ đưa khách về lại đúng bãi trên bản đồ.
      safe(() => sessionStorage.setItem('pk.returnTo', '/map3d?level=lot'));
      window.location.href = url;
    },
    memory: {
      get: (k) => safe(() => localStorage.getItem(k)),
      set: (k, v) => safe(() => localStorage.setItem(k, v)),
    },
  });
  return flow;
}

export function useFlow(selector) {
  return useStore(getBookingFlow(), selector);
}
