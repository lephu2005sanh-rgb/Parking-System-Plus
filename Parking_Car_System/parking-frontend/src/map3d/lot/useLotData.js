import { useMemo } from 'react';
import { useMap } from '../core/MapContext';
import { effScale, preset } from '../core/presets';
import twin from '../data/fpt-lot.json';
import { useCity } from '../model/useMapData';
import { buildSlots, routeTo, slotInfo, slotStates, zoneStats } from './lotModel';

/** Ô tĩnh của twin (vị trí, góc, mã) – dựng một lần cho cả trang. */
export const TWIN = twin;
export const TWIN_SLOTS = buildSlots(twin);

/** Trạng thái hiện tại từng ô (A/H/R/O/M, L = chưa tải). */
export function useSlotStates() {
  const byCode = useMap((s) => s.lotSlots?.byCode);
  return useMemo(() => slotStates(TWIN_SLOTS, byCode), [byCode]);
}

export function useLotLoaded() {
  return useMap((s) => !!s.lotSlots);
}

/** Ô đang chọn + thông tin thẻ + đường dẫn (null nếu chưa chọn). */
export function useSelectedSlot() {
  const sel = useMap((s) => s.sel.lot);
  const states = useSlotStates();
  const slot = TWIN_SLOTS[sel];
  const state = slot ? states[sel] : null;
  return useMemo(() => {
    if (!slot) return null;
    return { slot, state, info: slotInfo(slot, state), route: routeTo(TWIN, slot) };
  }, [slot, state]);
}

/** Thống kê zone + tổng trống tính từ trạng thái ô thật. */
export function useLotStats() {
  const states = useSlotStates();
  const sel = useMap((s) => s.sel.lot);
  const zone = TWIN_SLOTS[sel]?.zone ?? null;
  return useMemo(() => zoneStats(TWIN_SLOTS, states, zone), [states, zone]);
}

/** Bãi có twin trong danh sách thành phố (tên, giá, id). */
export function useTwinLot() {
  return useCity().lots.find((l) => l.twin) ?? null;
}

/** Web: phóng to quá compactAt thì ẩn panel trái, thẻ phải rút gọn (mockup compact). */
export function useCompact() {
  return useMap((s) => s.level === 'lot' && effScale(s.device, s.view.zoom) > preset(s.device, 'lot').compactAt);
}
