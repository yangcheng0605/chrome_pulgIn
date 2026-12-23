/** 模块：构造 Omni 会话、语音、任务及助手命令，解析通知和重连策略。 */
/** Build an iframe snapshot request using the PC protocol as reference. */
const { resolveWebSocketEventChannel } = require('./omniChannelContract');
const buildCurrentConversationsRequest = (userInfo, options = {}, now = Date.now) => {
  const agentId = String(options.agent_id || options.agentId || userInfo?.id || '');
  return {
    message_type: 'request',
    method: 'get-current-conversations',
    visibility: 'public',
    tenant_id: String(userInfo?.defaultTenantId || ''),
    channel: '',
    role: 'agent',
    from_id: agentId,
    from_name: userInfo?.tenantNickName || userInfo?.email,
    conversation_id: '',
    message_id: `client-get-current-conversations-${now()}`,
    create_time: now(),
    message: { agent_id: agentId },
  };
};
const reconnectCodes = new Set([1006, 1011, 1012, 1013]);
const shouldReconnectOmni = ({ code, hasToken, manualClose, routeLeave }) =>
  !!hasToken && !manualClose && !routeLeave && reconnectCodes.has(Number(code));
const getOmniReconnectDelay = (attempt) =>
  Math.min(1000 * Math.pow(2, Math.max(attempt - 1, 0)), 10000);

function buildCallbackTaskClose(user, task) {
  return {
    message_type: 'event',
    channel: 'callback',
    method: 'task-close',
    visibility: 'public',
    tenant_id: String(user.defaultTenantId || task.tenant_id || ''),
    role: 'agent',
    from_id: user.id || '',
    from_name: user.tenantNickName || user.email || '',
    customer_id: task.customer_id || null,
    conversation_id: task.conversation_id || '',
    message: { task_id: task.task_id || task._id },
  };
}

/** Match PC sendWebSocketUpdateAgentCdr for conversation marking. */
function buildConversationMark(user, conversation, marked, now = Date.now) {
  const agentId = String(user.id || '');
  return {
    method: 'update-agent-cdr',
    visibility: 'public',
    tenant_id: String(user.defaultTenantId || ''),
    conversation_id: conversation.conversation_id || '',
    channel: conversation.channel || 'voice',
    from_id: agentId,
    role: 'agent',
    customer_id: conversation.customer_id || conversation.id || '',
    message: {
      agent_id: agentId,
      cdr: { reported_at: now(), attributes: { marked } },
    },
  };
}

/** Only the edited attribute is sent; PC treats this as local submission, not an acknowledgement. */
function buildConversationDetails(user, conversation, attributes, now = Date.now) {
  if (
    !user?.id ||
    !user?.defaultTenantId ||
    !conversation?.conversation_id ||
    !attributes ||
    typeof attributes !== 'object' ||
    Array.isArray(attributes)
  )
    return null;
  const keys = Object.keys(attributes);
  if (keys.length !== 1) return null;
  let value;
  if (keys[0] === 'wrap_up_tag') {
    if (
      !Array.isArray(attributes.wrap_up_tag) ||
      attributes.wrap_up_tag.some((tag) => typeof tag !== 'string' || !tag.trim())
    )
      return null;
    value = [...new Set(attributes.wrap_up_tag)];
  } else if (keys[0] === 'remark') {
    if (typeof attributes.remark !== 'string' || attributes.remark.length > 2000) return null;
    value = attributes.remark;
  } else return null;
  const payload = buildConversationMark(user, conversation, false, now);
  payload.customer_id = conversation.customer_id || '';
  payload.message.cdr.attributes = { [keys[0]]: value };
  return payload;
}

/** Digital reallocation addresses an agent by user ID or a skillset by ID. */
function buildDigitalTransfer(user, conversation, target) {
  const agentId = String(user.id || '');
  const destination = target?.agent ? target.agent.user_id || target.agent.id : target?.skillset_id;
  if (!agentId || !user.defaultTenantId || !conversation?.conversation_id || !target?.skillset_id || !destination) return null;
  return {
    message_type: 'event', method: 'contact-control', tenant_id: String(user.defaultTenantId),
    conversation_id: conversation.conversation_id, customer_id: '', channel: 'digital',
    sub_channel: conversation.sub_channel || '', from_id: agentId, role: 'agent',
    message: {
      command: 'TRANSFER', destination_type: target.agent ? 'AGENT' : 'SKILLSET',
      skillset_id: target.skillset_id, agent_id: agentId, destination,
    },
  };
}

/** Voice direct transfer uses the PC contact-control event contract. */
function buildVoiceTransfer(user, conversation, target) {
  const agentId = String(user.id || '');
  if (target.targetType !== 'external' && !target.skillset_id) return null;
  let destinationType = 'SKILLSET';
  let destination = target.skillset_id;
  const message = { command: 'TRANSFER', skillset_id: target.skillset_id || '', agent_id: agentId };
  if (target.targetType === 'external') {
    if (!/^\+?\d{1,32}$/.test(target.externalNumber || '') || !target.routeId) return null;
    destinationType = 'EXTERNAL_NUMBER';
    destination = target.externalNumber;
    message.skillset_id = '';
    message.route_id = target.routeId;
    if (target.outCallerNumber) message.out_caller_number = target.outCallerNumber;
  } else if (target.agent) {
    if (!target.agent.user_id) return null;
    destinationType = 'AGENT';
    destination = target.agent.user_id;
  }
  if (!destination) return null;
  return {
    message_type: 'event',
    method: 'contact-control',
    tenant_id: String(user.defaultTenantId || ''),
    conversation_id: conversation.conversation_id || '',
    customer_id: '',
    channel: 'voice',
    sub_channel: conversation.sub_channel || '',
    from_id: agentId,
    role: 'agent',
    message: { ...message, destination_type: destinationType, destination },
  };
}

