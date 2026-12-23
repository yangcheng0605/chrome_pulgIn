/** 模块：处理宿主外呼／挂断指令及语音阶段回调，维护本通关联和去重。 */
/** Legacy host protocol. Only observed SDK/backend events announce call progress. */
function buildCallAck(params) {
  if (!params.trim()) return null;
  try {
    return { manualCallUid: JSON.parse(params)?.manualCallUid ?? '' };
  } catch (_) {
    return { manualCallUid: '' };
  }
}

const HANGUP_CONFIRMATION_TIMEOUT_MS = 8000;

function createExtensionCalls({
  send, getCall, hangup, survey, canSurvey, now = Date.now,
  setTimeout: schedule = setTimeout, clearTimeout: cancelTimer = clearTimeout,
}) {
  let record = null;
  let phoneStatus = null;
  let hangupTimer = null;
  function clearHangupRequest() {
    if (hangupTimer !== null) cancelTimer(hangupTimer);
    hangupTimer = null;
    if (record) record.hangupRequested = false;
  }
  function post(type, content, source) {
    send(type, content, source);
    return true;
  }
  function progress(code, fields = {}) {
    if (!record?.callId) return false;
    return post('dialStatus', { code, ...record.content, callId: record.callId, ...fields }, record.source);
  }
  function event(data) {
    if (!data?.call) return;
    const { name, call, metadata = {}, headers = {} } = data;
    if (name === 'placeCall' || name === 'onCallReceived') {
      if (record && !record.ended) return;
      let other = '';
      try {
        if (headers.other) other = atob(headers.other);
      } catch (_) {
        /* no valid extra data */
      }
      record = {
        source: call.direction === 'outbound' ? metadata.hostSource : undefined,
        ids: new Set(),
        callId: '',
        started: false,
        ended: false,
        answeringObserved: false,
        answering: false,
        connected: false,
        connectedAt: null,
        hangupRequested: false,
        content: {
          orderId: call.direction === 'outbound' ? metadata.orderId || '' : headers.orderId || '',
          direction: call.direction === 'outbound' ? 1 : data.direction ?? 0,
          caller: call.direction === 'outbound' ? metadata.caller || '' : call.caller,
          callee:
            call.direction === 'outbound' ? metadata.callee || call.caller : headers.callee || '',
          params: call.direction === 'outbound' ? metadata.params || '' : '',
          callStartTimestamp: now(),
          other,
          desensitization:
            call.direction === 'outbound'
              ? metadata.desensitization === 1
                ? 1
                : 0
              : String(headers.encrypted).trim().toLowerCase() === 'true'
              ? 1
              : 0,
        },
      };
    }
    if (!record || record.ended) return;
    for (const id of [data.callId, data.fsId, data.ccCallId, call.callId]) {
      if (id) record.ids.add(String(id));
    }
    if (name === 'placeCallOK' || (call.direction === 'inbound' && name === 'onCallReceived')) {
      const id = call.direction === 'inbound' ?
        data.ccCallId || data.callId || data.fsId : data.callId || data.fsId;
      if (id && !record.callId) record.callId = String(id);
      record.established = true;
    }
    if (!record.callId && record.established && data.callId) record.callId = String(data.callId);
    if (!record.started && record.callId) {
      record.started = true;
      progress(call.direction === 'outbound' ? 0 : 1);
    }
    if (name === 'onCallAnswering') record.answeringObserved = true;
    if (call.serverConnected && record.connectedAt === null) {
      record.connectedAt = call.serverConnectedAt ?? now();
    }
    if (record.started && record.answeringObserved && !record.answering && !record.connected) {
      record.answering = true;
      progress(2, { connected: 0, callConnectedTimestamp: null });
    }
    if (record.started && record.connectedAt !== null && !record.connected) {
      record.connected = true;
      progress(2, { connected: 1, callConnectedTimestamp: record.connectedAt });
    }
    if (['onCallHangup', 'onReject'].includes(name)) {
      record.ended = true;
      clearHangupRequest();
      progress(5, {
        callConnectedTimestamp: record.connectedAt,
        callHangUpTimestamp: now(),
      });
    }
  }
  function requestHangup(content) {
    const call = getCall();
    const error =
      !call || call.phase === 'ended'
        ? 1
        : !content?.callId || !record || record.ended || !record.ids.has(String(content.callId))
        ? 2
        : Number(content.hangupType) === 2 && !canSurvey()
        ? 3
        : 0;
    if (error) {
      post('customizedHangupCode', { code: error });
      return false;
    }
    const type = Number(content.hangupType);
    if (![1, 2].includes(type) || record.hangupRequested) return false;
    const owner = record;
    owner.hangupRequested = true;
    let accepted;
    try {
      accepted = (type === 2 ? survey() : hangup()) === true;
    } catch (_) {
      accepted = false;
    }
    if (record !== owner || owner.ended) return accepted;
    if (!accepted) {
      clearHangupRequest();
      return false;
    }
    // The SDK may accept the request without reporting a terminal event.
    hangupTimer = schedule(() => {
      if (record === owner) clearHangupRequest();
    }, HANGUP_CONFIRMATION_TIMEOUT_MS);
    return true;
  }
  function status(value, detail) {
    const code =
      value === 'registered'
        ? 4
        : value === 'reconnecting' && detail?.source === 'onServerDisconnect'
        ? 3
        : value === 'failed' &&
          detail?.source === 'onUnregistered' &&
          (detail.initialRegistration === true || String(detail.statusCode) === '403')
        ? -1
        : null;
    if (code === null || phoneStatus === code) return;
    phoneStatus = code;
    if (code === 4 && getCall() && getCall().phase !== 'ended') return;
    post('dialStatus', { code });
  }
  return {
    event,
    requestHangup,
    status,
    reset() {
      clearHangupRequest();
      record = null;
      phoneStatus = null;
    },
  };
}
module.exports = { buildCallAck, createExtensionCalls };
