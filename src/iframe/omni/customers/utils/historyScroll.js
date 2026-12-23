/** 模块：在历史记录分页及延迟媒体加载时保持客户的阅读位置。 */
/** Preserve the customer's reading position while delayed media changes height. */
export function createHistoryScroll({
  getBox,
  getContent,
  isVisible,
  ResizeObserverClass = globalThis.ResizeObserver,
}) {
  let observer;
  let disposed = false;
  let pinned = true;
  let anchor = null;
  let offset = 0;

  function capture() {
    const box = getBox();
    if (disposed || !box || !isVisible()) return;
    pinned = box.scrollHeight - box.clientHeight - box.scrollTop <= 32;
    const bounds = box.getBoundingClientRect?.();
    if (!bounds) return;
    anchor = [...(getContent()?.querySelectorAll('.history-item') || [])].find(
      (node) => node.getBoundingClientRect().bottom > bounds.top
    );
    offset = anchor ? anchor.getBoundingClientRect().top - bounds.top : 0;
  }
  function restore() {
    const box = getBox();
    if (disposed || !box || !isVisible()) return;
    if (pinned) box.scrollTop = box.scrollHeight;
    else if (anchor && getContent()?.contains(anchor)) {
      box.scrollTop +=
        anchor.getBoundingClientRect().top - box.getBoundingClientRect().top - offset;
    }
    capture();
  }
  function bottom() {
    pinned = true;
    restore();
  }
  function observe() {
    if (disposed || observer || !ResizeObserverClass || !getContent()) return;
    observer = new ResizeObserverClass(restore);
    observer.observe(getContent());
  }
  function dispose() {
    disposed = true;
    observer?.disconnect();
    anchor = null;
  }
  return { capture, restore, bottom, observe, dispose };
}
