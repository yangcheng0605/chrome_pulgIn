/** 公共模块：解析多类型引用摘要和发送 context，校验当前渠道及引用范围。 */
import channels from '../../voice/utils/omniChannelUtils.js';
import { isWhatsappMessage } from './whatsappFormat.js';
import { getMessageExcerpt } from './messageText.js';
export { isWhatsappMessage } from './whatsappFormat.js';
import {
  getMessageContacts,
  getMessageLocation,
  getInteractiveReply,
  getMessageInteractive,
  getRichMessage,
  getTemplateComponents,
  toCarouselDisplayCards,
  isSurveyMessage,
} from './display.js';

const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value : '');
const id = (value) => (['string', 'number'].includes(typeof value) ? String(value).trim() : '');
const list = channels.normalizeChannelList;
const incoming = (row) =>
  row.chat_type === 1 || ['visitor', 'customer', 'contact', 'user'].includes(row.role);
export const replyScope = (tenantId, agentId, conversation = {}) =>
  JSON.stringify([
    id(tenantId),
    id(agentId),
    id(conversation.conversation_id),
    id(conversation.customer_id),
    id(conversation.service_account),
    id(conversation.user_channel_id),
    list(conversation.channel).sort(),
    list(conversation.sub_channel).sort(),
    !!conversation.isHistoryConversation,
  ]);
export function canReplyMessage(row, conversation) {
  if (
    !row ||
    row.__replyMissing ||
    row.method !== 'send' ||
    (row.conversation_id &&
      conversation?.conversation_id &&
      String(row.conversation_id) !== String(conversation.conversation_id)) ||
    (row.context?.service_account &&
      conversation?.service_account &&
      String(row.context.service_account) !== String(conversation.service_account)) ||
    !id(row.message_id) ||
    !isWhatsappMessage(row, conversation) ||
    (conversation &&
      !list(conversation.sub_channel).some(
        (channel) => channel === 'whatsapp' || channel === '2'
      ) &&
      !['whatsapp', '2'].includes(channels.getPrimaryChannel(conversation.channel))) ||
    isSurveyMessage(row) ||
    ['calls', 'call-summary', 'voice_call'].includes(row.message_type) ||
    row.assist_reply_type ||
    ['sending', 'dispatch_unknown', 'failed', '0', 'init'].includes(
      String(row.status ?? row.message?.status)
    )
  )
    return false;
  return incoming(row) || ['delivered', 'read'].includes(row.status || row.message?.status);
}
export const replyReferenceId = (row) =>
  id(row?.context?.message_id) ||
  id(row?.context?.replyingMessageItem?.message_id) ||
  id(row?.contextChatRecord?.message_id) ||
  id(row?.contextChatRecord?.id);

export const hasReplyContent = (row) =>
  object(row) &&
  ((text(row.message_type) && !['text', 'unknown'].includes(row.message_type)) ||
    text(row.message?.text).trim() ||
    text(row.content).trim() ||
    text(row.message?.filename || row.filename) ||
    text(row.message?.url || row.media_link) ||
    row.message?.media_id != null ||
    row.media_id != null ||
    row.message?.contacts ||
    row.contacts ||
    row.message?.location ||
    row.location ||
    row.whatsAppTemplate ||
    row.message?.template ||
    row.message?.original?.template);

/** Read snapshots or loaded originals without modifying either; missing IDs remain visible. */
export function quotedMessage(row, rows = [], conversation = {}) {
  if (!isWhatsappMessage(row, conversation)) return null;
  const reference = replyReferenceId(row);
  if (!reference) return null;
  const conversationId = conversation.conversation_id || row.conversation_id;
  const account = conversation.service_account || row.context?.service_account || row.service_account;
  const tenant = conversation.tenant_id || row.tenant_id;
  const compatible = (expected, actual) => !id(expected) || !id(actual) || id(expected) === id(actual);
  const belongsToScope = (item) =>
    compatible(conversationId, item.conversation_id) &&
    compatible(account, item.context?.service_account || item.service_account) &&
    compatible(tenant, item.tenant_id);
  if (!belongsToScope(row)) return null;
  const sourceIds = (item) =>
    [item.message_id, item.id, item.channel_message_id, item.message?.channel_message_id].map(id).filter(Boolean);
  const loaded = rows.find(
    (item) =>
      item !== row &&
      item.method === 'send' &&
      isWhatsappMessage(item, conversation) &&
      hasReplyContent(item) &&
      sourceIds(item).includes(reference) &&
      belongsToScope(item)
  );
  if (loaded) return loaded;
  const snapshot = [row.context?.replyingMessageItem, row.contextChatRecord].find((item) => {
    if (!hasReplyContent(item) || !belongsToScope(item)) return false;
    const primary = channels.getPrimaryChannel(item.channel);
    const hasChannel = (primary && primary !== 'digital') || channels.getPrimaryChannel(item.sub_channel);
    if (hasChannel && !isWhatsappMessage(item, conversation)) return false;
    const ids = sourceIds(item);
    return !ids.length || ids.includes(reference);
  });
  if (snapshot) return snapshot;
  return {
    message_id: reference,
    channel: 'whatsapp',
    message_type: 'unknown',
    __replyMissing: true,
  };
}

