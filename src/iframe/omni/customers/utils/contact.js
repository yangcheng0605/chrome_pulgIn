/** 公共模块：计算客户可联系渠道、技能组和消息载荷，并等待目标会话聚焦。 */
import {
  canReadCustomerFieldByName,
  canViewCustomerFieldByName,
  buildCustomerFieldPermissionMap,
} from '../../shared/utils/customer/customerFieldPermissionsCore.mjs';

const encryptedFields = new Set([
  'sms_phone',
  'whats_app_phone',
  'whatsapp_bsuid',
  'viber_phone',
  'messenger',
  'instagram',
]);
const fieldsByChannel = {
  email: 'email',
  viber: 'viber_phone',
  messenger: 'messenger',
  instagram: 'instagram',
  line: 'line',
  zalo: 'zalo',
};
const namesByCode = {
  2: 'whatsapp',
  4: 'email',
  5: 'viber',
  6: 'instagram',
  7: 'messenger',
  8: 'line',
  11: 'zoa',
};

export function readableContact(customer, field, fields) {
  const permissions = buildCustomerFieldPermissionMap(fields);
  if (
    !Object.prototype.hasOwnProperty.call(permissions, field) ||
    !canViewCustomerFieldByName(permissions, field) ||
    !canReadCustomerFieldByName(permissions, field)
  )
    return '';
  if (Number(customer.desensitize) > 0) return '';
  if ([true, 1, '1', 'true'].includes(customer.isEncrypt) && encryptedFields.has(field)) return '';
  const value = customer[field];
  return typeof value === 'string' && value.trim() && !value.includes('*') ? value.trim() : '';
}

const channelOptions = {
  2: { title: 'WhatsApp', account: 'phone' },
  4: { title: 'Email', type: 'email' },
  5: { title: 'Viber', account: 'app_name', type: 'viber' },
  6: { title: 'Instagram', account: 'pageName', type: 'instagram' },
  7: { title: 'Messenger', account: 'pageName', type: 'messenger' },
  8: { title: 'Line', account: 'channel_id', type: 'line' },
  11: { title: 'Zalo(ZOA)', type: 'zalo' },
};

export function contactChannels(config, customer, fields) {
  const accounts = Array.isArray(config) ? config : Object.values(config || {}).flatMap(
    group => Array.isArray(group) ? group : []
  );
  const options = new Map();
  for (const account of accounts) {
    const channel = Number(account?.channel);
    const option = channelOptions[channel];
    if (!option || !account.unique_key || account.is_deleted || !account.enable ||
        Number(account.status) !== 1 || (channel === 2 && !account.unikey_map)) continue;
    const field = fieldsByChannel[option.type] || 'whats_app_phone';
    const contact = readableContact(customer, field, fields) ||
      (channel === 2 ? readableContact(customer, 'whatsapp_bsuid', fields) : '');
    if (!contact) continue;
    const key = `${channel}:${account.unique_key}`;
    options.set(key, {
      key,
      label: `${option.title}-${account.unikey_map?.[option.account] || account.unique_key}`,
      value: account.unique_key,
      contact,
      wireChannel: namesByCode[channel],
      verifyChannel: option.type || 'whatsapp',
    });
  }
  return [...options.values()];
}

export function digitalContactSkillsets(data) {
  return (Array.isArray(data?.skillsets) ? data.skillsets : []).filter((item) => {
    const types = Array.isArray(item.channel_type) ? item.channel_type : [item.channel_type];
    return (
      item.id != null &&
      types.some((type) => ['digital', 'messaging'].includes(String(type).toLowerCase()))
    );
  });
}

/** Same envelope as PC sendOmniOutboundContact; the existing iframe socket writes it. */
export function buildCustomerContactRequest(user, target) {
  if (
    !user?.id ||
    !user.defaultTenantId ||
    !target.customer_id ||
    !Object.values(namesByCode).includes(target.channel) ||
    !target.customer_channel_id ||
    !target.service_account ||
    !target.skillset_id
  )
    return null;
  return {
    message_type: 'request',
    method: 'outbound-contact',
    visibility: 'public',
    message_id: null,
    create_time: null,
    tenant_id: String(user.defaultTenantId),
    channel: target.channel,
    conversation_id: null,
    customer_id: String(target.customer_id),
    from_id: String(user.id),
    from_name: user.tenantNickName || user.email || '',
    role: 'agent',
    context: {
      customer_info: { id: target.customer_channel_id },
      service_account: target.service_account,
      skillset_id: String(target.skillset_id),
      skillset_name: target.skillset_name || '',
    },
  };
}

/** Wait for the server snapshot instead of inventing a conversation ID locally. */
export function createCustomerContactFocus({
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let pending = null;
  function finish(conversation = null) {
    if (!pending) return;
    const current = pending;
    pending = null;
    clearTimer(current.timer);
    if (current.focusTimer !== null) clearTimer(current.focusTimer);
    current.signal?.removeEventListener('abort', current.abort);
    current.resolve(conversation);
  }
  function wait(target, signal) {
    finish();
    if (signal?.aborted) return Promise.resolve(null);
    return new Promise((resolve) => {
      const abort = () => finish();
      pending = { target: { ...target }, signal, abort, resolve, timer: null, focusTimer: null, candidate: null };
      pending.timer = setTimer(abort, 15000);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
  function receive(snapshot) {
    if (!pending) return;
    const { target } = pending;
    const matches = snapshot.filter((item) => {
      if (item.__itemType === 'task' || !item.conversation_id) return false;
      const customerId = item.customer_id ?? item.customer_info?.id ?? item.id;
      if (String(customerId) !== String(target.customer_id)) return false;
      const channels = Array.isArray(item.sub_channel)
        ? item.sub_channel
        : String(item.sub_channel || item.channel || '').split(',');
      if (!channels.some((channel) => String(channel).trim().toLowerCase() === target.channel))
        return false;
      if (item.service_account && String(item.service_account) !== String(target.service_account))
        return false;
      if (item.skillset_id != null && String(item.skillset_id) !== String(target.skillset_id))
        return false;
      return true;
    });
    // A newer snapshot can remove a candidate before its transcript is ready.
    const candidate = matches.length === 1 ? matches[0] : null;
    if (pending.candidate && candidate &&
        String(pending.candidate.conversation_id) === String(candidate.conversation_id)) {
      pending.candidate = candidate;
      return;
    }
    if (pending.focusTimer !== null) clearTimer(pending.focusTimer);
    pending.candidate = candidate;
    pending.focusTimer = candidate ? setTimer(() => finish(pending.candidate), 500) : null;
  }
  return { wait, receive, cancel: () => finish() };
}
