import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import assistant from '../conversation/utils/assistant';
import protocol from '../socket/protocol';

const emptySummary = { status: 'idle', text: '' };

export function useWorkbenchAssistant({ user, selected, transcript, connected, canInteract, endOpen,
  endBusy, send, switchMode, addSuggestion }) {
  const requestState = shallowRef({ busy: false, issue: '' });
  const consumed = shallowRef(new Set());
  const suggestionKey = row => row.message_id || row.id || row;
  watch(() => selected.value?.conversation_id, () => { consumed.value = new Set(); }, { flush: 'sync' });
  const summaryState = shallowRef(emptySummary);
  const identity = { tenantId: user.defaultTenantId, agentId: user.id };
  const matches = (event, conversation = selected.value) => assistant.matchesAssistantEvent(event, conversation, identity);
  const conversation = computed(() => {
    const item = selected.value || {};
    if (!item.isHistoryConversation) return item;
    const last = [...transcript.value.items].reverse().find(row =>
      (assistant.isAssistantExit(row) || assistant.isAssistantJoin(row)) && matches(row, item));
    return assistant.isAssistantExit(last) ? { ...item, __assistantExited: true } : item;
  });
  const config = computed(() => assistant.assistantConfig(conversation.value));
  const canUse = computed(() => canInteract.value && config.value.available && !!config.value.id && !config.value.readonly);
  const messageId = () => 'client-assistant-' + crypto.randomUUID();
  const requests = assistant.createAssistantRequests({
    getContext: () => ({ ...identity, conversation: conversation.value, connected: connected.value,
      ended: !connected.value }),
    send(command) {
      if (!canUse.value) return false;
      const item = conversation.value;
      const payload = protocol.buildAssistantRequest(user, item, command, messageId());
      if (!payload || send(payload) !== true) return false;
      if (command.method === 'switch-mode') switchMode(item, command.value);
      return true;
    },
    onChange: state => { requestState.value = state; },
  });
  watch([connected, config, () => conversation.value.conversation_id], () => requests.sync());

  const canSummarize = computed(() => connected.value && !!config.value.id && !conversation.value.isHistoryConversation);
  const summaryScope = computed(() => endOpen.value && canSummarize.value
    ? JSON.stringify([conversation.value.conversation_id, config.value.id, conversation.value.customer_id]) : '');
  const summary = computed(() => ({ ...summaryState.value, available: !!summaryScope.value, name: config.value.name }));
  let summaryContext = '';
  let summaryStarted = 0;
  let summaryTimer;

  function clearSummaryTimer() {
    clearTimeout(summaryTimer);
    summaryTimer = undefined;
  }

  function resetSummary() {
    clearSummaryTimer();
    summaryContext = '';
    summaryState.value = emptySummary;
  }

  function requestSummary(instruction = '') {
    if (!summaryScope.value || endBusy.value || summaryState.value.status === 'loading' ||
        typeof instruction !== 'string') return false;
    clearSummaryTimer();
    summaryContext = summaryScope.value;
    summaryStarted = Date.now();
    let sent = false;
    try {
      sent = send(protocol.buildEndSummaryRequest(user, conversation.value, instruction, messageId())) === true;
    } catch (_) {
      // A failed write leaves manual remarks available.
    }
    summaryState.value = { status: sent ? 'loading' : 'error', text: '' };
    if (sent) summaryTimer = setTimeout(() => {
      summaryTimer = undefined;
      if (summaryScope.value === summaryContext) summaryState.value = { status: 'error', text: '' };
    }, 30000);
    return sent;
  }

  function receive(event) {
    if (!connected.value || !matches(event)) return;
    if (assistant.isSummary(event)) {
      if (!summaryScope.value || summaryContext !== summaryScope.value || summaryState.value.status !== 'loading' ||
          !assistant.isFreshAssistantResponse(event, summaryStarted)) return;
      clearSummaryTimer();
      const text = event.message?.data;
      summaryState.value = typeof text === 'string' && text.trim()
        ? { status: 'ready', text } : { status: 'error', text: '' };
    } else if (assistant.isSuggestion(event) && !conversation.value.__assistantExited) {
      requests.receive(event);
      if (assistant.normalizeSuggestion(event)?.content.trim()) addSuggestion(event);
    }
  }

  function visibleSuggestion(row) {
    return config.value.display && !consumed.value.has(suggestionKey(row)) &&
      typeof row.content === 'string' && !!row.content.trim() &&
      matches({ ...row, conversation_id: row.conversation_id ?? conversation.value.conversation_id });
  }

  function consumeSuggestions(rows) {
    consumed.value = new Set([...consumed.value, ...rows.map(suggestionKey)]);
  }

  watch(summaryScope, key => { if (key !== summaryContext) resetSummary(); });
  onBeforeUnmount(() => { requests.dispose(); resetSummary(); });
  return { config, canUse, requestState, summary, canSummarize, requestSummary, receive, visibleSuggestion, consumeSuggestions,
    generate: requests.generate, switchMode: requests.switchMode };
}
