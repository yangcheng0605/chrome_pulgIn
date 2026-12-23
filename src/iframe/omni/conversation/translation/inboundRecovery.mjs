const MAX_RECOVERY_IDS = 100;
const RETRY_MIN_DELAY = 200;
const RETRY_MAX_DELAY = 500;
const retryableHttpStatus = new Set([408, 429]);

const nonEmptyString = value => typeof value === "string" && value.trim().length > 0;
const contextKey = context => JSON.stringify([context.tenantId, context.userId, context.conversationId, context.enabled === true]);

function isRetryableTransportError(error) {
  if (!error) return true; // Network failure without a response: uncertain outcome.
  const status = error.response?.status;
  if (!status) return true; // Timeout or connection error.
  return retryableHttpStatus.has(status) || status >= 500;
}

/** Non-blocking recovery of already-produced inbound translations for a loaded page.
 * Nothing here hides, delays, or rewrites original messages; failures stop after one
 * bounded retry and the page keeps rendering without recovered translations.
 * Context identifiers are exclusively browser response fences, never API claims.
 */
export function createInboundRecovery({ request, onRecovered = () => {}, onDiagnostic = () => {}, onChange = () => {},
  clock = () => Date.now(), delay = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  let context = {};
  let generation = 0;
  let disposed = false;
  const inflight = new Map();

  const setContext = next => {
    const normalized = {
      tenantId: String(next?.tenantId || ""),
      userId: String(next?.userId || ""),
      conversationId: String(next?.conversationId || ""),
      enabled: next?.enabled === true,
    };
    if (contextKey(normalized) !== contextKey(context)) generation++;
    context = normalized;
  };
  const scopedIds = messageIds => {
    const seen = new Set();
    const ids = [];
    for (const id of messageIds || []) {
      if (typeof id !== "string" || !nonEmptyString(id) || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      if (ids.length >= MAX_RECOVERY_IDS) break;
    }
    return ids;
  };
  const mergeResults = results => {
    const recovered = [];
    for (const item of results || []) {
      if (item?.found !== true || !nonEmptyString(item.message_id)) continue;
      recovered.push({
        message_id: item.message_id,
        content: typeof item.translated_content === "string" ? item.translated_content : "",
        targetLanguage: typeof item.target_language === "string" ? item.target_language : "",
      });
    }
    if (recovered.length) onRecovered(recovered);
  };
  const execute = async (snapshotGeneration, conversationId, ids, attempt) => {
    let response;
    try {
      response = await request({ conversation_id: conversationId, items: ids.map(message_id => ({ message_id })) });
    } catch (error) {
      if (disposed || snapshotGeneration !== generation) return;
      if (attempt === 0 && isRetryableTransportError(error)) {
        await delay(RETRY_MIN_DELAY + Math.floor(Math.random() * (RETRY_MAX_DELAY - RETRY_MIN_DELAY + 1)));
        if (disposed || snapshotGeneration !== generation) return;
        return execute(snapshotGeneration, conversationId, ids, 1);
      }
      onDiagnostic(`transport:${error?.response?.status || error?.message || "network"}`);
      return;
    }
    if (disposed || snapshotGeneration !== generation) return;
    const envelope = response?.data;
    if (!envelope || typeof envelope !== "object" || !Number.isInteger(envelope.code)) {
      onDiagnostic("malformed-envelope");
      return;
    }
    if (envelope.code === 25041 && attempt === 0) {
      await delay(RETRY_MIN_DELAY + Math.floor(Math.random() * (RETRY_MAX_DELAY - RETRY_MIN_DELAY + 1)));
      if (disposed || snapshotGeneration !== generation) return;
      return execute(snapshotGeneration, conversationId, ids, 1);
    }
    if (envelope.code !== 0) {
      onDiagnostic(`business:${envelope.code}`);
      return;
    }
    mergeResults(envelope.data?.results);
  };
  const recover = messageIds => {
    if (disposed) return Promise.resolve({ status: "disposed" });
    if (!context.enabled || !context.tenantId || !context.userId || !context.conversationId) {
      return Promise.resolve({ status: "unavailable" });
    }
    const ids = scopedIds(messageIds);
    if (!ids.length) return Promise.resolve({ status: "skipped" });
    const key = `${generation}:${contextKey(context)}:${JSON.stringify(ids)}`;
    if (inflight.has(key)) return inflight.get(key);
    const snapshotGeneration = generation;
    const promise = execute(snapshotGeneration, context.conversationId, ids, 0).finally(() => {
      // 旧 generation 的清理不得删除新 generation 的在途请求。
      if (inflight.get(key) === promise) inflight.delete(key);
      onChange();
    });
    inflight.set(key, promise);
    onChange();
    return promise;
  };
  return {
    setContext,
    recover,
    pendingCount: () => inflight.size,
    dispose: () => { disposed = true; generation++; inflight.clear(); },
  };
}
