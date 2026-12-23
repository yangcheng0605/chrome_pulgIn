/** 公共模块：提取消息正文和列表摘要，统一 WhatsApp 格式识别与纯文本预览。 */
import { whatsappTextToHtml } from '../../shared/utils/whatsappFormatting.js';
import { isWhatsappMessage } from './whatsappFormat.js';

/** Formatting belongs to the original message channel, never the selected composer tab. */
export function isWhatsappFormattedMessage(row = {}, conversation = {}) {
  return (!row.message_type || row.message_type === 'text') &&
    isWhatsappMessage(row, conversation);
}

/** Current Socket rows use message.text; PC legacy transcript rows use content. */
export function getMessageText(row = {}) {
  if (typeof row.message?.text === 'string') return row.message.text;
  return typeof row.content === 'string' ? row.content : '';
}

/** Plain excerpts follow the same parser as bubbles, preserving literal code and URLs. */
export function getMessageExcerpt(row = {}, conversation = {}) {
  const value = getMessageText(row);
  if ((row.message_type && !['text', 'template'].includes(row.message_type)) ||
      !isWhatsappMessage(row, conversation)) return value;
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
  // Only remove markup emitted by the shared renderer; user HTML was escaped first.
  return whatsappTextToHtml(value)
    .replace(/<\/(?:div|li|blockquote)>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name])
    .replace(/\n$/, '');
}
