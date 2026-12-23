/** 模块：发送数字会话结束和标签差量回调，隔离语音腿与整会话终态。 */
const { normalizeChannelList } = require('../voice/utils/omniChannelUtils.js');
const { tagDifference } = require('../conversation/utils/tagRecords.js');
const { isConversationEnded, isFusion } = require('../conversation/utils/lifecycle.js');

/** iframe protocol, independent of the PC CRM callback envelope. */
function createParentDigital(post, { getContext, getActive, getSelected, events = {}, now = Date.now }) {
  const enabled = { ended: true, tagsChanged: true, ...events };
  let scope,
    disposed = false,
    requests = new WeakSet();
  const ended = new Set(),
    ending = new Map();
  function context() {
    const value = getContext();
    if (value.scope !== scope) {
      scope = value.scope;
      ended.clear();
      ending.clear();
      requests = new WeakSet();
    }
    return value;
  }
  function digital(conversation) {
    return (
      !!conversation?.conversation_id &&
      conversation.__itemType !== 'task' &&
      (normalizeChannelList(conversation.channel).includes('digital') || isFusion(conversation))
    );
  }
  function belongs(conversation, owner) {
    return (
      digital(conversation) &&
      (conversation.tenant_id == null || String(conversation.tenant_id) === String(owner.tenantId))
    );
  }
  function emit(event, conversation, data, channel) {
    if (disposed || enabled[event] !== true) return false;
    const owner = context();
    if (!owner.enabled || !belongs(conversation, owner)) return false;
    const content = {
      event,
      conversationId: String(conversation.conversation_id),
      occurredAt: now(),
      data,
    };
    if (conversation.customer_id != null && conversation.customer_id !== '')
      content.customerId = String(conversation.customer_id);
    const channels = normalizeChannelList(channel || conversation.channel);
    if (channels.length) content.channel = channels.join(',');
    try {
      post(content);
      return true;
    } catch (_) {
      return false;
    }
  }
  function tagsSubmitted(conversation, attributes, meta = {}) {
    if (disposed || !Array.isArray(attributes?.wrap_up_tag)) return false;
    try {
      const owner = context();
      if (!owner.enabled || !belongs(conversation, owner)) return false;
      if (
        !conversation.isHistoryConversation &&
        !getActive().some(
          (item) =>
            String(item.conversation_id) === String(conversation.conversation_id) &&
            belongs(item, owner)
        )
      )
        return false;
      const operation = meta.operation;
      if (operation && typeof operation === 'object' && requests.has(operation)) return false;
      const delta = tagDifference(
        meta.previousTags ?? conversation.wrap_up_tag,
        attributes.wrap_up_tag,
        meta.tagCatalog || []
      );
      if (!delta.added.length && !delta.removed.length) return false;
      const sent = emit('tagsChanged', conversation, delta);
      if (sent && operation && typeof operation === 'object') requests.add(operation);
      return sent;
    } catch (_) {
      return false;
    }
  }
  function expectEnd(conversation) {
    if (disposed) return;
    const owner = context();
    if (owner.enabled && belongs(conversation, owner)) {
      ending.set(String(conversation.conversation_id), { ...conversation });
      if (ending.size > 1000) ending.delete(ending.keys().next().value);
    }
  }
  function receive(event) {
    if (disposed) return false;
    try {
      const owner = context();
      if (
        !owner.enabled ||
        event?.message_type !== 'event' ||
        event.method !== 'conversation-ended' ||
        !event.conversation_id ||
        event.status === 'error' ||
        (owner.agentId != null && event.to != null && event.to !== '' &&
          String(event.to) !== String(owner.agentId)) ||
        (event.tenant_id != null && String(event.tenant_id) !== String(owner.tenantId))
      )
        return false;
      const channel = event.channel || event.message?.channel;
      const channels = normalizeChannelList(channel);
      if (channels.length && channels.every((value) => value === 'voice')) return false;
      const id = String(event.conversation_id);
      if (ended.has(id)) return false;
      const selected = getSelected?.();
      const conversation =
        getActive().find((item) => String(item.conversation_id) === id && belongs(item, owner)) ||
        ending.get(id) || (String(selected?.conversation_id) === id ? selected : null);
      if (
        !conversation ||
        conversation.isHistoryConversation ||
        !belongs(conversation, owner) ||
        (event.customer_id != null &&
          conversation.customer_id != null &&
          conversation.customer_id !== '' &&
          String(event.customer_id) !== String(conversation.customer_id))
      )
        return false;
      if (!isConversationEnded(event, conversation, owner)) return false;
      if (channels.length && !channels.includes('digital')) {
        const known = normalizeChannelList(conversation.sub_channel);
        if (!channels.every((value) => value !== 'voice' && known.includes(value))) return false;
      }
      const reason = event.message?.status_reason_code ?? event.message?.reason ?? event.reason;
      const data = ['string', 'number'].includes(typeof reason) ? { reason } : {};
      const source =
        conversation.customer_id == null || conversation.customer_id === ''
          ? { ...conversation, customer_id: event.customer_id }
          : conversation;
      const reportedChannel = channel || (isFusion(conversation) &&
        !normalizeChannelList(conversation.channel).includes('digital') ? 'voice,digital' : conversation.channel);
      if (!emit('ended', source, data, reportedChannel)) return false;
      ended.add(id);
      ending.delete(id);
      if (ended.size > 2000) ended.delete(ended.values().next().value);
      return true;
    } catch (_) {
      return false;
    }
  }
  function disconnect() {
    ending.clear();
  }
  return {
    tagsSubmitted,
    expectEnd,
    receive,
    disconnect,
    dispose: () => {
      disposed = true;
      ended.clear();
      ending.clear();
      requests = new WeakSet();
    },
  };
}
module.exports = { createParentDigital };
