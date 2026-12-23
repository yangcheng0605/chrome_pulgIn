/** 模块：解析 AI 建议及助手状态，构造建议生成和暂停／恢复请求。 */
const {
  isVoiceConversationEntity,
} = require('../../voice/utils/omniChannelUtils.js');

const truthy = (value) => [true, 1, '1', 'true'].includes(value);
const suggestionTypes = new Set(['suggested_response', 'regenerated_response']);
const summaryTypes = new Set(['conversation_summary', 'regenerated_summary', 'regenerate_summary']);
const replyType = (row) =>
  String(row?.assist_reply_type || row?.message?.type || '').replace(/-/g, '_');

function isSuggestion(row) {
  return suggestionTypes.has(replyType(row));
}
function isSummary(row) {
  return row?.method === 'assist-response' && summaryTypes.has(replyType(row));
}
function normalizeSuggestion(row) {
  if (!isSuggestion(row)) return row;
  const content = row.content ?? row.message?.data;
  if (typeof content !== 'string') return null;
  return {
    ...row,
    id: row.id || row.message_id,
    message_id: row.message_id || row.id,
    method: 'assist-response',
    message_type: 'text',
    role: 'chatbot',
    assist_reply_type: replyType(row),
    content,
    chat_type: 0,
  };
}
function assistantConfig(conversation = {}) {
  const parameters = conversation.parameters || {};
  const voice = isVoiceConversationEntity(conversation);
  const exited = conversation.__assistantExited === true;
  const id = exited ? '' : parameters.routing?.dnis || '';
  const available =
    !exited &&
    truthy(parameters.assist) &&
    (!voice || truthy(parameters.voice_transcription_enabled));
  return {
    id,
    available,
    name: exited ? '' : parameters.assist_name || '',
    mode: parameters.routing?.mode || 'on-demand',
    readonly: voice || !!conversation.isHistoryConversation,
    display: !exited && (!voice || truthy(parameters.voice_transcription_enabled)),
  };
}
function matchesAssistantEvent(event, conversation, owner = {}) {
  return (
    !!event?.conversation_id &&
    String(event.conversation_id) === String(conversation?.conversation_id) &&
    (!event.tenant_id || String(event.tenant_id) === String(owner.tenantId)) &&
    (!event.to || String(event.to) === String(owner.agentId)) &&
    (!event.customer_id ||
      !conversation.customer_id ||
      String(event.customer_id) === String(conversation.customer_id))
  );
}
function isAssistantExit(event) {
  return (
    event?.event === 'assistant-exit' ||
    event?.method === 'assistant-exit' ||
    (event?.method === 'member-exit' && event.message?.role === 'assistant')
  );
}
function isAssistantJoin(event) {
  return event?.method === 'member-join' && event.message?.role === 'assistant';
}
function isFreshAssistantResponse(event, startedAt) {
  return event.create_time == null || event.create_time === '' || Number(event.create_time) >= startedAt;
}
function mergeAssistantParameters(current = {}, incoming = {}) {
  const result = { ...current };
  for (const key of ['assist', 'assist_name', 'voice_transcription_enabled'])
    if (Object.prototype.hasOwnProperty.call(incoming, key)) result[key] = incoming[key];
  if (incoming.routing) {
    result.routing = { ...current.routing };
    for (const key of ['dnis', 'mode'])
      if (Object.prototype.hasOwnProperty.call(incoming.routing, key))
        result.routing[key] = incoming.routing[key];
  }
  return result;
}

/** One selected conversation's waiting indicator; no fabricated backend acknowledgement. */
function createAssistantRequests({ getContext, send, onChange = () => {}, now = Date.now, timeout = 30000 }) {
  let state = { busy: false, issue: '' },
    scope,
    startedAt = 0,
    timer,
    disposed = false;
  const emit = () => onChange({ ...state });
  function clearWait() {
    clearTimeout(timer);
    timer = undefined;
    startedAt = 0;
  }
  function sync() {
    const context = getContext();
    const next = JSON.stringify([
      context.tenantId,
      context.agentId,
      context.conversation?.conversation_id,
      assistantConfig(context.conversation).id,
      assistantConfig(context.conversation).available,
      assistantConfig(context.conversation).readonly,
      context.connected,
      context.ended,
      context.conversation?.__assistantExited,
    ]);
    if (next !== scope) {
      scope = next;
      state = { busy: false, issue: '' };
      clearWait();
      emit();
    }
    return context;
  }
  function request(method, value) {
    const context = sync(),
      config = assistantConfig(context.conversation);
    if (
      disposed ||
      !context.connected ||
      context.ended ||
      !config.available ||
      !config.id ||
      config.readonly ||
      (method === 'get-suggestion' && state.busy)
    )
      return false;
    if (method === 'get-suggestion' && (typeof value !== 'string' || !value.trim())) return false;
    if (method === 'switch-mode' && !['auto-push', 'on-demand'].includes(value)) return false;
    let sent = false;
    const requestedAt = now();
    try {
      sent = !!send({
        method,
        value: method === 'get-suggestion' ? value.trim() : value,
        conversationId: context.conversation.conversation_id,
        assistantId: config.id,
      });
    } catch (_) {
      /* handled below */
    }
    state.issue = sent ? '' : 'requestFailed';
    if (sent && method === 'get-suggestion') {
      state.busy = true;
      startedAt = requestedAt;
      timer = setTimeout(() => {
        clearWait();
        state = { busy: false, issue: 'requestTimeout' };
        emit();
      }, timeout);
    }
    emit();
    return sent;
  }
  return {
    sync,
    generate: (prompt) => request('get-suggestion', prompt),
    switchMode: (mode) => request('switch-mode', mode),
    receive(event) {
      const context = sync();
      if (disposed || !matchesAssistantEvent(event, context.conversation, context)) return false;
      if (state.busy && (isAssistantExit(event) ||
        (event.method === 'assist-response' && isSuggestion(event) && isFreshAssistantResponse(event, startedAt)))) {
        clearWait();
        state.busy = false;
        state.issue = isAssistantExit(event) || normalizeSuggestion(event)?.content.trim() ? '' : 'emptyResult';
        emit();
        return true;
      }
      return false;
    },
    dispose() {
      disposed = true;
      clearWait();
      state = { busy: false, issue: '' };
    },
  };
}

module.exports = {
  assistantConfig,
  isSuggestion,
  isSummary,
  normalizeSuggestion,
  matchesAssistantEvent,
  isAssistantExit,
  isAssistantJoin,
  isFreshAssistantResponse,
  createAssistantRequests,
  mergeAssistantParameters,
};
