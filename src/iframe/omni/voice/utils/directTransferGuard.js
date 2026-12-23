import { computed, onBeforeUnmount, shallowRef } from 'vue';

const storagePrefix = 'omni-voice-direct-transfer:v1:';

export function useDirectTransferGuard({ origin, tenantId, agentId, call }) {
  const scope = [origin, tenantId, agentId].map(value => String(value ?? '').trim());
  const key = scope.every(Boolean) ? storagePrefix + JSON.stringify(scope) : '';
  const records = shallowRef([]);
  const unavailable = shallowRef(false);

  function read() {
    if (!key) return [];
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved) || saved.some(item => typeof item?.dialogId !== 'string' ||
        typeof item.conversationId !== 'string' || typeof item.ended !== 'boolean')) {
      throw new Error('Invalid Omni direct transfer record');
    }
    return saved;
  }

  function restore() {
    try {
      records.value = read();
      unavailable.value = false;
    } catch (_) {
      records.value = [];
      unavailable.value = true;
    }
  }

  function onStorage(event) {
    if (event.key === null || event.key === key) restore();
  }

  restore();
  window.addEventListener('storage', onStorage);
  onBeforeUnmount(() => window.removeEventListener('storage', onStorage));

  // A later platform event can correct the conversation linked to this SIP
  // dialog. A reconnect can also re-associate a known conversation with a new tag.
  const matches = (record, { conversationId, dialogId }) =>
    (dialogId && record.dialogId === dialogId) || (conversationId && record.conversationId === conversationId);
  const pending = computed(() => !!call.value && records.value.some(record =>
    !record.ended && matches(record, call.value)));

  function submit(write) {
    const { conversationId, dialogId } = call.value || {};
    if (!key || !conversationId || !dialogId) return 'blocked';

    try {
      const existing = read();
      if (existing.some(record => record.dialogId === dialogId ||
          (!record.ended && matches(record, { conversationId, dialogId })))) return 'blocked';
      localStorage.setItem(key, JSON.stringify([...existing, { conversationId, dialogId, ended: false }]));
    } catch (_) {
      return 'blocked';
    } finally {
      restore();
    }

    try {
      if (write() === true) return 'written';
    } catch (_) {
      // The write outcome is unknown. Keep the lock until the SIP leg ends.
      return 'unknown';
    }

    // A confirmed local rejection is safe to retry.
    try {
      const remaining = read().filter(record => record.dialogId !== dialogId);
      if (remaining.length) localStorage.setItem(key, JSON.stringify(remaining));
      else localStorage.removeItem(key);
      return 'not-written';
    } catch (_) {
      return 'unknown';
    } finally {
      restore();
    }
  }

  function end(dialogId) {
    if (!key || !dialogId) return;
    try {
      const current = read();
      if (!current.some(record => record.dialogId === dialogId && !record.ended)) return;
      localStorage.setItem(key, JSON.stringify(current.map(record =>
        record.dialogId === dialogId ? { ...record, ended: true } : record)));
    } catch (_) {
      // An unconfirmed release must not allow another transfer of this leg.
    } finally {
      restore();
    }
  }

  return { pending, unavailable, submit, end };
}
