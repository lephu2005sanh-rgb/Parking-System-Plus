import { useEffect, useState } from 'react';
import { useMap } from '../core/MapContext';
import { effScale, preset } from '../core/presets';
import { loadLotContext } from './lotContext';

/** Khu xung quanh bãi (nền, khối nhà, nhãn địa điểm) – tải lười, null khi chưa xong. */
export function useLotContext() {
  const [ctx, setCtx] = useState(null);
  useEffect(() => {
    let alive = true;
    loadLotContext().then((c) => { if (alive) setCtx(c); });
    return () => { alive = false; };
  }, []);
  return ctx;
}

/** Hiện khu xung quanh khi eff (theo zoom đích, như mockup showCtx) ≤ ctxMax. */
export function useShowContext() {
  return useMap((s) => effScale(s.device, s.view.zoom) <= preset(s.device, 'lot').ctxMax);
}
