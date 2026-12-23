/**
 * Pure render logic shared by the sensitive-word editor components
 * (`HighlightTextarea.vue`, `WhatsAppFormatEditor.vue`).
 *
 * Two mutually exclusive render modes:
 *
 * - Server-span mode: the parent passes `forbiddenMatches` as an ARRAY of
 *   UTF-16 spans `{start, end, word_id?}` aligned with the CURRENT content
 *   (produced by `useSensitiveWordRuntime`; start inclusive, end EXCLUSIVE).
 *   The legacy matcher must not run at all in this mode.
 * - Legacy mode: the parent passes `forbiddenWords` only; matches come from
 *   the aho-corasick trie + space-word regexes, exactly as before. The trie
 *   itself stays inside the component and is injected via
 *   `legacyMatchers.findNoSpaceMatches(lowerText)` so this module stays
 *   importable from the Node test runner.
 *
 * Both modes converge on `buildHighlightSegments`, which yields
 * `{text, highlighted}` pieces covering the whole content; the components
 * remain responsible for HTML escaping, DOM application and scroll/IME/
 * caret handling.
 *
 * `locateServerSpansInTextNodes` maps server spans (raw-content UTF-16
 * offsets) onto the WhatsApp editor's rendered text nodes by locating each
 * node's text inside the raw content in document order. A span is located
 * only when every raw offset it covers maps to rendered text nodes with no
 * gap (formatting markers, list prefixes, newlines); otherwise it is
 * reported as `null` and the component skips it silently.
 *
 * No DOM, no Vue, no content in diagnostics: importable from Node tests.
 */

/** Server-span mode is keyed on the prop being an array (empty counts). */
export function isServerSpanMode(forbiddenMatches) {
  return Array.isArray(forbiddenMatches);
}

const escapeRegexChar = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Validate UTF-16 spans against `content`: drop malformed entries (missing,
 * non-integer, negative, zero-length, out-of-range) and overlaps, keeping
 * the earliest span and the longest one at a shared start. Returns spans
 * sorted by `start`. Adjacent spans are kept.
 */
export function sanitizeRenderSpans(content, spans) {
  const length = typeof content === "string" ? content.length : 0;
  const candidates = Array.isArray(spans) ? spans : [];
  const valid = [];
  for (const span of candidates) {
    if (!span || typeof span !== "object") continue;
    const { start, end } = span;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (start < 0 || end <= start || end > length) continue;
    valid.push({ start, end });
  }
  valid.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const kept = [];
  let lastEnd = -1;
  for (const span of valid) {
    if (span.start >= lastEnd) {
      kept.push(span);
      lastEnd = span.end;
    }
  }
  return kept;
}

/**
 * Split `content` into plain/highlighted pieces for the given spans
 * (exclusive ends, in-range, sorted, non-overlapping — as produced by
 * `sanitizeRenderSpans` or `findLegacySensitiveWordMatches`).
 */
export function buildHighlightSegments(content, spans) {
  const segments = [];
  let cursor = 0;
  for (const { start, end } of spans) {
    if (start > cursor) {
      segments.push({ text: content.slice(cursor, start), highlighted: false });
    }
    segments.push({ text: content.slice(start, end), highlighted: true });
    cursor = end;
  }
  if (cursor < content.length) {
    segments.push({ text: content.slice(cursor), highlighted: false });
  }
  return segments;
}

/**
 * Build the space-word regexes for the legacy mode (words containing
 * whitespace): the whitespace becomes `\s*` so zero or more spaces still
 * match. Verbatim behavior moved from HighlightTextarea.vue.
 */
export function createLegacySpaceWordPatterns(withSpaceWords) {
  const words = Array.isArray(withSpaceWords) ? withSpaceWords : [];
  return words.map((word) => {
    const parts = String(word).split(/\s+/).map((part) => escapeRegexChar(part));
    return {
      word,
      regex: new RegExp(parts.join("\\s*"), "gi"),
    };
  });
}

/**
 * Find legacy matches: combine the injected trie callback (lowercased text,
 * INCLUSIVE ends, as emitted by `Trie.parseText`) with the space-word
 * regexes, then de-overlap exactly like the original component (sort by
 * start, longest first at a shared start; keep matches that start after the
 * previous inclusive end, so adjacent matches survive). Returns spans with
 * EXCLUSIVE ends.
 */