/** Compact non-recursive snapshot, using the same context keys as PC buildSendContext. */
export function createReplySnapshot(row) {
  const body = object(row.message) ? row.message : {};
  const rich = getRichMessage(row);
  const header = getTemplateComponents(row).find(
    (part) => part.type === 'HEADER' && part.format === 'IMAGE'
  );
  const card = toCarouselDisplayCards(row)[0];
  const templateImage =
    header ||
    (card?.format === 'IMAGE'
      ? { type: 'HEADER', format: 'IMAGE', url: card.url, media_id: card.mediaId }
      : null);
  const message = {
    text:
      text(body.text) ||
      text(row.content) ||
      text(getTemplateComponents(row).find((part) => part.type === 'BODY')?.text),
    url: text(body.url) || text(row.media_link) || text(rich?.url),
    media_id: body.media_id ?? row.media_id ?? rich?.mediaId ?? null,
    filename: text(body.filename) || text(row.filename),
    mime_type: text(body.mime_type),
  };
  const contacts = getMessageContacts(row);
  if (contacts.length) message.contacts = JSON.parse(JSON.stringify(contacts));
  const location = body.location || row.location;
  if (object(location)) message.location = JSON.parse(JSON.stringify(location));
  const interactive = body.interactive || row.interactive;
  if (object(interactive)) message.interactive = JSON.parse(JSON.stringify(interactive));
  if (object(body.button || row.waButton))
    message.button = { text: text((body.button || row.waButton).text) };
  return {
    message_id: id(row.message_id),
    ...(row.conversation_id ? { conversation_id: row.conversation_id } : {}),
    method: 'send',
    channel: 'whatsapp',
    role: row.role || (incoming(row) ? 'visitor' : 'agent'),
    ...(row.context?.service_account
      ? { context: { service_account: row.context.service_account } }
      : {}),
    from_id: row.from_id ?? row.user_id,
    ...(row.user_id != null ? { user_id: row.user_id } : {}),
    from_name: text(row.from_name) || text(row.user_name),
    status: row.status || body.status,
    message_type: row.message_type || 'text',
    message,
    ...(templateImage
      ? {
          whatsAppTemplate: {
            components: [
              {
                type: 'HEADER',
                format: 'IMAGE',
                url: templateImage.url || '',
                media_id: templateImage.media_id || '',
              },
            ],
          },
        }
      : {}),
  };
}
export function replyContext(conversation, reply) {
  return reply && canReplyMessage(reply, conversation)
    ? { message_id: id(reply.message_id), replyingMessageItem: createReplySnapshot(reply) }
    : null;
}
export function replySummary(row, t, customerName = '', agentId = '') {
  if (!row || row.__replyMissing)
    return {
      kind: 'unknown',
      sender: t('workbench.reply.title'),
      label: '',
      content: t('workbench.reply.missing'),
      thumbnail: null,
    };
  const body = row.message || {};
  const rich = getRichMessage(row);
  const interactive = getMessageInteractive(row);
  const type = interactive?.type === 'nfm_reply' ? 'interactive' : row.message_type || 'text';
  const kind = ['file', 'document'].includes(type)
    ? 'file'
    : ['voice', 'audio'].includes(type)
    ? 'audio'
    : ['image', 'sticker'].includes(type)
    ? type
    : rich?.mediaType ||
      (['text', 'video', 'template', 'contacts', 'location', 'button', 'interactive'].includes(type)
        ? type
        : 'unknown');
  const filename = text(body.filename) || text(row.filename);
  let content = text(body.text) || text(row.content) || text(rich?.text);
  if (kind === 'text') content = getMessageExcerpt(row);
  if (kind === 'file') content = filename || content;
  if (kind === 'contacts')
    content =
      getMessageContacts(row)
        .map((contact) => text(contact.name?.formatted_name))
        .filter(Boolean)
        .join(', ') || content;
  if (kind === 'location') {
    const location = getMessageLocation(row);
    content =
      text(location?.name) || text(location?.address) || text(location?.coordinates) || content;
  }
  if (kind === 'interactive' || kind === 'button') {
    content =
      interactive?.type === 'nfm_reply'
        ? t('workbench.reply.formResponse')
        : text(getInteractiveReply(row)) || text(interactive?.body?.text) || content;
  }
  const header = getTemplateComponents(row).find(
    (part) => part.type === 'HEADER' && part.format === 'IMAGE'
  );
  const card = toCarouselDisplayCards(row)[0];
  let thumbnail = null;
  if (kind === 'image' || kind === 'sticker')
    thumbnail = {
      url: text(body.url) || text(row.media_link) || rich?.url || '',
      mediaId: body.media_id ?? row.media_id ?? rich?.mediaId ?? '',
      templateMedia: false,
    };
  if (kind === 'template') {
    if (!content)
      content = text(getTemplateComponents(row).find((part) => part.type === 'BODY')?.text);
    if (header)
      thumbnail = { url: header.url || '', mediaId: header.media_id || '', templateMedia: true };
    else if (card?.format === 'IMAGE')
      thumbnail = { url: card.url || '', mediaId: card.mediaId || '', templateMedia: true };
  }
  if (['video', 'audio', 'image', 'sticker'].includes(kind) && !content) content = filename;
  const label = t(`workbench.reply.types.${kind}`);
  const sender =
    String(row.from_id ?? row.user_id) === String(agentId)
      ? t('workbench.me')
      : text(row.from_name) ||
        text(row.user_name) ||
        (incoming(row) ? customerName : '') ||
        t('workbench.reply.title');
  return { kind, sender, label, content: content || label, filename, thumbnail };
}
