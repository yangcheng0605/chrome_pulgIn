/** 模块：按 PC 语义缓存纯语音 ACW 卡片，管理倒计时、快照合并和到期清理。 */
const {
  normalizeChannelList,
  isMultiChannel,
  isVoiceConversationEntity,
} = require('./omniChannelUtils');
const {
  buildVoiceAcwConfigPatch,
  buildVoiceAcwPatch,
  normalizeVoiceAcwStorage,
  isEarlierVoiceStatus,
  isVoiceAcwInterruptStatus,
  shouldRemoveVoiceAcwConversation,
} = require('./voiceAcwConversationCache');

function isPureVoice(item) {
  return (
    !!item?.conversation_id &&
    !item.isHistoryConversation &&
    item.__itemType !== 'task' &&
    !isMultiChannel(item.channel) &&
    !isMultiChannel(item.sub_channel) &&
    isVoiceConversationEntity(item)
  );
}
/** PC ACW semantics in an iframe/account-scoped cache. No SDK or host callbacks. */
function createVoiceAcw({
  getContext,
  storage,
  onChange = () => {},
  onRemove = () => {},
  now = Date.now,
  setTimeout: schedule = setTimeout,
  clearTimeout: cancel = clearTimeout,
  setInterval: repeat = setInterval,
  clearInterval: stopRepeat = clearInterval,
}) {
  const cache = new Map(),
    timers = new Map(),
    seen = new Set();
  let scope,
    key = '',
    restored = false,
    suspended = false,
    disposed = false,
    tick = null;
  function stopTimers() {
    for (const timer of timers.values()) cancel(timer);
    timers.clear();
    if (tick !== null) stopRepeat(tick);
    tick = null;
  }
  function removeStorage() {
    try {
      if (key) storage?.removeItem(key);
    } catch (_) {
      /* optional cache */
    }
  }
  function sync() {
    const owner = getContext();
    if (scope === undefined && !owner.enabled) return owner;
    if (scope !== owner.scope) {
      if (scope !== undefined) {
        stopTimers();
        cache.clear();
        seen.clear();
        removeStorage();
        restored = true;
      }
      scope = owner.scope;
      key = `iframe_voice_acw_v1:${JSON.stringify([
        String(owner.origin || ''),
        String(owner.tenantId || ''),
        String(owner.agentId || ''),
      ])}`;
    }
    return owner;
  }
  function eligible(entry) {
    return (
      entry?.memberExited === true &&
      entry.acw === true &&
      isPureVoice(entry.conversation) &&
      Number(entry.expireAt) > now()
    );
  }
  function persist() {
    const entries = [...cache.values()].filter(eligible);
    try {
      if (!entries.length) removeStorage();
      else if (key) storage?.setItem(key, JSON.stringify(entries));
    } catch (_) {
      /* storage availability must not affect live cards */
    }
  }
  function drop(id, removeCard = false) {
    const entry = cache.get(id);
    const timer = timers.get(id);
    if (timer != null) cancel(timer);
    timers.delete(id);
    cache.delete(id);
    if (removeCard) onRemove(id, { acw: entry?.acw === true });
  }
  function prune() {
    for (const [id, entry] of cache)
      if (entry.memberExited && entry.acw && Number(entry.expireAt) <= now()) drop(id, true);
  }
  function updateTimers() {
    if (disposed || suspended) return;
    const captured = scope;
    for (const [id, entry] of cache) {
      if (!eligible(entry) || timers.has(id)) continue;
      timers.set(
        id,
        schedule(() => {
          if (disposed || suspended) return;
          if (getContext().scope !== captured) {
            sync();
            return;
          }
          timers.delete(id);
          const current = cache.get(id);
          if (current?.memberExited && current.acw && Number(current.expireAt) <= now())
            drop(id, true);
          persist();
          updateTimers();
          onChange();
        }, Math.max(0, entry.expireAt - now()))
      );
    }
    if ([...cache.values()].some(eligible)) {
      if (tick === null)
        tick = repeat(() => {
          if (disposed || suspended) return;
          if (getContext().scope !== captured) {
            sync();
            return;
          }
          prune();
          persist();
          updateTimers();
          onChange();
        }, 1000);
    } else if (tick !== null) {
      stopRepeat(tick);
      tick = null;
    }
  }
  function decorate(entry, item = entry.conversation) {
    const seconds = Math.max(0, Math.ceil((entry.expireAt - now()) / 1000));
    return {
      ...entry.conversation,
      ...item,
      __voiceAcw: true,
      __voiceAcwEnded: true,
      __voiceAcwExpireAt: entry.expireAt,
      __voiceAcwRemainingText: `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
        seconds % 60
      ).padStart(2, '0')}`,
    };
  }
  function mergeSnapshot(items = []) {
    if (disposed) return items;
    const byId = new Map(
      items.filter((x) => x?.conversation_id).map((x) => [String(x.conversation_id), x])
    );
    for (const [id, entry] of cache) {
      const item = byId.get(id);
      if (item && !isPureVoice(item)) {
        drop(id);
        continue;
      }
      if (item) entry.conversation = item;
    }
    const retained = [...cache.values()].filter(eligible);
    const retainedIds = new Set(retained.map((entry) => entry.conversationId));
    persist();
    updateTimers();
    return [
      ...retained.map((entry) =>
        decorate(entry, byId.get(entry.conversationId) || entry.conversation)
      ),
      ...items.filter((item) => !retainedIds.has(String(item.conversation_id))),
    ];
  }
  function receive(event, items = []) {
    if (disposed || suspended) return false;
    const owner = sync();
    if (
      !owner.enabled ||
      event?.message_type !== 'event' ||
      event.status === 'error' ||
      (event.tenant_id != null && String(event.tenant_id) !== String(owner.tenantId)) ||
      (event.to != null && event.to !== '' && String(event.to) !== String(owner.agentId))
    )
      return false;
    const channels =
      [event.channel, event.message?.channel].map(normalizeChannelList).find((x) => x.length) || [];
    // PC also accepts agent-wide voice status without a channel/CID (e.g. READY).
    // Member exits still need explicit voice identity; digital status never clears ACW.
    if (channels.length ? !channels.every((x) => x === 'voice') : event.method !== 'agent-status')
      return false;
    const eventId = event.message_id ? `${event.method}:${event.message_id}` : '';
    if (eventId && seen.has(eventId)) return false;
    const body = event.message || {};
    const id = String(event.conversation_id || body.conversation_id || '');
    if (
      event.conversation_id &&
      body.conversation_id &&
      String(event.conversation_id) !== String(body.conversation_id)
    )
      return false;
    const item = items.find((x) => String(x.conversation_id) === id);
    if (item && !isPureVoice(item)) {
      drop(id);
      persist();
      updateTimers();
      return false;
    }
    if (item?.tenant_id != null && String(item.tenant_id) !== String(owner.tenantId)) return false;
    if (
      event.customer_id &&
      item?.customer_id &&
      String(event.customer_id) !== String(item.customer_id)
    )
      return false;
    if (event.method === 'agent-status') {
      if (String(body.agent_id || '') !== String(owner.agentId)) return false;
      if (isVoiceAcwInterruptStatus(body.status))
        for (const [oldId, entry] of cache) if (entry.acw === true) drop(oldId, true);
      if (!id) {
        if (body.status && body.status !== 'ACW')
          for (const [oldId, entry] of cache) if (entry.acw === true) drop(oldId, true);
      } else if (body.status === 'ACTIVE') {
        cache.set(id, {
          ...cache.get(id),
          ...buildVoiceAcwConfigPatch({ conversationId: id, statusMessage: body }),
          conversation: item || cache.get(id)?.conversation || null,
        });
      } else if (body.status === 'ACW') {
        const previous = cache.get(id) || {};
        const patch = buildVoiceAcwPatch({
          conversationId: id,
          statusMessage: body,
          acwConfig: previous,
          now: previous.acw ? previous.acwStartTime : now(),
        });
        if (patch)
          cache.set(id, {
            ...previous,
            ...patch,
            conversation: item || previous.conversation || null,
          });
      } else if (shouldRemoveVoiceAcwConversation(body.status, cache.get(id))) drop(id, true);
    } else if (
      event.method === 'member-exit' &&
      body.role === 'agent' &&
      String(body.id) === String(owner.agentId) &&
      id
    ) {
      const previous = cache.get(id) || {};
      if (!item && !cache.has(id)) return false;
      const entry = {
        ...previous,
        conversationId: id,
        conversation: item || previous.conversation,
        memberExited: true,
      };
      cache.set(id, entry);
      if ((entry.acw && Number(entry.expireAt) <= now()) || (!entry.acw && !entry.acwEnabled))
        drop(id, true);
    } else return false;
    if (eventId) {
      seen.add(eventId);
      if (seen.size > 1000) seen.delete(seen.values().next().value);
    }
    prune();
    persist();
    updateTimers();
    onChange();
    return true;
  }
  function resume() {
    if (disposed) return;
    const owner = sync();
    suspended = false;
    if (!owner.enabled) return;
    if (!restored) {
      restored = true;
      let saved = [];
      try {
        saved = JSON.parse(storage?.getItem(key) || '[]');
      } catch (_) {
        /* invalid cache */
      }
      for (const entry of normalizeVoiceAcwStorage(saved, now())) {
        if (
          eligible(entry) &&
          (entry.conversation.tenant_id == null ||
            String(entry.conversation.tenant_id) === String(owner.tenantId))
        )
          cache.set(entry.conversationId, entry);
      }
    }
    prune();
    persist();
    updateTimers();
    onChange();
  }
  function suspend() {
    persist();
    suspended = true;
    stopTimers();
  }
  function clear() {
    stopTimers();
    cache.clear();
    seen.clear();
    removeStorage();
  }
  return {
    receive,
    isEarlierThanAcw(status) {
      return [...cache.values()].some(entry => entry.acw && entry.expireAt > now() &&
        isEarlierVoiceStatus(status, { status_version: entry.acwStatusVersion, status_start_time_ms: entry.acwStatusStartTime }));
    },
    mergeSnapshot,
    sync,
    resume,
    suspend,
    clear,
    dispose() {
      if (disposed) return;
      suspend();
      disposed = true;
      cache.clear();
      seen.clear();
    },
  };
}
module.exports = { createVoiceAcw, isPureVoice };
