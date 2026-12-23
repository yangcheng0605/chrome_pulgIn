import { createOperationId } from "./uuid.mjs";

// Re-exported for backward compatibility; new code should import from src/utils/uuid.mjs.
export { createOperationId };

const errorPrefix = "setting.chat.idnex.manual-translation-";
const keyFor = (context, id) => JSON.stringify([context.tenantId, context.conversationId, String(id)]);
const contextKey = context => JSON.stringify([context.tenantId, context.conversationId, context.targetLanguage, context.ready]);
const retryableAdmissionCodes = new Set([25001, 25004, 25010, 25011, 25020, 25099]);

function errorKey(code) {
  if (code === 25001) return `${errorPrefix}disabled`;
  if (code === 25010) return `${errorPrefix}quota`;
  if (code === 25020) return `${errorPrefix}in-progress`;
  if (code === 25022) return `${errorPrefix}expired`;
  return `${errorPrefix}failed`;
}

/** Page-local manual results are the first display source for NXA-1950/1951.
 * Nothing here persists results, changes messages/drafts, or sends a message.
 * Context identifiers are exclusively browser response fences, never API claims.
 */
export function createManualTranslation({ request, getMessage, onError = () => {}, onChange = () => {},
  crypto = globalThis.crypto, delay = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  let context = {};
  let generation = 0;
  let disposed = false;
  const entries = new Map();
  const results = new Map();

  const setContext = next => {
    const normalized = { ...next, tenantId: String(next.tenantId || ""), conversationId: String(next.conversationId || "") };
    if (contextKey(normalized) !== contextKey(context)) generation++;
    context = normalized;
    onChange();
  };
  const stateFor = message => {
    const key = keyFor(context, message.id);
    const entry = entries.get(key);
    const result = results.get(key);
    const matching = entry?.generation === generation && entry.payload.content === message.content;
    return {
      loading: matching && !!entry.running,
      result: result?.sourceContent === message.content ? result : null,
      error: matching ? entry.error : null,
    };
  };
  const isCurrent = entry => {
    const current = getMessage(entry.snapshot.messageId);
    return !disposed && entry.generation === generation && entries.get(entry.key) === entry &&
      current && String(current.id) === entry.snapshot.messageId && current.content === entry.payload.content;
  };
  const execute = async entry => {
    try {
      let response = await request(entry.payload);
      if (response?.data?.code === 25020 && !entry.autoRetryUsed) {
        entry.autoRetryUsed = true;
        await delay(400);
        if (!isCurrent(entry)) return { status: "stale" };
        response = await request(entry.payload);
      }
      if (!isCurrent(entry)) return { status: "stale" };
      const envelope = response?.data;
      if (envelope?.code !== 0) {
        entry.retryable = !Number.isInteger(envelope?.code) || retryableAdmissionCodes.has(envelope.code);
        entry.error = errorKey(envelope?.code);
        onError(entry.error);
        return { status: "failed", code: envelope?.code };
      }
      const result = envelope.data;
      if (result?.operation_id !== entry.payload.operation_id || result?.target_language !== entry.payload.target_language ||
          result?.outcome !== "succeeded" || typeof result?.translated_content !== "string" || !result.translated_content.trim()) {
        entry.retryable = true; // Malformed/uncertain response: only replay this operation.
        entry.error = errorKey();
        onError(entry.error);
        return { status: "failed" };
      }
      entry.retryable = false;
      results.set(entry.key, Object.freeze({ content: result.translated_content, targetLanguage: entry.payload.target_language, sourceContent: entry.payload.content }));
      return { status: "succeeded" };
    } catch (_) {
      if (!isCurrent(entry)) return { status: "stale" };
      entry.retryable = true; // HTTP failures cannot prove the server did not complete.
      entry.error = errorKey();
      onError(entry.error);
      return { status: "failed" };
    } finally {
      entry.running = false;
      onChange();
    }
  };
  const translate = message => {
    if (disposed) return Promise.resolve({ status: "stale" });
    if (!context.ready || !context.tenantId || !context.conversationId || !context.targetLanguage ||
        !message?.id || typeof message.content !== "string" || !message.content.trim()) {
      onError(`${errorPrefix}unavailable`);
      return Promise.resolve({ status: "unavailable" });
    }
    const key = keyFor(context, message.id);
    let entry = entries.get(key);
    const sameIntent = entry?.generation === generation && entry.payload.content === message.content &&
      entry.payload.target_language === context.targetLanguage;
    if (sameIntent && entry.running) return entry.promise;
    if (!sameIntent || !entry.retryable) {
      let operationId;
      try { operationId = createOperationId(crypto); } catch (_) {
        onError(`${errorPrefix}unavailable`);
        return Promise.resolve({ status: "unavailable" });
      }
      entry = {
        key, generation, autoRetryUsed: false,
        snapshot: Object.freeze({ tenantId: context.tenantId, conversationId: context.conversationId, messageId: String(message.id) }),
        payload: Object.freeze({ operation_id: operationId, purpose: "explicit", content: message.content, target_language: context.targetLanguage }),
      };
      entries.set(key, entry);
    }
    entry.error = null;
    entry.running = true;
    entry.promise = execute(entry);
    onChange();
    return entry.promise;
  };
  return { setContext, stateFor, translate, dispose: () => { disposed = true; generation++; entries.clear(); results.clear(); } };
}
