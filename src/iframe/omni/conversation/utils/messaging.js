/** 模块：管理数字消息发送、ID 关联、实时回显、投递状态、已读及断线待确认。 */
import {
  createOmniDeliveryStatusEvent,
  shouldApplyOmniDeliveryStatus,
} from '../../shared/utils/chat/omniMessageDeliveryStatus.mjs';
import {
  canUseTemplates,
  normalizeTemplate,
  templatePreview,
  isApprovedTemplate,
  templateMatchesAccount,
} from './templates.js';
import { buildSendContext } from '../../shared/views/omni/chat/messageContext.mjs';
import { replyContext, replyReferenceId, hasReplyContent } from './reply.js';
import { getMessageInteractive } from '../../shared/utils/whatsappInteractive.js';
import { withVideoMetadata } from '../../shared/utils/chat/attachments/omniVideoMetadata.mjs';

export const messageIds = (row) =>
  [
    row.message_id,
    row.client_message_id,
    row.channel_message_id,
    row.message?.channel_message_id,
    row.message_type === 'email' ? row.message?.id : null,
    row.id,
  ]
    .filter(Boolean)
    .map(String);
export const sameMessage = (left, right) =>
  messageIds(left).some((id) => messageIds(right).includes(id));

/** PC falls back to a recent pending message when a server echo omits the client ID. */
export function matchesPendingEcho(pending, incoming) {
  if (replyReferenceId(pending) !== replyReferenceId(incoming)) return false;
  if (
    pending.context?.service_account &&
    incoming.context?.service_account &&
    String(pending.context.service_account) !== String(incoming.context.service_account)
  )
    return false;
  const socketType = (type) => (type === 'document' ? 'file' : type || 'text');
  if (
    (!['sending', 'dispatch_unknown'].includes(pending.status) &&
      pending.__templatePreview?.localOnly !== true) ||
    ['sending', 'dispatch_unknown'].includes(incoming.status) ||
    incoming.method !== 'send' ||
    pending.role !== 'agent' ||
    incoming.role !== 'agent' ||
    (pending.conversation_id &&
      incoming.conversation_id &&
      pending.conversation_id !== incoming.conversation_id) ||
    (pending.from_id && incoming.from_id && String(pending.from_id) !== String(incoming.from_id)) ||
    socketType(pending.message_type) !== socketType(incoming.message_type)
  )
    return false;
  const left = String(pending.message?.text || pending.content || '').trim();
  const right = String(incoming.message?.text || incoming.content || '').trim();
  const isMedia = ['image', 'sticker', 'video', 'audio', 'file', 'document'].includes(
    pending.message_type
  );
  const leftMedia = pending.message?.media_id || pending.media_id;
  const rightMedia = incoming.message?.media_id || incoming.media_id;
  const incomingTemplate =
    incoming.message?.template_id ||
    incoming.template_id ||
    incoming.whatsAppTemplate?.meta_template_id ||
    incoming.message?.whatsAppTemplate?.meta_template_id;
  const sameContent =
    pending.message_type === 'interactive' && getMessageInteractive(pending)?.type === 'call_permission_request'
      ? getMessageInteractive(incoming)?.type === 'call_permission_request'
      : pending.message_type === 'template' && incomingTemplate != null
      ? String(pending.message?.template_id) === String(incomingTemplate)
      : isMedia
      ? leftMedia != null && rightMedia != null
        ? String(leftMedia) === String(rightMedia)
        : !!(pending.message?.url || pending.media_link) &&
          (pending.message?.url || pending.media_link) ===
            (incoming.message?.url || incoming.media_link)
      : !!left && left === right;
  const leftTime = Number(pending.create_time);
  const rightTime = Number(incoming.create_time);
  return (
    sameContent &&
    Number.isFinite(leftTime) &&
    Number.isFinite(rightTime) &&
    leftTime > 0 &&
    rightTime > 0 &&
    Math.abs(leftTime - rightTime) <= 15000
  );
}

/** PC reads transcript status from the envelope or message and defaults sent records to sent. */
export function normalizeMessageStatus(row) {
  if (row.method !== 'send' || row.role !== 'agent' || row.message_type === 'call-summary')
    return row;
  const raw = row.status === 0 ? 0 : row.status || row.message?.status;
  const status =
    raw === 0 || raw === '0' || raw === 'init'
      ? 'failed'
      : raw === 'success' || !raw
      ? 'sent'
      : raw;
  return { ...row, status };
}

