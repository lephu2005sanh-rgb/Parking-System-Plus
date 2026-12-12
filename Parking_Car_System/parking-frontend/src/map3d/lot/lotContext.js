import { parseLotContext } from './parseLotContext';

/** Khu xung quanh bãi FPT: tải lười (chỉ khi vào cấp bãi) và đọc một lần cho cả nền lẫn khối nhà. */
let pending = null;

export function loadLotContext() {
  if (!pending) pending = import('../data/fpt-context.html?raw').then((m) => parseLotContext(m.default));
  return pending;
}
