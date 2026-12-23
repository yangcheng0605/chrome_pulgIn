/** 模块：解析通话时长上限并计算绝对截止倒计时，到期仅通知、不主动挂断。 */
function parseCallLimit(value) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return null;
  const seconds = Math.floor(Number(value));
  return Number.isSafeInteger(seconds) && seconds > 0 &&
    seconds <= Math.floor(Number.MAX_SAFE_INTEGER / 1000) ? seconds : null;
}

/** Presentation-only deadline. Expiry never hangs up or changes the SDK call state. */
function createCallLimitCountdown({ now = Date.now, onExpire = () => {} } = {}) {
  let deadline = null;
  let notified = false;
  function reset() { deadline = null; notified = false; }
  function remaining() {
    if (deadline === null) return null;
    const seconds = Math.max(0, Math.ceil((deadline - now()) / 1000));
    return seconds > 0 ? seconds : null;
  }
  return {
    reset,
    remaining,
    start(value) {
      reset();
      const seconds = parseCallLimit(value);
      const next = seconds === null ? null : now() + seconds * 1000;
      if (next !== null && Number.isSafeInteger(next)) deadline = next;
    },
    tick() {
      if (deadline !== null && now() >= deadline && !notified) {
        notified = true;
        onExpire();
      }
      return remaining();
    },
  };
}

module.exports = { parseCallLimit, createCallLimitCountdown };
