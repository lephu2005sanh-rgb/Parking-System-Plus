import { useEffect, useRef } from "react";

// Hai the <video> cung src nam chong len nhau. Khi video dang chay sap het
// (con <= FADE_MS), video con lai duoc seek ve dau va fade-in trong luc
// video cu fade-out — nguoi xem khong con thay diem nhay/giat khi video lap
// lai tu dau.
const FADE_MS = 1200;

export default function CrossfadeVideo({ src, className, objectPosition = "center" }) {
  const aRef = useRef(null);
  const bRef = useRef(null);
  const activeRef = useRef("a");
  const swappingRef = useRef(false);

  useEffect(() => {
    const a = aRef.current;
    const b = bRef.current;
    if (!a || !b) return;

    activeRef.current = "a";
    swappingRef.current = false;
    a.style.transition = "none";
    b.style.transition = "none";
    a.style.opacity = "1";
    b.style.opacity = "0";
    b.pause();
    b.currentTime = 0;

    let rafId;
    function tick() {
      const current = activeRef.current === "a" ? a : b;
      const next = activeRef.current === "a" ? b : a;
      const remaining = current.duration - current.currentTime;

      if (!swappingRef.current && Number.isFinite(remaining) && remaining <= FADE_MS / 1000) {
        swappingRef.current = true;
        next.currentTime = 0;
        next.play().catch(() => {});
        next.style.transition = `opacity ${FADE_MS}ms linear`;
        current.style.transition = `opacity ${FADE_MS}ms linear`;
        next.style.opacity = "1";
        current.style.opacity = "0";
      }

      if (swappingRef.current && current.ended) {
        current.pause();
        current.currentTime = 0;
        activeRef.current = activeRef.current === "a" ? "b" : "a";
        swappingRef.current = false;
      }

      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [src]);

  return (
    <div className={className}>
      <video
        ref={aRef}
        className="absolute inset-0 size-full object-cover"
        style={{ objectPosition }}
        autoPlay
        muted
        playsInline
        preload="auto"
        src={src}
      />
      <video
        ref={bRef}
        className="absolute inset-0 size-full object-cover"
        style={{ objectPosition, opacity: 0 }}
        muted
        playsInline
        preload="auto"
        src={src}
      />
    </div>
  );
}