export function mergeMessage(previous, next) {
  const merged = { ...previous, ...next };
  const previousReply = replyReferenceId(previous);
  const nextReply = replyReferenceId(next);
  if (previousReply && (!nextReply || previousReply === nextReply)) {
    merged.context = { ...previous.context, ...next.context };
    if (
      !hasReplyContent(next.context?.replyingMessageItem) &&
      previous.context?.replyingMessageItem
    ) {
      merged.context.replyingMessageItem = previous.context.replyingMessageItem;
    }
    if (!hasReplyContent(next.contextChatRecord) && previous.contextChatRecord)
      merged.contextChatRecord = previous.contextChatRecord;
  } else if (previousReply && nextReply) {
    const routing = { ...previous.context };
    delete routing.message_id;
    delete routing.replyingMessageItem;
    merged.context = { ...routing, ...next.context };
    if (!next.contextChatRecord) delete merged.contextChatRecord;
  }
  if (
    previous.__templatePreview &&
    !next.__templatePreview &&
    next.method === 'send' &&
    !['sending', 'dispatch_unknown'].includes(next.status)
  ) {
    merged.__templatePreview = { ...previous.__templatePreview, localOnly: false };
  }
  merged.client_message_id = next.client_message_id || previous.client_message_id;
  merged.channel_message_id = next.channel_message_id || previous.channel_message_id;
  if (previous.status && (next.status === 'sending' || !shouldApplyOmniDeliveryStatus(previous.status, next.status))) {
    merged.status = previous.status;
    merged.error_reason = previous.error_reason;
  }
  return merged;
}

export function applyDeliveryStatus(rows, event) {
  const statusEvent = createOmniDeliveryStatusEvent(event);
  if (!statusEvent) return rows;
  return rows.map((row) => {
    if (row.method !== 'send' || row.role !== 'agent') return row;
    let result = row;
    for (const update of statusEvent.updates) {
      if (
        update.reference_ids.some((id) => messageIds(row).includes(String(id))) &&
        shouldApplyOmniDeliveryStatus(result.status, update.status)
      ) {
        result = { ...result, status: update.status, error_reason: update.error_reason };
      }
    }
    return result;
  });
}

/** Same envelope as PC sendOmniChatMessage, without its store or connection. */
export function buildChatPayload(user, conversation, input, now = Date.now()) {
  return {
    message_type: 'text',
    method: 'send',
    visibility: null,
    to: null,
    from: null,
    tenant_id: user.defaultTenantId || null,
    channel: '',
    role: 'agent',
    primary_contact: null,
    from_id: user.id || null,
    from_name: user.tenantNickName || user.email || null,
    customer_id: conversation.customer_id || conversation.id || null,
    conversation_id: conversation.conversation_id || '',
    conversation_name: null,
    attributes: null,
    context: buildSendContext(conversation, replyContext(conversation, input.reply)),
    parameters: null,
    message: { text: input.text },
    message_id: input.id,
    client_message_id: input.id,
    create_time: now,
  };
}

