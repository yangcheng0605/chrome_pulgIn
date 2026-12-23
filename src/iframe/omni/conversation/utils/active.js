/** 模块：归一化活跃会话和预约任务快照，更新列表摘要、未读、标记及可用操作。 */
const dayjs = require('dayjs');
const { digitalSatisfactionMode } = require('./satisfactionMode.js');
const {
  getPrimaryChannel,
  resolveConversationSubChannel,
  isVoiceConversationEntity,
} = require('../../voice/utils/omniChannelUtils.js');

function conversationTime(item, fallback) {
  const value =
    (item.__itemType === 'task' && (item.assigned_at || item.assignedAt)) ||
    item.last_active_time ||
    item.last_message_at ||
    item.chat_created_at ||
    item.assigned_at ||
    item.assignedAt ||
    item.created_at ||
    fallback;
  if (!value) return 0;
  const numeric = Number(value);
  const timestamp = Number.isNaN(numeric) ? dayjs(value).valueOf() : numeric;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function normalizeActiveConversation(item, createTime) {
  const lastMessage = item.last_message || {};
  const unread = Number(item.unread_count ?? item.unread_message_count ?? 0) || 0;
  const time = item.chat_created_at || item.last_active_time || item.last_message_at || createTime;
  return {
    ...item,
    satisfaction_digital_mode:
      item.satisfaction_digital_mode ??
      item.satisfactionDigitalMode ??
      item.parameters?.satisfaction_digital_mode ??
      item.satisfaction?.digital_mode ??
      null,
    satisfaction_digital_id:
      item.satisfaction_digital_id ?? item.parameters?.satisfaction_digital_id ?? null,
    chat_message_type: item.chat_message_type || lastMessage.message_type || 'text',
    chat_last_content: item.chat_last_content || lastMessage.message?.text || '',
    last_message_id: item.last_message_id || lastMessage.message_id || lastMessage.id || '',
    last_channel_message_id:
      item.last_channel_message_id ||
      lastMessage.channel_message_id ||
      lastMessage.message?.channel_message_id ||
      '',
    chat_created_at: time,
    unread_count: unread,
    unread_message_count: unread,
  };
}

function normalizeCallbackTask(item, createTime) {
  if (!item || (item.type || 'callback') !== 'callback') return null;
  const taskId = item.task_id || item._id;
  if (!taskId) return null;
  const assignedAt = item.assigned_at || item.assignedAt || createTime || Date.now();
  const phone = item.phone || item.phone_number || '';
  return {
    ...item,
    task_id: taskId,
    __itemType: 'task',
    conversation_id: '',
    customer_name: null,
    phone,
    phone_number: phone,
    assigned_at: assignedAt,
    chat_created_at: assignedAt,
    unread_count: 0,
    unread_message_count: 0,
    mark_type: 0,
  };
}

/** Match the PC task-offered merge without replacing existing conversation cards. */
function applyTaskOffered(items, event) {
  if (event?.message_type !== 'event' || event.method !== 'task-offered') return items;
  const body = event.message?.task || event.task || event.message || event;
  const task = normalizeCallbackTask(body, event.create_time);
  if (!task) return items;
  const index = items.findIndex(
    (item) => item.__itemType === 'task' && String(item.task_id) === String(task.task_id)
  );
  if (index < 0) return [...items, task];
  const result = items.slice();
  result[index] = { ...items[index], ...task };
  return result;
}

/** Accept only complete pumpup snapshots; an unrelated frame must not clear the list. */
function parseActiveSnapshot(event) {
  if (event?.method !== 'pumpup' || event.message_type !== 'event') return null;
  const body = event.message || {};
  const conversations = Array.isArray(body.conversations) ? body.conversations : body.items;
  if (!Array.isArray(conversations)) return null;
  const tasks = Array.isArray(body.tasks) ? body.tasks : body.task ? [body.task] : [];
  const items = conversations
    .filter((item) => item && ['voice', 'digital'].includes(getPrimaryChannel(item.channel)))
    .map((item) => normalizeActiveConversation(item, event.create_time));
  const callbackTasks = tasks
    .map((item) => normalizeCallbackTask(item, event.create_time))
    .filter(Boolean);
  return [...callbackTasks, ...items].sort(
    (a, b) => conversationTime(b, event.create_time) - conversationTime(a, event.create_time)
  );
}

/** Update an existing card from a real chat message without inventing new conversations. */
function applyRealtimeMessage(items, event) {
  if (event?.method !== 'send' || !event.conversation_id || event.message_type === 'event') {
    return items;
  }
  const index = items.findIndex(
    (item) =>
      item.__itemType !== 'task' && String(item.conversation_id) === String(event.conversation_id)
  );
  if (index < 0) return items;

  const current = items[index];
  const messageId = event.message_id || event.id;
  const previousId =
    current.last_message_id || current.last_message?.message_id || current.last_message?.id;
  if (messageId && previousId && String(messageId) === String(previousId)) return items;

  const eventTime = event.create_time
    ? Number(event.create_time) || dayjs(event.create_time).valueOf()
    : NaN;
  const lastTime = conversationTime({ last_active_time: current.last_active_time });
  if (Number.isFinite(eventTime) && lastTime && eventTime < lastTime) return items;

  const unread = Number(current.unread_message_count ?? current.unread_count ?? 0) || 0;
  const updated = {
    ...current,
    last_message: event,
    last_message_id: messageId || '',
    last_channel_message_id: event.channel_message_id || event.message?.channel_message_id || '',
    chat_message_type: event.message_type || 'text',
    chat_last_content: event.message?.text || '',
    chat_created_at: Number.isFinite(eventTime) ? eventTime : current.chat_created_at,
    last_active_time: Number.isFinite(eventTime) ? eventTime : current.last_active_time,
    unread_message_count: event.role === 'visitor' ? unread + 1 : unread,
    unread_count: event.role === 'visitor' ? unread + 1 : unread,
  };
  const result = items.slice();
  result[index] = updated;
  return result;
}

function isConversationMarked(item = {}) {
  return (
    item.marked === true ||
    item.marked === 1 ||
    item.marked === '1' ||
    item.marked === 'true' ||
    Number(item.mark_type) === 1
  );
}

function canMarkConversation(item = {}) {
  return (
    !!item.conversation_id &&
    !item.isHistoryConversation &&
    item.__itemType !== 'task' &&
    ![3, 17].includes(Number(item.channel)) &&
    !isVoiceConversationEntity(item)
  );
}

function canSendManualSurvey(item = {}) {
  return (
    canMarkConversation(item) &&
    !['unallocated', 'robot'].includes(item.conversationStatus) &&
    digitalSatisfactionMode(item) === 'manual'
  );
}

function canAutoSurvey(item = {}) {
  return (
    canMarkConversation(item) &&
    !['unallocated', 'robot'].includes(item.conversationStatus) &&
    digitalSatisfactionMode(item) === 'auto'
  );
}

/** Filter only the active snapshot; history filters are sent to its API. */
function selectActiveConversations(items, condition = {}, sort = '') {
  const includes = (value, query) =>
    String(value || '')
      .toLowerCase()
      .includes(
        String(query || '')
          .trim()
          .toLowerCase()
      );
  const filtered = (Array.isArray(items) ? items : []).filter((item) => {
    if (
      condition.customer_name &&
      !includes(
        item.customer_name || item.full_name || item.customer_info?.name,
        condition.customer_name
      )
    )
      return false;
    if (
      condition.whats_app_phone &&
      !includes(
        item.whats_app_phone || item.customer_info?.phone || item.primary_contact,
        condition.whats_app_phone
      )
    )
      return false;
    const primary = getPrimaryChannel(item.channel);
    const subChannel = resolveConversationSubChannel(item);
    const channel =
      primary === 'voice' && (!subChannel || subChannel === 'telephony')
        ? 'voice'
        : subChannel || primary;
    if (condition.channel && channel !== condition.channel) return false;
    const marked = isConversationMarked(item);
    if (String(condition.marked) === '1' && !marked) return false;
    if (String(condition.marked) === '2' && marked) return false;
    const time = conversationTime(item);
    if (time && condition.start_time && time < dayjs(condition.start_time).valueOf()) return false;
    if (time && condition.end_time && time > dayjs(condition.end_time).valueOf()) return false;
    return true;
  });
  return filtered
    .slice()
    .sort((a, b) => (sort === 'asc' ? 1 : -1) * (conversationTime(a) - conversationTime(b)));
}
function isValidDateRange(range) {
  return (
    Array.isArray(range) &&
    range.length === 2 &&
    range.every(
      (date) =>
        typeof date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        dayjs(date).isValid() &&
        dayjs(date).format('YYYY-MM-DD') === date
    ) &&
    range[0] <= range[1]
  );
}
function buildFilterCondition(input = {}, includeChannel = false, now = Date.now()) {
  const condition = {};
  const name = String(input.customer_name || '').trim();
  const phone = String(input.whats_app_phone || '').trim();
  if (name) condition.customer_name = name;
  if (phone) condition.whats_app_phone = phone;
  if (['1', '2'].includes(String(input.marked))) condition.marked = Number(input.marked);
  if (includeChannel && ['voice', 'webchat', 'whatsapp'].includes(input.channel))
    condition.channel = input.channel;
  if (isValidDateRange(input.dateRange)) {
    condition.start_time = `${input.dateRange[0]} 00:00:00`;
    condition.end_time = `${input.dateRange[1]} 23:59:59`;
  } else if (input.time === 'today' || input.time === 'yesterday') {
    const day = dayjs(now).subtract(input.time === 'yesterday' ? 1 : 0, 'day');
    condition.start_time = day.startOf('day').format('YYYY-MM-DD HH:mm:ss');
    condition.end_time = day.endOf('day').format('YYYY-MM-DD HH:mm:ss');
  }
  return condition;
}
module.exports = {
  parseActiveSnapshot,
  applyTaskOffered,
  applyRealtimeMessage,
  isConversationMarked,
  canMarkConversation,
  canSendManualSurvey,
  canAutoSurvey,
  selectActiveConversations,
  buildFilterCondition,
  isValidDateRange,
};
