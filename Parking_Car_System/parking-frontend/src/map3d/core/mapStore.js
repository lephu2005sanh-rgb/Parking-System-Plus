// Trạng thái + điều hướng bản đồ 3 cấp (FRS-30 mục 7–9), giữ đúng hành vi mockup đã duyệt.
// Store "vanilla" (zustand) để cả UI React lẫn vòng render Three.js đọc chung mà không re-render thừa.
import { createStore } from 'zustand/vanilla';
import {
  CHILD, PARENT, PLANES, CHILD_START, PARENT_START, DIVE_FACTOR, DIVE_MS, SNAP_MS, preset,
} from './presets';
import { clamp } from './viewMath';

const NO_SEL = { country: -1, map: -1, lot: -1 };

/**
 * @param {object} [init]
 * @param {'web'|'mobile'} [init.device]
 * @param {'country'|'map'|'lot'} [init.level]
 * @param {Array<{level:string, sel:number, focus:{x:number,y:number}}>} [init.stack]
 *   Cấp cha để lùi về khi mở thẳng vào cấp con (deep link).
 */
export function createMapStore(init = {}) {
  const timers = new Set();
  const later = (ms, fn) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };
  const cancel = () => { timers.forEach(clearTimeout); timers.clear(); };

  const device = init.device || 'web';
  const level = init.level || 'country';

  return createStore((set, get) => {
    const P = (lv = get().level) => preset(get().device, lv);
    const homeOf = (lv = get().level) => ({ ...P(lv).home });
    const focusView = (lv, focus, zoom) => ({
      tx: focus.x - PLANES[lv].W / 2,
      ty: focus.y - PLANES[lv].H / 2,
      zoom,
    });

    return {
      device,
      level,
      sel: { ...NO_SEL },
      view: { ...preset(device, level).home },
      /** true = áp view ngay, không chuyển cảnh (đang kéo, hoặc nhịp "nở" khi đổi cấp). */
      instant: false,
      /** Đang chuyển cấp (lao xuống): chặn thao tác chọn. */
      transitioning: false,
      stack: init.stack ? [...init.stack] : [],
      /** Vừa kết thúc một lần kéo: cú click ngay sau đó không tính là chạm (mockup justDragged). */
      justDragged: false,

      // ---------- dữ liệu trực tiếp (data/liveData.js ghi vào) ----------
      /** Bãi TP.HCM từ API, đã chiếu ra mặt bằng thành phố (model/mapModel.toLots). */
      lots: [],
      /** Trạng thái kênh STOMP: 'connecting' | 'live' | 'offline'. */
      live: 'connecting',
      dataError: null,
      /** Trạng thái ô của bãi có twin đang xem: { buildingId, byCode: { 'A-01': {id, status, zone} } } | null. */
      lotSlots: null,
      /** Thay đổi ô gần nhất (mới nhất trước, tối đa 3) cho panel "Vừa cập nhật" và toast. */
      slotFeed: [],

      // ---------- view ----------
      setView: (partial, instant = false) => set((s) => ({ view: { ...s.view, ...partial }, instant })),
      setDevice: (next) => {
        if (next === get().device) return;
        cancel();
        set({ device: next, view: { ...preset(next, get().level).home }, instant: true, transitioning: false });
      },
      resetView: () => set({ view: homeOf(), instant: false }),
      zoomBy: (factor) => {
        const p = P();
        set((s) => ({ view: { ...s.view, zoom: clamp(s.view.zoom * factor, p.zMin, p.zMax) }, instant: false }));
      },
      zoomIn: () => get().zoomBy(1.2),
      /** Nút −: ở mức nhỏ nhất thì lùi một cấp (semantic zoom). */
      zoomOut: () => {
        const s = get();
        if (s.view.zoom <= P().zMin * 1.001 && PARENT[s.level] && s.sel[s.level] < 0) return s.up();
        return s.zoomBy(1 / 1.2);
      },
      /** Cuộn chuột: thu nhỏ hết cỡ (không chọn gì) thì lùi một cấp. */
      wheel: (deltaY) => {
        const s = get();
        if (deltaY > 0 && s.view.zoom <= P().zMin * 1.001 && PARENT[s.level] && s.sel[s.level] < 0) return s.up();
        return s.zoomBy(deltaY > 0 ? 0.9 : 1.1);
      },

      // ---------- chọn ----------
      /** Chạm đối tượng: chọn + camera bay tới; chạm lại đối tượng đang chọn thì bỏ chọn. */
      select: (index, focus) => {
        const s = get();
        if (s.transitioning) return;
        if (s.sel[s.level] === index) return s.deselect();
        set({
          sel: { ...s.sel, [s.level]: index },
          view: { ...s.view, ...focusView(s.level, focus, Math.max(s.view.zoom, P().pickZoom)) },
          instant: false,
        });
      },
      /** Bỏ chọn, về khung nhìn mặc định của cấp hiện tại. */
      deselect: () => {
        const s = get();
        set({ sel: { ...s.sel, [s.level]: -1 }, view: homeOf(), instant: false });
      },
      /** Chạm chỗ trống (không phải vừa kéo xoay): bỏ chọn nếu đang chọn. */
      tapEmpty: () => {
        const s = get();
        if (s.justDragged) { set({ justDragged: false }); return; }
        if (s.transitioning) return;
        if (s.sel[s.level] >= 0) s.deselect();
      },

      // ---------- chuyển cấp ----------
      /** Đi sâu vào đối tượng `index` tại `focus` (px trên mặt bằng cấp hiện tại). */
      enter: (index, focus) => {
        const s = get();
        const child = CHILD[s.level];
        if (!child || s.transitioning) return;
        cancel();
        const parent = s.level;
        const pp = P(parent);
        set({
          sel: { ...s.sel, [parent]: index },
          view: { ...s.view, ...focusView(parent, focus, Math.min(pp.diveMax, s.view.zoom * DIVE_FACTOR)) },
          instant: false,
          transitioning: true,
          stack: [...s.stack, { level: parent, sel: index, focus }],
        });
        later(DIVE_MS, () => {
          const home = homeOf(child);
          set((st) => ({
            level: child,
            sel: { ...st.sel, [child]: -1 },
            view: { ...home, zoom: home.zoom * CHILD_START },
            instant: true,
          }));
          later(SNAP_MS, () => set((st) => ({ view: { ...st.view, zoom: home.zoom }, instant: false, transitioning: false })));
        });
      },
      /** Lùi đúng một cấp; cấp cha hiện lại với đối tượng vừa xem đang được chọn. */
      up: () => {
        const s = get();
        const parent = PARENT[s.level];
        if (!parent) return;
        cancel();
        const stack = [...s.stack];
        const entry = stack.length && stack[stack.length - 1].level === parent ? stack.pop() : null;
        const pp = P(parent);
        const home = homeOf(parent);
        const view = entry
          ? { rot: home.rot, tilt: home.tilt, ...focusView(parent, entry.focus, pp.pickZoom * PARENT_START) }
          : { ...home, zoom: home.zoom * PARENT_START };
        const targetZoom = entry ? pp.pickZoom : home.zoom;
        set({
          level: parent,
          sel: { ...s.sel, [s.level]: -1, [parent]: entry ? entry.sel : -1 },
          view,
          instant: true,
          transitioning: true,
          stack,
        });
        later(SNAP_MS, () => set((st) => ({ view: { ...st.view, zoom: targetZoom }, instant: false, transitioning: false })));
      },
      /** Nút ← (app) / Esc: bỏ chọn trước, rồi mới lùi một cấp (FRS-30 mục 9). */
      headBack: () => {
        const s = get();
        if (s.transitioning) return;
        if (s.sel[s.level] >= 0) return s.deselect();
        return s.up();
      },
      /** Breadcrumb (web): nhảy về một cấp tổ tiên, lùi từng cấp liên tiếp. */
      goTo: (target) => {
        const s = get();
        if (s.level === target) return s.sel[target] >= 0 ? s.deselect() : undefined;
        // Breadcrumb chỉ trỏ tới cấp cha trực tiếp hoặc cấp gốc; lùi lần lượt để giữ lựa chọn.
        s.up();
        if (get().level !== target) {
          later(SNAP_MS + 10, () => get().goTo(target));
        }
      },

      dispose: cancel,
    };
  });
}
