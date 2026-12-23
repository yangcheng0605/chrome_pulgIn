/**
 * Pure logic for the Toolkit sensitive-word runtime check.
 *
 * Server contract: `POST /gw/v1/omni/toolkit/sensitive-words/check` replies with
 * the Toolkit envelope `{code, message, trace_id, data}` where success `code=0`
 * carries `data = {enabled, blocked, revision, matches}` and each match uses
 * INCLUSIVE `start` / EXCLUSIVE `end` offsets counted in UNICODE CODE POINTS.
 * This module converts those offsets to UTF-16 offsets for JS rendering and
 * normalizes every response into a fixed state shape:
 *
 *   { ok, enabled, blocked, matches, revision }
 *
 * - `ok=false` means fail-open (transport error, nonzero business code or a
 *   malformed envelope): clear hits, allow sending, never fall back.
 * - Parsing is type-strict: with `code=0`, `data.enabled`/`data.blocked` must
 *   be booleans, `data.revision` a string and `data.matches` an array; any
 *   violation fails open instead of silently degrading. Field VALUES are not
 *   inspected and unknown extra fields are ignored: a definitive
 *   `blocked=true` verdict is never downgraded, and malformed span entries are
 *   handled at span level by the sanitizer below.
 * - `enabled=false` means the policy is off: not blocked, no matches.
 * - Matches are sanitized (illegal/overlapping spans dropped) and returned
 *   sorted by `start` as `{start, end, wordId}` UTF-16 spans.
 *
 * No DOM, no Vue, no content in diagnostics: this module must stay importable
 * from the Node test runner.
 */

/**
 * Build a map from code point index to UTF-16 offset for `content`.
 * `offsets[k]` is the UTF-16 offset of code point `k`; the array has one more
 * entry than the code point count. Lone surrogates count as single code points.
 */
function buildUtf16OffsetMap(content) {
  const offsets = [0];
  let utf16 = 0;
  for (let index = 0; index < content.length; ) {
    const codePoint = content.codePointAt(index);
    const width = codePoint > 0xffff ? 2 : 1;
    utf16 += width;
    index += width;
    offsets.push(utf16);
  }
  return offsets;
}

/**
 * Validate and convert server matches into UTF-16 spans.
 *
 * Drops illegal spans (negative, non-integer, zero-length, start > end,
 * out-of-range) and any span overlapping an already kept one, keeping the
 * first span seen (a compliant server sends de-overlapped spans in ascending
 * order, so the first seen is also the earliest). A missing/non-string
 * `word_id` degrades to an empty label instead of dropping the span.
 */
export function sanitizeSensitiveWordSpans(content, matches) {
  const offsets = buildUtf16OffsetMap(content);
  const codePointCount = offsets.length - 1;
  const kept = [];
  const candidates = Array.isArray(matches) ? matches : [];
  for (const match of candidates) {
    if (!match || typeof match !== "object") continue;
    const { start, end } = match;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (start < 0 || end <= start || end > codePointCount) continue;
    if (kept.some((span) => start < span.codeEnd && span.codeStart < end)) continue;
    kept.push({
      codeStart: start,
      codeEnd: end,
      start: offsets[start],
      end: offsets[end],
      wordId: typeof match.word_id === "string" ? match.word_id : "",
    });
  }
  kept.sort((a, b) => a.start - b.start);
  return kept.map(({ start, end, wordId }) => ({ start, end, wordId }));
}

/**
 * The canonical fail-open state: nothing highlighted, sending allowed.
 * Returned fresh each call so callers may mutate their copy freely.
 */
export function createFailOpenState() {
  return { ok: false, enabled: null, blocked: false, matches: [], revision: "" };
}

/**
 * Parse a resolved `postRaw` response (axios envelope in `.data`) against the
 * content that was checked. With `code=0` the success payload must be
 * type-complete (`enabled`/`blocked` booleans, `revision` string, `matches`
 * array): any structural violation is a strict fail-open, never a silent
 * degradation and never a legacy fallback. Field values are not inspected.
 */
export function parseSensitiveWordCheckResponse(response, content) {
  const body = response?.data;
  if (!body || typeof body !== "object" || body.code !== 0) {
    return createFailOpenState();
  }
  const data = body.data;
  if (
    !data || typeof data !== "object" ||
    typeof data.enabled !== "boolean" ||
    typeof data.blocked !== "boolean" ||
    typeof data.revision !== "string" ||
    !Array.isArray(data.matches)
  ) {
    return createFailOpenState();
  }
  if (!data.enabled) {
    return { ok: true, enabled: false, blocked: false, matches: [], revision: data.revision };
  }
  return {
    ok: true,
    enabled: true,
    blocked: data.blocked,
    matches: sanitizeSensitiveWordSpans(content, data.matches),
    revision: data.revision,
  };
}

/**
 * Monotonic sequence guard for stale-response discarding. Every `issue()` or
 * `invalidate()` call retires all previously issued tokens; only the token
 * equal to the current sequence counts as latest.
 */
export function createMonotonicGuard() {
  let current = 0;
  return {
    issue: () => {
      current += 1;
      return current;
    },
    invalidate: () => {
      current += 1;
    },
    isLatest: (token) => token === current,
  };
}

/**
 * Timer-injectable debounce so tests can drive time manually.
 */
export function createDebouncer(delayMs, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  if (!Number.isFinite(delayMs) || delayMs < 0) {
    throw new TypeError("createDebouncer: delayMs must be a non-negative finite number");
  }
  let timerId = null;
  const cancel = () => {
    if (timerId !== null) {
      clearTimer(timerId);
      timerId = null;
    }
  };
  return {
    schedule(fn) {
      if (typeof fn !== "function") {
        throw new TypeError("createDebouncer: schedule requires a function");
      }
      cancel();
      timerId = setTimer(() => {
        timerId = null;
        fn();
      }, delayMs);
    },
    cancel,
    isPending: () => timerId !== null,
  };
}
