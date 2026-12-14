import { useEffect, useState } from 'react';
import { useMap, useMapApi } from '../core/MapContext';
import { useLotLoaded, useLotStats } from '../lot/useLotData';
import { useLive } from './hudText';

// Trang chủ "/" = chính mô hình 3D của bãi, camera tự xoay chậm, phủ một lớp chữ ngắn.
// Bấm "Tìm chỗ ngay" hoặc chạm vào bãi → tắt lớp phủ, hiện HUD đặt chỗ ngay tại chỗ (không chuyển trang).

/** Luồng của khách từ lúc chọn ô đến lúc vào bãi — mỗi bước một câu. */
const STEPS = [
  ['Chọn ô trống', 'Chạm ô xanh trên mô hình 3D.'],
  ['Giữ chỗ', 'Chọn xe và giờ đến, giữ ngay trên thẻ.'],
  ['Thanh toán', 'Trả tiền giữ chỗ qua VNPay để xác nhận.'],
  ['Quét QR vào bãi', 'Đưa mã ở Cổng 1 · ra bằng Cổng 2.'],
];
const STEP_MS = 2400;

/** Bước đang sáng: tự chạy vòng 1→4→1; rê chuột/chạm vào bước nào thì dừng ở bước đó. */
function useStepLoop() {
  const [active, setActive] = useState(0);
  const [hold, setHold] = useState(null);
  useEffect(() => {
    if (hold != null || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = setInterval(() => setActive((a) => (a + 1) % STEPS.length), STEP_MS);
    return () => clearInterval(id);
  }, [hold]);
  return [hold ?? active, setHold];
}
const ROT_SPEED = 4; // độ / giây

/** Xoay camera quanh bãi khi đang ở màn intro; tôn trọng prefers-reduced-motion. */
function useIntroOrbit() {
  const store = useMapApi();
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let raf = 0;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(now - last, 100) / 1000;
      last = now;
      const { view, setView } = store.getState();
      setView({ rot: ((view.rot + ROT_SPEED * dt + 540) % 360) - 180 }, true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [store]);
}

export default function IntroHud({ onStart }) {
  const mobile = useMap((s) => s.device) === 'mobile';
  const { free } = useLotStats();
  const loaded = useLotLoaded();
  const live = useLive();
  const [active, setHold] = useStepLoop();
  useIntroOrbit();
  return (
    <div className="pk-intro" style={{ padding: mobile ? '20px 18px 24px' : '28px 40px 44px' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'linear-gradient(135deg,#6366F1,#A855F7)', display: 'grid', placeItems: 'center', color: '#F5F3FF', fontWeight: 800 }}>P</div>
        <b style={{ fontSize: 17 }}>ParkSmart</b>
        <div className="pk-glass" role="status" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, padding: '7px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700, color: live.ink, pointerEvents: 'auto' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: live.dot, boxShadow: `0 0 0 4px ${live.ring}` }} />
          {live.text}
        </div>
      </header>

      <section className="pk-glass pk-intro-card" style={{ width: mobile ? 'auto' : 400, padding: mobile ? '18px 18px 20px' : '24px 26px 26px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span className="pk-eyebrow">BÃI XE ĐH FPT · TP.HCM</span>
          <span className="pk-intro-free">{loaded ? <><b>{free}</b> chỗ trống</> : 'Đang tải…'}</span>
        </div>
        <h1 style={{ margin: '10px 0 16px', fontSize: mobile ? 24 : 28, lineHeight: 1.15, fontWeight: 800, letterSpacing: '-.02em' }}>
          Đặt chỗ trong 4 bước
        </h1>

        <ol className="pk-steps" aria-label="Các bước đặt chỗ" onPointerLeave={() => setHold(null)}>
          {STEPS.map(([title, desc], i) => {
            const state = i === active ? 'on' : i < active ? 'done' : '';
            return (
              <li key={title} className={state} aria-current={i === active ? 'step' : undefined}
                onPointerEnter={() => setHold(i)} onFocus={() => setHold(i)} tabIndex={0}>
                <span className="pk-step-dot">{i + 1}</span>
                <span className="pk-step-text">
                  <b>{title}</b>
                  <small>{desc}</small>
                </span>
              </li>
            );
          })}
        </ol>

        <button type="button" className="pk-cta" style={{ width: '100%', height: 50, fontSize: 15.5 }} onClick={onStart}>
          Bắt đầu chọn ô
        </button>
      </section>
    </div>
  );
}
