/** 模块：管理聊天记录分页、实时消息合并、去重和会话切换隔离。 */
import {
  sameMessage,
  matchesPendingEcho,
  normalizeMessageStatus,
  mergeMessage,
  applyDeliveryStatus,
} from './messaging.js';
import { createOmniDeliveryStatusEvent } from '../../shared/utils/chat/omniMessageDeliveryStatus.mjs';
import assistant from './assistant.js';
/** Transcript pagination and live reception, following the PC transcript loaders. */
const recordId = row => row?.id || row?.message_id || '';

export function createTranscriptLoader({ fetchPage, limit = 20, onStoredMessage }) {
  if (typeof fetchPage !== 'function' || !Number.isInteger(limit) || limit < 1)
    throw new TypeError('Invalid transcript loader options');
  let version = 0;
  let disposed = false;
  let conversationId = '';
  let cursor = '';
  let latestStoredId = '';
  let state = { items: [], loading: false, hasMore: true };
  let deliveryEvents = [];

  function receive(event) {
    if (disposed || !conversationId || String(event?.conversation_id) !== String(conversationId))
      return false;
    if (event.method === 'status') {
      if (!createOmniDeliveryStatusEvent(event)) return false;
      deliveryEvents.push(event);
      state = { ...state, items: applyDeliveryStatus(state.items, event) };
      return true;
    }
    if (!['send', 'member-join', 'member-exit', 'conversation-ended'].includes(event.method) &&
      !(event.method === 'assist-response' && assistant.isSuggestion(event)))
      return false;
    const normalized = assistant.normalizeSuggestion(event);
    if (!normalized) return false;
    const received = normalizeMessageStatus(normalized);
    let index = state.items.findIndex((item) => sameMessage(item, received));
    if (index < 0) {
      for (let i = state.items.length - 1; i >= 0; i--) {
        if (matchesPendingEcho(state.items[i], received)) {
          index = i;
          break;
        }
      }
    }
    const items = state.items.slice();
    if (index < 0) items.push(received);
    else items[index] = mergeMessage(items[index], received);
    state = { ...state, items: deliveryEvents.reduce(applyDeliveryStatus, items) };
    return true;
  }
  function select(id) {
    if (disposed || !id) throw new Error('Invalid conversation');
    version++;
    conversationId = id;
    cursor = '';
    latestStoredId = '';
    deliveryEvents = [];
    state = { items: [], loading: false, hasMore: true };
  }
  async function fetchRows(id, before) {
    const res = await fetchPage({ limit, conversation_id: id, ...(before && { message_id: before }) });
    if (res?.data?.code !== 0 && res?.data?.code !== 200 && res?.data?.success !== true) {
      const error = new Error('Transcript request failed');
      error.response = res;
      throw error;
    }
    const data = res.data.data;
    const rows = Array.isArray(data) ? data : data?.transcripts || data?.list || data?.items;
    if (!Array.isArray(rows)) throw new Error('Invalid transcript response');
    return rows;
  }

  async function loadPage(latest = false) {
    if (disposed || !conversationId) throw new Error('No conversation selected');
    if (state.loading || (!latest && !state.hasMore)) return;
    const current = version;
    const id = conversationId;
    state.loading = true;
    try {
      const firstPage = await fetchRows(id, latest ? '' : cursor);
      if (version !== current) return;
      const pages = [firstPage];
      if (latest && latestStoredId) {
        // The API paginates backwards. Stop once the refreshed records overlap the loaded transcript.
        const cursors = new Set();
        let page = firstPage;
        while (page.length >= limit && !page.some(row => recordId(row) === latestStoredId)) {
          const before = recordId(page[0]);
          if (!before || cursors.has(before)) throw new Error('Transcript recovery cursor did not advance');
          cursors.add(before);
          page = await fetchRows(id, before);
          if (version !== current) return;
          pages.push(page);
        }
      }
      const rows = pages.flat();
      const visible = [];
      const matchedLive = new Set();
      for (const item of rows) {
        if (!item || item.method === 'answer-contact') continue;
        if (item.method === 'assist-response' && !assistant.isSuggestion(item)) continue;
        const normalized = assistant.normalizeSuggestion(item);
        if (!normalized) continue;
        const stored = normalizeMessageStatus(normalized);
        if (visible.some((entry) => sameMessage(entry, stored))) continue;
        const live =
          state.items.find((entry) => !matchedLive.has(entry) && sameMessage(entry, stored)) ||
          [...state.items]
            .reverse()
            .find((entry) => !matchedLive.has(entry) && matchesPendingEcho(entry, stored));
        if (live) {
          matchedLive.add(live);
          const localTemplate = live.__templatePreview?.localOnly === true;
          // Backend template text/media may already contain resolved variables.
          const merged = localTemplate ? mergeMessage(live, stored) : mergeMessage(stored, live);
          // Keep the backend ID for later status events even when a pending echo used another ID.
          merged.message_id = stored.message_id || live.message_id;
          merged.id = stored.id || live.id;
          merged.client_message_id = live.client_message_id || stored.client_message_id;
          visible.push(merged);
        } else {
          visible.push(stored);
        }
      }
      const remaining = state.items.filter(
        (item) => !matchedLive.has(item) && !visible.some((entry) => sameMessage(entry, item))
      );
      const nextCursor = recordId(firstPage[0]);
      state = {
        items: deliveryEvents.reduce(applyDeliveryStatus, [...visible, ...remaining]),
        loading: false,
        hasMore: latest && cursor ? state.hasMore :
          firstPage.length >= limit && !!nextCursor && nextCursor !== cursor,
      };
      if (!latest || !cursor) cursor = nextCursor;
      if (latest || !latestStoredId) latestStoredId = recordId(firstPage.at(-1)) || latestStoredId;
      if (onStoredMessage) {
        for (const row of visible) if (row.method === 'send' && row.role === 'agent') onStoredMessage(row);
      }
    } catch (error) {
      if (version !== current) return;
      state.loading = false;
      throw error;
    }
  }
  return {
    select,
    loadMore: () => loadPage(),
    refreshLatest: () => loadPage(true),
    receive,
    getState: () => ({ ...state, items: [...state.items] }),
    dispose() {
      disposed = true;
      version++;
      state.loading = false;
    },
  };
}
