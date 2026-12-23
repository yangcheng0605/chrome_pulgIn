import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { isCurrentIdentity, notifyBackground } from '../../session';
import digitalBridge from '../bridge/digital';
import attentionBridge from '../bridge/titleAttention';
import protocol from '../socket/protocol';
import channelUtils from '../voice/utils/omniChannelUtils';
import activeModule from '../conversation/utils/active';
import lifecycle from '../conversation/utils/lifecycle';
import { createHistoryLoader } from '../conversation/utils/history';
import { createTranscriptLoader } from '../conversation/utils/transcripts';
import { createMessagingSession, messageIds, sameMessage } from '../conversation/utils/messaging';
import { conversationInfoScope } from '../conversation/utils/details';
import { canComposeText, createTextSender } from '../conversation/utils/composer';
import { getAttachmentChannel, getAttachmentAccept, validateAttachment,
  measureVideoMetadata, requiresVideoMeasurement, normalizeUploadedAttachment } from '../conversation/utils/uploads';
import { withVideoMetadata } from '../shared/utils/chat/attachments/omniVideoMetadata.mjs';
import { contactScope, sendingConversation, isEmailAddress, messageChannels } from '../conversation/utils/channels';
import { buildEmailReplyDraft } from '../conversation/utils/emailQuote';
import { emailSummary } from '../customers/utils/emailMessage';
import { canUseTemplates, createTemplateSender, templateScope } from '../conversation/utils/templates';
import { createFaqPreferences, getFaqDraft } from '../conversation/utils/faq';
import { createSurveyMessage, surveyTemplateId } from '../conversation/utils/satisfaction';
import { useConversationTranslation } from '../conversation/translation/useConversationTranslation';
import { createSendTranslation } from '../conversation/translation/sendTranslation';
import assistantModule from '../conversation/utils/assistant';
import { useWorkbenchAssistant } from './useWorkbenchAssistant';
import { useWhatsappVoiceReply } from './useWhatsappVoiceReply';
import { useWorkbenchWhatsappWindow } from './useWorkbenchWhatsappWindow';
import { isWhatsappWindowInbound } from '../conversation/utils/whatsappWindow';
import { shouldStripChannelFormatting, supportsWhatsappFormat } from '../conversation/utils/whatsappFormat';
import { stripWhatsAppFormatting } from '../shared/utils/whatsappFormatting';
import { getCallPermissionResponse } from '../conversation/utils/display';
import { supportsWhatsappCalling, whatsappCallingScope } from '../conversation/utils/whatsappCalling';

const sameId = (left, right) => String(left ?? '') === String(right ?? '');
const isDigital = item => channelUtils.normalizeChannelList(item?.channel).includes('digital') || lifecycle.isFusion(item);
const byId = (item, id) => sameId(item.conversation_id, id);
const activeSnapshotEvents = new Set([
  'contact-established', 'task-close', 'conversation-ended', 'agent-disconnected', 'member-join', 'member-exit',
]);

