/** 模块：协调翻译发送和确认流程，保留失败草稿并阻止过期提交。 */
import { createOperationId } from './uuid.mjs';

const retryable = new Set([25001, 25004, 25010, 25011, 25020, 25099]);
const keyFor = (context) => JSON.stringify([context.key, context.targetLanguage]);
const errorFor = (code) => {
  if (code === 25001) return 'translation.errors.disabled';
  if ([25010, 25011].includes(code)) return 'translation.errors.quota';
  if (code === 25002) return 'translation.sendLanguageInvalid';
  if (code === 25003) return 'translation.sendTooLong';
  if (code === 25022) return 'translation.errors.expired';
  return 'translation.sendFailed';
};

/** PC Toolkit explicit-operation contract, adapted to the iframe's local dispatch.
 * A paid result stays page-local until the existing sender writes it. This helper
 * never creates message statuses, polls receipts or automatically re-sends text.
 */
export function createSendTranslation({
  getContext,
  request,
  onIssue = () => {},
  crypto = globalThis.crypto,
  delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  let entry = null;
  let generation = 0;
  let disposed = false;
  const invalidate = () => {
    generation++;
    entry = null;
  };
  const active = (candidate) =>
    !disposed &&
    entry === candidate &&
    candidate.generation === generation &&
    candidate.key === keyFor(getContext());
  async function execute(candidate) {
    try {
      if (!active(candidate) || !getContext().ready) return null;
      let response = await request(candidate.payload);
      if (!active(candidate)) return null;
      if (response?.data?.code === 25020 && !candidate.replayed) {
        candidate.replayed = true;
        await delay(400);
        if (!active(candidate)) return null;
        response = await request(candidate.payload);
        if (!active(candidate)) return null;
      }
      const value = response?.data?.code === 0 ? response.data.data : null;
      if (
        !value ||
        value.operation_id !== candidate.payload.operation_id ||
        value.outcome !== 'succeeded' ||
        value.target_language !== candidate.payload.target_language ||
        typeof value.source_language !== 'string' ||
        !value.source_language.trim() ||
        typeof value.translated_content !== 'string' ||
        !value.translated_content.trim()
      ) {
        const code = response?.data?.code;
        candidate.canRetry = retryable.has(code) || code === 0 || !Number.isInteger(code);
        onIssue(errorFor(code));
        return null;
      }
      candidate.result = value.translated_content;
      if (!getContext().ready) {
        onIssue('translation.unavailable');
        return null;
      }
      return candidate.result;
    } catch (_) {
      if (active(candidate)) {
        candidate.canRetry = true;
        onIssue('translation.sendFailed');
      }
      return null;
    } finally {
      candidate.promise = null;
    }
  }
  return {
    translate(content) {
      const context = getContext();
      if (
        disposed ||
        !context.ready ||
        !context.key ||
        !context.targetLanguage ||
        typeof content !== 'string' ||
        !content.trim()
      ) {
        if (!disposed) onIssue('translation.unavailable');
        return Promise.resolve(null);
      }
      const key = keyFor(context);
      if (
        !entry ||
        entry.key !== key ||
        entry.payload.content !== content ||
        (!entry.promise && !entry.result && !entry.canRetry)
      ) {
        invalidate();
        try {
          entry = {
            generation,
            key,
            canRetry: false,
            replayed: false,
            result: null,
            promise: null,
            payload: Object.freeze({
              operation_id: createOperationId(crypto),
              purpose: 'translate_and_send',
              content,
              target_language: context.targetLanguage,
            }),
          };
        } catch (_) {
          onIssue('translation.unavailable');
          return Promise.resolve(null);
        }
      }
      if (entry.result) return Promise.resolve(entry.result);
      if (entry.promise) return entry.promise;
      const candidate = entry;
      candidate.promise = Promise.resolve().then(() => execute(candidate));
      return candidate.promise;
    },
    invalidate,
    accept: invalidate,
    dispose() {
      disposed = true;
      invalidate();
    },
  };
}
