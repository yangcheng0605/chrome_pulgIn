/** 模块：按身份收集和持久化消息中心记录，规范级别、去重及日志脱敏。 */
const MAX_MESSAGES = 100;
const DEDUPE_WINDOW = 5000;
const sensitiveKey = /token|authorization|password|secret|cookie|credential|api.?key/i;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value) => String(value ?? '').slice(0, 12000)
  .replace(/Bearer\s+[^\s"',;]+/gi, 'Bearer [redacted]')
  .replace(/([?&](?:token|access_token|usertoken|authorization|password|secret)=)[^&#\s]*/gi, '$1[redacted]');

/** Diagnostic details never need request headers or authentication credentials. */
export function sanitizeDetails(value, depth = 0, seen = new Set()) {
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') return cleanText(value);
  if (typeof value !== 'object') return undefined;
  if (depth >= 6 || seen.has(value)) return '[…]';
  seen.add(value);
  const result = Array.isArray(value)
    ? value.slice(0, 50).map((item) => sanitizeDetails(item, depth + 1, seen))
    : Object.fromEntries(Object.entries(value).slice(0, 50).map(([key, item]) => [
      key, sensitiveKey.test(key) ? '[redacted]' : sanitizeDetails(item, depth + 1, seen),
    ]));
  seen.delete(value);
  return result;
}

export function normalizeCenterMessage(input, now = Date.now) {
  if (!object(input)) return null;
  const body = object(input.message) ? input.message : input;
  const rawContent = body.content ?? body.message ?? input.content ?? '';
  let details = input.detailsRaw ?? (object(rawContent) || Array.isArray(rawContent) ? rawContent : null);
  let content = typeof rawContent === 'object' ? '' : cleanText(rawContent);
  if (typeof rawContent === 'string' && /^[\[{]/.test(rawContent.trim())) {
    try { details = details ?? JSON.parse(rawContent); content = ''; } catch (_) { /* Keep plain text. */ }
  }
  // Preserve the PC diagnostic envelope, excluding secrets, rather than PC global identity.
  if (details == null && input.message_type === 'notification') details = input;
  const timestamp = Number(input.create_time ?? input.time);
  const source = String(input.source || 'websocket').toLowerCase();
  const level = String(body.level || input.level || 'error').toLowerCase();
  const record = {
    id: cleanText(input.message_id ?? input.id ?? ''),
    time: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : now(),
    source,
    method: String(input.method || 'alert').toLowerCase(),
    level: level === 'warning' ? 'warn' : level,
    title: cleanText(body.title ?? input.title ?? ''),
    content,
    traceId: cleanText(body.trace_id ?? input.trace_id ?? input.traceId ?? ''),
    detailsRaw: sanitizeDetails(details),
    count: Math.max(1, Math.floor(Number(input.count) || 1)),
  };
  // Distinct object diagnostics must not collapse merely because their text is empty.
  const keyDetails = object(record.detailsRaw) && record.detailsRaw.message_type === 'notification'
    ? Object.fromEntries(Object.entries(record.detailsRaw).filter(([key]) => !['create_time', 'time', 'message_id', 'id'].includes(key)))
    : record.detailsRaw;
  // Envelope timestamps and message IDs must not defeat the PC 5-second grouping rule.
  record.dedupeKey = JSON.stringify([
    record.method, record.source, record.level, record.title, record.content, record.traceId,
    keyDetails,
  ]);
  return record;
}

export function createMessageCenter({ state = {}, storage, now = Date.now } = {}) {
  let identity = '';
  let tenantId = '';
  let disposed = false;
  let generation = 0;
  const currentScope = () => `${identity}@${generation}`;
  const initialize = () => Object.assign(state, { messages: [], hasUnread: false, visible: false });
  initialize();
  const cacheKey = () => `iframe-omni-message-center:v2:${identity}`;
  const persist = () => {
    if (!identity) return;
    try { storage?.setItem(cacheKey(), JSON.stringify({ messages: state.messages, hasUnread: state.hasUnread })); }
    catch (_) { /* The live center remains usable when storage is full or blocked. */ }
  };
  function setIdentity(context = {}) {
    const fields = [context.origin, context.tenantId, context.userId];
    const next = fields.every(value => value != null && String(value) !== '')
      ? fields.map(encodeURIComponent).join(':') : '';
    if (next === identity || disposed) return;
    generation++;
    identity = next;
    tenantId = String(context.tenantId ?? '');
    initialize();
    if (!identity) return;
    try {
      const cached = JSON.parse(storage?.getItem(cacheKey()) || 'null');
      if (Array.isArray(cached?.messages)) {
        state.messages = cached.messages.slice(0, MAX_MESSAGES).map((item) => {
          const normalized = normalizeCenterMessage(item, now);
          if (normalized && typeof item.dedupeKey === 'string') normalized.dedupeKey = cleanText(item.dedupeKey);
          return normalized;
        }).filter(Boolean);
        state.hasUnread = !!cached.hasUnread && state.messages.length > 0;
      }
    } catch (_) { /* Invalid cache does not block the workbench. */ }
  }
  function append(input, scope = currentScope()) {
    if (disposed || !identity || scope !== currentScope()) return false;
    const record = normalizeCenterMessage(input, now);
    if (!record) return false;
    const list = [...state.messages];
    const index = list.findIndex((item) => item.dedupeKey === record.dedupeKey && Math.abs(record.time - item.time) <= DEDUPE_WINDOW);
    if (index >= 0) {
      const previous = list.splice(index, 1)[0];
      list.unshift({ ...previous, time: record.time, count: previous.count + 1 });
    } else {
      record.id = record.id || `iframe-notice-${record.time}-${++sequence}`;
      list.unshift(record);
    }
    state.messages = list.slice(0, MAX_MESSAGES);
    state.hasUnread = !state.visible;
    persist();
    return true;
  }
  let sequence = 0;
  return {
    state,
    setIdentity,
    captureScope: currentScope,
    appendNotification(event, scope = currentScope()) {
      if (event?.message_type !== 'notification') return false;
      if (event.tenant_id != null && String(event.tenant_id) !== tenantId) return false;
      return append({ ...event, source: 'websocket' }, scope);
    },
    appendClientStatus(detail, scope = currentScope()) {
      return append({ ...detail, method: 'client', source: detail?.source || 'js' }, scope);
    },
    appendRuntimeError(error, scope = currentScope()) {
      return append({ method: 'alert', source: 'js', level: 'error', title: error?.name || 'Error', content: error?.message || '', detailsRaw: null }, scope);
    },
    open() {
      if (disposed || !identity) return;
      state.visible = true;
      state.hasUnread = false;
      persist();
    },
    close() { state.visible = false; },
    clear() {
      try { if (identity) storage?.removeItem(cacheKey()); } catch (_) { /* Clear live data regardless. */ }
      initialize();
      generation++;
      identity = '';
      tenantId = '';
    },
    dispose() { disposed = true; initialize(); identity = ''; },
  };
}
