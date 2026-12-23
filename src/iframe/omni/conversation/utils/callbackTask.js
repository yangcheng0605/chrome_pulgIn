export const callbackTaskId = task => String(task?.task_id || task?._id || '');

const terminalStatuses = new Set(['completed', 'cancelled', 'expired', 'failed']);
export const isTerminalCallbackTask = task => terminalStatuses.has(String(task?.status || '').toLowerCase());

export function belongsToCallbackOwner(task, user) {
  const tenant = task?.tenant_id;
  const assignee = task?.assignment?.assigned_agent_id || task?.assigned_agent_id || task?.agent_id;
  return (tenant == null || String(tenant) === String(user.defaultTenantId)) &&
    (!assignee || String(assignee) === String(user.id));
}

export function readCallbackTask(response, id, user) {
  if (response?.data?.code !== 0) throw new Error('Callback task request failed');
  const body = response.data.data;
  const data = body?.data && typeof body.data === 'object' ? body.data : body;
  const records = Array.isArray(data) ? data : data?.items ?? data?.records ?? data?.list;
  const task = Array.isArray(records) ? records.find(item => callbackTaskId(item) === id) ??
    (records.length === 1 && !callbackTaskId(records[0]) ? records[0] : null) : data;
  if (!task || typeof task !== 'object' || Array.isArray(task) || !Object.keys(task).length ||
      (callbackTaskId(task) && callbackTaskId(task) !== id) || (user && !belongsToCallbackOwner(task, user))) {
    throw new Error('Callback task not found');
  }
  return task;
}

function timezoneMinutes(value) {
  const offset = /^UTC([+-])(\d{2}):(\d{2})$/.exec(value);
  if (!offset || Number(offset[2]) > 14 || Number(offset[3]) > 59 || (offset[2] === '14' && offset[3] !== '00')) return NaN;
  return (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === '-' ? -1 : 1);
}

export function formatScheduledCallbackTime(task) {
  const schedule = task.schedule?.schedule_time || task.schedule_time;
  const offset = timezoneMinutes(task.schedule?.timezone || task.timezone || task.time_zone);
  if (!schedule || !Number.isFinite(offset)) return '';
  // List records can already carry a wall time. Task detail returns an absolute instant.
  if (typeof schedule === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/.test(schedule)) {
    return schedule.replace('T', ' ') + (schedule.length === 16 ? ':00' : '');
  }
  const numeric = Number(schedule);
  const timestamp = Number.isNaN(numeric) ? Date.parse(schedule) : (String(Math.trunc(numeric)).length === 10 ? numeric * 1000 : numeric);
  const adjusted = new Date(timestamp + offset * 60000);
  return Number.isFinite(adjusted.valueOf()) ? adjusted.toISOString().slice(0, 19).replace('T', ' ') : '';
}

export function buildCallbackPayload({ conversation, schedule, phone, comment, sticky, prefer, zone, skillset }, now = Date.now()) {
  const group = sticky ? { id: conversation?.skillset_id, name: conversation?.skillset_name } : skillset;
  if (!conversation?.conversation_id || !group?.id || !zone || !phone?.trim() || !schedule) {
    return { error: 'callbackRequired' };
  }
  const time = schedule.length === 16 ? schedule + ':00' : schedule;
  const wall = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(time) ? Date.parse(time + 'Z') : NaN;
  const minutes = timezoneMinutes(zone.time_zone);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 19) !== time ||
      !Number.isFinite(minutes) || wall - minutes * 60000 <= now) return { error: 'callbackFutureTime' };
  return { payload: {
    schedule_time: time.replace('T', ' '), timezone: zone.time_zone,
    phone_number: phone.trim(), comment, sticky_agent: sticky, perfer_agent: sticky ? false : prefer,
    skillset_id: group.id, skillset_name: group.name || '',
    original_callid: conversation.original_callid || conversation.call_id || null,
    conversation_id: conversation.conversation_id,
  } };
}
