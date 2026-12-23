/** 公共模块：归一化消息展示类型、媒体、联系人、位置、交互内容及时间状态。 */
import dayjs from 'dayjs';
import channelUtils from '../../voice/utils/omniChannelUtils.js';
import { getMessageInteractive as getDirectInteractive, getWhatsAppInteractive, getWhatsAppOriginalMessage } from '../../shared/utils/whatsappInteractive.js';
import { toCarouselDisplayCards as pcCarouselCards } from '../../shared/views/omni/chat/components/carouselMessage.js';
import { getTranscriptTemplateComponents } from './templateTranscript.js';
import { getMessageExcerpt } from './messageText.js';
import { omniMessageFilename } from '../../shared/utils/chat/omniMessageMedia.mjs';
import { formatScheduledCallbackTime } from './callbackTask.js';

const supportedInteractiveTypes = ['nfm_reply', 'call_permission_request', 'call_permission_reply', 'button', 'list',
  'button_reply', 'list_reply', 'flow', 'cta_url', 'voice_call'];

/** Restore supported interactive cards and replies from original WhatsApp callbacks. */
export function getMessageInteractive(row) {
  const direct = getDirectInteractive(row);
  if (direct?.type) return direct;
  const restored = getWhatsAppInteractive(row);
  return supportedInteractiveTypes.includes(restored?.type) ? restored : direct;
}

export function getStructuredMessageType(row) {
  const type = row.message_type;
  if (['contacts', 'location', 'interactive'].includes(type)) return type;
  if (type === 'button') return 'interactive';
  if (supportedInteractiveTypes.includes(getMessageInteractive(row)?.type)) return 'interactive';
  if (type && type !== 'text' && type !== 'unknown') return '';
  if (row.content || row.message?.text) return '';
  if (getMessageContacts(row).length) return 'contacts';
  if (getMessageLocation(row)) return 'location';
  return '';
}

