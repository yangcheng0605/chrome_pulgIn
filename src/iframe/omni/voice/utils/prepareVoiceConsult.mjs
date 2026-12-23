export function prepareVoiceConsult(call, { signal, timeoutMs = 10000 } = {}) {
  const user = call?.mySimpleUser;
  const session = user?.activeSession;
  const events = call?.myEvents;
  if (!session || typeof user.isHeld !== 'function' || !events?.on || !events?.removeListener) {
    return Promise.resolve(false);
  }
  if (signal?.aborted) return Promise.resolve(false);
  if (!user.isHeld()) return Promise.resolve(true);

  return new Promise((resolve) => {
    let settled = false;
    let timer;
    const finish = (success) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      events.removeListener('onCallHold', onHold);
      signal?.removeEventListener('abort', onAbort);
      resolve(success && user.activeSession === session);
    };
    const onHold = (held) => finish(held === false);
    const onAbort = () => finish(false);
    events.on('onCallHold', onHold);
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish(false), timeoutMs);
    try {
      call.holdCall(false);
    } catch {
      finish(false);
    }
  });
}
