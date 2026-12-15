// Đối chiếu bố cục bãi với quy chuẩn.
//
// Đã kiểm được (trích văn bản QCVN 13:2018/BXD – Gara ô tô, ban hành kèm Thông tư 12/2018/TT-BXD):
//   Điều 2.2.1.25: kích thước tối thiểu một chỗ đỗ xe là dài 5 m, rộng 2,3 m; chỗ đỗ cho xe của người
//   khuyết tật dùng xe lăn rộng 3,5 m.
// Chưa đối chiếu được văn bản gốc (chỉ là thông lệ / khuyến nghị thường gặp, ghi rõ là "khuyến nghị"):
//   bề rộng làn theo góc đỗ, độ dốc ramp, chiều cao thông thuỷ. Khi có văn bản gốc thì sửa ở đây.

export const QCVN13 = {
  name: 'QCVN 13:2018/BXD',
  minStallL: 5,
  minStallW: 2.3,
  accessibleW: 3.5,
};

/** Bề rộng làn khuyến nghị theo góc đỗ (thông lệ, CHƯA đối chiếu quy chuẩn). */
export const RECOMMENDED_AISLE = { 90: 6, 60: 4.5, 45: 4, 0: 3.5 };

function recommendedAisle(angle) {
  if (angle >= 75) return RECOMMENDED_AISLE[90];
  if (angle >= 52) return RECOMMENDED_AISLE[60];
  if (angle > 0) return RECOMMENDED_AISLE[45];
  return RECOMMENDED_AISLE[0];
}

/**
 * Kiểm tra thông số và (tuỳ chọn) các ô đã sinh / đọc từ CAD.
 * Trả về [{ level: 'ok' | 'error' | 'advice', text }]. 'error' = trái điều đã kiểm được của quy chuẩn.
 */
export function checkStandards({ stallW, stallL, aisle, angle } = {}, slots = []) {
  const out = [];
  const tol = 0.01;
  if (stallL != null) {
    out.push(stallL + tol >= QCVN13.minStallL
      ? { level: 'ok', text: `Dài ô ${stallL} m ≥ ${QCVN13.minStallL} m (điều 2.2.1.25)` }
      : { level: 'error', text: `Dài ô ${stallL} m < ${QCVN13.minStallL} m tối thiểu (điều 2.2.1.25)` });
  }
  if (stallW != null) {
    out.push(stallW + tol >= QCVN13.minStallW
      ? { level: 'ok', text: `Rộng ô ${stallW} m ≥ ${QCVN13.minStallW} m (điều 2.2.1.25)` }
      : { level: 'error', text: `Rộng ô ${stallW} m < ${QCVN13.minStallW} m tối thiểu (điều 2.2.1.25)` });
  }
  const acc = slots.filter((s) => s.accessible);
  const badAcc = acc.filter((s) => s.w + tol < QCVN13.accessibleW);
  if (acc.length) {
    out.push(badAcc.length
      ? { level: 'error', text: `${badAcc.length} ô xe lăn hẹp hơn ${QCVN13.accessibleW} m (điều 2.2.1.25)` }
      : { level: 'ok', text: `${acc.length} ô xe lăn rộng ${QCVN13.accessibleW} m (điều 2.2.1.25)` });
  } else if (slots.length) {
    out.push({ level: 'advice', text: 'Chưa có ô cho người khuyết tật dùng xe lăn' });
  }
  // Ô đọc từ CAD có thể có kích thước riêng từng ô
  const small = slots.filter((s) => !s.accessible && (s.w + tol < QCVN13.minStallW || s.l + tol < QCVN13.minStallL));
  if (small.length && (stallW == null || stallL == null)) {
    out.push({ level: 'error', text: `${small.length} ô nhỏ hơn ${QCVN13.minStallL} × ${QCVN13.minStallW} m (điều 2.2.1.25)` });
  } else if (slots.length && stallW == null) {
    out.push({ level: 'ok', text: `Mọi ô ≥ ${QCVN13.minStallL} × ${QCVN13.minStallW} m (điều 2.2.1.25)` });
  }
  if (aisle != null && angle != null) {
    const rec = recommendedAisle(angle);
    out.push(aisle + tol >= rec
      ? { level: 'ok', text: `Làn ${aisle} m (khuyến nghị ≥ ${rec} m, chưa đối chiếu quy chuẩn)` }
      : { level: 'advice', text: `Làn ${aisle} m hẹp hơn mức khuyến nghị ${rec} m (chưa đối chiếu quy chuẩn)` });
  }
  return out;
}
