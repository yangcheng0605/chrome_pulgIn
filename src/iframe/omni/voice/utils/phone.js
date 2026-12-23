/** 模块：封装 NxwCall 注册和当前通话状态，协调 SDK／后端确认、保持、计时及清理。 */
const { createAutoAnswer } = require('./autoAnswer');
const { isHostDialToken } = require('./hostDial');
const { createCallLimitCountdown, parseCallLimit } = require('./callLimit');
const { getVoiceHoldStatusFromAgentStatus, getVoiceStatusCallId } = require('./voiceHoldStatus');
const { isVoiceEventChannel, normalizeChannelList } = require('./omniChannelUtils');
const { disconnectPhone } = require('./transportShutdown.mjs');

function withOfflineTone(mask, disabled) {
  const offlineTone = 0x20;
  return disabled ? mask & ~offlineTone : mask | offlineTone;
}

function plainDialNumber(value) {
  const number = String(value ?? '').trim();
  return /^\+?\d+$/.test(number) ? number.replace(/^\+/, '') : '';
}

/** iframe-only wrapper around the existing NxwCall SDK. */
function createPhoneController(options) {
  const {
    getRegistration,
    voiceEnabled = true,
    getToken,
    getAgentName = () => '',
    getDeviceId,
    hash,
    createSdk,
    audioSrcPath,
    beforeStart = async () => {},
    requestMicrophone = async () => {},
    onStatus = () => {},
    onEvent = () => {},
    onCallEvent = () => {},
    onCallState = () => {},
    getCallContext = () => ({}),
    getCustomConfig = () => ({}),
    getSettings = () => null,
    canAnswer = () => true,
    onRegistration = () => {},
    getAutoHangupTimeout = () => null,
    isAutoHangupEnabled = () => true,
    onCallLimitReached = () => {},
  } = options;
  const schedule = options.setTimeout || setTimeout;
  const cancel = options.clearTimeout || clearTimeout;
  const repeat = options.setInterval || setInterval;
  const stopRepeat = options.clearInterval || clearInterval;
  const now = options.now || Date.now;
  let phone = null;
  let dtmfQueue = null;
  let pending = null;
  let rejectPending = null;
  let timeout = null;
  let disposed = false;
  let generation = 0;
  let registered = false;
  let outboundPending = false;
  let outboundNumber = '';
  let outboundMetadata = {};
  let previousFsId = '';
  let disconnecting;
  const pendingActive = new Map();
  let statusSequence = 0;
  let activeSequence = 0;
  let holdSequence = 0;
  let holdVersion = 0;
  let sipNumber = '';
  let voiceStatusVersion = 0;
  let backendLeg = null;
  let previousBackendCallId = '';
  function resetPendingStatus() {
    pendingActive.clear();
    statusSequence = activeSequence = holdSequence = 0;
    holdVersion = 0;
    if (backendLeg) previousBackendCallId = backendLeg.callId;
    backendLeg = null;
  }
  function resolveDialogId() {
    const unusable = (value) => !value || value === 'undefined' || value === 'null';
    const full = String(phone?.lastCallUUID || '').trim();
    if (full.includes('_TAG_')) {
      const separator = full.lastIndexOf('_TAG_');
      const callId = full.slice(0, separator).trim();
      const remoteTag = full.slice(separator + 5).trim();
      return unusable(callId) || unusable(remoteTag) ? '' : full;
    }
    const callId = String(phone?.lastCallId || '').trim();
    const remoteTag = String(phone?.lastRemoteTag || '').trim();
    return unusable(callId) || unusable(remoteTag) ? '' : `${callId}_TAG_${remoteTag}`;
  }
  function applyMatchedStatus(event, sequence) {
    const applyMetadata = event.status === 'ACTIVE' && sequence > activeSequence;
    const changesHold = getVoiceHoldStatusFromAgentStatus(event) !== null;
    const version = Number(event.status_version);
    const hasVersion = Number.isSafeInteger(version) && version > 0;
    if (changesHold && (sequence <= holdSequence || (hasVersion && version <= holdVersion))) return null;
    const applyHold = changesHold;
    if (!applyMetadata && !applyHold) return null;
    const result = callState.applyAgentStatus(event, { applyMetadata, applyHold });
    if (applyMetadata) activeSequence = sequence;
    if (applyHold) {
      holdSequence = sequence;
      if (hasVersion) holdVersion = version;
    }
    return result ?? (applyHold ? 'hold-unchanged' : null);
  }
  function applyPendingStatus() {
    for (const [key, { event, sequence }] of pendingActive) {
      if (!callState.matchesAgentStatus(event)) continue;
      applyMatchedStatus(event, sequence);
      pendingActive.delete(key);
    }
  }
  function observeBackendLeg(event) {
    if (!normalizeChannelList(event.channel).includes('voice') || !event.agent_id ||
        !sipNumber || String(event.sip_number ?? '') !== sipNumber) return;
    const version = Number(event.status_version);
    if (!Number.isSafeInteger(version) || version <= voiceStatusVersion) return;
    voiceStatusVersion = version;
    const call = callState.getState();
    if (!call || call.phase === 'ended') return;
    const inbound = call.direction === 'inbound';
    if (!inbound && (!outboundPending || outboundMetadata.diagnostic)) return;
    const callId = String(event.call_id || '');
    const conversationId = String(event.conversation_id || '');
    if (!callId || !conversationId || callId === previousBackendCallId ||
        (call.conversationId && call.conversationId !== conversationId)) return;
    if (!backendLeg) {
      if (event.direction !== call.direction || event.status !== (inbound ? 'RINGING' : 'OFFERED')) return;
      const number = inbound ? plainDialNumber(call.caller) :
        plainDialNumber(outboundNumber) || plainDialNumber(outboundMetadata.displayNumber);
      const numbers = inbound ? [event.caller_number] : [event.customer_number, event.callee_number];
      const matchesDirectorySip = !inbound && outboundMetadata.directoryCall &&
        numbers.some(value => String(value ?? '').trim() === outboundNumber);
      if (matchesDirectorySip || (number && numbers.some(value => plainDialNumber(value) === number))) {
        backendLeg = { callId, conversationId, status: event.status };
      }
      return;
    }
    // A confirmed backend leg may use a different Call-ID and direction label than SIP.
    if (backendLeg.callId === callId && backendLeg.conversationId === conversationId &&
        ((backendLeg.status === 'OFFERED' && event.status === 'RINGING') ||
          (backendLeg.status === 'RINGING' && event.status === 'ACTIVE'))) {
      backendLeg.status = event.status;
    }
  }
  function bindBackendLeg() {
    const call = callState.getState();
    const answered = call?.phase === 'active' || (call?.direction === 'inbound' && call.phase === 'answering');
    return backendLeg?.status === 'ACTIVE' && answered &&
      callState.updateIdentity('', '', '', backendLeg.callId);
  }
  let dialAvailable = false;
  const listeners = [];
  const callState = createVoiceState({ now });
  let limitAttached = false;
  let observedAutoTimeout = null;
  const callLimit = createCallLimitCountdown({
    now,
    onExpire: () => {
      if (!disposed && callState.getState()?.phase === 'active')
        onCallLimitReached(presentedCall());
    },
  });
  function resetCallLimit() {
    callLimit.reset();
    limitAttached = false;
    observedAutoTimeout = null;
  }
  function syncCallLimit() {
    const call = callState.getState();
    if (!call || call.phase === 'ended' || !isAutoHangupEnabled() ||
      (call.direction === 'outbound' && outboundMetadata.diagnostic)) {
      resetCallLimit();
      return;
    }
    if (call.phase !== 'active') return;
    const eventTimeout = parseCallLimit(call.autoTimeout);
    if (!limitAttached || eventTimeout !== observedAutoTimeout) {
      limitAttached = true;
      observedAutoTimeout = eventTimeout;
      // As on PC, settings arriving later alone do not restart an already connected call.
      callLimit.start(eventTimeout ?? getAutoHangupTimeout());
    }
  }
  const autoAnswer = createAutoAnswer({
    getCall: () => callState.getState(),
    getSettings,
    answer: (headers) => answerCall(headers),
    setTimeout: schedule,
    clearTimeout: cancel,
  });
  let durationTimer = null;
  function stopDurationTimer() {
    if (durationTimer !== null) stopRepeat(durationTimer);
    durationTimer = null;
  }
  function presentedCall() {
    const call = callState.getState();
    if (!call) return null;
    let durationSeconds = 0;
    if (call.phase === 'active' && call.connectedAt !== null) {
      let sdkTime;
      try {
        sdkTime = Number(phone?.talkingTime);
      } catch (_) {
        sdkTime = NaN;
      }
      durationSeconds =
        Number.isFinite(sdkTime) && sdkTime >= 0
          ? Math.floor(sdkTime / 1000)
          : Math.max(0, Math.floor((now() - call.connectedAt) / 1000));
    }
    return { ...call, durationSeconds, autoHangupRemaining: callLimit.remaining(),
      ...(call.direction === 'outbound' && outboundMetadata.diagnostic && { diagnostic: true }) };
  }
  function publishCallState() {
    syncCallLimit();
    callLimit.tick();
    onCallState(presentedCall());
  }
  function syncDurationTimer() {
    if (callState.getState()?.phase !== 'active') {
      stopDurationTimer();
      return;
    }
    if (durationTimer === null)
      durationTimer = repeat(() => {
        if (!disposed && callState.getState()?.phase === 'active') publishCallState();
        else stopDurationTimer();
      }, 1000);
  }
  function handleCallEvent(event, ...args) {
    const currentCall = callState.getState();
    if (event === 'onCallReceived' && currentCall && currentCall.phase !== 'ended') {
      onEvent(event, ...args);
      return;
    }
    if (
      (event === 'placeCall' || event === 'onCallReceived') &&
      (!currentCall || currentCall.phase === 'ended')
    ) {
      dtmfQueue = null;
      const context = getCallContext(phone) || {};
      const headers = phone?.lastRequest;
      const readHeader = (name) =>
        typeof headers?.getHeader === 'function' ? headers.getHeader(name) : null;
      const masked = String(readHeader('X-AICC-HasEncrypt')).toLowerCase() === 'true';
      const rawCaller = typeof args[0] === 'string' ? args[0].split('@')[0] : '';
      const caller =
        event === 'onCallReceived'
          ? masked
            ? readHeader('X-AICC-DisplayCaller') || ''
            : rawCaller
          : outboundMetadata.displayNumber || rawCaller || outboundNumber;
      callState.start({
        direction: event === 'placeCall' ? 'outbound' : 'inbound',
        // placeCall is emitted before the SDK clears the previous call's identity.
        callId: event === 'placeCall' ? '' : context.callId || phone?.lastCallId,
        dialogId: event === 'placeCall' ? '' : resolveDialogId(),
        conversationId: event === 'onCallReceived' ? context.conversationId : outboundMetadata.conversationId,
        caller,
      });
      resetPendingStatus();
      autoAnswer.reset();
      resetCallLimit();
    }
    const identityEvent = [
      'placeCallOK',
      'onProgress',
      'onAccept',
      'onCallReceived',
      'onCallAnswering',
      'onCallAnswered',
      'onCallHangup',
      'onReject',
    ].includes(event);
    const callId = identityEvent ? phone?.lastCallId || '' : '';
    const fsId = identityEvent && phone?.lastFsUUID !== previousFsId ? phone?.lastFsUUID || '' : '';
    // The SDK can publish the new outbound Call-ID before it replaces the
    // previous call's remote tag. Only acceptance identifies the outbound leg.
    const dialogEvent = event === 'onAccept' || event === 'onCallReceived' ||
      (event === 'onCallAnswered' && currentCall?.direction === 'inbound');
    const dialogId = dialogEvent ? resolveDialogId() : '';
    // The SDK reads this ID from the current incoming INVITE before emitting onCallReceived.
    const ccCallId = event === 'onCallReceived' ? phone?.lastCcCallId || '' : '';
    const identityChanged = identityEvent && callState.updateIdentity(callId, fsId, dialogId, ccCallId);
    if (identityChanged) applyPendingStatus();
    if (event === 'onCallHangup' || event === 'onReject') outboundPending = false;
    // The SDK can acknowledge or roll back a SIP re-INVITE locally. Keep the
    // displayed hold state tied to the platform's voice status events.
    const sdkChanged = callState.applySdk(event, args[0]);
    const backendChanged = ['onCallAnswering', 'onCallAnswered'].includes(event) && bindBackendLeg();
    if (backendChanged) applyPendingStatus();
    if (sdkChanged || identityChanged || backendChanged) {
      syncDurationTimer();
      publishCallState();
    }
    if (
      [
        'placeCall',
        'placeCallOK',
        'onProgress',
        'onAccept',
        'onCallReceived',
        'onCallAnswering',
        'onCallAnswered',
        'onCallHangup',
        'onReject',
      ].includes(event)
    ) {
      const readHeader = (name) =>
        callState.getState()?.direction === 'inbound'
          ? phone?.lastRequest?.getHeader?.(name) || ''
          : '';
      onCallEvent({
        name: event,
        call: presentedCall(),
        callId,
        fsId,
        ccCallId,
        direction: phone?.nxDirectionType,
        metadata: { ...outboundMetadata },
        headers: {
          callee: readHeader('X-NXCC-Caller-DID'),
          orderId: readHeader('X-ORDER-ID'),
          other: readHeader('X-CALL-OTHERS'),
          encrypted: readHeader('X-AICC-HasEncrypt'),
        },
      });
    }
    if (event === 'onCallHangup' || event === 'onReject') {
      if (callState.getState()?.phase === 'ended') dtmfQueue = null;
      previousFsId = phone?.lastFsUUID || '';
      resetPendingStatus();
    }
    onEvent(event, ...args);
    autoAnswer.update();
  }
  function detach() {
    const emitter = phone?.myEvents;
    for (const [name, handler] of listeners.splice(0)) {
      if (typeof emitter?.off === 'function') emitter.off(name, handler);
      else if (typeof emitter?.removeListener === 'function') emitter.removeListener(name, handler);
    }
  }
  function disconnect() {
    dtmfQueue = null;
    autoAnswer.reset();
    resetCallLimit();
    resetPendingStatus();
    sipNumber = '';
    voiceStatusVersion = 0;
    stopDurationTimer();
    dialAvailable = false;
    detach();
    const current = phone;
    phone = null;
    if (current && typeof current.disconnect === 'function') {
      // A retired NxwCall can still emit an error while its async connect/stop
      // settles. Keep that error local after removing all business listeners.
      current.myEvents?.on?.('error', () => {});
      const release = disconnectPhone(current);
      disconnecting = disconnecting ? Promise.all([disconnecting, release]) : release;
      void disconnecting.catch(() => {});
    }
    return disconnecting;
  }
  function clearTimer() {
    if (timeout !== null) cancel(timeout);
    timeout = null;
  }
  function fail(error) {
    generation++;
    registered = false;
    clearTimer();
    disconnect();
    const reject = rejectPending;
    rejectPending = null;
    pending = null;
    if (reject) reject(error);
    if (!disposed) onStatus('failed', error);
  }
  function register() {
    if (disposed) return Promise.reject(new Error('Phone controller disposed'));
    if (pending) return pending;
    const current = ++generation;
    pending = new Promise((resolve, reject) => {
      rejectPending = reject;
      Promise.resolve()
        .then(async () => {
          const token = getToken();
          if (!token) throw new Error('Missing iframe authentication token');
          if (!voiceEnabled) {
            await beforeStart({ required: false });
            if (disposed || current !== generation) return;
            rejectPending = null;
            onStatus('no-phone');
            resolve({ required: false });
            return;
          }
          let response;
          try {
            response = await getRegistration({
              agent_name: String(getAgentName() || '').trim(),
              device_unique_identification: getDeviceId() || '',
            });
          } catch (error) {
            const body = error?.response?.data;
            const status = Number(error?.response?.status);
            if ([401, 403].includes(status)) throw error;
            const code = [body?.code, status].find((value) =>
              [407, 408, 409, 411].includes(Number(value))
            );
            if (code == null) throw error;
            response = { data: { ...(body && typeof body === 'object' ? body : {}), code } };
          }
          if (disposed || current !== generation) return;
          const code = Number(response?.data?.code);
          if ([407, 408, 409, 411].includes(code)) {
            const otherDevice = [409, 411].includes(code);
            onRegistration({ code });
            if (otherDevice) onStatus('other-device');
            await beforeStart({ required: false });
            if (disposed || current !== generation) return;
            rejectPending = null;
            if (!otherDevice) onStatus('no-phone');
            resolve({ required: false });
            return;
          }
          const data = response?.data?.data;
          if (
            ![0, '0'].includes(response?.data?.code) ||
            !data?.domain ||
            !data?.url ||
            !data?.sip_number ||
            !data?.email ||
            !data?.utc_date
          ) {
            const error = new Error('Phone registration failed');
            error.response = response;
            throw error;
          }
          const sipInfo = { nodeIp: data.node_ip || '', sipNum: data.sip_number };
          sipNumber = String(sipInfo.sipNum);
          onRegistration({
            code: 0,
            email: data.email,
            groupNo: data.group_no ?? '',
            sipNum: data.sip_number,
            auto_answer_enable: data.auto_answer_enable,
            auto_answer_delay: data.auto_answer_delay,
          });
          // PC connects the Omni Socket with these parameters before creating NxwCall.
          await beforeStart({ required: true, sipInfo });
          if (disposed || current !== generation) return;
          Promise.resolve()
            .then(requestMicrophone)
            .catch(() => {
              if (!disposed && current === generation) onStatus('microphone-unavailable');
            });
          const config = {
            nxuser: data.sip_number,
            nxpass: hash(`${data.email}:${data.domain}:${data.utc_date}`),
            nxtype: 7,
            logLevel: 'debug',
            retries: 0,
            playTone: withOfflineTone(0x1ff, getCustomConfig()?.offlineDisable),
            audioElementId: 'remoteAudio',
            playElementId: 'playAudio',
            audioSrcPath,
            domain: data.domain,
            wssurl: data.url,
            ccAgent: data.email,
            ccToken: token,
            ccQueue: data.group_no,
            expires: 7200,
            tabTsWaitMsg: 300000,
            gain: 2,
            mosInfo: 1,
            agentType: 2,
            confirmAnswer: true,
            fakeICE: 0x03,
            checkDevice: true,
            omniReg: 1,
          };
          phone = createSdk(config);
          phone?.setAutoAnswer?.(false);
          phone?.setAutoAnswerDelay?.(0);
          if (getSettings()) updateSettings(getSettings());
          if (!phone?.myEvents || typeof phone.myEvents.on !== 'function')
            throw new Error('Phone SDK events unavailable');
          const on = (name, handler) => {
            listeners.push([name, handler]);
            phone.myEvents.on(name, handler);
          };
          on('onRegistered', () => {
            if (disposed || current !== generation) return;
            registered = true;
            dialAvailable = true;
            clearTimer();
            rejectPending = null;
            onStatus('registered');
            resolve({ required: true, sipInfo });
          });
          on('onUnregistered', (statusCode) => {
            dialAvailable = false;
            if (disposed || current !== generation) return;
            if (registered && String(statusCode) !== '403')
              onStatus('reconnecting', { source: 'onUnregistered', statusCode });
            else {
              const error = new Error('Phone registration failed');
              error.source = 'onUnregistered';
              error.statusCode = statusCode;
              error.initialRegistration = !registered;
              fail(error);
            }
          });
          on('onServerDisconnect', () => {
            dialAvailable = false;
            if (!disposed && current === generation)
              onStatus('reconnecting', { source: 'onServerDisconnect' });
          });
          const callEvent =
            (event) =>
            (...args) => {
              if (!disposed && current === generation) handleCallEvent(event, ...args);
            };
          // Core events follow the order used by the PC and original iframe dialers.
          on('placeCall', callEvent('placeCall'));
          on('placeCallOK', callEvent('placeCallOK'));
          on('onAccept', callEvent('onAccept'));
          on('onProgress', callEvent('onProgress'));
          on('onCallReceived', callEvent('onCallReceived'));
          on('onCallAnswering', callEvent('onCallAnswering'));
          on('onCallAnswered', callEvent('onCallAnswered'));
          on('onCallHangup', callEvent('onCallHangup'));
          on('onReject', callEvent('onReject'));
          on('onCallHold', callEvent('onCallHold'));
          for (const event of [
            'progressSilience',
            'progressVoice',
            'report',
            'onMessageReceived',
            'devicePermission',
            'deviceValid',
            'errorAnswer',
            'error',
          ]) {
            on(event, (...args) => {
              if (!disposed && current === generation) handleCallEvent(event, ...args);
            });
          }
          timeout = schedule(() => {
            if (current === generation) fail(new Error('Phone registration timed out'));
          }, 30000);
        })
        .catch((error) => {
          if (!disposed && current === generation) fail(error);
        });
    });
    return pending;
  }
  function dispose() {
    if (disposed) return disconnecting;
    disposed = true;
    generation++;
    clearTimer();
    const release = disconnect();
    const reject = rejectPending;
    rejectPending = null;
    pending = null;
    if (reject) reject(new Error('Phone controller disposed'));
    return release;
  }
  function applyAgentStatus(event) {
    observeBackendLeg(event || {});
    if (!['ACTIVE', 'HOLD'].includes(event?.status)) return null;
    const backendChanged = event.status === 'ACTIVE' && bindBackendLeg();
    const sequence = ++statusSequence;
    const matches = callState.matchesAgentStatus(event);
    const result = matches ? applyMatchedStatus(event, sequence) : null;
    if (backendChanged) applyPendingStatus();
    if (backendChanged || (result && result !== 'hold-unchanged')) {
      publishCallState();
      if (result && !['timeout-updated', 'hold-updated', 'hold-unchanged'].includes(result))
        onCallEvent({ name: 'agent-status', call: presentedCall() });
    } else if (
      !matches &&
      callState.getState()?.phase !== 'ended' &&
      callState.getState() &&
      getVoiceStatusCallId(event)
    ) {
      const kind = getVoiceHoldStatusFromAgentStatus(event) === false ? 'UNHOLD' : event.status;
      const id = `${getVoiceStatusCallId(event)}:${kind}`;
      const previous = pendingActive.get(id);
      if (getVoiceHoldStatusFromAgentStatus(event) !== null &&
          Number(previous?.event.status_version) > Number(event.status_version)) return null;
      pendingActive.delete(id);
      pendingActive.set(id, { event: { ...event }, sequence });
      // Ordinary ACTIVE cannot erase an explicit hold/unhold awaiting SDK identity.
      if (pendingActive.size > 16) pendingActive.delete(pendingActive.keys().next().value);
    }
    return result;
  }
  function answerCall(headers) {
    const call = callState.getState();
    if (
      disposed ||
      !canAnswer() ||
      !phone ||
      !call ||
      call.direction !== 'inbound' ||
      call.phase !== 'ringing' ||
      typeof phone.answerCall !== 'function'
    )
      return false;
    autoAnswer.reset();
    try {
      if (phone.answerCall(headers) === false) return false;
    } catch (_) {
      return false;
    }
    if (callState.getState()?.phase === 'ringing' && callState.applySdk('onCallAnswering'))
      publishCallState();
    return true;
  }
  function playKeyTone(digit) {
    if (disposed || !phone || !/^[0-9*#]$/.test(String(digit)) || typeof phone.play !== 'function')
      return false;
    const name = digit === '*' ? 'star' : digit === '#' ? 'hash' : String(digit);
    try {
      phone.play('start', `${name}.wav`);
      return true;
    } catch (_) {
      return false;
    }
  }
  function placeCall(number, headers = [], metadata = {}) {
    const call = callState.getState();
    if (
      disposed ||
      !registered ||
      !dialAvailable ||
      !phone ||
      outboundPending ||
      (call && call.phase !== 'ended') ||
      typeof phone.placeCall !== 'function' ||
      (!/^\d+$/.test(String(number || '')) &&
        !(
          ((metadata?.hostCall === true && metadata?.validatedHostTarget === true) ||
            (metadata?.internalCall === true && metadata?.validatedInternalTarget === true)) &&
          isHostDialToken(number)
        )) ||
      !Array.isArray(headers) ||
      headers.some((value) => typeof value !== 'string' || /[\r\n]/.test(value)) ||
      !metadata ||
      typeof metadata !== 'object' ||
      ['orderId', 'params'].some(
        (key) =>
          metadata[key] != null &&
          (typeof metadata[key] !== 'string' || /[\r\n]/.test(metadata[key]))
      )
    )
      return false;
    outboundPending = true;
    outboundNumber = String(number);
    outboundMetadata = {
      ...(metadata.diagnostic === true && { diagnostic: true }),
      hostCall: metadata.hostCall === true,
      hostSource: metadata.hostSource,
      internalCall: metadata.internalCall === true,
      directoryCall: metadata.directoryCall === true,
      conversationId: metadata.conversationId || '',
      desensitization: metadata.desensitization === 1 ? 1 : 0,
      displayNumber:
        (metadata.hostCall === true || metadata.internalCall === true) && typeof metadata.displayNumber === 'string'
          ? metadata.displayNumber
          : '',
      orderId: metadata.orderId || '',
      params: metadata.params || '',
      callee: metadata.callbackCallee || String(number),
      caller:
        headers
          .find((value) => /^X-NXCC-Out-Caller-Number:/i.test(value))
          ?.split(':')
          .slice(1)
          .join(':')
          .trim() || '',
    };
    previousFsId = phone.lastFsUUID || '';
    try {
      // SDK setters append these as SIP headers; clear them on every ordinary call too.
      phone.myOrderId = outboundMetadata.orderId;
      phone.myCallParams = outboundMetadata.params;
      if (phone.placeCall(String(number), headers) === false) {
        outboundPending = false;
        phone.myOrderId = '';
        phone.myCallParams = '';
        return false;
      }
      // Some SDK versions emit placeCall asynchronously; show ringing, never connected.
      if (!callState.getState() || callState.getState().phase === 'ended') {
        callState.start({
          direction: 'outbound',
          callId: '',
          conversationId: outboundMetadata.conversationId,
          caller: outboundMetadata.displayNumber || String(number),
        });
        publishCallState();
      }
      return true;
    } catch (_) {
      outboundPending = false;
      phone.myOrderId = '';
      phone.myCallParams = '';
      return false;
    }
  }
  function holdCall(held) {
    const call = callState.getState();
    if (
      disposed ||
      !dialAvailable ||
      !phone ||
      call?.phase !== 'active' ||
      typeof held !== 'boolean' ||
      call.held === held ||
      typeof phone.holdCall !== 'function'
    )
      return false;
    try {
      return phone.holdCall(held) !== false;
    } catch (_) {
      return false;
    }
  }
  async function prepareConsult({ signal } = {}) {
    const currentPhone = phone;
    const call = callState.getState();
    const session = phone?.mySimpleUser?.activeSession;
    if (
      disposed ||
      !dialAvailable ||
      call?.phase !== 'active' ||
      !session ||
      typeof options.prepareConsult !== 'function'
    )
      return false;
    const ready = await options.prepareConsult(currentPhone, { signal });
    return (
      ready &&
      !disposed &&
      !signal?.aborted &&
      phone === currentPhone &&
      phone.mySimpleUser?.activeSession === session &&
      callState.getState()?.phase === 'active' &&
      callState.getState()?.callId === call.callId
    );
  }
  function muteCall(muted) {
    const call = callState.getState();
    if (
      disposed ||
      !dialAvailable ||
      !phone ||
      call?.phase !== 'active' ||
      typeof muted !== 'boolean' ||
      typeof phone.muteCall !== 'function'
    )
      return false;
    try {
      const simpleUser = phone.mySimpleUser;
      const session = simpleUser?.activeSession;
      if (simpleUser && !session) return false;
      if (phone.muteCall(muted) === false) return false;
      // NxwCall can return undefined when the managed session was not muted.
      if (typeof simpleUser?.isMuted === 'function' && simpleUser.isMuted() !== muted) return false;
      const current = callState.getState();
      if (disposed || simpleUser?.activeSession !== session || current?.phase !== 'active' ||
          current.callId !== call.callId || current.connectedAt !== call.connectedAt) return false;
      callState.setMuted(muted);
      publishCallState();
      return true;
    } catch (_) {
      return false;
    }
  }
  async function sendDTMF(digit, isCurrent = () => true) {
    const value = String(digit);
    const sdk = phone;
    if (
      disposed ||
      !dialAvailable ||
      !sdk ||
      callState.getState()?.phase !== 'active' ||
      !/^[0-9*#]$/.test(value)
    )
      return false;
    const simpleUser = sdk.mySimpleUser;
    const session = simpleUser?.activeSession;
    if (simpleUser && !session) return false;
    const sender = simpleUser || sdk;
    if (typeof sender.sendDTMF !== 'function') return false;
    const queue = dtmfQueue ||= { tail: Promise.resolve() };
    const current = () => queue === dtmfQueue && sdk === phone && !disposed && dialAvailable &&
      callState.getState()?.phase === 'active' && simpleUser?.activeSession === session && isCurrent();
    let attempted = false;
    const result = queue.tail.then(async () => {
      try {
        if (!current()) return false;
        attempted = true;
        playKeyTone(value);
        // The outer NxwCall schedules a tone and resolves before the media
        // operation. SimpleUser returns the result for this exact session.
        return await sender.sendDTMF(value) !== false && current();
      } catch (_) {
        return false;
      }
    });
    // Keep the SDK's 250ms spacing so insertDTMF cannot replace a queued tone.
    queue.tail = result.then(() => {
      if (attempted && queue === dtmfQueue) return new Promise(resolve => schedule(resolve, 250));
    });
    return result;
  }
  function hangupCall(headers) {
    const call = callState.getState();
    if (
      disposed ||
      !phone ||
      !call ||
      call.phase === 'ended' ||
      typeof phone.hangupCall !== 'function'
    )
      return false;
    autoAnswer.reset();
    dtmfQueue = null;
    phone.hangupCall(headers);
    return true;
  }
  function updateSettings(settings = getSettings()) {
    autoAnswer.update();
    if (
      disposed ||
      !phone ||
      !settings ||
      typeof phone.setVolumePlay !== 'function' ||
      typeof phone.setVolume !== 'function'
    )
      return false;
    try {
      phone.setVolumePlay(settings.playVolume / 100);
      phone.setVolume((settings.callVolume / 100) * 2);
      return true;
    } catch (_) {
      return false;
    }
  }
  function setOfflineToneDisabled(disabled) {
    if (disposed || !phone || !Number.isInteger(phone.playTone)) return;
    phone.playTone = withOfflineTone(phone.playTone, disabled);
  }
  function unregisterPhone() {
    autoAnswer.reset();
    if (disposed || !phone || typeof phone.unregister !== 'function') return false;
    phone.unregister();
    return true;
  }
  return {
    register,
    dispose,
    getCallState: presentedCall,
    applyAgentStatus,
    answerCall,
    placeCall,
    playKeyTone,
    holdCall,
    muteCall,
    prepareConsult,
    sendDTMF,
    hangupCall,
    updateSettings,
    setOfflineToneDisabled,
    unregisterPhone,
  };
}
/** Isolated call presentation state. This module never emits host callbacks. */
function createVoiceState({ now = Date.now } = {}) {
  let state = null;
  let aliases = new Set();
  function start({ direction, callId = '', dialogId = '', conversationId = '', caller = '' }) {
    if (!['inbound', 'outbound'].includes(direction)) throw new TypeError('Invalid call direction');
    aliases = new Set(callId ? [String(callId)] : []);
    state = {
      direction,
      callId: String(callId || ''),
      dialogId: String(dialogId || ''),
      conversationId: String(conversationId || ''),
      caller: String(caller || ''),
      phase: 'ringing',
      outboundRinging: false,
      connectedAt: null,
      held: false,
      muted: false,
      serverConnected: false,
      satisfactionIvrMode: null,
      autoTimeout: null,
    };
  }
  function applySdk(event, payload, identity = {}) {
    if (!state || state.phase === 'ended') return false;
    if (identity.callId && state.callId && String(identity.callId) !== state.callId) return false;
    if (
      identity.conversationId &&
      state.conversationId &&
      String(identity.conversationId) !== state.conversationId
    )
      return false;
    switch (event) {
      case 'placeCall':
      case 'onCallReceived':
        if (state.phase === 'active') return false;
        state.phase = 'ringing';
        break;
      case 'onProgress':
        if (Number(payload?.message?.statusCode) !== 180) return false;
        // fall through
      case 'progressVoice':
        if (state.direction !== 'outbound' || state.phase !== 'ringing' || state.outboundRinging)
          return false;
        state.outboundRinging = true;
        break;
      case 'onCallAnswering':
        state.phase = 'answering';
        break;
      case 'onCallAnswered':
        if (state.connectedAt === null) state.connectedAt = now();
        state.phase = 'active';
        break;
      case 'onReject':
        if (state.direction !== 'outbound') return false;
      // fall through
      case 'onCallHangup':
        state.phase = 'ended';
        state.held = false;
        state.muted = false;
        break;
      default:
        return false;
    }
    return true;
  }
  function matchesAgentStatus(event = {}) {
    if (!state || state.phase === 'ended' || !['ACTIVE', 'HOLD'].includes(event.status)) return false;
    const conversationId = String(event.conversation_id || '');
    const callId = getVoiceStatusCallId(event);
    const direction = String(event.direction || '').toLowerCase();
    const matchesConversation =
      !!state.conversationId && !!conversationId && state.conversationId === conversationId;
    const matchesCall = !!callId && aliases.has(callId);
    // A conversation can span SIP legs. Hold and retrieve must identify the
    // current leg even if the conversation ID is the same as a previous call.
    const holdEvent = getVoiceHoldStatusFromAgentStatus(event) !== null;
    if (holdEvent && !matchesCall) return false;
    // A reused Omni conversation may contain an older voice leg. An explicit call ID
    // must be proved by this SDK session; the controller caches it until then.
    if (callId && !matchesCall) return false;
    if (!callId && ['inbound', 'outbound'].includes(direction) && direction !== state.direction) return false;
    if (!matchesConversation && !matchesCall) return false;
    return !(state.conversationId && conversationId && !matchesConversation);
  }
  function applyAgentStatus(event = {}, { applyMetadata = true, applyHold = true } = {}) {
    if (!matchesAgentStatus(event)) return null;
    if (!state.conversationId && event.conversation_id) {
      state.conversationId = String(event.conversation_id);
    }
    const previousHeld = state.held;
    const held = getVoiceHoldStatusFromAgentStatus(event);
    if (applyHold && held !== null) state.held = held;
    if (event.status === 'HOLD' || !applyMetadata)
      return previousHeld !== state.held ? 'hold-updated' : null;
    const previousMode = state.satisfactionIvrMode;
    const previousTimeout = state.autoTimeout;
    state.autoTimeout = parseCallLimit(event.auto_timeout);
    if (Object.prototype.hasOwnProperty.call(event, 'satisfaction_ivr_mode')) {
      state.satisfactionIvrMode = event.satisfaction_ivr_mode;
    }
    if (state.serverConnected) {
      if (previousMode !== state.satisfactionIvrMode) return 'updated';
      if (previousHeld !== state.held) return 'hold-updated';
      return previousTimeout !== state.autoTimeout ? 'timeout-updated' : null;
    }
    state.serverConnected = true;
    state.serverConnectedAt = now();
    return 'connected';
  }
  function updateIdentity(callId, fsId, dialogId, ccCallId) {
    if (!state || state.phase === 'ended') return false;
    let changed = false;
    for (const id of [callId, fsId, ccCallId]) {
      if (id && !aliases.has(String(id))) {
        aliases.add(String(id));
        changed = true;
      }
    }
    if (!state.callId && callId) state.callId = String(callId);
    // The SIP dialog identity must be the full Call-ID + remote tag.
    // Keep the first complete identity for this call; repeated answer/ACTIVE events do not renew it.
    if (!state.dialogId && dialogId) {
      state.dialogId = String(dialogId);
      changed = true;
    }
    if (changed) state.callIds = [...aliases];
    return changed;
  }
  return {
    start,
    applySdk,
    applyAgentStatus,
    matchesAgentStatus,
    updateIdentity,
    setMuted: (muted) => {
      if (state?.phase === 'active') state.muted = muted;
    },
    getState: () => state && { ...state },
    reset: () => {
      state = null;
    },
  };
}

/** Coordinate the PC order: registration parameters, Omni Socket, then SDK. */
function createVoiceRuntime(options) {
  const {
    createSocket,
    createPhone,
    socketOptions = {},
    phoneOptions = {},
    onSocketStatus = () => {},
    onSocketEvent = () => {},
  } = options;
  const schedule = options.setTimeout || setTimeout;
  const cancel = options.clearTimeout || clearTimeout;
  let socket = null;
  let phone = null;
  let startPromise = null;
  let waiting = null;
  let timer = null;
  let registration = null;
  let disposed = false;
  let releasing;
  function settleWait(error) {
    if (!waiting) return;
    const current = waiting;
    waiting = null;
    if (timer !== null) cancel(timer);
    timer = null;
    if (error) current.reject(error);
    else current.resolve();
  }
  function handleSocketStatus(status, detail) {
    if (disposed) return;
    if (status === 'connected') settleWait();
    else if (
      ['missing-token', 'skillset-unavailable', 'voice-unavailable', 'token-expired'].includes(
        status
      )
    )
      settleWait(new Error(`Socket ${status}`));
    onSocketStatus(status, detail);
  }
  function handleSocketEvent(event) {
    if (disposed) return;
    if (
      event?.status !== 'error' &&
      event?.message_type === 'event' &&
      event.method === 'agent-status' &&
      (event.tenant_id == null || socketOptions.getUser?.()?.defaultTenantId == null ||
        String(event.tenant_id) === String(socketOptions.getUser().defaultTenantId)) &&
      (event.to == null || event.to === '' ||
        String(event.to) === String(socketOptions.getUser?.()?.id)) &&
      isVoiceEventChannel(event.channel || event.message?.channel) &&
      (!event.message?.agent_id ||
        String(event.message.agent_id) === String(socketOptions.getUser?.()?.id))
    ) {
      const holdEvent = getVoiceHoldStatusFromAgentStatus(event.message || {}) !== null;
      const innerId = event.message?.conversation_id;
      if (holdEvent && event.conversation_id && innerId && String(event.conversation_id) !== String(innerId)) return;
      const applied = phone?.applyAgentStatus({
        ...event.message,
        channel: event.channel || event.message?.channel,
        conversation_id: event.conversation_id || innerId,
      });
      if (holdEvent && !applied) return;
    }
    onSocketEvent(event);
  }
  function beforePhoneStart(value) {
    if (disposed) return Promise.reject(new Error('Voice runtime disposed'));
    registration = value;
    return new Promise((resolve, reject) => {
      waiting = { resolve, reject };
      timer = schedule(() => settleWait(new Error('Socket connection timed out')), 30000);
      try {
        socket.connect();
      } catch (error) {
        settleWait(error);
      }
    });
  }
  function dispose() {
    if (disposed) return releasing;
    disposed = true;
    settleWait(new Error('Voice runtime disposed'));
    releasing = Promise.all([phone?.dispose(), socket?.dispose()]);
    void releasing.catch(() => {});
    return releasing;
  }
  function start() {
    if (disposed) return Promise.reject(new Error('Voice runtime disposed'));
    if (startPromise) return startPromise;
    startPromise = Promise.resolve()
      .then(() => {
        if (disposed) throw new Error('Voice runtime disposed');
        socket = createSocket({
          ...socketOptions,
          getVoiceRegistration: async () => registration,
          onStatus: handleSocketStatus,
          onEvent: handleSocketEvent,
        });
        phone = createPhone({ ...phoneOptions, beforeStart: beforePhoneStart });
        return phone.register();
      })
      .catch((error) => {
        dispose();
        throw error;
      });
    return startPromise;
  }
  function refreshSnapshot() {
    if (disposed || !socket || typeof socketOptions.getUser !== 'function') return false;
    const { buildCurrentConversationsRequest } = require('../../socket/protocol');
    return socket.send(buildCurrentConversationsRequest(socketOptions.getUser()));
  }
  return {
    start,
    dispose,
    refreshSnapshot,
    sendChatMessage: (payload) => !disposed && !!socket && socket.send(payload),
    closeCallbackTask: (task) => {
      if (disposed || !socket || !socketOptions.getUser || !(task.task_id || task._id))
        return false;
      const { buildCallbackTaskClose } = require('../../socket/protocol');
      return socket.send(buildCallbackTaskClose(socketOptions.getUser(), task));
    },
    changeAgentStatus: (status, reasonCode) =>
      socket?.changeAgentStatus(status, reasonCode) || false,
    playKeyTone: (digit) => phone?.playKeyTone(digit) || false,
    getCallState: () => phone?.getCallState(),
    placeCall: (number, headers, metadata) => phone?.placeCall(number, headers, metadata) || false,
    holdCall: (held) => phone?.holdCall(held) || false,
    muteCall: (muted) => phone?.muteCall(muted) || false,
    prepareConsult: (options) => phone?.prepareConsult(options) || Promise.resolve(false),
    sendDTMF: (digit, isCurrent) => phone?.sendDTMF(digit, isCurrent) || Promise.resolve(false),
    answerCall: () => phone?.answerCall() || false,
    hangupCall: (headers) => phone?.hangupCall(headers) || false,
    updateSettings: (settings) => phone?.updateSettings(settings) || false,
    setOfflineToneDisabled: (disabled) => phone?.setOfflineToneDisabled(disabled),
    unregisterPhone: () => phone?.unregisterPhone() || false,
  };
}

module.exports = { createPhoneController, createVoiceState, createVoiceRuntime };