export function findLegacySensitiveWordMatches(text, legacyMatchers) {
  if (!text) return [];
  const allMatches = [];
  if (typeof legacyMatchers?.findNoSpaceMatches === "function") {
    allMatches.push(...legacyMatchers.findNoSpaceMatches(text.toLowerCase()));
  }
  for (const { regex } of legacyMatchers?.spaceWordPatterns ?? []) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      allMatches.push({
        start: match.index,
        end: match.index + match[0].length - 1,
      });
    }
  }
  const sortedMatches = allMatches.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return (b.end - b.start) - (a.end - a.start);
  });
  const filteredMatches = [];
  let lastEnd = -1;
  sortedMatches.forEach((match) => {
    if (match.start > lastEnd) {
      filteredMatches.push(match);
      lastEnd = match.end;
    }
  });
  return filteredMatches.map(({ start, end }) => ({ start, end: end + 1 }));
}

/**
 * Single entry point for both components. When `forbiddenMatches` is an
 * array the server spans are the only hit source and `legacyMatchers` (and
 * `forbiddenWords`) are ignored entirely — the legacy matcher cannot run.
 */
export function buildSensitiveWordHighlight({ content, forbiddenMatches, legacyMatchers = null }) {
  const text = typeof content === "string" ? content : "";
  if (Array.isArray(forbiddenMatches)) {
    const spans = sanitizeRenderSpans(text, forbiddenMatches);
    return { mode: "server", hasHit: spans.length > 0, segments: buildHighlightSegments(text, spans) };
  }
  const spans = legacyMatchers ? findLegacySensitiveWordMatches(text, legacyMatchers) : [];
  return { mode: "legacy", hasHit: spans.length > 0, segments: buildHighlightSegments(text, spans) };
}

/**
 * Locate each text node's content inside the raw content, in document
 * order. Each node's text is the already-serialized chunk (the components
 * normalize text nodes the same way `getRawContent` does). Nodes whose text
 * is empty (zero-width-space only) or absent from the raw content do not
 * map; raw characters between mapped ranges (formatting markers, list
 * prefixes, newlines) stay unmapped.
 */
function mapTextNodesToRawOffsets(rawContent, nodeTexts) {
  const entries = [];
  let cursor = 0;
  nodeTexts.forEach((text, nodeIndex) => {
    if (!text) {
      entries.push(null);
      return;
    }
    const found = rawContent.indexOf(text, cursor);
    if (found === -1) {
      entries.push(null);
      return;
    }
    entries.push({ nodeIndex, rawStart: found, rawEnd: found + text.length });
    cursor = found + text.length;
  });
  return entries;
}

function locateSpanInNodes(entries, { start, end }) {
  const hit = [];
  for (const entry of entries) {
    if (entry && entry.rawEnd > start && entry.rawStart < end) hit.push(entry);
  }
  if (!hit.length) return null;
  hit.sort((a, b) => a.rawStart - b.rawStart);
  if (hit[0].rawStart > start) return null;
  if (hit[hit.length - 1].rawEnd < end) return null;
  for (let index = 1; index < hit.length; index += 1) {
    if (hit[index].rawStart !== hit[index - 1].rawEnd) return null;
  }
  return hit.map((entry) => ({
    nodeIndex: entry.nodeIndex,
    start: Math.max(start, entry.rawStart) - entry.rawStart,
    end: Math.min(end, entry.rawEnd) - entry.rawStart,
  }));
}

/**
 * Map server spans (raw-content UTF-16 offsets) onto text nodes. Returns
 * one entry per span: either a list of `{nodeIndex, start, end}` node-local
 * segments (node text offsets, ascending) or `null` when the span cannot be
 * safely located (starts/ends in an unmapped gap, or has a gap inside) —
 * callers must skip such spans without marking anything else.
 */
export function locateServerSpansInTextNodes(rawContent, nodeTexts, spans) {
  const raw = typeof rawContent === "string" ? rawContent : "";
  const entries = mapTextNodesToRawOffsets(raw, Array.isArray(nodeTexts) ? nodeTexts : []);
  const list = Array.isArray(spans) ? spans : [];
  return list.map((span) => locateSpanInNodes(entries, span));
}