export function useDigitalWorkbench(session, options) {
  const { userInfo: user, identity, scope, signal } = session;
  const { api, socketConnected, send, refresh, report, navigation, visible, signingOut, getLocale,
    tenantSettings, taskItems, voiceAcwItems, liveVoiceConversation, openCallbackTask, microphoneBusy, placeWhatsappCall } = options;
  const textSeat = session.textSeat !== false;
  const conversationApi = api.conversation;
  const active = shallowRef([]);
  const tab = ref('active');
  const sort = ref('');
  const filters = shallowRef({ active: {}, history: {} });
  const pane = ref('messages');
  const selected = shallowRef(null);
  const snapshotLoaded = ref(false);
  const snapshotFailed = ref(false);
  const snapshotPending = ref(false);
  const historyFailed = ref(false);
  const historyLoader = createHistoryLoader({ fetchPage: conversationApi.getHistory });
  const history = shallowRef(historyLoader.getState());
  const transcript = shallowRef({ items: [], hasMore: true, loading: false });
  const transcriptFailed = ref('');
  const endBusy = ref(false);
  const endOpen = ref(false);
  const transferOpen = ref(false);
  const surveyBusy = ref(false);
  const sendBusy = ref(false);
  const voiceReplyActive = ref(false);
  const sendIssue = ref('');
  const selectedSendChannel = ref('');
  const translationEvents = shallowRef([]);
  const translateSend = ref(false);
  const templatesOpen = ref(false);
  const templateIssue = ref('');
  const attachments = shallowRef([]);
  const draft = ref('');
  const emailReply = shallowRef(null);
  const emailReplyLoading = ref(false);
  let emailReplyRevision = 0;
  const draftByConversation = new Map();
  const pendingFaqBatches = new Map();
  const liveVisitorIds = new Map();
  const shadowEdits = new Map();
  const exitedAssistants = new Set();
  let transcriptLoader;
  let transcriptJob;
  let historyRevision = 0;
  let snapshotTimer;
  let readTimer;
  let refreshTimer;
  let endTimer;
  let endGeneration = 0;
  let surveyGeneration = 0;
  const automaticSurveys = new Map();
  let disposed = false;
  const settings = shallowRef({ loaded: false, value: {} });
  const faqPreferences = reactive({});
  const faqPreference = createFaqPreferences({ api: api.faq, state: faqPreferences });
  const current = () => !disposed && !signal.aborted && isCurrentIdentity(identity);
  const connected = () => current() && socketConnected.value && !signingOut.value;
  const enabled = () => textSeat && connected();
  const owner = () => ({ scope, agentId: user.id, tenantId: user.defaultTenantId, enabled: enabled() });
  const belongs = item => item?.tenant_id == null || sameId(item.tenant_id, user.defaultTenantId);

  function post(content) {
    void notifyBackground({
      active: 'toWebMessage', messageType: 'digitalConversation', scope,
      message: { nxlinkType: 'digitalConversation', content },
    });
  }
  const callback = digitalBridge.createParentDigital(post, {
    getContext: owner, getActive: () => active.value,
    getSelected: () => selected.value,
  });
  const attention = attentionBridge.createTitleAttention(post, {
    enabled: textSeat,
    getContext: owner,
    getSettings: () => settings.value,
    getView: () => ({ navigation: visible.value ? 'workbench' : 'voice', tab: tab.value, current: selected.value }),
  });
  const messaging = createMessagingSession({
    getUser: () => user, write: payload => enabled() && send(payload),
    makeId: () => crypto.randomUUID(),
  });

  const historyItems = computed(() => ({ ...history.value, items: history.value.items
    .filter(belongs)
    .map(item => ({ ...item, ...shadowEdits.get(String(item.conversation_id)) })) }));
  const visibleActiveItems = (acwItems = voiceAcwItems.value) => {
    const items = [...active.value, ...acwItems, ...taskItems.value];
    const voice = liveVoiceConversation.value;
    if (voice && !items.some(item => item.__itemType !== 'task' && byId(item, voice.conversation_id))) {
      items.push({ ...voice, ...shadowEdits.get(String(voice.conversation_id)) });
    }
    return activeModule.selectActiveConversations(items, activeModule.buildFilterCondition(filters.value.active), sort.value);
  };
  const activeItems = computed(() => visibleActiveItems());
  const currentItem = computed(() => selected.value && !selected.value.isHistoryConversation
    ? active.value.find(item => byId(item, selected.value.conversation_id)) : null);
  const currentVoiceAcw = computed(() => selected.value && !selected.value.isHistoryConversation
    ? voiceAcwItems.value.find(item => byId(item, selected.value.conversation_id)) : null);
  const selectedLiveVoice = computed(() => !!(selected.value && !selected.value.isHistoryConversation &&
    liveVoiceConversation.value && byId(liveVoiceConversation.value, selected.value.conversation_id)));
  const selectedActive = computed(() => !!currentItem.value);
  const readView = computed(() => enabled() && visible.value && pane.value === 'messages' && selectedActive.value
    ? contactScope(selected.value, user.defaultTenantId, user.id) : '');
  const availableChannels = computed(() => channelUtils.getDigitalSubChannels(selected.value?.sub_channel)
    .filter(value => value !== 'telephony'));
  const composerChannels = computed(() => messageChannels(selected.value || {}));
  const composerChannel = computed(() => composerChannels.value.includes(selectedSendChannel.value) ? selectedSendChannel.value : '');
  const sendChannel = computed(() => composerChannel.value || availableChannels.value[0] || '');
  function selectComposerChannel(channel) {
    if (composerChannels.value.includes(channel)) selectedSendChannel.value = channel;
  }
  const outgoing = () => selected.value ? sendingConversation(selected.value, sendChannel.value) : {};
  const whatsappFormat = computed(() => sendChannel.value === 'whatsapp' && supportsWhatsappFormat(outgoing()));
  const whatsappCallingConversation = computed(outgoing);
  const whatsappCallingConnected = computed(() => enabled() && visible.value && pane.value === 'messages' &&
    selectedActive.value && !channelUtils.isVoiceConversationEntity(currentItem.value));
  const whatsappCallingDisabled = computed(() => !whatsappCallingConnected.value || sendBusy.value || voiceReplyActive.value ||
    endOpen.value || endBusy.value || surveyBusy.value || transferOpen.value || microphoneBusy.value);
  const whatsappCallingRefresh = ref(0);
  const lastInvitation = shallowRef(null);
  function currentWhatsappCalling(scope) {
    const conversation = whatsappCallingConversation.value;
    return !whatsappCallingDisabled.value && sendChannel.value === 'whatsapp' && supportsWhatsappCalling(conversation) &&
      scope === whatsappCallingScope(conversation, user.defaultTenantId, user.id) ? conversation : null;
  }
  function sendWhatsappInvitation(scope) {
    const conversation = currentWhatsappCalling(scope);
    if (!conversation) return null;
    const echo = updateEcho(messaging.sendWhatsappCallInvitation(conversation));
    if (echo) lastInvitation.value = echo;
    return echo;
  }
  function dialWhatsapp(target, scope) {
    const conversation = currentWhatsappCalling(scope);
    return !!conversation && placeWhatsappCall(target, conversation);
  }
  function whatsappCallingNotice(key) { sendIssue.value = key ? `whatsappCall.${key}` : ''; }
  watch([transcript, sendIssue, lastInvitation], () => {
    if (sendIssue.value === 'whatsappCall.inviteSubmitted' && lastInvitation.value &&
        transcript.value.items.some(row => row.status === 'failed' && sameMessage(row, lastInvitation.value))) {
      whatsappCallingNotice('');
    }
  });
  const canSend = computed(() => enabled() && selectedActive.value && !endBusy.value && !voiceReplyActive.value &&
    (sendChannel.value === 'email' || canComposeText(outgoing())));
  const attachmentChannel = computed(() => getAttachmentChannel(outgoing()));
  const attachmentAccept = computed(() => getAttachmentAccept(attachmentChannel.value));
  const canUploadAttachment = computed(() => visible.value && pane.value === 'messages' &&
    canSend.value && !!attachmentChannel.value && !endOpen.value && !transferOpen.value);
  let composerSurfaceRevision = 0;
  watch([sendChannel, visible, pane, socketConnected, canUploadAttachment],
    () => composerSurfaceRevision++, { flush: 'sync' });
  const emailKey = computed(() => contactScope(selected.value || {}, user.defaultTenantId, user.id));
  const canReplyEmail = computed(() => visible.value && pane.value === 'messages' && enabled() &&
    selectedActive.value && !endBusy.value && !endOpen.value && !transferOpen.value && !sendBusy.value);
  const translation = reactive(useConversationTranslation({
    getApi: () => api.translation,
    getEvents: () => translationEvents.value,
    getMessages: () => transcript.value.items,
    getContext: () => ({
      enabled: visible.value && !signingOut.value && tenantSettings.value?.real_time_translation,
      defaultLanguage: tenantSettings.value?.default_translation_language,
      tenantId: user.defaultTenantId,
      userId: user.id,
      conversation: sendChannel.value ? { ...outgoing(), sub_channel: sendChannel.value } : outgoing(),
      ended: !selectedActive.value,
      connected: enabled(),
    }),
  }));
  const showTranslationSwitch = computed(() => translation.sendAvailable && !attachments.value.length);
  const canSendTranslation = computed(() => showTranslationSwitch.value && translation.sendReady && canSend.value);
  const sendTranslation = createSendTranslation({
    getContext: () => ({ key: translation.sendScope, targetLanguage: translation.customerLanguage,
      ready: canSendTranslation.value && translateSend.value }),
    request: payload => api.translation.translateText(payload),
    onIssue: issue => { if (current()) sendIssue.value = issue; },
  });
  watch(showTranslationSwitch, shown => { if (!shown) translateSend.value = false; });
  watch([() => translation.sendScope, () => translation.customerLanguage, translateSend], sendTranslation.invalidate, { flush: 'sync' });
  const templateConversation = computed(outgoing);
  const templateKey = computed(() => templateScope(templateConversation.value));
  const canTemplate = computed(() => visible.value && pane.value === 'messages' && !endOpen.value &&
    canSend.value && sendChannel.value === 'whatsapp' && canUseTemplates(templateConversation.value));
  const canFaq = computed(() => visible.value && pane.value === 'messages' && !endOpen.value &&
    canSend.value && sendChannel.value !== 'email');
  const canEditDetails = computed(() => !!selected.value &&
    (selectedActive.value || selectedLiveVoice.value || !!currentVoiceAcw.value || selected.value.isHistoryConversation));
  const isMarked = computed(() => activeModule.isConversationMarked(selected.value || {}));
  const detailScope = () => conversationInfoScope(user.defaultTenantId, user.id, selected.value || {});
  const canManage = computed(() => visible.value && enabled() &&
    activeModule.canMarkConversation(selected.value || {}) && activeModule.canMarkConversation(currentItem.value || {}));
  const availableAction = computed(() => canManage.value && !endBusy.value && !surveyBusy.value && !sendBusy.value && !voiceReplyActive.value);
  const canEnd = computed(() => availableAction.value && settings.value.loaded && !transferOpen.value);
  const canTransfer = computed(() => availableAction.value && !endOpen.value);
  const showSurvey = computed(() => selectedActive.value && activeModule.canSendManualSurvey(selected.value || {}));
  const canSurvey = computed(() => availableAction.value && !endOpen.value && !transferOpen.value &&
    showSurvey.value && activeModule.canSendManualSurvey(currentItem.value || {}));
  const callbackConversation = computed(() => visible.value && enabled() && selectedActive.value &&
    !endBusy.value && !endOpen.value && !surveyBusy.value && !transferOpen.value && !sendBusy.value &&
    !voiceReplyActive.value ? currentItem.value : null);
  const whatsappWindow = useWorkbenchWhatsappWindow({ user, selected,
    available: computed(() => visible.value && selectedActive.value), connected: computed(enabled),
    request: conversationApi.getWhatsappSession,
  });
  const whatsappVoice = reactive(useWhatsappVoiceReply({
    user, selected, channel: sendChannel, outgoing, microphoneBusy, active: voiceReplyActive,
    available: computed(() => visible.value && pane.value === 'messages' &&
      !!selected.value && !selected.value.isHistoryConversation),
    connected: computed(enabled),
    blocked: computed(() => !selectedActive.value || sendBusy.value || endOpen.value || endBusy.value ||
      surveyBusy.value || transferOpen.value),
    window: whatsappWindow, getSession: conversationApi.getWhatsappSession,
    uploadVoice: api.media.uploadVoice,
    sendMedia: media => updateEcho(messaging.sendMedia(outgoing(), media, 'whatsapp')),
    onIssue: issue => { sendIssue.value = issue; },
  }));
  watch(() => ({ id: selected.value?.conversation_id, supported: whatsappFormat.value }), (next, previous) => {
    if (shouldStripChannelFormatting(previous, next)) draft.value = stripWhatsAppFormatting(draft.value);
  });
  const assistant = reactive(useWorkbenchAssistant({
    user, selected, transcript, endOpen, endBusy, send,
    connected: computed(() => enabled() && selectedActive.value),
    canInteract: computed(() => visible.value && pane.value === 'messages' && canSend.value &&
      sendChannel.value !== 'email' && !sendBusy.value && !endOpen.value && !transferOpen.value && !emailReply.value),
    switchMode: (conversation, mode) => updateAssistant(conversation.conversation_id, item => ({
      ...item, parameters: { ...item.parameters, routing: { ...item.parameters?.routing, mode } },
    })),
    addSuggestion: updateEcho,
  }));

  function updateAssistant(id, patch) {
    active.value = active.value.map(item => byId(item, id) ? patch(item) : item);
    if (selected.value && !selected.value.isHistoryConversation && byId(selected.value, id)) {
      selected.value = patch(selected.value);
    }
  }

  function receiveAssistantLifecycle(event) {
    const exited = assistantModule.isAssistantExit(event);
    if (!exited && !assistantModule.isAssistantJoin(event)) return false;
    const id = String(event.conversation_id ?? '');
    const item = active.value.find(row => byId(row, id));
    if (!item) return exited;
    if (!assistantModule.matchesAssistantEvent(event, item, owner())) return true;
    if (exited) exitedAssistants.add(id);
    else exitedAssistants.delete(id);
    updateAssistant(id, conversation => ({ ...conversation, __assistantExited: exited }));
    return true;
  }

  function usableSuggestion(row, content) {
    return assistant.canUse && transcript.value.items.includes(row) && assistantModule.isSuggestion(row) &&
      assistant.visibleSuggestion(row) && typeof content === 'string' && !!content.trim();
  }

  function useSuggestion(row, content) {
    if (!usableSuggestion(row, content)) return false;
    const text = content.trim();
    if (draft.value.trim() === text || draft.value.endsWith('\n\n' + text)) return true;
    draft.value = draft.value.trim() ? draft.value.trimEnd() + '\n\n' + text : text;
    sendIssue.value = '';
    return true;
  }

  function applyPatch(id, patch) {
    const key = String(id);
    shadowEdits.set(key, { ...shadowEdits.get(key), ...patch });
    active.value = active.value.map(item => byId(item, id) ? { ...item, ...patch } : item);
    history.value = { ...history.value };
    if (selected.value && byId(selected.value, id)) selected.value = { ...selected.value, ...patch };
  }

  function alreadySawWhatsappMessage(event) {
    if (messageIds(event).length) return transcript.value.items.some(row => sameMessage(row, event));
    if (event.create_time == null) return false;
    const message = JSON.stringify(event.message);
    return transcript.value.items.some(row => row.method === 'send' && row.message_type === event.message_type &&
      sameId(row.create_time, event.create_time) && sameId(row.from_id, event.from_id) &&
      isWhatsappWindowInbound(row, selected.value) && JSON.stringify(row.message) === message);
  }

  const lastMessageIds = item => [item.last_message_id, item.last_channel_message_id,
    ...(item.last_message ? messageIds(item.last_message) : [])].filter(Boolean);
  const clearUnread = item => ({ ...item, unread_count: 0, unread_message_count: 0 });

  function reconcileUnread(row, previous) {
    if (!messaging.hasRead(row, lastMessageIds(row))) return row;
    const cleared = clearUnread(row);
    const latest = previous?.last_message;
    const seen = liveVisitorIds.get(String(row.conversation_id));
    if (!previous?.unread_count || latest?.role !== 'visitor' ||
        !messageIds(latest).some(id => seen?.has(id)) || messaging.hasRead(previous, lastMessageIds(previous))) return cleared;
    // A snapshot can cross a live visitor message. Keep it only if the card merge accepts its order.
    const [updated] = activeModule.applyRealtimeMessage([cleared], latest);
    return updated === cleared ? cleared : {
      ...updated, unread_count: previous.unread_count, unread_message_count: previous.unread_message_count,
    };
  }

  function alreadyCountedVisitor(conversation, event) {
    if (event.method !== 'send' || event.message_type === 'event' || event.role !== 'visitor') return false;
    const ids = messageIds(event);
    if (!ids.length) return false;
    const id = String(conversation.conversation_id);
    const seen = liveVisitorIds.get(id) || new Set();
    const duplicate = ids.some(alias => seen.has(alias)) || messaging.hasRead(conversation, ids);
    ids.forEach(alias => seen.add(alias));
    liveVisitorIds.set(id, seen);
    return duplicate;
  }

  function receive(event) {
    if (!connected() || !event || !belongs(event) ||
        (event.method !== 'send' && event.to && !sameId(event.to, user.id))) return;
    const refreshForEvent = event.message_type === 'event' && activeSnapshotEvents.has(event.method);
    if (refreshForEvent && (textSeat || event.method === 'task-close')) scheduleRefresh();
    if (!textSeat) {
      if (transcriptLoader && selected.value && !selected.value.isHistoryConversation &&
          sameId(event.conversation_id, selected.value.conversation_id) && transcriptLoader.receive(event)) syncTranscript();
      return;
    }
    if (event.method === 'translation-result') {
      if (selectedActive.value && translation.displayEnabled && sameId(event.conversation_id, selected.value.conversation_id)) {
        translationEvents.value = [...translationEvents.value.slice(-99), event];
      }
      return;
    }
    if (event.method === 'assist-response') {
      assistant.receive(event);
      return;
    }
    if (event.method === 'send' && selectedActive.value && sameId(event.conversation_id, selected.value.conversation_id)) {
      const incoming = ['visitor', 'customer', 'contact', 'user'].includes(String(event.role || '').toLowerCase());
      if (isWhatsappWindowInbound(event, selected.value) && (!event.to || sameId(event.to, user.id)) &&
          !alreadySawWhatsappMessage(event)) void whatsappWindow.refresh();
      const permissionReply = getCallPermissionResponse(event);
      if (permissionReply || (incoming && (!event.channel || ['digital', 'whatsapp'].includes(String(event.channel).toLowerCase())))) {
        whatsappCallingRefresh.value++;
        if (permissionReply && sendIssue.value === 'whatsappCall.inviteSubmitted') whatsappCallingNotice('');
      }
    }
    if (receiveAssistantLifecycle(event)) return;
    if (event.method !== 'send' || (event.to && sameId(event.to, user.id)) ||
        active.value.some(item => byId(item, event.conversation_id)))
      attention.receive(event);
    callback.receive(event);
    messaging.receive(event);
    const snapshot = activeModule.parseActiveSnapshot(event);
    if (snapshot) {
      clearSnapshotWait();
      snapshotLoaded.value = true;
      snapshotFailed.value = false;
      const previous = selected.value;
      const previousCards = new Map(active.value.map(item => [String(item.conversation_id), item]));
      active.value = snapshot.filter(item => item.__itemType !== 'task' && belongs(item) && isDigital(item))
        .map(item => {
          const id = String(item.conversation_id);
          const row = { ...item, ...shadowEdits.get(id), ...(exitedAssistants.has(id) ? { __assistantExited: true } : {}) };
          return reconcileUnread(row, previousCards.get(id));
        });
      if (previous && !previous.isHistoryConversation) {
        const next = active.value.find(item => byId(item, previous.conversation_id));
        if (next) {
          // An explicit snapshot mark replaces the open chat's state. The iframe
          // keeps that chat's current mark when the snapshot omits both fields.
          const marked = activeModule.isConversationMarked(
            Object.hasOwn(next, 'marked') || Object.hasOwn(next, 'mark_type') ? next : previous);
          selected.value = { ...next, customer_name: previous.customer_name, marked, mark_type: marked ? 1 : 0 };
        }
      }
    } else if (event?.conversation_id) {
      const item = active.value.find(row => byId(row, event.conversation_id)) ||
        (selected.value && !selected.value.isHistoryConversation && byId(selected.value, event.conversation_id) ? selected.value : null);
      const fusion = lifecycle.fusionEventAction(event, item, owner());
      if (fusion === 'voice-ended') {
        const patch = { __voiceEnded: true, has_active_voice_channel: false };
        active.value = active.value.map(row => byId(row, item.conversation_id) ? { ...row, ...patch } : row);
        if (selected.value && !selected.value.isHistoryConversation && byId(selected.value, item.conversation_id)) {
          selected.value = { ...selected.value, ...patch };
        }
      } else if (item && lifecycle.isDigitalCloseAck(event, item, owner())) {
        if (!lifecycle.isConversationEnded(event, item, owner())) callback.expectEnd(item);
        active.value = active.value.filter(row => !byId(row, item.conversation_id));
        if (selected.value && byId(selected.value, item.conversation_id) && !selected.value.isHistoryConversation) {
          back(!refreshForEvent);
        }
        draftByConversation.delete(String(item.conversation_id));
        pendingFaqBatches.delete(String(item.conversation_id));
        liveVisitorIds.delete(String(item.conversation_id));
        automaticSurveys.delete(String(item.conversation_id));
        exitedAssistants.delete(String(item.conversation_id));
      } else if (item) {
        if (!alreadyCountedVisitor(item, event)) active.value = activeModule.applyRealtimeMessage(active.value, event);
      } else if (event.method === 'send') scheduleRefresh();
    }
    if (transcriptLoader && selected.value && !selected.value.isHistoryConversation &&
        sameId(event?.conversation_id, selected.value.conversation_id) &&
        transcriptLoader.receive(event)) syncTranscript();
  }

  function clearSnapshotWait() {
    clearTimeout(snapshotTimer);
    snapshotTimer = undefined;
    snapshotPending.value = refreshTimer !== undefined;
  }

  function waitForSnapshot() {
    clearTimeout(snapshotTimer);
    snapshotFailed.value = false;
    snapshotPending.value = true;
    snapshotTimer = setTimeout(() => {
      snapshotTimer = undefined;
      snapshotPending.value = refreshTimer !== undefined;
      if (enabled()) snapshotFailed.value = true;
    }, 8000);
  }

  function cancelScheduledRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = undefined;
  }

  function refreshActive() {
    cancelScheduledRefresh();
    if (!connected()) { clearSnapshotWait(); return; }
    if (textSeat) waitForSnapshot();
    let requested = false;
    try {
      requested = refresh();
    } catch (_) {
      // Treat a Socket write failure like an unavailable transport.
    }
    if (textSeat && !requested) {
      clearSnapshotWait();
      snapshotFailed.value = true;
    }
  }

  function scheduleRefresh() {
    cancelScheduledRefresh();
    refreshTimer = setTimeout(refreshActive, 250);
    if (textSeat) snapshotPending.value = true;
  }

  async function loadHistory() {
    const revision = historyRevision;
    historyFailed.value = false;
    const operation = historyLoader.loadMore();
    history.value = historyLoader.getState();
    try { await operation; }
    catch (_) { if (current() && revision === historyRevision) historyFailed.value = true; }
    if (current() && revision === historyRevision) history.value = historyLoader.getState();
  }

  function resetHistory() {
    historyRevision++;
    historyLoader.setQuery({ ...activeModule.buildFilterCondition(filters.value.history), sort: sort.value });
    history.value = historyLoader.getState();
    historyFailed.value = false;
  }

  function applyFilter(next = {}) {
    filters.value = { ...filters.value, [tab.value]: { ...next, dateRange: [...(next.dateRange || [])] } };
    if (tab.value === 'history') {
      resetHistory();
      void loadHistory();
    }
  }

  function toggleSort() {
    sort.value = sort.value === 'asc' ? '' : 'asc';
    resetHistory();
    if (tab.value === 'history') void loadHistory();
  }

  function selectTab(value) {
    if (tab.value === value) return;
    attention.stop();
    tab.value = value;
    if (value === 'history') {
      resetHistory();
      void loadHistory();
    }
  }

  function cancelRead() {
    clearTimeout(readTimer);
    readTimer = undefined;
  }

  function scheduleRead() {
    const view = readView.value;
    const loader = transcriptLoader;
    if (!view || !loader || transcript.value.loading || document.visibilityState !== 'visible') {
      cancelRead();
      return;
    }
    if (readTimer !== undefined) return;
    readTimer = setTimeout(() => {
      readTimer = undefined;
      if (!enabled() || readView.value !== view || transcriptLoader !== loader ||
          transcript.value.loading || document.visibilityState !== 'visible') return;
      const conversation = selected.value;
      if (!messaging.markRead(conversation, transcript.value.items)) return;
      active.value = active.value.map(item => {
        if (!byId(item, conversation.conversation_id)) return item;
        const latestIds = lastMessageIds(item);
        // The card may have advanced to a message that the open transcript has not loaded yet.
        const role = item.last_message?.role;
        return !latestIds.length || messaging.hasRead(item, latestIds) || (role && role !== 'visitor')
          ? clearUnread(item) : item;
      });
    }, 300);
  }

  watch(readView, () => { cancelRead(); scheduleRead(); }, { flush: 'sync' });

  function syncTranscript() {
    transcript.value = transcriptLoader?.getState() || { items: [], hasMore: true, loading: false };
    scheduleRead();
  }

  async function loadTranscript(latest = false) {
    const loader = transcriptLoader;
    if (!loader) return;
    if (transcriptJob?.loader === loader) {
      if (!latest) return;
      await transcriptJob.promise;
      if (loader !== transcriptLoader || !current()) return;
    }
    if (latest && !connected()) return;
    transcriptFailed.value = '';
    const promise = (latest === true ? loader.refreshLatest() : loader.loadMore()).catch(() => {
      if (loader === transcriptLoader && current()) transcriptFailed.value = latest ? 'latest' : 'older';
    });
    const operation = { loader, promise };
    transcriptJob = operation;
    syncTranscript();
    await promise;
    if (transcriptJob === operation) transcriptJob = null;
    if (loader === transcriptLoader && current()) syncTranscript();
  }

  function rememberDraft() {
    if (selected.value && !selected.value.isHistoryConversation) {
      draftByConversation.set(String(selected.value.conversation_id), { draft: draft.value, media: attachments.value });
    }
  }

  function openConversation(item, isHistoryConversation = false) {
    if (!item?.conversation_id || !belongs(item)) return false;
    if (item.__voiceAcwEnded) {
      const current = voiceAcwItems.value.find(row => byId(row, item.conversation_id));
      if (!current) return false;
      item = { ...current, ...shadowEdits.get(String(current.conversation_id)) };
    }
    cancelRead();
    attention.stop();
    rememberDraft();
    closeEmailReply();
    composer.invalidate();
    sendTranslation.invalidate();
    translateSend.value = false;
    translationEvents.value = [];
    transcriptLoader?.dispose();
    transcript.value = { items: [], hasMore: true, loading: false };
    resetConversationActions();
    lastInvitation.value = null;
    selected.value = { ...item, isHistoryConversation };
    pane.value = 'messages';
    sendIssue.value = '';
    selectedSendChannel.value = '';
    const saved = !isHistoryConversation && draftByConversation.get(String(item.conversation_id));
    draft.value = saved?.draft || '';
    attachments.value = saved?.media || [];
    transcriptLoader = createTranscriptLoader({
      fetchPage: isHistoryConversation ? conversationApi.getHistoryTranscripts : params =>
        conversationApi.getActiveTranscripts({ ...params, anonymous: item.anonymous }),
      onStoredMessage: isHistoryConversation ? undefined : messaging.receive,
    });
    transcriptLoader.select(item.conversation_id);
    if (!isHistoryConversation) {
      for (const row of messaging.getMessages(item)) transcriptLoader.receive(row);
    }
    void loadTranscript();
    return true;
  }

  function back(refreshOnReturn = true) {
    if (!selected.value) return;
    cancelRead();
    attention.stop();
    rememberDraft();
    closeEmailReply();
    composer.invalidate();
    sendTranslation.invalidate();
    translateSend.value = false;
    translationEvents.value = [];
    transcriptLoader?.dispose();
    transcriptLoader = null;
    selected.value = null;
    transcriptFailed.value = '';
    syncTranscript();
    lastInvitation.value = null;
    pane.value = 'messages';
    resetConversationActions();
    if (refreshOnReturn && tab.value === 'active' && visible.value) refreshActive();
  }

  function showPane(value) {
    attention.stop();
    pane.value = value;
  }

  function writeDetails(attributes, capturedScope, metadata = {}) {
    const conversation = selected.value;
    if (!connected() || (!textSeat && !selectedLiveVoice.value && !currentVoiceAcw.value) ||
        !canEditDetails.value || capturedScope !== detailScope()) return false;
    const payload = protocol.buildConversationDetails(user, conversation, attributes);
    if (!payload || !send(payload)) return false;
    const patch = payload.message.cdr.attributes;
    // update-agent-cdr has no correlated persistence response for remarks.
    if (!selectedLiveVoice.value && !currentVoiceAcw.value && Array.isArray(patch.wrap_up_tag)) {
      callback.tagsSubmitted(conversation, patch, { ...metadata, operation: payload });
    }
    applyPatch(conversation.conversation_id, patch);
    return true;
  }

  function mark() {
    if (!canManage.value) return false;
    const conversation = selected.value;
    const marked = !isMarked.value;
    const payload = protocol.buildConversationMark(user, conversation, marked);
    let written = false;
    try { written = send(payload) === true; } catch (_) { /* Socket write failed */ }
    if (!written) {
      report('disconnected');
      return false;
    }
    // Show the submitted mark immediately. The next platform snapshot replaces
    // the active card, so the mark must stay out of shadowEdits.
    const patch = { marked, mark_type: marked ? 1 : 0 };
    const id = conversation.conversation_id;
    active.value = active.value.map(item => byId(item, id) ? { ...item, ...patch } : item);
    if (selected.value && byId(selected.value, id)) selected.value = { ...selected.value, ...patch };
    report(marked ? 'conversationMarked' : 'conversationUnmarked', 'success');
    return true;
  }

  function clearEnd() {
    endGeneration++;
    clearTimeout(endTimer);
    endBusy.value = false;
  }

  function resetConversationActions() {
    clearEnd();
    surveyGeneration++;
    surveyBusy.value = false;
    endOpen.value = false;
    transferOpen.value = false;
  }

  function submitTransfer(target) {
    if (!transferOpen.value || !canTransfer.value) return false;
    const payload = protocol.buildDigitalTransfer(user, selected.value, target);
    if (!payload || !send(payload)) return false;
    transferOpen.value = false;
    report('transferRequested', 'success');
    return true;
  }

  function createSurvey(conversation) {
    return createSurveyMessage({ conversation, user, locale: getLocale(), origin: identity.origin,
      createLink: conversationApi.createSurveyLink });
  }

  function surveyStillApplies(conversation, allowed) {
    return canManage.value && byId(selected.value, conversation.conversation_id) &&
      allowed(currentItem.value || {}) && allowed(selected.value) &&
      String(surveyTemplateId(currentItem.value) ?? '') === String(surveyTemplateId(conversation) ?? '');
  }

  async function sendManualSurvey() {
    if (!canSurvey.value) return false;
    const conversation = selected.value;
    if (!surveyTemplateId(conversation)) { report('surveyMissing'); return false; }
    const attempt = ++surveyGeneration;
    surveyBusy.value = true;
    const matches = () => attempt === surveyGeneration && surveyStillApplies(conversation, activeModule.canSendManualSurvey);
    try {
      const survey = await createSurvey(conversation);
      if (!matches()) return false;
      if (!updateEcho(messaging.sendSurvey(conversation, survey))) throw new Error('Survey was not submitted');
      report('surveySent', 'success');
      return true;
    } catch (_) {
      if (matches()) report('surveySendFailed');
      return false;
    } finally {
      if (attempt === surveyGeneration) surveyBusy.value = false;
    }
  }

  function requestEndConversation() {
    if (!canEnd.value) return;
    const confirm = settings.value.value.end_conversation_confirmation;
    if ([false, 0, '0', 'false'].includes(confirm)) void endConversation();
    else {
      endOpen.value = true;
      if (assistant.canSummarize && Number(selected.value.enable_conversation_summary) === 1) assistant.requestSummary();
    }
  }

  async function endConversation(input = {}) {
    if (!canEnd.value) return false;
    const conversation = selected.value;
    const id = String(conversation.conversation_id);
    const capturedScope = detailScope();
    const attempt = ++endGeneration;
    endBusy.value = true;
    const matches = () => attempt === endGeneration && canManage.value && capturedScope === detailScope();
    let submitted = false;
    try {
      if (activeModule.canAutoSurvey(conversation)) {
        const template = String(surveyTemplateId(conversation) ?? '');
        if (template && automaticSurveys.get(id) !== template) {
          let survey;
          try { survey = await createSurvey(conversation); } catch (_) { /* PC continues ending after link failure. */ }
          if (!matches()) return false;
          if (!surveyStillApplies(conversation, activeModule.canAutoSurvey)) {
            report('endFailed');
            return false;
          }
          if (survey) {
            let echo;
            try { echo = updateEcho(messaging.sendSurvey(conversation, survey)); } catch (_) { /* Continue ending. */ }
            if (echo) {
              automaticSurveys.set(id, template);
              await new Promise(resolve => setTimeout(resolve, 300));
            }
          }
        }
      }
      if (!matches()) return false;
      const remark = typeof input.remark === 'string' ? input.remark.trim() : '';
      if (remark) {
        // PC submits the remark separately because agent-exit does not write it.
        const summary = protocol.buildConversationDetails(user, { ...conversation, channel: 'digital' }, { remark });
        if (!summary || !send(summary)) { report('endFailed'); return false; }
      }
      const payload = protocol.buildDigitalAgentExit(user, conversation, remark);
      submitted = send(payload) === true;
      if (!submitted) { report('endFailed'); return false; }
      endOpen.value = false;
      endTimer = setTimeout(clearEnd, 12000);
      callback.expectEnd(conversation);
      return true;
    } catch (_) {
      if (matches()) report('endFailed');
      return false;
    } finally {
      if (attempt === endGeneration && !submitted) endBusy.value = false;
    }
  }

  function updateEcho(row) {
    if (row && transcriptLoader?.receive(row)) syncTranscript();
    return row;
  }

  const templateSender = createTemplateSender({
    api: api.templates,
    getConversation: () => templateConversation.value,
    isAvailable: () => templatesOpen.value && canTemplate.value,
    send: template => updateEcho(messaging.sendTemplate(templateConversation.value, template)),
    onBusy: value => { sendBusy.value = value; },
    onIssue: issue => { templateIssue.value = issue; },
  });

  function openTemplates() {
    if (!canTemplate.value || sendBusy.value) return;
    sendIssue.value = '';
    templateIssue.value = '';
    templatesOpen.value = true;
  }

  function closeTemplates() {
    templatesOpen.value = false;
    templateSender.invalidate();
  }

  function sendTemplate(template) {
    if (sendBusy.value) return false;
    templateIssue.value = '';
    return templateSender.submit(template);
  }

  function applyFaqDraft(record) {
    if (!canFaq.value || sendBusy.value) return false;
    const entry = getFaqDraft(record);
    if (!entry) {
      sendIssue.value = 'faqMediaInvalid';
      return false;
    }
    sendIssue.value = '';
    draft.value = entry.text;
    attachments.value = entry.media.map(item => ({ ...item, type: 'image' }));
    return true;
  }

  const composer = createTextSender({
    getConversation: outgoing,
    getScope: input => JSON.stringify([detailScope(), sendChannel.value,
      input?.prepareText ? [translateSend.value, translation.sendScope, translation.customerLanguage] : null]),
    getDraft: () => draft.value,
    getAttachments: () => attachments.value,
    isConnected: input => canSend.value && (input?.isCurrent?.() ?? true) &&
      (!input?.prepareText || (translateSend.value && canSendTranslation.value)),
    checkSensitiveWords: conversationApi.checkSensitiveWords,
    getWhatsappSession: conversationApi.getWhatsappSession,
    onIssue: issue => { sendIssue.value = issue; },
    onBusy: value => { sendBusy.value = value; },
    send: text => updateEcho(messaging.sendText(outgoing(), text, null, sendChannel.value)),
    sendMedia: media => updateEcho(messaging.sendMedia(outgoing(), media, sendChannel.value)),
    clearDraft: () => { draft.value = ''; },
    removeAttachments: count => { attachments.value = attachments.value.slice(count); },
  });

  async function sendFaq(record, panelCurrent) {
    if (!canFaq.value || sendBusy.value || !panelCurrent()) return false;
    const entry = getFaqDraft(record);
    if (!entry) { sendIssue.value = 'faqMediaInvalid'; return false; }
    const id = String(selected.value.conversation_id);
    const key = JSON.stringify([detailScope(), sendChannel.value, record.id, entry]);
    const pending = pendingFaqBatches.get(id) || new Map();
    const remaining = pending.get(key) || {
      text: entry.text, media: entry.media.map(item => ({ ...item, type: 'image' })),
    };
    sendIssue.value = '';
    const echo = await composer.submit({
      ...remaining, preserveDraft: true, isCurrent: () => canFaq.value && panelCurrent(),
      onProgress(type) {
        if (type === 'image') remaining.media.shift();
        else remaining.text = '';
        if (remaining.media.length || remaining.text.trim()) {
          pending.set(key, remaining);
          pendingFaqBatches.set(id, pending);
        }
      },
    });
    if (!echo) return false;
    pending.delete(key);
    if (!pending.size) pendingFaqBatches.delete(id);
    return panelCurrent();
  }

  async function sendSuggestion(row, content) {
    if (!usableSuggestion(row, content)) return false;
    const suggestions = transcript.value.items.filter(assistantModule.isSuggestion);
    const revision = composerSurfaceRevision;
    const scope = detailScope();
    const configId = assistant.config.id;
    const current = () => revision === composerSurfaceRevision && scope === detailScope() && !emailReply.value &&
      assistant.config.id === configId && assistant.config.available && !assistant.config.readonly;
    sendIssue.value = '';
    const echo = await composer.submit({ text: content, media: [], preserveDraft: true, isCurrent: current });
    if (!echo || !current()) return false;
    assistant.consumeSuggestions(suggestions);
    return true;
  }

  function closeEmailReply() {
    emailReplyRevision++;
    emailReply.value = null;
    emailReplyLoading.value = false;
  }

  function emailDraft(data, quoted) {
    const conversation = selected.value;
    const sender = [conversation.email_service_account, conversation.service_account,
      conversation.context?.email_service_account, conversation.context?.service_account]
      .flat().find(isEmailAddress);
    return { ...data, sender, quoted, key: emailKey.value,
      senderLocked: quoted && channelUtils.getPrimaryChannel(conversation.sub_channel || conversation.channel) === 'email' };
  }

  function openEmailReply(row, detail, t) {
    if (!canReplyEmail.value || emailReply.value || !transcript.value.items.includes(row) ||
        row.message_type !== 'email' || row.role === 'agent') return false;
    sendIssue.value = '';
    try {
      const entry = buildEmailReplyDraft(detail, { t });
      emailReply.value = emailDraft(entry, true);
      return true;
    } catch (_) {
      sendIssue.value = 'emailDraft.detailRequired';
      return false;
    }
  }

  function openContactEmail(to) {
    if (!enabled() || !canReplyEmail.value || emailReply.value || emailReplyLoading.value ||
        voiceReplyActive.value || !isEmailAddress(to)) return false;
    emailReply.value = emailDraft({ to, subject: '', body: '' }, false);
    return true;
  }

  function canUseComposerContacts() {
    return enabled() && canReplyEmail.value && !voiceReplyActive.value && !emailReply.value && !emailReplyLoading.value;
  }

  async function openEmailFromComposer(t) {
    if (!canReplyEmail.value || emailReply.value || emailReplyLoading.value || sendChannel.value !== 'email') return;
    sendIssue.value = '';
    const row = [...transcript.value.items].reverse().find(item =>
      item.message_type === 'email' && item.role !== 'agent' && emailSummary(item).id);
    if (!row) {
      const conversation = selected.value;
      emailReply.value = emailDraft({ to: conversation.primary_contact || conversation.customer_info?.email || '',
        subject: '', body: '' }, false);
      return;
    }
    const summary = emailSummary(row);
    const revision = ++emailReplyRevision;
    const key = emailKey.value;
    const sameReply = () => revision === emailReplyRevision && key === emailKey.value && current();
    emailReplyLoading.value = true;
    try {
      const { data } = await api.email.detail(summary.id, user.defaultTenantId);
      if (!sameReply() || !canReplyEmail.value || sendChannel.value !== 'email') return;
      if (data?.code !== 0 || !data.data || typeof data.data !== 'object' || Array.isArray(data.data) ||
          !Object.keys(data.data).length) throw Error('Email detail unavailable');
      openEmailReply(row, { ...summary, ...data.data }, t);
    } catch (_) {
      if (sameReply()) sendIssue.value = 'emailDraft.detailRequired';
    } finally {
      if (sameReply()) emailReplyLoading.value = false;
    }
  }

  function dispatchEmail({ message, text }, key) {
    if (!canReplyEmail.value || emailReply.value?.key !== key || key !== emailKey.value) return false;
    return Boolean(updateEcho(messaging.sendEmail(selected.value, message, text)));
  }

  function sendText({ original = false, isCurrent } = {}) {
    sendIssue.value = '';
    if (sendChannel.value === 'email' || voiceReplyActive.value) return false;
    const media = attachments.value;
    if (translateSend.value && !original) {
      if (!canSendTranslation.value) return false;
      return composer.submit({ media, prepareText: sendTranslation.translate,
        onProgress: type => { if (type === 'text') sendTranslation.accept(); } });
    }
    const originalOptions = original ? { isCurrent,
      onProgress: type => { if (type === 'text') sendTranslation.accept(); } } : {};
    return composer.submit({ media, ...originalOptions });
  }

  function uploadAttachment(file) {
    if (!canUploadAttachment.value || sendBusy.value) return false;
    const channel = attachmentChannel.value;
    sendIssue.value = validateAttachment(file, channel);
    if (sendIssue.value) return false;
    const revision = composerSurfaceRevision;
    return composer.submit({
      text: '',
      media: [],
      preserveDraft: true,
      isCurrent: () => revision === composerSurfaceRevision && canUploadAttachment.value,
      prepareMedia: async current => {
        const upload = blob => {
          if (!current()) throw new Error('Attachment selection changed');
          return api.media.upload(blob);
        };
        const metadata = requiresVideoMeasurement(file, channel) ? await measureVideoMetadata(file, upload) : null;
        const attachment = normalizeUploadedAttachment(await upload(file), file, channel);
        return [withVideoMetadata(attachment, metadata)];
      },
    });
  }

  onMounted(async () => {
    if (!textSeat) return;
    document.addEventListener('visibilitychange', scheduleRead);
    void faqPreference.load();
    try {
      const response = await api.getDigitalSettings();
      if (current()) settings.value = { loaded: true, value: response?.data?.code === 0 ? response.data.data || {} : {} };
    } catch (_) {
      if (current()) settings.value = { loaded: true, value: {} };
    }
    if (current()) attention.sync();
  });

  watch(voiceAcwItems, (_, previousCards) => {
    const previous = selected.value;
    if (!previous || previous.isHistoryConversation) return;
    const item = currentVoiceAcw.value;
    if (item) {
      selected.value = { ...previous, ...item, ...shadowEdits.get(String(item.conversation_id)) };
    } else if (previous.__voiceAcwEnded) {
      const previousPosition = Math.max(0, visibleActiveItems(previousCards).findIndex(row => byId(row, previous.conversation_id)));
      const next = activeItems.value[previousPosition] || activeItems.value[previousPosition - 1];
      if (next?.__itemType === 'task') {
        back(false);
        openCallbackTask(next);
      } else if (!next || !openConversation(next)) back(false);
    }
  });
  watch(socketConnected, online => {
    if (!online) cancelScheduledRefresh();
    if (online && currentVoiceAcw.value) void loadTranscript(true);
    if (!textSeat) return;
    if (online) {
      waitForSnapshot();
      attention.sync();
      if (selected.value && !selected.value.isHistoryConversation && !currentVoiceAcw.value) void loadTranscript(true);
      return;
    }
    attention.stop();
    callback.disconnect();
    resetConversationActions();
    messaging.connectionLost();
    composer.invalidate();
    sendTranslation.invalidate();
    clearSnapshotWait();
    snapshotLoaded.value = false;
    snapshotFailed.value = false;
    active.value = [];
  });
  watch(visible, value => { attention.stop(); if (!value) resetConversationActions(); });
  watch([tab, navigation], ([nextTab, nextPage]) => {
    if (nextTab === 'active' && nextPage === 'workbench' && visible.value && !selected.value) refreshActive();
  });
  watch(emailKey, closeEmailReply);
  watch([visible, signingOut], () => { if (!visible.value || signingOut.value) closeEmailReply(); });
  watch(signingOut, value => { attention.sync(); if (value) resetConversationActions(); });
  watch(canManage, value => { if (!value) resetConversationActions(); });
  watch([templateKey, canTemplate], closeTemplates, { flush: 'sync' });
  onBeforeUnmount(() => {
    disposed = true;
    cancelRead();
    document.removeEventListener('visibilitychange', scheduleRead);
    clearTimeout(snapshotTimer);
    cancelScheduledRefresh();
    resetConversationActions();
    transcriptLoader?.dispose();
    historyLoader.dispose();
    composer.dispose();
    sendTranslation.dispose();
    templateSender.dispose();
    faqPreference.dispose();
    messaging.dispose();
    callback.dispose();
    attention.dispose();
  });

  return {
    tab, sort, filters, pane, selected, snapshotLoaded, snapshotFailed, snapshotPending, historyItems, historyFailed, transcript,
    transcriptFailed, activeItems, endBusy, endOpen, sendBusy, sendIssue, sendChannel, draft,
    emailReply, emailReplyLoading, canReplyEmail, closeEmailReply, openEmailReply, openEmailFromComposer,
    openContactEmail, canUseComposerContacts, dispatchEmail,
    attachments, attachmentAccept, canUploadAttachment, uploadAttachment,
    canSend, canEditDetails, selectedActive, availableChannels, isMarked,
    composerChannels, composerChannel, selectComposerChannel,
    translation, translateSend, showTranslationSwitch, canSendTranslation,
    assistant, useSuggestion, sendSuggestion,
    whatsappFormat, whatsappVoice, whatsappWindow: reactive(whatsappWindow),
    whatsappCallingConversation, whatsappCallingConnected, whatsappCallingDisabled, whatsappCallingRefresh,
    sendWhatsappInvitation, dialWhatsapp, whatsappCallingNotice,
    templatesOpen, templateConversation, templateKey, canTemplate, templateIssue,
    openTemplates, closeTemplates, sendTemplate,
    canFaq, faqPreferences, applyFaqDraft, sendFaq,
    loadFaqPreferences: faqPreference.load, setFaqAutocomplete: faqPreference.setEnabled,
    canManage, canEnd, requestEndConversation, canTransfer, transferOpen, submitTransfer,
    showSurvey, canSurvey, surveyBusy, sendManualSurvey,
    callbackConversation,
    receive, selectTab, refreshActive, loadHistory, applyFilter, toggleSort, openConversation, loadTranscript,
    back, showPane, writeDetails, mark, endConversation, sendText,
  };
}
