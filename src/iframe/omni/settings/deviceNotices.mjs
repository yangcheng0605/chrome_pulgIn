/** Keep successful removals recoverable across a settings remount. */
export function createDeviceNotices(storage, scope) {
  const key = scope ? `nxlink-omni-device-notice:${scope}` : '';
  let memory = [];
  let storageUsable = Boolean(key);

  function read() {
    if (!storageUsable) return memory;
    try {
      const saved = JSON.parse(storage.getItem(key) || '[]');
      return Array.isArray(saved) ? saved.filter(id => typeof id === 'string' && id) : [];
    } catch (_) {
      return memory;
    }
  }

  function write(ids) {
    memory = ids;
    if (storageUsable) {
      try {
        if (ids.length) storage.setItem(key, JSON.stringify(ids));
        else storage.removeItem(key);
      } catch (_) {
        storageUsable = false;
      }
    }
    return ids;
  }

  return {
    read,
    add: ids => write([...new Set([...read(), ...ids])]),
    acknowledge: ids => write(read().filter(id => !ids.includes(id))),
  };
}
