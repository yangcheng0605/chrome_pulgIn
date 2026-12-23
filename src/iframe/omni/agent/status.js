/** 模块：生成坐席状态菜单，并解析语音阶段与话后整理的显示。 */
const voiceActivityStatuses = new Set([
  'OFFERED', 'RINGING', 'ACTIVE', 'HOLD', 'ACW', 'CONSULT_BRIDGE', 'CONSULT_CANCELED',
]);

/** Convert the server's PC status bundle into mobile menu entries. */
export function buildStatusMenu(statuses) {
  if (!Array.isArray(statuses)) return [];
  return statuses.flatMap((item) => {
    if (!item || !Array.isArray(item.status_reason_codes)) return [];
    const codes = item.status_reason_codes.filter(
      (code) =>
        code && code.code != null && (item.status !== 'NOT_READY' || Number(code.code) !== 0)
    );
    const options = codes.map((code) => ({
      type: 'option',
      status: item.status,
      reasonCode: code.code,
      name: code.name,
      color: item.color,
    }));
    if (!options.length) return [];
    if (item.status === 'NOT_READY' || options.length > 1) {
      return [{ type: 'group', status: item.status, name: item.name, color: item.color, options }];
    }
    return options;
  });
}

/** Display unknown and system-generated states without inventing a menu action. */
export function resolveStatusDisplay(statuses, status, reasonCode, ronaLabel) {
  const item =
    Array.isArray(statuses) && statuses.find((entry) => entry && entry.status === status);
  if (status === 'NOT_READY' && String(reasonCode) === '99') {
    return { name: ronaLabel, color: item?.color || 'yellow' };
  }
  if (status === 'NOT_READY' && Number(reasonCode) === 0) {
    return { name: item?.name || null, color: item?.color || 'yellow' };
  }
  if (!item) return { name: null, color: null };
  const code =
    Array.isArray(item.status_reason_codes) &&
    item.status_reason_codes.find((entry) => entry && String(entry.code) === String(reasonCode));
  return code ? { name: code.name, color: item.color }
    : { name: item.name || null, color: item.color || null };
}

/** PC updates confirmed name/color independently and retains unmatched values. */
export function retainStatusDisplay(previous, current) {
  return {
    name: current.name !== null ? current.name : previous.name,
    color: current.color || previous.color,
  };
}

export function isVoiceActivityStatus(status) {
  return voiceActivityStatuses.has(status);
}

export function updateSeatAcw(previous, event, now = Date.now()) {
  const data = event.message || {};
  if (data.status !== 'ACW') {
    return ['OFFERED', 'RINGING', 'ACTIVE', 'READY', 'NOT_READY', 'EXT_UNAVAILABLE', 'LOGGED_OUT', 'LOGGED_IN']
      .includes(data.status) ? null : previous;
  }
  const conversationId = String(event.conversation_id || data.conversation_id || '');
  const sameAcw = previous && (!conversationId || !previous.conversationId || previous.conversationId === conversationId)
    ? previous : null;
  const startTime = Number(data.status_start_time_ms);
  const startedAt = Number.isFinite(startTime) && startTime > 0 ? startTime : sameAcw?.startedAt ?? now;
  const acwTimeout = Number(data.auto_timeout ?? data.acw_timeout ?? sameAcw?.timeoutSeconds);
  const timeoutSeconds = Number.isFinite(acwTimeout) && acwTimeout > 0 ? acwTimeout : 0;
  return {
    conversationId: conversationId || sameAcw?.conversationId || '',
    startedAt,
    timeoutSeconds,
    expiresAt: timeoutSeconds > 0 ? startedAt + timeoutSeconds * 1000 : null,
  };
}

export function resolveVoiceSeatDisplay(call, acw, now = Date.now()) {
  if (call?.phase === 'active') return { label: 'ongoingCall' };
  if (call?.phase === 'ringing' || call?.phase === 'answering') {
    return { label: call.direction === 'inbound' || call.outboundRinging ? 'seatRinging' : 'seatDialing' };
  }
  if (!acw) return null;
  const remaining = acw.expiresAt ? Math.ceil((acw.expiresAt - now) / 1000) : 0;
  return { label: 'seatAcw', remaining: Math.max(0, remaining) };
}
