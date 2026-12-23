/** 公共模块：判定融合语音腿、当前坐席离开和整会话终态，避免误清数字会话。 */
const { normalizeChannelList } = require('../../voice/utils/omniChannelUtils.js');

function hasDigital(conversation = {}) {
  return (
    !!conversation &&
    (normalizeChannelList(conversation.channel).includes('digital') ||
      normalizeChannelList(conversation.sub_channel).some(
        (value) => !['voice', 'telephony'].includes(value)
      ))
  );
}
function isFusion(conversation = {}) {
  return (
    hasDigital(conversation) &&
    [
      ...normalizeChannelList(conversation.channel),
      ...normalizeChannelList(conversation.sub_channel),
    ].includes('voice')
  );
}
function eventChannels(event = {}) {
  return (
    [event.channel, event.message?.channel, event.sub_channel]
      .map(normalizeChannelList)
      .find((channels) => channels.length) || []
  );
}
function isVoiceLeg(event) {
  const channels = eventChannels(event);
  return channels.length > 0 && channels.every((value) => value === 'voice');
}
function matches(event, conversation, { tenantId, agentId } = {}, strict = false) {
  if (!event || !conversation || event.status === 'error') return false;
  if (strict && (!event.conversation_id || !conversation.conversation_id)) return false;
  if (
    event.conversation_id &&
    conversation.conversation_id &&
    String(event.conversation_id) !== String(conversation.conversation_id)
  )
    return false;
  const tenant = tenantId ?? conversation.tenant_id;
  if (tenant != null && event.tenant_id != null && String(event.tenant_id) !== String(tenant))
    return false;
  if (
    event.customer_id &&
    conversation.customer_id &&
    String(event.customer_id) !== String(conversation.customer_id)
  )
    return false;
  if (
    agentId != null &&
    event.to != null &&
    event.to !== '' &&
    String(event.to) !== String(agentId)
  )
    return false;
  const known = [
    ...normalizeChannelList(conversation.channel),
    ...normalizeChannelList(conversation.sub_channel),
  ];
  return (
    !known.length ||
    eventChannels(event).every(
      (value) =>
        (value === 'digital' && hasDigital(conversation)) ||
        value === 'voice' ||
        known.includes(value)
    )
  );
}
/** A voice-leg terminal row must not make a digital conversation read-only. */
function isConversationEnded(event, conversation = {}, owner = {}) {
  return (
    event?.method === 'conversation-ended' &&
    (event.message_type == null || event.message_type === 'event') &&
    matches(event, conversation, owner) &&
    !(hasDigital(conversation) && isVoiceLeg(event))
  );
}
function currentAgentExit(event, agentId) {
  return (
    agentId != null &&
    agentId !== '' &&
    event.message?.role === 'agent' &&
    String(event.message.id) === String(agentId)
  );
}
function isDigitalCloseAck(event, conversation, owner = {}) {
  if (!hasDigital(conversation) || !matches(event, conversation, owner, true)) return false;
  if (isConversationEnded(event, conversation, owner)) return true;
  if (event.message_type !== 'event' || !currentAgentExit(event, owner.agentId)) return false;
  return (
    (event.method === 'member-exit' && (!isVoiceLeg(event) || isFusion(conversation))) ||
    (event.method === 'agent-disconnected' && !isVoiceLeg(event))
  );
}
/** PC fusion rules: visitor ends voice; the current agent leaves this card entirely. */
function fusionEventAction(event, conversation, owner = {}) {
  if (
    !conversation ||
    conversation.isHistoryConversation ||
    conversation.__itemType === 'task' ||
    !isFusion(conversation) ||
    event?.message_type !== 'event' ||
    !matches(event, conversation, owner, true)
  )
    return '';
  if (isDigitalCloseAck(event, conversation, owner)) return 'closed';
  if (isVoiceLeg(event) && (event.method === 'conversation-ended' ||
      (event.method === 'member-exit' && event.message?.role === 'visitor')))
    return 'voice-ended';
  return '';
}
module.exports = { isFusion, isConversationEnded, isDigitalCloseAck, fusionEventAction };
