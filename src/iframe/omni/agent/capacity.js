/** 模块：按租户和坐席缓存、更新当前会话数与最大并发容量。 */
// PC persists capacity in localStorage. Scope the iframe copy to its tenant and agent.
const keyFor = (user) =>
  user?.id && user?.defaultTenantId
    ? `iframe_omni_agent_capacity_v1:${encodeURIComponent(
        user.defaultTenantId
      )}:${encodeURIComponent(user.id)}`
    : '';

const initial = () => ({ current: 0, max: '--' });
function readCapacity(storage, user) {
  try {
    const key = keyFor(user);
    if (!key) return initial();
    const data = JSON.parse(storage.getItem(key) || 'null');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return initial();
    const max = data.max == null || data.max === '' || data.max === '--' ? '--' : Number(data.max);
    return { current: Number(data.current) || 0, max: Number.isNaN(max) ? '--' : max };
  } catch (_) {
    return initial();
  }
}
function applyCapacity(storage, user, previous, event) {
  const has = (name) => Object.prototype.hasOwnProperty.call(event, name);
  const current = has('current_conversation')
    ? Number(event.current_conversation) || 0
    : event.status === 'IDLE'
    ? 0
    : previous.current;
  let max = previous.max;
  if (has('max_conversation')) {
    const value = event.max_conversation;
    max = value == null || value === '' ? '--' : Number(value);
    if (Number.isNaN(max)) max = '--';
  }
  const result = { current, max };
  try {
    const key = keyFor(user);
    if (key) storage.setItem(key, JSON.stringify(result));
  } catch (_) {
    /* Storage can be unavailable in embedded contexts. */
  }
  return result;
}
module.exports = { readCapacity, applyCapacity };
