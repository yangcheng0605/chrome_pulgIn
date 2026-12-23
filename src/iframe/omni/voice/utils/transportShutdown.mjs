/** NxwCall invalidates synchronously and reports SIP teardown separately. */
export function disconnectPhone(sdk) {
  if (typeof sdk?.disconnect !== 'function') return Promise.resolve();
  if (!sdk.mySimpleUser) {
    try { return Promise.resolve(sdk.disconnect()); }
    catch (error) { return Promise.reject(error); }
  }
  const events = sdk.myEvents;
  return new Promise((resolve, reject) => {
    const finish = error => {
      events.off('disconnect', disconnected);
      events.off('error', failed);
      if (error) reject(error);
      else resolve();
    };
    const disconnected = reason => { if (reason === '') finish(); };
    const failed = error => finish(error || new Error('SIP disconnect failed'));
    events.on('disconnect', disconnected);
    events.on('error', failed);
    try { sdk.disconnect(); }
    catch (error) { finish(error); }
  });
}

export async function waitForRelease(release, timeout = 12000) {
  let timer;
  try {
    return await Promise.race([release, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Voice transport release timed out')), timeout);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
