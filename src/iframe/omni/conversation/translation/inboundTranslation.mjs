import { parseInboundTranslationPatch } from "./inboundTranslationEvent.mjs";

const MAX_PENDING = 100;
const PENDING_TTL = 120000;

const identity = item => String(item?.message_id || "");
const contextKey = context => JSON.stringify([context.tenantId, context.userId, context.conversationId, !!context.enabled]);

function normalizeContext(context = {}) {
  return {
    tenantId: String(context.tenantId || ""),
    userId: String(context.userId || ""),
    conversationId: String(context.conversationId || ""),
    enabled: context.enabled === true,
  };
}

/** Holds only page-local inbound translation display state. Source records remain untouched. */
export function createInboundTranslation({ clock = () => Date.now(), getMessages = () => [], onChange = () => {}, onDiagnostic = () => {} } = {}) {
  let context = normalizeContext();
  let disposed = false;
  const pending = new Map();
  const results = new Map();

  const clear = () => { pending.clear(); results.clear(); onChange(); };
  const expire = () => {
    const now = clock();
    for (const [key, entry] of pending) if (now - entry.receivedAt >= PENDING_TTL) pending.delete(key);
  };
  const applyToVisible = (refMessageId, result) => {
    const rows = getMessages() || [];
    let found = false;
    for (const row of rows) {
      if (identity(row) === refMessageId) {
        results.set(refMessageId, result);
        found = true;
      }
    }
    return found;
  };
  const receive = patch => {
    const parsed = parseInboundTranslationPatch(patch);
    if (!parsed.result) { onDiagnostic(parsed.reason); return false; }
    const result = parsed.result;
    if (disposed || !context.enabled || !context.tenantId || !context.userId || !context.conversationId ||
        String(patch.tenant_id) !== context.tenantId || String(patch.to) !== context.userId || String(patch.conversation_id) !== context.conversationId) {
      return false;
    }
    expire();
    if (applyToVisible(result.refMessageId, result.result)) {
      pending.delete(result.refMessageId);
    } else {
      pending.delete(result.refMessageId);
      pending.set(result.refMessageId, { result: result.result, receivedAt: clock() });
      while (pending.size > MAX_PENDING) pending.delete(pending.keys().next().value);
    }
    onChange();
    return true;
  };
  const onMessagesChanged = () => {
    if (disposed) return;
    expire();
    let changed = false;
    for (const [key, entry] of pending) {
      if (applyToVisible(key, entry.result)) { pending.delete(key); changed = true; }
    }
    if (changed) onChange();
  };
  /** Merges read-only recovery hits (NXA-1951). Only visible rows adopt a recovered
   * result and an existing realtime result always wins; nothing becomes a synthetic patch. */
  const mergeRecovered = recovered => {
    if (disposed || !context.enabled || !context.tenantId || !context.userId || !context.conversationId) return false;
    let changed = false;
    for (const item of recovered || []) {
      const refMessageId = String(item?.message_id || "");
      if (!refMessageId || results.has(refMessageId)) continue;
      if (applyToVisible(refMessageId, Object.freeze({ content: item.content, targetLanguage: item.targetLanguage }))) changed = true;
    }
    if (changed) onChange();
    return changed;
  };
  const setContext = next => {
    const normalized = normalizeContext(next);
    if (contextKey(normalized) !== contextKey(context)) clear();
    context = normalized;
  };
  return {
    setContext,
    receive,
    onMessagesChanged,
    mergeRecovered,
    resultFor: item => results.get(identity(item)) || null,
    pendingCount: () => { expire(); return pending.size; },
    dispose: () => { disposed = true; clear(); },
  };
}
