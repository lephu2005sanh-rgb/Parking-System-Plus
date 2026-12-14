import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { customerApi as api } from '../customer/webFlow';
import { buildTrips } from '../customer/account';

// Tải một lần mọi thứ trang Tài khoản cần (song song), các mục dùng chung qua context.
// Một nguồn lỗi không làm hỏng cả trang: mục nào lỗi thì chỉ mục đó báo.

export const AccountContext = createContext(null);

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used inside <AccountContext.Provider>');
  return ctx;
}

const SOURCES = {
  me: () => api.me(),
  bookings: () => api.myBookings(),
  sessions: () => api.mySessions(),
  payments: () => api.myPayments(),
  vehicles: () => api.vehicles(),
  requests: () => api.myRequests(),
  notifications: () => {
    const userId = localStorage.getItem('userId');
    return userId ? api.notifications(userId) : Promise.resolve([]);
  },
};

const ALL = Object.keys(SOURCES);
const fetchSources = (keys) => Promise.allSettled(keys.map((k) => SOURCES[k]()));

export function useAccountData() {
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);

  /** Ghi kết quả Promise.allSettled của các nguồn vào state (401 → về trang chủ đăng nhập lại). */
  const apply = useCallback((keys, results) => {
    if (results.some((r) => r.status === 'rejected' && r.reason?.response?.status === 401)) {
      window.location.replace('/');
      return;
    }
    setData((d) => {
      const next = { ...d };
      keys.forEach((k, i) => { if (results[i].status === 'fulfilled') next[k] = results[i].value; });
      return next;
    });
    setErrors((e) => {
      const next = { ...e };
      keys.forEach((k, i) => { next[k] = results[i].status === 'rejected' ? results[i].reason : null; });
      return next;
    });
    setLoading(false);
  }, []);

  /** Tải lại một vài nguồn (mặc định: tất cả). */
  const reload = useCallback(
    (keys = ALL) => fetchSources(keys).then((results) => apply(keys, results)),
    [apply],
  );

  useEffect(() => {
    let alive = true;
    fetchSources(ALL).then((results) => { if (alive) apply(ALL, results); });
    return () => { alive = false; };
  }, [apply]);

  const trips = useMemo(
    () => buildTrips(data.bookings || [], data.sessions || [], data.payments || []),
    [data.bookings, data.sessions, data.payments],
  );

  return { ...data, trips, errors, loading, reload, setData };
}
