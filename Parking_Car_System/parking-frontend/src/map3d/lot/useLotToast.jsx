import { useEffect, useState } from 'react';
import { useMap } from '../core/MapContext';
import { FEED_TEXT } from './lotModel';
import { useSelectedSlot, useTwinLot } from './useLotData';

/** Toast hiện thay đổi ô mới nhất trong khoảng này rồi về câu mặc định. */
const TOAST_MS = 8000;

/**
 * Nội dung toast cấp bãi (mockup: "A-08 vừa được người khác giữ chỗ"): thay đổi ô mới nhất trong 8 s,
 * ưu tiên báo khi chính ô đang chọn vừa bị lấy; ngoài ra là số chỗ trống của bãi.
 */
export function useLotToast() {
  const latest = useMap((s) => s.slotFeed[0]);
  const picked = useSelectedSlot();
  const twin = useTwinLot();
  const [expiredAt, setExpiredAt] = useState(null);
  useEffect(() => {
    if (!latest) return undefined;
    const id = setTimeout(() => setExpiredAt(latest.at), Math.max(0, latest.at + TOAST_MS - Date.now()));
    return () => clearTimeout(id);
  }, [latest]);

  if (latest && expiredAt !== latest.at) {
    const mine = picked && picked.info.code === latest.code && latest.state !== 'A';
    const text = latest.state === 'H' ? 'vừa được người khác giữ chỗ' : FEED_TEXT[latest.state].text;
    return {
      warn: latest.state !== 'A',
      body: mine
        ? <span>Ô bạn chọn <b>{latest.code}</b> {text} · hãy chọn ô khác</span>
        : <span><b>{latest.code}</b> {text}</span>,
    };
  }
  return {
    warn: false,
    body: twin ? <span><b>{twin.free}/{twin.total}</b> chỗ trống · {twin.short}</span> : <span>Đang tải bãi…</span>,
  };
}
