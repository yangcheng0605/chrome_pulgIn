const storageKey = 'nxlink-omni-team-transition';

export function teamId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).trim();
}

export async function identityKey({ token, origin, deviceId }) {
  const input = new TextEncoder().encode(JSON.stringify([token, origin, deviceId]));
  const digest = await crypto.subtle.digest('SHA-256', input);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Store only a credential fingerprint and the confirmed target across popup reloads. */
export function createTeamTransition(storage) {
  let confirmed;
  async function prepare(identity, userId, tenantId) {
    const target = { identity: await identityKey(identity), userId: teamId(userId), tenantId: teamId(tenantId) };
    if (!target.userId || !target.tenantId) throw new TypeError('Missing team context');
    return target;
  }
  async function read(identity) {
    let saved;
    try { saved = JSON.parse(storage.getItem(storageKey) || 'null'); } catch (_) { /* invalid checkpoint */ }
    const targets = [confirmed, saved].filter(target =>
      target?.identity && teamId(target.tenantId) && teamId(target.userId));
    if (!targets.length) return null;
    const key = await identityKey(identity);
    return targets.find(target => target.identity === key) || null;
  }
  function confirm(target) {
    confirmed = target;
    try { storage.setItem(storageKey, JSON.stringify(target)); } catch (_) { /* retain the in-memory recovery path */ }
  }
  function clear(target) {
    if (confirmed?.identity === target.identity && confirmed.tenantId === target.tenantId) confirmed = undefined;
    try {
      const saved = JSON.parse(storage.getItem(storageKey) || 'null');
      if (saved?.identity === target.identity && saved.tenantId === target.tenantId) storage.removeItem(storageKey);
    } catch (_) { /* storage may be unavailable */ }
  }
  return { prepare, read, confirm, clear };
}

export async function restoreTeamSession(target, { refreshAuth, readSession, isCurrent }) {
  const auth = await refreshAuth();
  if (!isCurrent()) return null;
  if (auth?.data?.code !== 0) throw new Error('Omni authentication refresh failed');
  const session = await readSession();
  if (!isCurrent()) return null;
  const user = session?.data?.userInfo;
  if (session?.code !== 0 || teamId(user?.id) !== target.userId ||
      teamId(user?.defaultTenantId) !== target.tenantId || ![0, 1, '0', '1'].includes(user?.useNewSystem)) {
    throw new Error('The refreshed identity does not match the selected team');
  }
  return session;
}
