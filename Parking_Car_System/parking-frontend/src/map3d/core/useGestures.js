import { useEffect } from 'react';
import { effScale, PAN_LIMITS, preset } from './presets';
import { clamp, panFromDrag, rotateFromDrag } from './viewMath';

/** Ngưỡng (px) để một lần nhấn thành kéo – dưới ngưỡng vẫn là chạm (mockup: 4 px). */
const DRAG_THRESHOLD = 4;
/** Chụm tiếp khi đã nhỏ nhất: tỉ lệ dưới ngưỡng này thì lùi một cấp (như cuộn chuột). */
const PINCH_UP_RATIO = 0.8;

/**
 * Cử chỉ giống nhau ở cả 3 cấp (FRS-30 mục 7): kéo xoay, Shift/chuột phải + kéo để dời,
 * cuộn hoặc chụm để zoom, Esc = nút ←. Kéo quá ngưỡng thì giữ con trỏ (pointer capture)
 * để kéo ra ngoài vùng bản đồ vẫn tiếp tục xoay.
 */
export function useGestures(ref, store) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const pointers = new Map();
    let drag = null;
    let pinch = null;

    const distance = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const onDown = (e) => {
      if (e.button > 2) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      store.setState({ justDragged: false });
      if (pointers.size === 1) {
        const { view } = store.getState();
        drag = { x: e.clientX, y: e.clientY, view: { ...view }, pan: e.shiftKey || e.button === 2, live: false, id: e.pointerId };
      } else if (pointers.size === 2) {
        drag = null;
        pinch = { dist: distance(), zoom: store.getState().view.zoom, ratio: 1 };
        try { el.setPointerCapture(e.pointerId); } catch { /* đã nhả */ }
      }
    };

    const onMove = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const s = store.getState();

      if (pinch && pointers.size === 2) {
        const p = preset(s.device, s.level);
        pinch.ratio = distance() / pinch.dist;
        s.setView({ zoom: clamp(pinch.zoom * pinch.ratio, p.zMin, p.zMax) }, true);
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.live) {
        if (Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
        drag.live = true;
        try { el.setPointerCapture(drag.id); } catch { /* đã nhả */ }
      }
      if (drag.pan) {
        s.setView(panFromDrag(drag.view, dx, dy, { ...s.view, zoom: effScale(s.device, s.view.zoom) }, PAN_LIMITS[s.level]), true);
      } else {
        s.setView(rotateFromDrag(drag.view, dx, dy), true);
      }
    };

    const onUp = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try { el.releasePointerCapture(e.pointerId); } catch { /* đã nhả */ }
      const s = store.getState();

      if (pinch) {
        if (pointers.size < 2) {
          const p = preset(s.device, s.level);
          const atMin = s.view.zoom <= p.zMin * 1.001;
          const ended = pinch;
          pinch = null;
          store.setState({ instant: false, justDragged: true });
          if (atMin && ended.ratio < PINCH_UP_RATIO && s.sel[s.level] < 0) s.up();
        }
        return;
      }
      if (drag && drag.live) {
        store.setState({ instant: false, justDragged: true });
      }
      drag = null;
    };

    const onWheel = (e) => {
      e.preventDefault();
      store.getState().wheel(e.deltaY);
    };
    const onContextMenu = (e) => e.preventDefault();
    const onKey = (e) => {
      if (e.key === 'Escape') store.getState().headBack();
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [ref, store]);
}