/** Local echoes survive returning to the list. A socket write is never delivery success. */
export function createMessagingSession({ getUser, write, makeId, now = Date.now }) {
  const outbox = new Map();
  const receipts = new Map();
  const deliveryEvents = new Map();
  let disposed = false;
  const key = (conversation) => String(conversation.conversation_id || '');
  const safeWrite = (payload) => {
    try {
      return !!write(payload);
    } catch (_) {
      return false;
    }
  };
  function receive(event) {
    if (disposed) return;
    const id = key(event);
    if (event.method === 'status' && createOmniDeliveryStatusEvent(event)) {
      deliveryEvents.set(id, [...(deliveryEvents.get(id) || []), event]);
    }
    const rows = outbox.get(id);
    if (!rows) return;
    if (event.method === 'status') outbox.set(id, applyDeliveryStatus(rows, event));
    if (event.method === 'send') {
      const received = normalizeMessageStatus(event);
      let index = rows.findIndex((row) => sameMessage(row, received));
      if (index < 0) {
        for (let i = rows.length - 1; i >= 0; i--) {
          if (matchesPendingEcho(rows[i], received)) {
            index = i;
            break;
          }
        }
      }
      const merged = rows.map((row, i) => (i === index ? mergeMessage(row, received) : row));
      outbox.set(id, (deliveryEvents.get(id) || []).reduce(applyDeliveryStatus, merged));
    }
  }
  function sendMessage(conversation, message, channel = '', messageType = 'text', reply = null) {
    const mediaMessage = ['image', 'sticker', 'audio', 'video', 'file'].includes(messageType);
    if (
      disposed ||
      !key(conversation) ||
      conversation.isHistoryConversation ||
      !(messageType === 'template'
        ? message?.template_id != null && String(message.template_id).trim()
        : messageType === 'interactive'
        ? message?.interactive?.type === 'call_permission_request' && message.interactive.action?.name === 'call_permission_request'
        : mediaMessage
        ? message?.media_id != null || message?.url
        : message?.text?.trim())
    )
      return null;
    if (reply && !replyContext(conversation, reply)) return null;
    if (reply && channel && !['whatsapp', '2'].includes(String(channel).toLowerCase())) return null;
    const payload = buildChatPayload(
      getUser(),
      conversation,
      { text: message.text, id: makeId(), reply },
      now()
    );
    payload.channel = reply ? 'whatsapp' : channel;
    payload.message_type = messageType;
    payload.message = message;
    if (!safeWrite(payload)) return null;
    const echo = { ...payload, chat_type: 0, status: 'sending' };
    outbox.set(key(conversation), [...(outbox.get(key(conversation)) || []), echo]);
    return echo;
  }
  return {
    sendWhatsappCallInvitation(conversation) {
      if (!canUseTemplates(conversation)) return null;
      return sendMessage(conversation, { text: '', interactive: {
        type: 'call_permission_request', action: { name: 'call_permission_request' },
      } }, 'whatsapp', 'interactive');
    },
    sendText(conversation, text, reply = null, channel = '') {
      return sendMessage(conversation, { text }, channel, 'text', reply);
    },
    sendEmail(conversation, message, textBody) {
      if (disposed || !key(conversation) || conversation.isHistoryConversation || !message?.id ||
          !message.from?.address || !message.to?.[0]?.address) return null;
      const payload = { ...buildChatPayload(getUser(), conversation, {text:'', id:null}, now()),
        message_type:'email', channel:'email', to:message.to[0].address, from:message.from.address,
        primary_contact:message.to[0].address, context:{service_account:message.from.address}, message };
      if (!safeWrite(payload)) return null;
      const echo = { ...payload, id:String(message.id), message_id:String(message.id), chat_type:0, status:'sending',
        message: { ...message, text_body: textBody } };
      outbox.set(key(conversation), [...(outbox.get(key(conversation)) || []), echo]);
      return echo;
    },
    sendImage(conversation, media, channel = '', reply = null) {
      return sendMessage(
        conversation,
        { text: '', media_id: media.id ?? null, url: media.url || '' },
        channel,
        'image',
        reply
      );
    },
    sendMedia(conversation, media, channel = '', reply = null) {
      if (!['image', 'sticker', 'video', 'audio', 'file'].includes(media.type)) return null;
      const message = { text: '', media_id: media.id ?? null, url: media.url || '' };
      if (['video', 'audio', 'file'].includes(media.type)) {
        message.filename = media.filename || '';
        message.mime_type = media.mime_type || '';
      }
      return sendMessage(conversation, withVideoMetadata(message, media), channel, media.type, reply);
    },
    sendTemplate(conversation, value) {
      const template = normalizeTemplate(value);
      if (
        !canUseTemplates(conversation) ||
        !template ||
        !isApprovedTemplate(template) ||
        !templateMatchesAccount(template, conversation)
      )
        return null;
      const echo = sendMessage(
        conversation,
        {
          text: template.content,
          business_id: conversation.waba_id || null,
          template_id: template.meta_template_id,
        },
        'whatsapp',
        'template'
      );
      if (echo) {
        const preview = templatePreview(template);
        echo.__templatePreview = {
          localOnly: true,
          components: preview.whatsAppTemplate.components,
          carousel_cards: preview.carousel_cards,
        };
      }
      return echo;
    },
    sendSurvey(conversation, survey) {
      if (survey?.message?.message_type !== 'survey') return null;
      return sendMessage(conversation, survey.message, survey.channel);
    },
    receive,
    connectionLost() {
      // A lost connection is not a delivery result. Keep pending bubbles sending
      // until a later backend echo or delivery event supplies a definite status.
    },
    getMessages: (conversation) => [...(outbox.get(key(conversation)) || [])],
    hasRead(conversation, ids) {
      const seen = receipts.get(key(conversation));
      return !!seen && ids.some(id => seen.has(String(id)));
    },
    markRead(conversation, rows) {
      const id = key(conversation);
      if (disposed || conversation.isHistoryConversation || !id) return false;
      const user = getUser();
      const tenant = String(user.defaultTenantId || '');
      const seen = receipts.get(id) || new Set();
      const pending = new Set();
      const delivery = [];
      for (const row of rows) {
        const messageId = row.message_id || row.id;
        if (row.method !== 'send' || row.role !== 'visitor' || !messageId ||
            (row.conversation_id && String(row.conversation_id) !== id) ||
            (row.tenant_id != null && String(row.tenant_id) !== tenant)) continue;
        const aliases = messageIds(row);
        if (aliases.some(alias => seen.has(alias))) {
          aliases.forEach(alias => seen.add(alias));
          continue;
        }
        if (!aliases.some(alias => pending.has(alias))) {
          delivery.push({ ref_message_id: messageId, timestamp: now(),
            status: row.status === 'delivered' ? 'delivered' : 'read', msg: '' });
        }
        aliases.forEach(alias => pending.add(alias));
      }
      if (!delivery.length) return false;
      const payload = {
        ...buildChatPayload(user, conversation, { text: '', id: null }, now()),
        message_type: 'event',
        method: 'status',
        visibility: 'public',
        to: '',
        tenant_id: tenant,
        primary_contact: conversation.user_channel_id || '',
        context: { service_account: conversation.service_account || '' },
        message: { delivery },
      };
      if (!safeWrite(payload)) return false;
      pending.forEach(alias => seen.add(alias));
      receipts.set(id, seen);
      return true;
    },
    dispose() {
      disposed = true;
      outbox.clear();
      receipts.clear();
      deliveryEvents.clear();
    },
  };
}
