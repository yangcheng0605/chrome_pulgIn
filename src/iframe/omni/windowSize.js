const minimumContent = { width: 320, height: 640 };
const baselineKey = 'omni-workbench-window';
let updates = Promise.resolve();
let cancelDeferredResize;
let pendingResize;

function resizeWhenRestored(windowId, request) {
  const retry = () => {
    if (pendingResize === request) void syncWorkbenchWindow(windowId, request.omni);
  };
  const onBoundsChanged = popup => {
    if (popup.id === windowId && popup.state === 'normal') retry();
  };
  const onFocusChanged = id => { if (id === windowId) retry(); };
  chrome.windows.onBoundsChanged.addListener(onBoundsChanged);
  chrome.windows.onFocusChanged.addListener(onFocusChanged);
  cancelDeferredResize = () => {
    chrome.windows.onBoundsChanged.removeListener(onBoundsChanged);
    chrome.windows.onFocusChanged.removeListener(onFocusChanged);
    cancelDeferredResize = undefined;
  };
}

export function syncWorkbenchWindow(windowId, omni) {
  const request = { omni };
  pendingResize = request;
  updates = updates.then(async () => {
    if (pendingResize !== request) return;
    cancelDeferredResize?.();
    if (windowId == null) return;
    const stored = sessionStorage.getItem(baselineKey);
    if (!omni && !stored) return;
    const popup = await chrome.windows.get(windowId);
    if (popup.type !== 'popup') return;
    if (popup.state !== 'normal') return resizeWhenRestored(windowId, request);
    if (!omni) {
      await chrome.windows.update(windowId, JSON.parse(stored));
      sessionStorage.removeItem(baselineKey);
      return;
    }
    if (stored) return;
    const { width, height, left, top } = popup;
    const { availWidth, availHeight, availLeft = 0, availTop = 0 } = window.screen;
    const nextWidth = Math.min(availWidth, width + Math.max(0, minimumContent.width - window.innerWidth));
    const nextHeight = Math.min(availHeight, height + Math.max(0, minimumContent.height - window.innerHeight));
    if (nextWidth <= width && nextHeight <= height) return;
    await chrome.windows.update(windowId, {
      width: Math.max(width, nextWidth),
      height: Math.max(height, nextHeight),
      ...(nextWidth > width && { left: Math.max(availLeft, Math.min(left, availLeft + availWidth - nextWidth)) }),
      ...(nextHeight > height && { top: Math.max(availTop, Math.min(top, availTop + availHeight - nextHeight)) }),
    });
    sessionStorage.setItem(baselineKey, JSON.stringify({ width, height }));
  }).catch(() => { });
  return updates;
}
