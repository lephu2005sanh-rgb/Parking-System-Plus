import { Client } from '@stomp/stompjs';
import axiosClient from '../../api/axiosClient';
import { applySlotDelta, indexSlots } from '../lot/lotModel';
import { applySummary, toLots } from '../model/mapModel';

const FEED_MAX = 3;

/** Địa chỉ STOMP suy ra từ địa chỉ API: http://host:8080/api/v1 → ws://host:8080/ws. */
export function wsUrlFrom(apiBase, location = window.location) {
  const u = new URL(apiBase || '/api/v1', location.href);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = '/ws';
  u.search = '';
  u.hash = '';
  return u.toString();
}

const SNAPSHOT_RETRY_MS = 10000;

/**
 * Nạp danh sách bãi (GET /buildings/map) rồi nghe /topic/city/summary để cập nhật số chỗ trống trực tiếp.
 * Ghi vào store bản đồ: lots, live ('connecting' | 'live' | 'offline'), dataError.
 * Mỗi lần (kết nối lại) STOMP thành công thì nạp lại snapshot để không lỡ cập nhật khi mất mạng.
 * Khách chưa đăng nhập vẫn xem được (topic công khai); có token thì gửi kèm cho các kênh riêng sau này.
 * @returns hàm dừng.
 */
export function startLiveData(store, { twinMeta } = {}) {
  let stopped = false;
  let retry = null;
  let loading = null;

  const loadSnapshot = () => {
    if (loading) return loading;
    loading = axiosClient.get('/buildings/map')
      .then((res) => {
        if (stopped) return;
        store.setState({ lots: toLots(res.data?.data, twinMeta), dataError: null });
      })
      .catch((err) => {
        if (stopped) return;
        store.setState({ dataError: err?.message || 'Không tải được dữ liệu bãi' });
        clearTimeout(retry);
        retry = setTimeout(loadSnapshot, SNAPSHOT_RETRY_MS);
      })
      .finally(() => { loading = null; });
    return loading;
  };

  // ---------- cấp bãi: trạng thái từng ô của bãi có twin, chỉ khi đang xem cấp bãi ----------
  let lotFor = null;   // buildingId đang theo dõi
  let lotSub = null;   // subscription STOMP của bãi đó
  let lotRetry = null;

  const loadSlots = (id) => {
    clearTimeout(lotRetry);
    axiosClient.get(`/buildings/${id}/slots`)
      .then((res) => {
        if (stopped || lotFor !== id) return;
        store.setState({ lotSlots: { buildingId: id, byCode: indexSlots(res.data?.data) } });
      })
      .catch(() => {
        if (stopped || lotFor !== id) return;
        lotRetry = setTimeout(() => loadSlots(id), SNAPSHOT_RETRY_MS);
      });
  };

  const subscribeLot = (id) => {
    lotSub?.unsubscribe();
    lotSub = client.subscribe(`/topic/buildings/${id}/slots`, (frame) => {
      try {
        const msg = JSON.parse(frame.body);
        const cur = store.getState().lotSlots;
        if (!cur || cur.buildingId !== id) return;
        const { byCode, events } = applySlotDelta(cur.byCode, msg.items);
        if (byCode === cur.byCode) return;
        const feed = [...events.reverse(), ...store.getState().slotFeed].slice(0, FEED_MAX);
        store.setState({ lotSlots: { buildingId: id, byCode }, slotFeed: feed });
      } catch { /* bản tin hỏng: bỏ qua, lần nạp lại kế tiếp sẽ sửa */ }
    });
  };

  const syncLot = () => {
    const s = store.getState();
    const twin = s.level === 'lot' ? s.lots.find((l) => l.twin) : null;
    const want = twin ? twin.id : null;
    if (want === lotFor) return;
    lotSub?.unsubscribe();
    lotSub = null;
    clearTimeout(lotRetry);
    lotFor = want;
    if (want == null) return;
    if (s.lotSlots?.buildingId !== want) store.setState({ lotSlots: null, slotFeed: [] });
    loadSlots(want);
    if (client.connected) subscribeLot(want);
  };

  const token = localStorage.getItem('token');
  const client = new Client({
    brokerURL: wsUrlFrom(axiosClient.defaults.baseURL),
    connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    reconnectDelay: 5000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    onConnect: () => {
      store.setState({ live: 'live' });
      loadSnapshot();
      // Kết nối lại: đăng ký lại kênh ô và nạp lại snapshot ô để không lỡ thay đổi lúc mất mạng.
      if (lotFor != null) { subscribeLot(lotFor); loadSlots(lotFor); }
      client.subscribe('/topic/city/summary', (frame) => {
        try {
          const msg = JSON.parse(frame.body);
          const { lots } = store.getState();
          const next = applySummary(lots, msg.items);
          if (next !== lots) store.setState({ lots: next });
        } catch { /* bản tin hỏng: bỏ qua, snapshot kế tiếp sẽ sửa */ }
      });
    },
    onWebSocketClose: () => { if (!stopped) store.setState({ live: 'offline' }); },
    onStompError: () => { if (!stopped) store.setState({ live: 'offline' }); },
  });

  store.setState({ live: 'connecting' });
  loadSnapshot();
  client.activate();
  const unwatch = store.subscribe(syncLot);
  syncLot();

  return () => {
    stopped = true;
    unwatch();
    clearTimeout(retry);
    clearTimeout(lotRetry);
    client.deactivate();
  };
}
