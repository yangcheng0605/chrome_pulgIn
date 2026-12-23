import { getChannel, getRichMessage } from './display.js';
import channels from '../../voice/utils/omniChannelUtils.js';
import { isViberImageFile } from '../../shared/utils/chat/omniMessageMedia.mjs';

const viberChannels = ['viber', '5'];

export function isViberMessage(row, conversation = {}) {
  const channel = getChannel(row);
  if (channel) return viberChannels.includes(channel);
  const choices = channels.getDigitalSubChannels(conversation.sub_channel);
  const conversationChannel = choices.length === 1 ? choices[0] : choices.length ? '' : getChannel(conversation);
  return viberChannels.includes(conversationChannel);
}

export function getViberMessageType(row, conversation) {
  if (!isViberMessage(row, conversation)) return '';
  if (row.message_type === 'template') return 'template';
  if (isViberImageFile({ ...row, sub_channel: 'viber' })) return 'image';
  return getRichMessage(row) ? 'rich' : '';
}

export function getViberTemplateDetails(row) {
  const message = row.message || {};
  const template = message.template || {};
  const parameters = [message.parameters, template.parameters].find(Array.isArray);
  const variables = message.variables || template.variables;
  const fields = parameters || Object.entries(variables && typeof variables === 'object' && !Array.isArray(variables)
    ? variables : {}).map(([name, value]) => ({ name, value }));
  const scalar = value => ['string', 'number', 'boolean'].includes(typeof value) ? String(value) : '';
  return {
    text: scalar(message.text || row.content || template.text),
    id: scalar(message.templateId || message.template_id || template.templateId || template.template_id || row.template_id),
    language: scalar(message.language || template.language),
    fields: fields.filter(field => typeof field?.name === 'string' && field.name.trim() &&
      ['string', 'number', 'boolean'].includes(typeof field.value)).map(field => ({ name: field.name, value: scalar(field.value) })),
  };
}
