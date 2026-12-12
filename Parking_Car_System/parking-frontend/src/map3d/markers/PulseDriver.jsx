import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { PULSE_ENABLED } from './markerArt';

/** Nhịp vẽ cho vầng sáng nhấp nháy: ~30 khung/giây là đủ mượt cho một nhịp 2,4 s, đỡ tốn pin hơn 60. */
const PULSE_FRAME_MS = 33;

/**
 * Canvas chạy frameloop="demand"; vầng sáng cần vẽ đều nên chỉ khi có vầng sáng mới gắn component này.
 * Tôn trọng "giảm chuyển động" của hệ điều hành (khi đó vầng sáng đứng yên, không vẽ thêm khung nào).
 */
export default function PulseDriver() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!PULSE_ENABLED) return undefined;
    const id = setInterval(() => { if (!document.hidden) invalidate(); }, PULSE_FRAME_MS);
    return () => clearInterval(id);
  }, [invalidate]);
  return null;
}
