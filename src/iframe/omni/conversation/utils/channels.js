/** 模块：解析当前发送渠道及联系目标，生成邮件和电话等渠道业务参数。 */
import channelUtils from '../../voice/utils/omniChannelUtils.js';
import countries from '../../shared/utils/country.js';

export function messageChannels(conversation = {}) {
  const present = channelUtils.normalizeChannelList(conversation.sub_channel);
  return ['', ...['whatsapp', 'webchat'].filter((channel) => present.includes(channel))];
}
export function validMessageChannel(conversation, channel = '') {
  return typeof channel === 'string' && messageChannels(conversation).includes(channel);
}
export function sendingConversation(conversation, channel = '') {
  if (!channel || !validMessageChannel(conversation, channel)) return conversation;
  return { ...conversation, sub_channel: channel };
}
export function contactScope(conversation = {}, tenantId = '', agentId = '') {
  return JSON.stringify([
    tenantId,
    agentId,
    conversation.conversation_id,
    conversation.customer_id,
    conversation.service_account,
    conversation.sub_channel,
    !!conversation.isHistoryConversation,
  ]);
}
export const isEmailAddress = (value) =>
  typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function emailRecord(tenantId, form) {
  const address = (value) => ({ name: null, address: value });
  const text = (form.textBody ?? form.body).trim();
  const html =
    form.htmlBody ??
    text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/\n/g, '<br>');
  return {
    tenant_id: String(tenantId),
    from: address(form.from),
    to: [address(form.to)],
    cc: form.cc.map(address),
    bcc: [],
    subject: form.subject.trim(),
    text_body: text,
    html_body: html,
    attachments: (form.attachments || []).map((file) => ({
      storage_key: file.storageKey,
      file_name: file.name,
    })),
  };
}

/** PC CDP phone may carry both a full number and its national form. */
export function contactCountryCode(value) {
  const home = String(value || '').replace(/^\+/, '');
  if (!home || /^\d{1,4}$/.test(home)) return home;
  if (!/^[A-Za-z]{2}$/.test(home)) return null;
  const country = countries.find((item) => item.value === home.toUpperCase());
  return country && /^\d{1,4}$/.test(country.tel) ? country.tel : null;
}

export function contactDialTarget(phone, profile = {}) {
  const home = String(profile.sms_phone_home || '');
  const countryCode = contactCountryCode(home);
  if (countryCode === null) return null;
  const raw = String(phone || '').trim();
  if (!/^\+?\d+$/.test(raw)) return null;
  const chosen = String(profile.smsCallPhone || raw).trim();
  if (!/^\+?\d+$/.test(chosen)) return null;
  // PC chooses smsCallPhone or the displayed phone, and carries country in its SIP header.
  // '+' tells the shared dialer to preserve the chosen digits rather than prepend a prefix.
  const digits = chosen.replace(/^\+/, '');
  return {
    number: `+${digits}`,
    countryCode: /^[A-Za-z]{2}$/.test(home) ? home.toUpperCase() : countryCode,
  };
}
