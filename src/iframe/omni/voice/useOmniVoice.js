import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import md5 from 'js-md5';
import { isCurrentIdentity, notifyBackground } from '../../session';
import { createOmniApi } from '../api';
import { buildStatusMenu, isVoiceActivityStatus, resolveStatusDisplay, retainStatusDisplay, updateSeatAcw } from '../agent/status';
import { canCallDirectoryAgent, isAgentDirectoryEnabled } from '../agent/directory';
import callsModule from '../bridge/calls';
import { claimHostAgentStatus, confirmedAgentStatusCode, findHostAgentStatus } from '../bridge/agentStatus.mjs';
import socketModule from '../socket';
import { prepareOmniHandshake } from '../socket/omniHandshake.mjs';
import protocol from '../socket/protocol';
import { isCurrentAgentLoggedOutEvent } from '../socket/omniForcedLogout.mjs';
import { flattenPopupContext, incomingOmniEvent, omniPopupInfo, omniPopupKeys } from '../screenPopup.mjs';
import { createOmniGeneralStorage, getGeneralSettings, validateGeneralSettings, writeGeneralSettings } from '../settings/general';
import acwModule from './utils/acw';
import voiceAcwCache from './utils/voiceAcwConversationCache';
import channelUtils from './utils/omniChannelUtils';
import satisfaction from './utils/satisfactionMode';
import phoneModule from './utils/phone';
import hostDial from './utils/hostDial';
import internalDial from './utils/internalDial';
import NxwCall from './utils/nxwebrtc';
import { createConsultSession } from './utils/consult';
import { buildWhatsappDialHeaders, createOutboundConfiguration } from './utils/outbound';
import { buildOutboundDialHeaders } from './utils/outboundSkillsetSelection.mjs';
import { contactCountryCode } from '../conversation/utils/channels.js';
import lifecycle from '../conversation/utils/lifecycle.js';
import { prepareVoiceConsult } from './utils/prepareVoiceConsult.mjs';
import { waitForRelease } from './utils/transportShutdown.mjs';
import { useDirectTransferGuard } from './utils/directTransferGuard';

const successful = response => Number(response?.data?.code) === 0;
const currentCall = call => call && call.phase !== 'ended';
const busyStatuses = ['OFFERED', 'RINGING', 'ACTIVE', 'HOLD', 'ACW', 'CONSULT_BRIDGE'];
const transferWaitMs = 10000;
const statusConfirmationWaitMs = 10000;

