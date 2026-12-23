import channelUtils from './voice/utils/omniChannelUtils.js';

const enabled = value => [true, 1, '1', 'true'].includes(value);

function valid(template) {
  try {
    const url = new URL(String(template || '').trim().replace(/\{\{\s*[\w.-]+\s*\}\}/g, 'placeholder'));
    return ['http:', 'https:'].includes(url.protocol);
  } catch (_) {
    return false;
  }
}

export function buildOmniPopupUrl(info) {
  if (!enabled(info?.platformEnabled) || !valid(info.platformUrl)) return '';
  return String(info.platformUrl).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, key) => {
    const value = Object.prototype.hasOwnProperty.call(info.variables || {}, key) ? info.variables[key] : null;
    return value == null ? match : encodeURIComponent(String(value));
  });
}

export function incomingOmniEvent(event, user) {
  const data = event?.message || {};
  return event?.message_type === 'event' && event.method === 'agent-status' &&
    !!user.id && String(data.agent_id ?? '') === String(user.id) &&
    (event.tenant_id == null || String(event.tenant_id) === String(user.defaultTenantId)) &&
    (event.to == null || event.to === '' || String(event.to) === String(user.id)) &&
    channelUtils.isVoiceEventChannel(event.channel || data.channel) &&
    data.status === 'RINGING' && String(data.direction || '').toLowerCase() === 'inbound' &&
    enabled(data.screen_popup_enabled) && valid(data.screen_popup_url);
}

export function omniPopupKeys(event, user) {
  const data = event.message;
  const conversation = data.conversation_id || event.conversation_id;
  const owner = JSON.stringify([user.origin || '', user.defaultTenantId, user.id]);
  const values = [data.call_id, data.call_uuid, data.source_event_id, event.message_id];
  const ringingStart = data.status_start_time_ms || data.status_version;
  if (conversation && ringingStart) values.push(`${conversation}:${ringingStart}`);
  else if (conversation && !data.call_id && !data.call_uuid) values.push(`ringing:${conversation}`);
  return [...new Set(values.filter(Boolean).map(id => `${owner}:${id}`))];
}

export function omniPopupInfo(event, context = {}) {
  const data = event.message;
  return {
    platformEnabled: data.screen_popup_enabled,
    platformUrl: data.screen_popup_url,
    variables: {
      agent_id: data.agent_id,
      agent_name: data.agent_name,
      sip_number: data.sip_number,
      conversation_id: data.conversation_id || event.conversation_id,
      call_id: data.call_id,
      direction: data.direction,
      channel: data.channel || event.channel,
      caller_number: data.caller_number,
      callee_number: data.callee_number,
      customer_number: data.customer_number,
      skillset_id: data.skillset_id,
      skillset_name: data.skillset_name,
      ...context,
    },
  };
}

export function flattenPopupContext(response) {
  if (response?.data?.code !== 0) return {};
  const envelope = response.data.data;
  const data = envelope?.data || envelope;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const variables = { ...data.flow, ...data.inner, ...data.sys };
  return Object.keys(variables).length ? variables : data;
}
