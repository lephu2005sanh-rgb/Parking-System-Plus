/** View đang hiển thị (đã nội suy) của từng store – đọc từ mọi nơi mà không re-render. */
const liveViews = new WeakMap();

export function setLiveView(store, view) {
  liveViews.set(store, view);
}

export function getLiveView(store) {
  return liveViews.get(store) || store.getState().view;
}