/** Display answers only, never protocol tokens or an unparsed response_json fallback. */
export function getFormResponseFields(row) {
  const interactive = getMessageInteractive(row);
  if (interactive?.type !== 'nfm_reply') return [];
  try {
    const raw = interactive.nfm_reply?.response_json;
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
    const ancestors = new WeakSet();
    const clean = (value, depth = 0) => {
      if (depth > 20 || value == null) return undefined;
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
      if (typeof value === 'string') {
        if (!value.trim()) return undefined;
        // Some answers contain another JSON object encoded as text.
        if (/^\s*[\[{]/.test(value)) {
          try { return clean(JSON.parse(value), depth + 1); }
          catch (_) { if (/flow_token/i.test(value)) return undefined; }
        }
        return value;
      }
      if (typeof value !== 'object' || ancestors.has(value)) return undefined;
      ancestors.add(value);
      const result = Array.isArray(value)
        ? value.map(item => clean(item, depth + 1)).filter(item => item !== undefined)
        : Object.fromEntries(Object.entries(value)
            .filter(([name]) => name.trim() && name.trim().toLowerCase() !== 'flow_token')
            .map(([name, item]) => [name, clean(item, depth + 1)])
            .filter(([, item]) => item !== undefined));
      ancestors.delete(value);
      return Object.keys(result).length ? result : undefined;
    };
    return Object.entries(clean(data) || {}).map(([name, value]) => ({ name, value }));
  } catch (_) {
    return [];
  }
}
export function toCarouselDisplayCards(row) {
  const cards = pcCarouselCards(row);
  if (cards.length) return cards;
  const restored = pcCarouselCards({ components: getTranscriptTemplateComponents(row) });
  return restored.length ? restored : pcCarouselCards(row?.__templatePreview);
}

/** Use the same document symbols as the PC transcript. */
export function getFileIcon(filename = '') {
  const extension = String(filename).split('.').pop().toLowerCase();
  const icons = {
    pdf: '#icon-PDF',
    ppt: '#icon-PPT-bai',
    pptx: '#icon-PPT-bai',
    xls: '#icon-excel-bai',
    xlsx: '#icon-excel-bai',
    doc: '#icon-a-word-bai',
    docx: '#icon-a-word-bai',
  };
  return icons[extension] || '#icon-wendang';
}

export function getRichMessage(row) {
  if (
    !['text_image', 'text_image_button', 'text_button', 'video_text', 'video_text_button'].includes(
      row.message_type
    )
  )
    return null;
  const body = row.message || {};
  const button = row.viber_video_button_info || body.viber_video_button_info || {};
  return {
    text: body.text || row.content || '',
    url: body.url || row.media_link || '',
    mediaId: body.media_id || row.media_id || '',
    mediaType: row.message_type.startsWith('video_')
      ? 'video'
      : row.message_type.startsWith('text_image')
      ? 'image'
      : '',
    textFirst: row.channel === 5 || getChannel(row) === 'viber',
    buttonText: button.button_text || '',
    buttonUrl:
      typeof button.button_link === 'string' && /^https?:\/\//i.test(button.button_link)
        ? button.button_link
        : '',
  };
}

export function getMessageContacts(row) {
  const contacts = [row.contacts, row.message?.contacts, getWhatsAppOriginalMessage(row)?.contacts,
    row.message?.original?.contacts].find(value => Array.isArray(value) && value.length);
  return Array.isArray(contacts)
    ? contacts.filter((item) => item && typeof item === 'object' && !Array.isArray(item))
    : [];
}

export function getMessageLocation(row) {
  const location = [row.location, row.message?.location, getWhatsAppOriginalMessage(row)?.location,
    row.message?.original?.location].find(value => value && typeof value === 'object' && !Array.isArray(value));
  if (!location) return null;
  const { latitude, longitude } = location;
  const coordinate = (value) =>
    typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  const lat = coordinate(latitude);
  const lng = coordinate(longitude);
  const valid =
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return {
    name: typeof location.name === 'string' ? location.name.trim() : '',
    address: typeof location.address === 'string' ? location.address.trim() : '',
    latitude: valid ? lat : null,
    longitude: valid ? lng : null,
    coordinates: valid ? `${lat}, ${lng}` : '',
    mapUrl: valid
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`
      : '',
  };
}

export function getCallPermissionResponse(row) {
  const interactive = getMessageInteractive(row);
  if (interactive?.type !== 'call_permission_reply') return '';
  const response = interactive.call_permission_reply?.response;
  // Only confirmed WA response values become a permission status message.
  return response === 'accept' || response === 'reject' ? response : '';
}

export function getInteractiveReply(row) {
  const interactive = getMessageInteractive(row);
  if (interactive?.type === 'button_reply') return interactive.button_reply?.title || '';
  if (interactive?.type === 'list_reply') return interactive.list_reply?.title || '';
  if (interactive?.type === 'nfm_reply') {
    return '';
  }
  if (row.message_type === 'button') return row.waButton?.text || row.message?.button?.text || '';
  return null;
}

export function getChannel(item = {}) {
  const channel = channelUtils.getPrimaryChannel(item.channel);
  const subChannel = channelUtils.resolveConversationSubChannel(item);
  if (channel === 'voice' && (!subChannel || subChannel === 'telephony' || subChannel === 'voice'))
    return 'voice';
  return subChannel || (channel !== 'digital' ? channel : '');
}
export function getCallDetails(item, t) {
  if (getChannel(item) !== 'voice') return '';
  const direction = String(item.direction || '').toLowerCase();
  const result =
    direction === 'inbound'
      ? t('workbench.inbound')
      : direction === 'outbound'
      ? t('workbench.outbound')
      : '';
  const missed =
    String(item.call_status || '').toLowerCase() === 'not_answered'
      ? t('workbench.notAnswered')
      : '';
  return [result, missed].filter(Boolean).join(' · ');
}
export function isSurveyMessage(row) {
  return row.message_type === 'survey' || row.message?.message_type === 'survey';
}

export function getTemplateComponents(row) {
  const template = row.whatsAppTemplate || row.message?.whatsAppTemplate || row.message?.template;
  const preview = !Array.isArray(template?.components);
  const restored = preview ? getTranscriptTemplateComponents(row) : [];
  const components = preview
    ? restored.length
      ? restored
      : row.__templatePreview?.components
    : template.components;
  return Array.isArray(components)
    ? components
        .filter((part) => part && typeof part === 'object')
        .map((part) => ({
          ...part,
          type: String(part.type || '').toUpperCase(),
          format: String(part.format || '').toUpperCase(),
          ...(part.mediaId && !part.media_id ? { media_id: part.mediaId } : {}),
          ...(preview && String(part.type).toUpperCase() === 'BODY' && row.message?.text
            ? { text: row.message.text }
            : {}),
        }))
    : [];
}

export function isSelfMessage(row) {
  if (row.message_type === 'call-summary' || row.chat_type === 0 || row.chat_type === '0') return true;
  if (row.chat_type === 1 || row.chat_type === '1') return false;
  return !['visitor', 'customer', 'contact', 'user'].includes(String(row.role || '').toLowerCase());
}

export function getAvatarLabel(row, customerName, agentId, meLabel) {
  if (!isSelfMessage(row)) return Array.from(String(customerName || row.from_name || '?'))[0];
  if (String(row.user_id) === '-1' || ['chatbot', 'bot', 'assistant'].includes(row.role)) return 'AI';
  const senderId = row.from_id ?? row.user_id ?? row.message?.agent_id;
  if (senderId != null && String(senderId) === String(agentId)) return meLabel;
  return Array.from(String(row.from_name || row.user_name || meLabel || '?'))[0];
}
export function getMessagePreview(item) {
  if (getChannel(item) === 'email') return '[email]';
  const type = item.chat_message_type || item.last_message?.message_type || 'text';
  if (type === 'event') return '';
  if (type === 'file' || type === 'document') {
    const filename = omniMessageFilename(item.last_message);
    if (typeof filename === 'string' && filename.trim()) return filename;
  }
  if (type === 'template') {
    const content = [
      item.last_message?.message?.text,
      item.last_message?.text,
      item.chat_last_content,
    ].find((value) => typeof value === 'string' && value.trim());
    if (content) return formatListExcerpt(item, content, type);
  }
  if (type !== 'text') return `[${type}]`;
  const content = item.chat_last_content || item.last_message?.message?.text || '　';
  return formatListExcerpt(item, content, type);
}

function formatListExcerpt(item, content, type) {
  const last = item.last_message || {};
  const hasMessageChannel = channelUtils.getPrimaryChannel(last.channel) ||
    channelUtils.getPrimaryChannel(last.sub_channel);
  const channels = channelUtils.normalizeChannelList(item.channel);
  const subs = channelUtils.normalizeChannelList(item.sub_channel);
  // A fused snapshot without last-message metadata cannot identify its text channel.
  const scope = hasMessageChannel ? last : {
    channel: channels.length === 1 ? channels[0] : 'digital',
    sub_channel: subs.length === 1 ? subs[0] : '',
  };
  return getMessageExcerpt({ ...scope, message_type: type, message: { text: content } })
    .replace(/\s+/g, ' ').trim() || '　';
}
export function formatListTime(item, now = Date.now()) {
  const value =
    item.chat_created_at || item.assigned_at || item.last_active_time || item.last_message_at;
  if (!value) return '';
  const numeric = Number(value);
  const date = dayjs(Number.isNaN(numeric) ? value : numeric);
  if (!date.isValid()) return '';
  return date.isSame(dayjs(now), 'day') ? date.format('HH:mm') : date.format('YYYY/MM/DD');
}
export function formatCallbackTime(item) {
  const scheduled = formatScheduledCallbackTime(item);
  if (scheduled) return scheduled;
  const value =
    item.schedule_time || item.schedule?.schedule_time || item.assigned_at || item.assignedAt;
  if (!value) return '';
  const numeric = Number(value);
  const timestamp = Number.isNaN(numeric)
    ? value
    : String(Math.trunc(numeric)).length === 10
    ? numeric * 1000
    : numeric;
  const date = dayjs(timestamp);
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : '';
}
export function formatDuration(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}
export function formatMessageTime(row) {
  if (row.create_time_display) return row.create_time_display;
  if (!row.create_time) return '';
  const date = dayjs(Number(row.create_time));
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : '';
}
export function formatEvent(row, t) {
  const message = row.message || {};
  const actor = message.name || message.id || message.role || '--';
  if (row.method === 'member-join') return `${actor} ${t('workbench.joined')}`;
  if (row.method === 'member-exit') return `${actor} ${t('workbench.left')}`;
  if (['conversation-end', 'conversation-ended'].includes(row.method)) return t('workbench.ended');
  return message.text || message.content || row.method || '--';
}
