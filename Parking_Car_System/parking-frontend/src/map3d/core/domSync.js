/**
 * Đồng bộ phần tử HTML (nhãn nổi, la bàn…) với camera ở từng khung hình mà không re-render React.
 * Mỗi store bản đồ có một tập hàm cập nhật; <DomSyncDriver/> trong Canvas gọi chúng sau CameraRig.
 */
const registries = new WeakMap();

function registry(store) {
  let r = registries.get(store);
  if (!r) {
    r = { fns: new Set(), invalidate: null };
    registries.set(store, r);
  }
  return r;
}

/** Đăng ký hàm `fn(ctx)`; trả về hàm huỷ. Vẽ lại một khung để phần tử mới có vị trí ngay. */
export function addDomSync(store, fn) {
  const r = registry(store);
  r.fns.add(fn);
  r.invalidate?.();
  return () => r.fns.delete(fn);
}

export function setDomInvalidate(store, invalidate) {
  registry(store).invalidate = invalidate;
}

export function runDomSync(store, ctx) {
  for (const fn of registry(store).fns) fn(ctx);
}

const written = new WeakMap();

/**
 * Ghi style chỉ khi giá trị đổi – tránh làm trình duyệt tính lại bố cục vô ích. So với giá trị đã ghi
 * lần trước (không đọc lại el.style vì trình duyệt chuẩn hoá chuỗi, so sánh sẽ luôn lệch).
 */
export function setStyle(el, key, value) {
  let last = written.get(el);
  if (!last) written.set(el, (last = {}));
  if (last[key] === value) return;
  last[key] = value;
  el.style[key] = value;
}