export function useOmniVoice(session, {
  invalidate, unavailable, report, isSigningOut, isSwitchingTeam, isHostSignOutPending = () => false, getHostVoiceConfig,
  isHostVoiceConfigLoading, loadHostVoiceConfig, getSelectedConversation, onEvent = () => {},
}) {
  const { userInfo: user, identity, scope, signal } = session;
  const valid = () => !signal.aborted && isCurrentIdentity(identity);
  const socketConnected = ref(false);
  const microphone = ref(true);
  const phoneStatus = ref('connecting');
  const announcedRegistration = ref(false);
  const registration = shallowRef({});
  const tenantSettings = shallowRef(null);
  const tenantSettingsLoaded = ref(false);
  const call = shallowRef(null);
  const surveyModeHint = shallowRef(null);
  const lastSurveyConversation = shallowRef(null);
  const keypadContext = shallowRef(null);
  const callKeypadOpen = computed(() => !!keypadContext.value);
  const dialOpen = ref(false);
  const hostDraft = shallowRef(null);
  const customerDialDraft = shallowRef(null);
  const pendingHold = shallowRef(null);
  const holdBusy = computed(() => !!pendingHold.value);
  const temporaryTransferPending = ref(false);
  const surveyTransferPending = ref(false);
  const directTransfer = useDirectTransferGuard({ origin: identity.origin, tenantId: user.defaultTenantId,
    agentId: user.id, call });
  const transferPending = computed(() => temporaryTransferPending.value || surveyTransferPending.value || directTransfer.pending.value);
  const agentStatus = shallowRef(null);
  const statusOptions = shallowRef([]);
  const statusOptionsState = ref('idle');
  const pendingStatus = shallowRef(null);
  // An in-flight digital availability write is still active if the Socket restarts.
  const statusSync = shallowRef(null);
  const snapshots = shallowRef([]);
  const acwCards = shallowRef([]);
  const consultState = reactive({});
  const countryStorageKey = `omni-phone-country:${identity.origin}:${user.defaultTenantId}:${user.id}`;
  let runtime;
  let retiringRuntime;
  let lineTest;
  let networkLease;
  let generation = 0;
  let ending = false;
  let queuedCall;
  let queuedTimer;
  let holdTimer;
  let transferTimer;
  let consultTransferPending = false;
  let surveyTransferTimer;
  let voiceHint;
  let preCallVoiceIds = new Set();
  let dialing = false;
  let loginMetadataJob;
  let loginAnnounced = false;
  let lastStatusKey;
  let latestVoiceStatus;
  let statusConfirmationTimer;
  let hostDialProgress = Promise.resolve();
  // Keep the requester after a timeout or reconnect, when a platform status can still arrive.
  const hostStatusRecipients = new Map();
  let popupEpoch = 0;
  const popupRequests = new Map();
  const lineTesting = ref(false);
  const lineStopping = ref(false);
  const lineStopFailures = ref(0);
  const networkTesting = ref(false);
  const networkRecovery = ref(false);
  const diagnosticIds = new Set();
  const active = () => valid() && !ending && !isSigningOut() && !networkTesting.value;
  const settingsStorage = createOmniGeneralStorage(localStorage, {
    origin: identity.origin, tenantId: user.defaultTenantId ?? '', userId: user.id ?? '',
  });
  const generalSettings = shallowRef(null);
  const syncGeneralSettings = () => {
    generalSettings.value = getGeneralSettings(settingsStorage, tenantSettings.value, registration.value);
  };
  watch([tenantSettings, registration], syncGeneralSettings, { flush: 'sync' });
  const generalLoading = ref(false);
  const api = createOmniApi(identity, signal, () => { if (valid()) invalidate(); }, settingsStorage);
  const outbound = createOutboundConfiguration({
    api, getUser: () => user, origin: identity.origin, storage: localStorage, state: reactive({}),
  });

  const voiceReady = computed(() => session.voiceSeat !== false && socketConnected.value &&
    microphone.value && phoneStatus.value === 'registered');
  const canDial = computed(() => voiceReady.value && !currentCall(call.value) &&
    !isSigningOut() && !isSwitchingTeam() && !isHostSignOutPending() && !lineTesting.value && !networkTesting.value);
  const manualDialDisabled = computed(() => getHostVoiceConfig().dialDisabled);
  const customerCallbackDisabled = computed(() => getHostVoiceConfig().callbackDisabled);
  const canDialFromPad = computed(() => canDial.value && (!!hostDraft.value || (!isHostVoiceConfigLoading() &&
    !(customerDialDraft.value ? customerCallbackDisabled.value : manualDialDisabled.value))));
  watch([manualDialDisabled, customerCallbackDisabled], ([manualBlocked, customerBlocked]) => {
    if (dialOpen.value && !hostDraft.value && (customerDialDraft.value ? customerBlocked : manualBlocked)) closeDial();
  }, { flush: 'sync' });
  watch(() => getHostVoiceConfig().offlineDisable, disabled => runtime?.setOfflineToneDisabled(disabled), { flush: 'sync' });
  const canAnswer = () => active() && !isSwitchingTeam() && !isHostSignOutPending();
  watch([isHostSignOutPending, isSwitchingTeam], () => {
    if (call.value?.direction === 'inbound' && call.value.phase === 'ringing') {
      runtime?.updateSettings(phoneSettings());
    }
  });
  const canDialCallback = computed(() => canDial.value && consultState.phase === 'idle' && !!outbound.getSelection());
  const canDialWhatsapp = computed(() => canDial.value && !hostDraft.value && consultState.phase === 'idle');
  const directoryDialBlock = computed(() => {
    if (manualDialDisabled.value) return 'workbench.actionUnavailable';
    if (phoneStatus.value === 'other-device') return 'workbench.phoneOtherDevice';
    if (!microphone.value) return 'workbench.microphoneUnavailable';
    if (currentCall(call.value)) return 'workbench.ongoingCall';
    if (!canDial.value || isHostVoiceConfigLoading()) return 'agentDirectory.phoneUnavailable';
    return outbound.getSelection() ? '' : 'workbench.outboundRequired';
  });
  const callbackEnabled = computed(() => [true, 1, '1', 'true'].includes(tenantSettings.value?.scheduled_callback));
  const callbackConversation = computed(() => currentCall(call.value) && call.value?.conversationId
    ? snapshots.value.find(item => String(item.conversation_id) === String(call.value.conversationId)) : null);
  const controlsReady = computed(() => call.value?.phase === 'active' && !isSigningOut());
  const allowDefaultRoute = Number(user.enablePlatformDefaultLineRouting) === 1;
  const statusMenu = computed(() => buildStatusMenu(statusOptions.value)
    .filter(({ status }) => ['READY', 'NOT_READY'].includes(status)));
  const statusChoices = computed(() => statusMenu.value.flatMap(option => option.options || [option]));
  const statusOptionsUnavailable = computed(() => statusOptionsState.value === 'error' ||
    (statusOptionsState.value === 'ready' && !statusMenu.value.length));
  const statusDisplay = shallowRef({ name: '', color: 'red' });
  const seatAcw = shallowRef(null);
  watch([agentStatus, statusOptions], () => {
    if (!agentStatus.value || isVoiceActivityStatus(agentStatus.value.status)) return;
    statusDisplay.value = retainStatusDisplay(statusDisplay.value, resolveStatusDisplay(statusOptions.value,
      agentStatus.value.status, agentStatus.value.status_reason_code, 'RONA'));
  }, { flush: 'sync' });
  const statusSwitchPending = computed(() => !!pendingStatus.value || !!statusSync.value);

  const belongsToSeat = item => (item.tenant_id == null || String(item.tenant_id) === String(user.defaultTenantId)) &&
    (!item.agent_id || String(item.agent_id) === String(user.id));
  const activeVoiceConversation = computed(() => snapshots.value.find(item =>
    call.value?.conversationId && String(item.conversation_id) === String(call.value.conversationId) &&
    belongsToSeat(item) && !item.__voiceAcwEnded));
  const conversation = computed(() => activeVoiceConversation.value ||
    (call.value?.conversationId ? { conversation_id: call.value.conversationId } : null));
  watch(activeVoiceConversation, row => {
    if (row) lastSurveyConversation.value = row;
  }, { flush: 'sync' });
  const surveyConversation = computed(() => {
    const id = call.value?.conversationId;
    if (!id || activeVoiceConversation.value) return activeVoiceConversation.value;
    const selected = getSelectedConversation();
    if (!selected?.isHistoryConversation && String(selected?.conversation_id ?? '') === id) return selected;
    const last = lastSurveyConversation.value;
    return String(last?.conversation_id ?? '') === id ? last : null;
  });
  const fusedSurveyCall = computed(() => channelUtils.isActiveVoiceConversation(surveyConversation.value || {}));
  const voiceMode = computed(() => {
    const hint = surveyModeHint.value;
    const mode = call.value?.satisfactionIvrMode ??
      (hint?.conversationId === call.value?.conversationId ? hint?.mode : null);
    return satisfaction.normalizeSatisfactionMode(mode) ||
      satisfaction.normalizeSatisfactionMode(tenantSettings.value?.satisfaction_ivr_mode);
  });
  const surveyBlocked = computed(() => consultState.phase !== 'idle' || transferPending.value ||
    directTransfer.unavailable.value || fusedSurveyCall.value);
  const voiceActionsAvailable = computed(() => controlsReady.value && socketConnected.value && !holdBusy.value &&
    !!activeVoiceConversation.value && !channelUtils.isActiveVoiceConversation(activeVoiceConversation.value) &&
    !transferPending.value && !directTransfer.unavailable.value);
  const canTransfer = computed(() => voiceActionsAvailable.value && consultState.phase === 'idle');
  const canMute = computed(() => controlsReady.value && phoneStatus.value === 'registered');
  const canUseKeypad = computed(() => active() && canMute.value);
  watch(canUseKeypad, available => { if (!available) closeCallKeypad(); }, { flush: 'sync' });
  const canHold = computed(() => controlsReady.value && phoneStatus.value === 'registered' &&
    !holdBusy.value && consultState.phase === 'idle' && !transferPending.value);
  const showSurvey = computed(() => call.value?.phase === 'active' && voiceMode.value === 'manual' &&
    !fusedSurveyCall.value);
  const canSurvey = computed(() => showSurvey.value && controlsReady.value && socketConnected.value && !surveyBlocked.value);

  function sendCallback(type, content, source) {
    if (!active()) return;
    const message = content === undefined ? { nxlinkType: type } : { nxlinkType: type, content };
    const acknowledgementScope = type === 'dialStatus' && content?.direction === 1 && [0, 5].includes(content.code)
      ? scope : undefined;
    if (type === 'dialStatus' && source) {
      hostDialProgress = hostDialProgress.then(() => notifyBackground({
        active: 'omniHostDialProgress', scope, source, message, acknowledgementScope,
      })).catch(() => {});
      return;
    }
    void notifyBackground({ active: 'toWebMessage', messageType: type, message, acknowledgementScope });
  }

  function clearStatusConfirmation() {
    clearTimeout(statusConfirmationTimer);
    statusConfirmationTimer = undefined;
    pendingStatus.value = null;
  }

  function reportConfirmedStatus(body) {
    if (!body) return;
    const idleCode = confirmedAgentStatusCode(statusChoices.value, body.status, body.status_reason_code);
    const code = idleCode ?? (busyStatuses.includes(body.status) ? 2 : null);
    const pending = pendingStatus.value;
    if (pending && body.status === pending.status &&
        ((!pending.source && body.status === 'READY') || idleCode === Number(pending.reasonCode))) {
      clearStatusConfirmation();
      if (!pending.source) report('switchedTo', 'success', { name: pending.name });
    }
    if (code === null) return;
    const recipient = hostStatusRecipients.get(idleCode);
    if (recipient) hostStatusRecipients.delete(idleCode);
    const key = idleCode === null ? 'busy' : `${body.status}:${idleCode}`;
    if (key === lastStatusKey) return;
    lastStatusKey = key;
    if (recipient?.ambiguous) return;
    if (recipient) {
      void notifyBackground({ active: 'omniHostAgentStatusConfirmed', scope, source: recipient.source, code });
    } else {
      sendCallback('agentStatus', { code });
    }
  }

  function clearHostDraft() {
    clearTimeout(queuedTimer);
    queuedTimer = undefined;
    queuedCall = null;
    if (hostDraft.value) dialOpen.value = false;
    hostDraft.value = null;
  }

  function closeDial() {
    clearHostDraft();
    customerDialDraft.value = null;
    dialOpen.value = false;
  }

  watch(() => customerDialDraft.value?.isCurrent(), current => {
    if (current === false) closeDial();
  });

  function clearHold() {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    pendingHold.value = null;
  }

  function confirmHold(next) {
    const request = pendingHold.value;
    if (!request) return;
    // A snapshot can link a provisional conversation before the platform
    // binds the same SIP leg to its final conversation.
    const sameLeg = next?.callId && request.callId && next.callId === request.callId;
    if (next?.phase !== 'active' || next.connectedAt !== request.connectedAt ||
        (next.callId && request.callId && next.callId !== request.callId) ||
        (!sameLeg && next.conversationId && request.conversationId && next.conversationId !== request.conversationId)) {
      clearHold();
      return;
    }
    if (next.held !== request.held) return;
    clearHold();
    report(request.held ? 'callHeld' : 'callResumed', 'success');
  }

  function clearTransfer() {
    clearTimeout(transferTimer);
    transferTimer = undefined;
    consultTransferPending = false;
    temporaryTransferPending.value = false;
  }

  function trackTransfer(waitForLocalHangup = false) {
    clearTransfer();
    consultTransferPending = waitForLocalHangup;
    temporaryTransferPending.value = true;
    transferTimer = setTimeout(() => {
      // A submitted consultation handoff can complete after a delay. Keep transfer controls locked until this SIP leg ends.
      if (!consultTransferPending) clearTransfer();
      if (active() && currentCall(call.value)) report('transferPending');
    }, transferWaitMs);
  }

  function clearSurveyTransfer() {
    clearTimeout(surveyTransferTimer);
    surveyTransferTimer = undefined;
    surveyTransferPending.value = false;
  }

  function transferToSurvey() {
    if (!active() || !controlsReady.value || surveyBlocked.value) return false;
    let written = false;
    try {
      written = socketConnected.value && runtime?.sendChatMessage(
        protocol.buildVoiceSurveyTransfer(user, surveyConversation.value?.channel)) === true;
    } catch (_) { /* Keep the call available for retry after a failed write. */ }
    if (!written) {
      report('surveyTransferFailed', 'error');
      return false;
    }
    surveyTransferPending.value = true;
    // An unrelated agent status or Socket reconnect does not complete the IVR
    // handoff. Keep the existing retry window when the SIP leg stays active.
    surveyTransferTimer = setTimeout(() => {
      clearSurveyTransfer();
      if (active() && currentCall(call.value)) report('transferPending');
    }, transferWaitMs);
    return true;
  }

  function sendSurvey() {
    if (!canSurvey.value || !transferToSurvey()) return false;
    report('surveyTransferRequested', 'success');
    return true;
  }

  function hangup() {
    if (!currentCall(call.value) || !runtime) return false;
    if (surveyTransferPending.value) return false;
    if (call.value.phase === 'active' && !voiceMode.value && !tenantSettingsLoaded.value) {
      report('voiceSettingsLoading');
      return false;
    }
    const accepted = call.value.phase === 'active' && voiceMode.value === 'auto' && !surveyBlocked.value
      ? transferToSurvey() : runtime.hangupCall();
    if (accepted) closeCallKeypad();
    return accepted;
  }

  const customers = callsModule.createExtensionCalls({
    send: sendCallback, getCall: () => call.value, hangup, survey: sendSurvey,
    canSurvey: () => canSurvey.value,
  });
  const consult = createConsultSession({
    state: consultState,
    getContext: () => ({
      allowed: voiceActionsAvailable.value && ['idle', 'preparing'].includes(consultState.phase),
      controlAvailable: controlsReady.value,
      callActive: call.value?.phase === 'active',
      connected: socketConnected.value,
      conversationId: conversation.value?.conversation_id,
      dialogId: call.value?.dialogId || call.value?.callId,
      agentId: user.id, tenantId: user.defaultTenantId,
      customerName: conversation.value?.customer_name,
      customerNumber: call.value?.caller,
      ringTimeout: agentStatus.value?.consult_ring_timeout_seconds,
    }),
    prepare: options => runtime?.prepareConsult(options) || Promise.resolve(false),
    send: (command, target) => {
      const cancellingSupervised = consultState.supervised && command === 'CONSULT_CANCEL';
      if ((!cancellingSupervised && (transferPending.value || directTransfer.unavailable.value)) ||
          !conversation.value || (!cancellingSupervised && !activeVoiceConversation.value)) return false;
      const payload = protocol.buildVoiceConsultControl(user, conversation.value, target, command, consultState.supervised);
      const submitted = !!payload && runtime?.sendChatMessage(payload) === true;
      if (submitted && command === 'CONSULT_TRANSFER') trackTransfer(true);
      return submitted;
    },
    notify: report,
  });
  watch(voiceActionsAvailable, available => { if (!available) consult.invalidatePreparation(); });
  const refreshAcw = () => {
    acwCards.value = acw.mergeSnapshot(snapshots.value).filter(item => item.__voiceAcwEnded);
  };
  const acw = acwModule.createVoiceAcw({
    getContext: () => ({
      scope, origin: identity.origin, enabled: active() && session.voiceSeat !== false, tenantId: user.defaultTenantId, agentId: user.id,
    }),
    storage: sessionStorage,
    onChange: refreshAcw,
    onRemove: id => {
      snapshots.value = snapshots.value.filter(item => String(item.conversation_id) !== id || !acwModule.isPureVoice(item));
    },
  });

  function applyCall(next) {
    const previous = call.value;
    if (next?.phase === 'ringing' && !currentCall(previous)) seatAcw.value = null;
    const returnToDigital = next?.phase === 'ended' && (consultTransferPending || lifecycle.isFusion(conversation.value));
    const sameCall = previous && currentCall(previous) && (!next?.callId || !previous.callId ||
      next.callId === previous.callId || next.callIds?.includes(previous.callId));
    if (consultState.supervised && (!sameCall || (previous.dialogId || previous.callId) !==
        (next?.dialogId || next?.callId))) consult.reset();
    if (next?.phase === 'ended' && sameCall) directTransfer.end(previous.dialogId || next.dialogId);
    if (!sameCall || !currentCall(next)) {
      lastSurveyConversation.value = null;
      clearSurveyTransfer();
      closeCallKeypad();
    }
    call.value = next ? { ...next, conversationId: next.conversationId ||
      (sameCall ? previous.conversationId : ''), ...(returnToDigital && { returnToDigital }) } : null;
    confirmHold(call.value);
    if (!currentCall(next)) {
      voiceHint = null;
      surveyModeHint.value = null;
      clearHold();
      clearTransfer();
      consult.reset();
    } else {
      if (!sameCall) {
        voiceHint = null;
        surveyModeHint.value = null;
        preCallVoiceIds = new Set(snapshots.value.map(item => String(item.conversation_id)));
      }
      if (next.phase === 'active' && (!sameCall || previous.phase !== 'active')) {
        applyVoiceHint();
        runtime?.refreshSnapshot();
      }
    }
  }

  function applyVoiceHint() {
    if (!voiceHint || call.value?.phase !== 'active' || call.value.conversationId ||
        call.value.direction !== voiceHint.direction ||
        (voiceHint.callId && voiceHint.callId !== call.value.callId)) return;
    const candidate = snapshots.value.find(item => String(item.conversation_id) === voiceHint.id);
    if (candidate && channelUtils.isVoiceConversationEntity(candidate) && belongsToSeat(candidate) &&
        !candidate.__voiceAcwEnded) {
      call.value = { ...call.value, conversationId: voiceHint.id };
      voiceHint = null;
    }
  }

  function linkConnectedVoiceSnapshot() {
    applyVoiceHint();
    const current = call.value;
    if (current?.phase !== 'active' || current.conversationId || voiceHint) return;
    const candidates = snapshots.value.filter(item => belongsToSeat(item) && acwModule.isPureVoice(item) &&
      !item.__voiceEnded && !item.__voiceAcw && !item.__voiceAcwEnded);
    const callIds = [current.callId, ...(current.callIds || [])].filter(Boolean).map(String);
    const exact = candidates.find(item => item.call_id && callIds.includes(String(item.call_id)));
    const newRows = candidates.filter(item => !item.call_id && !preCallVoiceIds.has(String(item.conversation_id)));
    const linked = exact || (newRows.length === 1 ? newRows[0] : null);
    if (linked) call.value = { ...current, conversationId: String(linked.conversation_id) };
  }

  function acceptSocketEvent(event) {
    return (event?.tenant_id == null || String(event.tenant_id) === String(user.defaultTenantId)) &&
      (event?.to == null || event.to === '' || String(event.to) === String(user.id));
  }

  function acceptAgentStatus(event) {
    const body = event.message || {};
    if (String(body.agent_id ?? '') !== String(user.id) ||
        !channelUtils.isVoiceEventChannel(event.channel || body.channel)) return true;
    if (voiceAcwCache.isVoiceAcwInterruptStatus(body.status)) return !acw.isEarlierThanAcw(body);
    if (!['READY', 'NOT_READY', 'ACW'].includes(body.status)) return true;
    const outerId = event.conversation_id, innerId = body.conversation_id;
    if (outerId && innerId && String(outerId) !== String(innerId)) return false;
    const previous = latestVoiceStatus?.operation_role === 'supervisor' ? null : latestVoiceStatus;
    return !voiceAcwCache.isEarlierVoiceStatus(body, previous) && !acw.isEarlierThanAcw(body);
  }

  async function openScreenPopup(event, epoch) {
    if (!socketConnected.value || !incomingOmniEvent(event, user)) return;
    const keys = omniPopupKeys(event, { ...user, origin: identity.origin });
    if (!keys.length || popupRequests.size >= 16 ||
        [...popupRequests.values()].some(request => keys.some(key => request.keys.includes(key)))) return;
    const attempt = crypto.randomUUID();
    const request = { keys, popupEpoch };
    popupRequests.set(attempt, request);
    const current = () => epoch === generation && isOmniPopupCurrent(attempt);
    try {
      const body = event.message;
      let context = {};
      const contextId = body.context_id || event.context_id;
      if (contextId) {
        try { context = flattenPopupContext(await api.getContext(contextId)); } catch (_) { /* optional */ }
      }
      if (!current()) return;
      await notifyBackground({
        active: 'openOmniScreenPopup', keys, scope, attempt,
        info: omniPopupInfo(event, context),
      });
    } finally {
      if (popupRequests.get(attempt) === request) popupRequests.delete(attempt);
    }
  }

  function isOmniPopupCurrent(attempt) {
    return active() && socketConnected.value && popupRequests.get(attempt)?.popupEpoch === popupEpoch;
  }

  function onVoiceSocket(event, epoch) {
    if (!active() || epoch !== generation) return;
    const accepted = acceptSocketEvent(event);
    if (accepted && isCurrentAgentLoggedOutEvent(event, user.id)) {
      invalidate();
      return;
    }
    const body = event.message || {};
    const isVoiceStatus = event.status !== 'error' && event.message_type === 'event' && event.method === 'agent-status' &&
      channelUtils.isVoiceEventChannel(event.channel || body.channel);
    const isAgentVoice = isVoiceStatus && String(body.agent_id ?? '') === String(user.id);
    const isLineStatus = lineTest && isVoiceStatus && (isAgentVoice || body.agent_id == null) &&
      String(body.direction || '').toLowerCase() !== 'inbound' && busyStatuses.includes(body.status);
    if (accepted && (isDiagnosticPayload(event) || isDiagnosticPayload(body) ||
        isLineStatus)) {
      rememberDiagnosticIds(event.conversation_id, body.call_id, body.conversation_id);
      return;
    }
    if (accepted && event.message_type === 'event' && event.method === 'pumpup' && diagnosticIds.size) {
      const field = Array.isArray(body.conversations) ? 'conversations' : 'items';
      if (Array.isArray(body[field])) {
        event = { ...event, message: { ...body, [field]: body[field].filter(item => !isDiagnosticPayload(item)) } };
      }
    }
    onEvent(event);
    if (!accepted) return;
    const items = Array.isArray(event.message?.conversations) ? event.message.conversations : event.message?.items;
    if (event.method === 'pumpup' && event.message_type === 'event' && Array.isArray(items)) {
      snapshots.value = items.filter(item => item?.conversation_id && belongsToSeat(item));
      linkConnectedVoiceSnapshot();
      refreshAcw();
    }
    acw.receive(event, snapshots.value);
    if (event.message_type === 'event' && event.method === 'error') {
      if (!consultTransferPending || (event.conversation_id &&
          String(event.conversation_id) === String(call.value?.conversationId))) clearTransfer();
      report('serverError', 'error');
    }
    if (isAgentVoice || (consultState.supervised && ['conversation-ended', 'member-exit', 'agent-disconnected'].includes(event.method))) {
      consult.receive(event);
    }
    if (!isAgentVoice) return;
    void openScreenPopup(event, epoch);
    const cid = body.conversation_id || event.conversation_id;
    const pendingAcw = pendingStatus.value?.acwConversationId;
    if (pendingAcw && (voiceAcwCache.isVoiceAcwInterruptStatus(body.status) ||
        (body.status === 'ACW' && cid && String(cid) !== pendingAcw))) clearStatusConfirmation();
    if (body.status) {
      agentStatus.value = body;
      seatAcw.value = updateSeatAcw(seatAcw.value, event);
      latestVoiceStatus = cid ? { ...body, conversation_id: cid } : body;
    }
    if (body.status === 'ACTIVE' && cid && currentCall(call.value)) {
      const activeCall = call.value;
      const ids = [activeCall.callId, ...(activeCall.callIds || [])].filter(Boolean).map(String);
      if (body.call_id && ids.includes(String(body.call_id)) &&
          (!activeCall.conversationId || activeCall.conversationId === String(cid))) {
        call.value = { ...activeCall, conversationId: String(cid) };
      } else if (!body.call_id && !activeCall.conversationId &&
          (!body.direction || String(body.direction).toLowerCase() === activeCall.direction)) {
        voiceHint = { id: String(cid), direction: activeCall.direction, callId: activeCall.callId };
        applyVoiceHint();
        if (activeCall.phase === 'active' && !call.value.conversationId) runtime?.refreshSnapshot();
      }
      // A platform event may identify the call by its conversation only. Use
      // its survey mode once that conversation is linked to this SIP leg.
      if (!body.call_id && (!event.conversation_id || !body.conversation_id || String(event.conversation_id) === String(body.conversation_id)) &&
          (!call.value.conversationId || String(cid) === call.value.conversationId) &&
          (!body.direction || String(body.direction).toLowerCase() === activeCall.direction) &&
          Object.hasOwn(body, 'satisfaction_ivr_mode')) {
        surveyModeHint.value = { conversationId: String(cid), mode: body.satisfaction_ivr_mode };
      }
    }
    if (!consultTransferPending && ['READY', 'NOT_READY', 'ACW', 'CONSULT_CANCELED'].includes(body.status)) clearTransfer();
    reportConfirmedStatus(body);
  }

  async function sendLoginMetadata(epoch) {
    const data = registration.value;
    if (loginAnnounced || !socketConnected.value || data.code !== 0) return;
    const connection = popupEpoch;
    let numbers = [];
    try {
      const response = await api.getOutboundNumbers();
      if (successful(response) && Array.isArray(response.data.data)) {
        numbers = response.data.data.map(item => String(item?.number || '')).filter(value => /^\+?\d+$/.test(value));
      }
    } catch (_) { /* Registration remains usable without the outbound caller catalog. */ }
    if (!active() || epoch !== generation || connection !== popupEpoch ||
        !socketConnected.value || data !== registration.value) return;
    loginAnnounced = true;
    sendCallback('login', {
      email: data.email, sipNum: data.sipNum, groupNo: data.groupNo,
      numbers: [...new Set(numbers)].join(','),
    });
    sendCallback('agentExists', { code: 1 });
  }

  function announceRegistration(epoch) {
    if (registration.value.code !== 0 || !socketConnected.value) return;
    if (!loginMetadataJob) {
      const job = sendLoginMetadata(epoch);
      loginMetadataJob = job;
      void job.finally(() => { if (loginMetadataJob === job) loginMetadataJob = null; });
    }
    void loginMetadataJob.then(() => {
      if (!active() || epoch !== generation || !socketConnected.value ||
          phoneStatus.value !== 'registered' || !loginAnnounced) return;
      customers.status('registered');
      announcedRegistration.value = true;
      void drainQueue();
    });
  }

  function prepareSocketHandshake(token, signal) {
    let windowId = sessionStorage.getItem('windUniqueId');
    if (!windowId) {
      windowId = crypto.randomUUID();
      sessionStorage.setItem('windUniqueId', windowId);
    }
    return prepareOmniHandshake({
      origin: identity.origin, token, windowId, signal,
      lang: (localStorage.getItem('omniUiLocale') || localStorage.getItem('locale') || 'en-US').replace('-', '_'),
    });
  }

  function stop({ keepAcwTimer = false } = {}) {
    generation++;
    const release = runtime?.dispose();
    if (release) {
      const pending = retiringRuntime ? Promise.all([retiringRuntime, release]) : release;
      retiringRuntime = pending;
      void pending.then(() => {
        if (retiringRuntime === pending) retiringRuntime = undefined;
      }, () => {});
    }
    runtime = null;
    socketConnected.value = false;
    announcedRegistration.value = false;
    registration.value = {};
    customers.reset();
    consult.reset();
    if (!keepAcwTimer) acw.suspend();
    clearHold();
    clearHostDraft();
    call.value = null;
    closeCallKeypad();
    clearTransfer();
    clearSurveyTransfer();
    voiceHint = null;
    surveyModeHint.value = null;
    lastSurveyConversation.value = null;
    popupEpoch++;
    popupRequests.clear();
    lastStatusKey = null;
    latestVoiceStatus = null;
    clearStatusConfirmation();
    agentStatus.value = null;
    seatAcw.value = null;
    statusDisplay.value = { name: '', color: 'red' };
    statusOptions.value = [];
    statusOptionsState.value = 'idle';
    snapshots.value = [];
    lineTest = undefined;
    lineTesting.value = false;
    lineStopping.value = false;
    lineStopFailures.value = 0;
    return retiringRuntime;
  }

  function rememberDiagnosticIds(...ids) {
    for (const id of ids) if (id) diagnosticIds.add(String(id));
    while (diagnosticIds.size > 32) diagnosticIds.delete(diagnosticIds.values().next().value);
  }

  function isDiagnosticPayload(payload) {
    return [payload?.call_id, payload?.conversation_id].some(id => id && diagnosticIds.has(String(id)));
  }

  function observeLineCall(value) {
    if (!value?.diagnostic) return false;
    rememberDiagnosticIds(value.callId, value.conversationId, ...(value.callIds || []));
    if (value.phase === 'ended' && lineTest) {
      lineTest = undefined;
      lineTesting.value = false;
      lineStopping.value = false;
      lineStopFailures.value = 0;
    }
    return true;
  }

  function startLineTest() {
    if (!active() || !canDial.value || dialing || queuedCall ||
        consultState.phase !== 'idle' || !runtime) return false;
    const operation = runtime;
    const owner = {};
    lineTest = owner;
    lineTesting.value = true;
    closeDial();
    if (operation.placeCall('9196', [], { diagnostic: true }) !== true || lineTest !== owner) {
      lineTest = undefined;
      lineTesting.value = false;
      return false;
    }
    return () => {
      const current = operation.getCallState();
      if (lineTest !== owner || runtime !== operation || !valid() || !current?.diagnostic || !currentCall(current)) return false;
      if (lineStopping.value) return true;
      lineStopping.value = true;
      try {
        if (operation.hangupCall()) return true;
      } catch (_) { /* The diagnostic control remains available for retry. */ }
      lineStopping.value = false;
      return false;
    };
  }

  async function prepareNetworkTest() {
    if (!active() || isSwitchingTeam() || isHostSignOutPending() || session.voiceSeat === false || currentCall(call.value) || lineTesting.value ||
        dialing || queuedCall || consultState.phase !== 'idle') return false;
    const lease = {};
    networkLease = lease;
    networkTesting.value = true;
    closeDial();
    phoneStatus.value = 'connecting';
    try {
      await waitForRelease(stop());
    } catch (error) {
      if (networkLease === lease && valid()) networkRecovery.value = true;
      throw error;
    }
    if (!valid() || ending || networkLease !== lease) return false;
    return {
      token: identity.token,
      restore() {
        if (networkLease !== lease || !valid() || ending) return;
        networkLease = undefined;
        networkTesting.value = false;
        start({ preserveLogin: true });
      },
    };
  }

  function phoneSettings() {
    const settings = getGeneralSettings(settingsStorage, tenantSettings.value || {}, registration.value);
    return { ...settings, enabled: canAnswer() && settings.enabled };
  }

  async function refreshGeneralSettings() {
    const epoch = generation;
    generalLoading.value = true;
    try {
      const response = await api.getTenantSettings();
      if (!active() || epoch !== generation || !successful(response) || !response.data.data) return false;
      const tenant = response.data.data;
      tenantSettings.value = tenant;
      if (Object.hasOwn(tenant, 'auto_answer')) {
        registration.value = { ...registration.value, auto_answer_enable: tenant.auto_answer,
          auto_answer_delay: tenant.auto_answer_delay };
      }
      runtime?.updateSettings(phoneSettings());
      return true;
    } catch (_) {
      return false;
    } finally {
      if (epoch === generation) {
        generalLoading.value = false;
        tenantSettingsLoaded.value = true;
      }
    }
  }

  async function applyGeneralSettings(input) {
    const epoch = generation;
    if (!await refreshGeneralSettings() || !active() || epoch !== generation) return false;
    const previous = phoneSettings();
    const next = validateGeneralSettings(input, previous);
    if (phoneStatus.value === 'registered' && !runtime?.updateSettings(next)) {
      runtime?.updateSettings(previous);
      return false;
    }
    try {
      writeGeneralSettings(settingsStorage, next);
      syncGeneralSettings();
      runtime?.updateSettings(phoneSettings());
      return true;
    } catch (_) {
      runtime?.updateSettings(previous);
      return false;
    }
  }

  async function loadStatusOptions() {
    if (!active() || isSwitchingTeam() || isHostSignOutPending() || statusOptionsState.value === 'loading') return;
    const epoch = generation;
    const current = () => valid() && !ending && epoch === generation;
    statusOptionsState.value = 'loading';
    try {
      const response = await api.getNotReadyCodes();
      if (!current()) return;
      if (!successful(response) || !Array.isArray(response.data.data)) {
        statusOptionsState.value = 'error';
        return;
      }
      statusOptions.value = response.data.data;
      statusOptionsState.value = 'ready';
      if (active()) reportConfirmedStatus(latestVoiceStatus);
    } catch (_) {
      if (current()) statusOptionsState.value = 'error';
    }
  }

  function start({ preserveLogin = false } = {}) {
    if (!active() || runtime) return;
    if (!user.id || !user.defaultTenantId || (session.voiceSeat === false && session.textSeat === false)) {
      phoneStatus.value = 'no-phone';
      return;
    }
    const epoch = ++generation;
    const current = () => active() && epoch === generation;
    phoneStatus.value = 'connecting';
    microphone.value = true;
    loginMetadataJob = null;
    if (!preserveLogin) loginAnnounced = false;
    tenantSettings.value = null;
    tenantSettingsLoaded.value = false;
    acw.resume();
    void outbound.refresh();
    void loadStatusOptions();
    void refreshGeneralSettings();

    const newRuntime = phoneModule.createVoiceRuntime({
      createSocket: socketModule.createIframeOmniSocket,
      createPhone: phoneModule.createPhoneController,
      socketOptions: {
        WebSocket: window.WebSocket, getToken: () => current() ? identity.token : '',
        prepareHandshake: prepareSocketHandshake, getUser: () => user,
        acceptAgentStatus,
        checkSkills: async () => {
          const response = await api.getCurrentAgent();
          return current() && successful(response) && !!response.data.data?.skillsets?.length;
        },
      },
      phoneOptions: {
        voiceEnabled: session.voiceSeat !== false,
        getRegistration: api.getRegistration, getAgentName: () => user.email || '',
        getToken: () => current() ? identity.token : '',
        getDeviceId: () => identity.deviceId,
        hash: md5, createSdk: config => new NxwCall(config),
        audioSrcPath: chrome.runtime.getURL('assets/media'),
        prepareConsult: prepareVoiceConsult,
        getSettings: phoneSettings,
        getCustomConfig: getHostVoiceConfig,
        canAnswer,
        getAutoHangupTimeout: () => tenantSettings.value?.max_call_duration,
        getCallContext: phone => ({
          conversationId: phone?.lastRequest?.getHeader?.('X-Omni-Call-Conversation-ID'),
        }),
        onCallLimitReached: () => { if (current()) report('callLimitReached'); },
        requestMicrophone: async () => {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach(track => track.stop());
        },
        onRegistration: data => {
          if (!current()) return;
          registration.value = data;
          if ([407, 408].includes(data.code)) {
            sendCallback('agentExists', { code: 2 });
            sendCallback('loginstatus');
          }
        },
        onCallEvent: event => {
          if (!current()) return;
          if (event.call?.diagnostic) {
            rememberDiagnosticIds(event.callId, event.fsId);
            return;
          }
          if (event.name === 'onCallReceived') closeDial();
          customers.event(event);
        },
        onCallState: value => { if (current() && !observeLineCall(value)) applyCall(value); },
        onEvent: name => {
          if (current() && name === 'error' && lineTest && lineStopping.value) {
            lineStopping.value = false;
            lineStopFailures.value++;
          }
        },
        onStatus: (value, detail) => {
          if (!current()) return;
          if (value === 'microphone-unavailable') {
            microphone.value = false;
            return;
          }
          phoneStatus.value = value;
          if (value === 'registered') announceRegistration(epoch);
          else {
            announcedRegistration.value = false;
            customers.status(value, detail);
          }
          if (['no-phone', 'other-device', 'failed'].includes(value)) clearHostDraft();
        },
      },
      onSocketStatus: (value, detail) => {
        if (!current()) return;
        if (value === 'token-expired') {
          invalidate();
        } else if (value === 'connected') {
          socketConnected.value = true;
          announceRegistration(epoch);
          if ([409, 411].includes(registration.value.code)) sendCallback('agentExists', { code: 1 });
          void drainQueue();
        } else if (value === 'disconnected' || value === 'error') {
          socketConnected.value = false;
          latestVoiceStatus = null;
          clearStatusConfirmation();
          popupEpoch++;
          popupRequests.clear();
          loginMetadataJob = null;
          announcedRegistration.value = false;
          clearHostDraft();
          if (consultState.supervised) consult.invalidatePreparation();
          else consult.reset();
          if (!consultTransferPending) clearTransfer();
          voiceHint = null;
          if (value === 'disconnected' && !protocol.shouldReconnectOmni({
            code: detail?.code, hasToken: identity.token,
          })) {
            stop({ keepAcwTimer: true });
            phoneStatus.value = 'failed';
          }
        }
      },
      onSocketEvent: event => onVoiceSocket(event, epoch),
    });
    runtime = newRuntime;
    void newRuntime.start().catch(() => {
      if (!current()) return;
      const status = phoneStatus.value;
      stop({ keepAcwTimer: true });
      phoneStatus.value = status === 'other-device' ? status : 'failed';
    });
  }

  function retry() {
    if (networkTesting.value || lineTesting.value) return;
    stop();
    start();
  }

  function receiveHostCall(message) {
    const body = message.info?.content;
    if (!body || !active() || isSwitchingTeam() || lineTesting.value || Date.now() >= message.expiresAt || currentCall(call.value)) return;
    if (['no-phone', 'failed', 'other-device'].includes(phoneStatus.value)) {
      sendCallback('dialStatus', { code: 6 });
      return;
    }
    const numberEntry = message.numberEntry === true;
    const params = body.params ?? '';
    if (!numberEntry && (queuedCall || dialing || !['string', 'number'].includes(typeof params))) return;
    const command = {
      callee: String(body.newcallee ?? body.callee ?? ''),
      originalCallee: String(body.origincallee ?? body.callee ?? ''),
      countryCode: String(body.countryCode ?? '').replace(/^\+/, ''),
      caller: String(body.caller ?? ''),
      params: String(params),
      orderId: String(body.orderId ?? ''),
      countryUnavailable: body.countryUnavailable === true,
      numberEntry,
    };
    if (!hostDial.isHostDialToken(command.callee) &&
        !(/^\+?[\d(). -]+$/.test(command.callee) && /\d/.test(command.callee))) return;
    if (command.callee.length > 512 ||
        (command.caller && !/^\+?\d+$/.test(command.caller)) ||
        (command.countryCode && !/^(?:\d{1,4}|[a-z]{2})$/i.test(command.countryCode)) ||
        /[\r\n]/.test(command.params + command.orderId)) return;
    closeDial();
    const job = { command, source: message.source, expiresAt: message.expiresAt };
    queuedCall = job;
    queuedTimer = setTimeout(() => { if (queuedCall === job) closeDial(); },
      Math.max(0, job.expiresAt - Date.now()));
    void drainQueue();
  }

  function validJob(job) {
    return active() && queuedCall === job && Date.now() < job.expiresAt && canDial.value;
  }
  async function placeHost(job) {
    if (!validJob(job) || dialing) return false;
    const selection = outbound.getSelection();
    if (!selection) {
      customerDialDraft.value = null;
      hostDraft.value = job.command;
      dialOpen.value = true;
      return false;
    }
    dialing = true;
    const stillCurrent = () => validJob(job) && JSON.stringify(outbound.getSelection()) === JSON.stringify(selection);
    try {
      if (!await notifyBackground({ active: 'verifyCallSource', source: job.source }) || !stillCurrent()) return false;
      const { command } = job;
      if (command.numberEntry && command.countryUnavailable) throw new Error('Dial country unavailable');
      const target = command.numberEntry
        ? await internalDial.prepareInternalDial(command.callee, command.countryCode, api, stillCurrent)
        : await hostDial.prepareHostDial(command, api, stillCurrent, () => notifyBackground({
          active: 'normalizeOmniHostNumber', scope,
          content: { callee: command.originalCallee, countryCode: command.countryCode },
        }));
      if (!target || !stillCurrent() ||
          !await notifyBackground({ active: 'verifyCallSource', source: job.source }) || !stillCurrent()) return false;
      const { caller, orderId, params } = job.command;
      const countryCode = target.countryCode ?? command.countryCode;
      let headers = buildOutboundDialHeaders(true, selection,
        countryCode ? [`X-Callee-Country-Code: ${countryCode}`] : []);
      if (caller) {
        headers = headers.filter(value => !/^X-NXCC-Out-Caller-Number:/i.test(value));
        headers.push(`X-NXCC-Out-Caller-Number: ${caller}`);
      }
      if (!command.numberEntry && job.source?.documentId) {
        const content = callsModule.buildCallAck(params);
        if (content) void notifyBackground({ active: 'omniHostCallAck', source: job.source, content });
      }
      const started = runtime?.placeCall(target.number, headers, {
        orderId, params, hostCall: true, validatedHostTarget: target.opaque,
        hostSource: command.numberEntry ? undefined : job.source,
        displayNumber: target.displayNumber, desensitization: target.desensitization,
      }) === true;
      if (started) closeDial();
      else report('taskDialFailed');
      return started;
    } catch (_) {
      if (stillCurrent()) report('taskDialFailed');
      return false;
    } finally {
      if (queuedCall === job) clearHostDraft();
      dialing = false;
      if (queuedCall && queuedCall !== job) void drainQueue();
    }
  }

  async function drainQueue() {
    if (announcedRegistration.value && queuedCall && validJob(queuedCall) && !hostDraft.value) await placeHost(queuedCall);
  }

  async function dialFromPad(value, countryCode) {
    if (!canDialFromPad.value || !active()) return false;
    if (hostDraft.value && queuedCall) return placeHost(queuedCall);
    const draft = customerDialDraft.value;
    if (draft) {
      const current = () => !customerCallbackDisabled.value && dialOpen.value &&
        customerDialDraft.value === draft && draft.isCurrent();
      const started = await dialCustomerNumber(draft.number, current, draft);
      if (started && customerDialDraft.value === draft) closeDial();
      return started;
    }
    const selection = outbound.getSelection();
    if (!selection) return false;
    const raw = String(value).trim();
    const country = String(countryCode || '').replace(/^\+/, '');
    if (!/^\d{0,4}$/.test(country)) return false;
    const number = (raw.startsWith('+') ? '' : country) + raw.replace(/^\+/, '');
    if (!/^\d+$/.test(number)) return false;
    if (!runtime?.placeCall(number, buildOutboundDialHeaders(true, selection,
      country ? [`X-Callee-Country-Code: ${country}`] : []))) return false;
    closeDial();
    return true;
  }

  async function dialConversationCustomer({ number, countryCode, displayNumber }, conversationId, isCurrent) {
    if (!active() || !canDial.value || isHostVoiceConfigLoading() || customerCallbackDisabled.value ||
        dialing || queuedCall || consultState.phase !== 'idle' || !isCurrent() ||
        !/^\+?\d+$/.test(number) || contactCountryCode(countryCode) === null ||
        (conversationId && !/^[A-Za-z0-9_-]+$/.test(conversationId))) return false;
    const current = () => !customerCallbackDisabled.value && !queuedCall && consultState.phase === 'idle' && isCurrent();
    if (outbound.getSelection()) {
      let cancelled = false;
      const stop = watch(() => canDial.value && current(), allowed => {
        if (!allowed) cancelled = true;
      }, { flush: 'sync' });
      try {
        return await dialCustomerNumber(number, () => !cancelled && current(), { countryCode, conversationId, displayNumber });
      } finally {
        stop();
      }
    }
    customerDialDraft.value = { number, countryCode, conversationId, displayNumber, isCurrent: current };
    if (outbound.state.error) void outbound.refresh();
    dialOpen.value = true;
    return true;
  }

  async function dialCustomerNumber(number, stillOnCustomerPage, {
    countryCode = '', conversationId = '', displayNumber = '',
  } = {}) {
    const selection = outbound.getSelection();
    if (!selection || !canDial.value || !active() || dialing || !stillOnCustomerPage()) return false;
    const epoch = generation;
    const isCurrent = () => active() && epoch === generation && canDial.value &&
      stillOnCustomerPage() && JSON.stringify(outbound.getSelection()) === JSON.stringify(selection);
    dialing = true;
    try {
      const target = await internalDial.prepareInternalDial(String(number).trim(), countryCode, api, isCurrent);
      if (!target || !isCurrent()) return false;
      const headers = buildOutboundDialHeaders(true, selection, countryCode ? [`X-Callee-Country-Code: ${countryCode}`] : []);
      if (conversationId) headers.push(`X-Omni-Call-Conversation-ID: ${conversationId}`);
      const started = runtime?.placeCall(target.number, headers, {
        internalCall: true, validatedInternalTarget: target.opaque,
        displayNumber: displayNumber.includes('*') ? displayNumber : target.displayNumber, desensitization: target.desensitization,
        ...(conversationId ? { conversationId } : {}),
      }) === true;
      return started;
    } catch (_) {
      return false;
    } finally {
      dialing = false;
      if (queuedCall && !hostDraft.value) void drainQueue();
    }
  }

  function placeWhatsappCall(target, conversation) {
    if (!active() || !canDialWhatsapp.value || dialing || queuedCall ||
        !/^\d{6,32}$/.test(target?.number || '') || typeof target.displayNumber !== 'string' ||
        !target.displayNumber || /[\r\n]/.test(target.displayNumber)) return false;
    const headers = buildWhatsappDialHeaders(conversation.service_account, conversation.conversation_id);
    if (!headers) return false;
    const started = runtime?.placeCall(target.number, headers, {
      internalCall: true, displayNumber: target.displayNumber,
      desensitization: target.desensitization === 1 ? 1 : 0,
      callbackCallee: target.desensitization === 1 ? target.displayNumber : target.number,
      conversationId: String(conversation.conversation_id).trim(),
    }) === true;
    if (started) closeDial();
    return started;
  }

  function dialDirectoryAgent(agent) {
    if (!active() || !isAgentDirectoryEnabled(user) || directoryDialBlock.value || dialing || queuedCall ||
        !canCallDirectoryAgent(agent)) return false;
    const selection = outbound.getSelection();
    if (!selection) return false;
    const started = runtime?.placeCall(agent.sip, buildOutboundDialHeaders(true, selection), {
      internalCall: true, validatedInternalTarget: true, directoryCall: true, displayNumber: agent.extension,
    }) === true;
    if (started) closeDial();
    return started;
  }

  function openDial() {
    if (!active() || isHostVoiceConfigLoading() || manualDialDisabled.value || lineTesting.value || session.voiceSeat === false ||
        phoneStatus.value === 'other-device' || currentCall(call.value)) return;
    clearHostDraft();
    customerDialDraft.value = null;
    if (outbound.state.error) void outbound.refresh();
    dialOpen.value = true;
  }

  function toggleHold() {
    if (!active() || !canHold.value) return false;
    const { callId, conversationId, connectedAt, held } = call.value;
    const request = { callId, conversationId, connectedAt, held: !held };
    pendingHold.value = request;
    let submitted = false;
    try { submitted = runtime?.holdCall(request.held) === true; } catch (_) { /* Handle rejected SDK commands. */ }
    if (pendingHold.value === request) {
      if (!submitted) {
        clearHold();
        report('holdFailed', 'error');
      } else {
        holdTimer = setTimeout(() => {
          if (pendingHold.value !== request) return;
          clearHold();
          report('holdTimeout');
        }, 8000);
      }
    }
    return submitted;
  }

  function toggleMute() {
    if (!active() || !canMute.value) return false;
    const muted = !call.value.muted;
    const changed = runtime?.muteCall(muted) === true;
    if (changed) report(muted ? 'callMuted' : 'callUnmuted', 'success');
    else report('muteFailed', 'error');
    return changed;
  }

  function openCallKeypad() {
    if (!active() || !canUseKeypad.value) return false;
    if (!keypadContext.value) keypadContext.value = {};
    return true;
  }

  function closeCallKeypad() {
    keypadContext.value = null;
  }

  async function sendDigit(digit) {
    const context = keypadContext.value;
    const current = () => !!context && keypadContext.value === context && active() && canUseKeypad.value;
    if (!current() || !/^[0-9*#]$/.test(String(digit))) return false;
    let sent = false;
    try { sent = await runtime?.sendDTMF(digit, current) === true; } catch (_) { /* Display the send error below. */ }
    if (!current()) return false;
    if (!sent) report('dtmfFailed', 'error');
    return sent;
  }

  async function changeStatus(item, source) {
    const platformStatus = latestVoiceStatus?.status;
    if (currentCall(call.value) || (source && (dialing || (platformStatus !== 'ACW' && busyStatuses.includes(platformStatus))))) {
      if (source) unavailable();
      else report('ongoingCall', 'warning');
      return;
    }
    if (!item || !active() || !socketConnected.value || statusSwitchPending.value) {
      if (source) report('statusUnavailable');
      return;
    }
    const code = Number(item.reasonCode);
    const previous = hostStatusRecipients.get(code);
    const recipient = source ? claimHostAgentStatus(previous, source) :
      previous && { ...previous, ambiguous: true };
    if (source && !recipient) {
      report('statusUnavailable');
      return;
    }
    const acwConversationId = (platformStatus === 'ACW' && latestVoiceStatus.conversation_id) || acwCards.value[0]?.conversation_id;
    const operation = { status: item.status, reasonCode: item.reasonCode, name: item.name, source,
      acwConversationId: String(acwConversationId || '') };
    pendingStatus.value = operation;
    let sent = false;
    try {
      sent = runtime?.changeAgentStatus(item.status, item.reasonCode) === true;
    } catch (_) { /* The connection may close before the write completes. */ }
    if (!sent) {
      clearStatusConfirmation();
      report('statusUnavailable');
      return;
    }
    if (recipient) hostStatusRecipients.set(code, recipient);
    if (pendingStatus.value === operation) {
      statusConfirmationTimer = setTimeout(() => {
        if (pendingStatus.value !== operation) return;
        clearStatusConfirmation();
        if (!operation.source) report('statusUnavailable');
      }, statusConfirmationWaitMs);
    }
    statusSync.value = operation;
    const connection = popupEpoch;
    const current = () => active() && statusSync.value === operation && popupEpoch === connection;
    try {
      const response = await api.switchOnline(item.status === 'READY' ? 1 : 0);
      if (!successful(response) && current()) report('statusSyncFailed');
    } catch (_) {
      if (current()) report('statusSyncFailed');
    } finally {
      if (statusSync.value === operation) statusSync.value = null;
    }
  }

  function selectStatus(item) {
    return changeStatus(statusChoices.value.find(option =>
      option.status === item.status && option.reasonCode === item.reasonCode));
  }

  function transfer(target) {
    if (!active() || !canTransfer.value) return false;
    const payload = protocol.buildVoiceTransfer(user, conversation.value, target);
    if (!payload) return false;
    if (target.targetType !== 'external') {
      const result = directTransfer.submit(() => runtime?.sendChatMessage(payload) === true);
      if (result === 'written' || result === 'unknown') return true;
      report('serverError');
      return false;
    }
    if (!runtime?.sendChatMessage(payload)) {
      report('serverError');
      return false;
    }
    trackTransfer();
    return true;
  }

  function handleBackgroundMessage(message) {
    if (!active()) return;
    if (message.active === 'BackToPop_Call') receiveHostCall(message);
    if (message.active === 'BackToPop_hangup') customers.requestHangup(message.info?.content);
    if (message.active === 'omniHostChangeAgentStatus') {
      void changeStatus(findHostAgentStatus(statusChoices.value, message.code), message.source);
    }
  }

  function beforeSignOut() {
    if (currentCall(call.value) || lineTesting.value || networkTesting.value) {
      unavailable();
      return false;
    }
    notifyPhoneSignOut();
    return true;
  }

  function canHostSignOut() {
    const status = latestVoiceStatus?.status;
    return valid() && !ending && !dialing && !currentCall(call.value) && !currentCall(runtime?.getCallState()) &&
      !lineTesting.value && !networkTesting.value && (status === 'ACW' || !busyStatuses.includes(status));
  }

  function notifyPhoneSignOut() {
    if (registration.value.sipNum) void api.notifyLogout(registration.value.sipNum).catch(() => {});
  }

  async function completeSignOut(notifyAfterConfirmation = false) {
    ending = true;
    if (notifyAfterConfirmation) notifyPhoneSignOut();
    runtime?.changeAgentStatus('LOGGED_OUT', 0);
    if (runtime?.unregisterPhone()) await new Promise(resolve => setTimeout(resolve, 1000));
    if (!valid()) return;
    stop();
    acw.clear();
  }

  function quiesce() {
    ending = true;
    networkLease = undefined;
    hostStatusRecipients.clear();
    return stop();
  }

  onMounted(async () => {
    await loadHostVoiceConfig();
    start();
  });
  onBeforeUnmount(() => {
    quiesce();
    outbound.reset();
    acw.dispose();
  });

  return {
    user, api, outbound, allowDefaultRoute, countryStorageKey, phoneStatus, microphone,
    generalSettings, generalLoading, tenantSettingsLoaded, refreshGeneralSettings, applyGeneralSettings,
    tenantSettings: computed(() => tenantSettings.value),
    sipNum: computed(() => registration.value.sipNum || ''),
    lineTesting, lineStopping, lineStopFailures, networkTesting, networkRecovery, startLineTest, prepareNetworkTest, quiesce,
    callbackEnabled, callbackConversation, canDialCallback, canDialWhatsapp, placeWhatsappCall,
    directoryDialBlock, dialDirectoryAgent,
    getWorkbenchTimezone: () => settingsStorage.getItem('nx-utc') || 'UTC+08:00',
    socketConnected, call, acwCards, callKeypadOpen, dialOpen, hostDraft, customerDialDraft, holdBusy, canDial,
    manualDialDisabled, customerCallbackDisabled, canDialFromPad,
    controlsReady, canHold, canMute, canUseKeypad, canTransfer, showSurvey, canSurvey, consultState, activeVoiceConversation, statusMenu, statusDisplay, agentStatus, statusSwitchPending,
    seatAcw, statusOptionsLoading: computed(() => statusOptionsState.value === 'loading'), statusOptionsUnavailable, loadStatusOptions,
    transferPending, closeDial, openDial, dialFromPad, dialCustomerNumber, dialConversationCustomer, toggleHold, selectStatus, transfer, retry,
    beforeSignOut, canHostSignOut, completeSignOut, handleBackgroundMessage, isOmniPopupCurrent, hangup, survey: sendSurvey,
    startConsult: consult.start, cancelConsult: consult.cancel, mergeConsult: consult.merge,
    cancelConsultPreparation: consult.invalidatePreparation,
    transferConsult: consult.transfer,
    sendConversation: payload => active() && socketConnected.value && runtime?.sendChatMessage(payload) === true,
    refreshConversations: () => active() && runtime?.refreshSnapshot() === true,
    answer: () => runtime?.answerCall(),
    toggleMute,
    openCallKeypad, closeCallKeypad, sendDigit,
    playKeyTone: digit => runtime?.playKeyTone(digit),
  };
}