/** Consultation control retains the PC distinction between cancel, hangup and transfer. */
function buildVoiceConsultControl(user, conversation, target, command, supervised = false) {
  const automatic = command === 'SUPERVISED_TRANSFER' || supervised;
  if (
    !['CONSULT', 'CONSULT_CANCEL', 'CONSULT_HANGUP', 'CONSULT_TRANSFER', 'CONSULT_CONFERENCE',
      'SUPERVISED_TRANSFER'].includes(command) ||
    (target.targetType !== 'external' && !target.agent?.user_id)
  )
    return null;
  if (
    automatic && (
      !['SUPERVISED_TRANSFER', 'CONSULT_CANCEL'].includes(command) ||
      !conversation.conversation_id || !user.defaultTenantId || !user.id ||
      target.targetType === 'external' || String(target.agent.user_id) === String(user.id)
    )
  )
    return null;
  const payload = buildVoiceTransfer(user, conversation, target);
  if (!payload) return null;
  payload.message.command = command;
  if (automatic) delete payload.message.skillset_id;
  else payload.message.skillset_id = '';
  if (command !== 'CONSULT') {
    delete payload.message.route_id;
    delete payload.message.out_caller_number;
  }
  return payload;
}

function buildVoiceSurveyTransfer(user, channel) {
  const message = { command: 'TRANSFER', destination_type: 'IVR' };
  return {
    message_type: 'request',
    method: 'contact-control',
    visibility: 'public',
    tenant_id: user.defaultTenantId,
    role: 'agent',
    channel: resolveWebSocketEventChannel('contact-control', message, channel),
    message: { agent_id: user.id, agent_name: user.tenantNickName, ...message },
  };
}

function buildDigitalAgentExit(user, conversation, remark = '', now = Date.now) {
  return {
    message_type: 'event',
    method: 'agent-exit',
    visibility: 'public',
    to: null,
    from: null,
    tenant_id: String(user.defaultTenantId || ''),
    channel: 'digital',
    role: 'agent',
    primary_contact: null,
    from_id: String(user.id || ''),
    from_name: user.tenantNickName || user.email || null,
    customer_id: conversation.id || conversation.customer_id || null,
    conversation_id: conversation.conversation_id || null,
    conversation_name: null,
    attributes: null,
    context: null,
    parameters: null,
    message: {
      agent_id: String(user.id || ''),
      status_reason_code: 'agent_end',
      remark,
    },
    message_id: null,
    client_message_id: null,
    create_time: now(),
  };
}

/** Match PC sendOmniAssistantMessage for end-session summaries. */
function buildEndSummaryRequest(user, conversation, instruction, messageId, now = Date.now) {
  const agentId = String(user.id || '');
  return {
    message_type: 'request',
    method: 'get-summary',
    visibility: 'private',
    to: null,
    tenant_id: String(user.defaultTenantId || ''),
    channel: '',
    role: 'agent',
    primary_contact: null,
    from_id: agentId,
    from_name: user.tenantNickName || user.email || `agent-${agentId}`,
    customer_id: conversation.customer_id || conversation.id || null,
    conversation_id: conversation.conversation_id || '',
    conversation_name: null,
    attributes: null,
    context: null,
    parameters: null,
    message: { type: 'conversation_summary', data: instruction || '' },
    message_id: messageId,
    create_time: now(),
  };
}

/** Same private request envelope as PC sendOmniAssistantMessage. */
function buildAssistantRequest(user, conversation, command, messageId, now = Date.now) {
  const { assistantConfig } = require('../conversation/utils/assistant.js');
  const config = assistantConfig(conversation);
  if (!user?.id || !user?.defaultTenantId || !conversation?.conversation_id ||
    conversation.isHistoryConversation || !config.available || !config.id || config.readonly ||
    String(command?.conversationId) !== String(conversation.conversation_id) ||
    String(command?.assistantId) !== String(config.id)) return null;
  let message;
  if (command.method === 'get-suggestion' && typeof command.value === 'string' && command.value.trim())
    message = { type: 'suggested_response', data: command.value.trim() };
  else if (command.method === 'switch-mode' && ['auto-push', 'on-demand'].includes(command.value))
    message = { service: 'assistant', dnis: config.id, mode: command.value };
  else return null;
  return { ...buildEndSummaryRequest(user, conversation, '', messageId, now),
    method: command.method, message };
}

/** Follow the iframe's notification display target, severity and timeout. */
function getNotificationToast(event) {
  if (event?.message_type !== 'notification') return null;
  const body = event.message || {};
  const display = body.display;
  if (!Array.isArray(display?.targets) ||
      !display.targets.some(target => String(target).toLowerCase() === 'toast')) return null;
  const content = body.message || body.content || body.title;
  if (typeof content !== 'string' || !content) return null;
  const level = String(body.level || '').toLowerCase();
  const type = ['error', 'success', 'info'].includes(level) ? level : 'warning';
  const seconds = Number(display.auto_close_seconds);
  return { content, type, duration: display.sticky ? 0 : (Number.isFinite(seconds) && seconds > 0 ? seconds : 10) * 1000 };
}

module.exports = {
  buildEndSummaryRequest,
  buildAssistantRequest,
  buildCallbackTaskClose,
  buildConversationDetails,
  buildConversationMark,
  buildDigitalAgentExit,
  buildDigitalTransfer,
  buildVoiceSurveyTransfer,
  buildVoiceTransfer,
  buildVoiceConsultControl,
  buildCurrentConversationsRequest,
  shouldReconnectOmni,
  getOmniReconnectDelay,
  getNotificationToast,
};
