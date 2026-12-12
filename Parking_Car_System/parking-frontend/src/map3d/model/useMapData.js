import { useMemo } from 'react';
import { useMap } from '../core/MapContext';
import provinces from '../data/provinces.json';
import { cityStats, countryStats, toProvinces } from './mapModel';

/** Bãi TP.HCM (trực tiếp) – dùng được cả trong Canvas lẫn HUD. */
export function useLots() {
  return useMap((s) => s.lots);
}

export function useCity() {
  const lots = useLots();
  return useMemo(() => ({ lots, ...cityStats(lots) }), [lots]);
}

export function useProvinces() {
  const lots = useLots();
  return useMemo(() => {
    const list = toProvinces(provinces.PROV, lots);
    return { list, ...countryStats(list) };
  }, [lots]);
}
