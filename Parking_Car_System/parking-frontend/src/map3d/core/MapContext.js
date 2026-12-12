import { createContext, useContext } from 'react';
import { useStore } from 'zustand';

/**
 * Store bản đồ cho cây React. Canvas của R3F là một React root riêng nên phải bọc
 * <MapStoreContext.Provider> lại một lần nữa bên trong Canvas (MapCanvas đã làm sẵn).
 */
export const MapStoreContext = createContext(null);

/** Store thô (getState/setState/subscribe) – dùng trong vòng render để không re-render. */
export function useMapApi() {
  const store = useContext(MapStoreContext);
  if (!store) throw new Error('useMapApi must be used inside <MapStoreContext.Provider>');
  return store;
}

/** Đọc một phần trạng thái, chỉ re-render khi phần đó đổi. */
export function useMap(selector) {
  return useStore(useMapApi(), selector);
}
