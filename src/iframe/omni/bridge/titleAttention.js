/** 模块：按 PC 消息提示条件通知父页面开始／停止标签页闪烁并处理退出清理。 */
const { isVoiceConversationEntity } = require('../voice/utils/omniChannelUtils.js');

/** PC message-tip rules on the iframe's raw Socket events; the host owns its title. */
function createTitleAttention(
  post,
  { getContext, getView, getSettings, enabled = true, now = Date.now }
) {
  let scope,
    active = false,
    suspended = false,
    disposed = false;
  function change(next, force = false) {
    if (disposed || !enabled || (!force && next === active)) return false;
    try {
      post({ event: 'titleAttention', occurredAt: now(), data: { active: next } });
      active = next;
      return true;
    } catch (_) {
      return false;
    }
  }
  function stop(force = false) {
    return change(false, force);
  }
  function sync() {
    if (disposed) return false;
    const context = getContext();
    if (context.scope !== scope) {
      if (scope !== undefined) stop(true);
      scope = context.scope;
    }
    const settings = getSettings();
    const value = settings?.value || {};
    // Match the PC header's nullish fallback: explicit false/0 wins over the alias.
    const flashing =
      value.message_flashing ??
      (value.new_message_header_notification != null
        ? Number(value.new_message_header_notification)
        : 0);
    const allowed =
      enabled &&
      !suspended &&
      context.enabled &&
      settings?.loaded === true &&
      [true, 1, '1'].includes(flashing);
    if (!allowed) stop();
    return !!allowed;
  }
  function receive(event) {
    if (!sync()) return false;
    const context = getContext();
    // PC's messageObj path has already filtered out events without a conversation ID.
    if (
      !event?.conversation_id ||
      event.message_type === 'notification' ||
      (event.tenant_id != null && String(event.tenant_id) !== String(context.tenantId)) ||
      !(
        (event.method === 'send' && event.role === 'visitor') ||
        ['member-join', 'member-exit'].includes(event.method)
      )
    )
      return false;
    const view = getView();
    if (view.navigation === 'workbench') {
      // This early return exists only in the PC active-list branch, not the global header.
      if (
        view.tab === 'active' &&
        isVoiceConversationEntity(event) &&
        event.method === 'member-exit' &&
        event.message?.role === 'agent' &&
        String(event.message?.id || '') === String(context.agentId || '')
      )
        return false;
      if (
        view.current?.conversation_id &&
        String(view.current.conversation_id) === String(event.conversation_id)
      )
        return stop();
    }
    return change(true);
  }
  function suspend() {
    suspended = true;
    stop(true);
  }
  function resume() {
    suspended = false;
    sync();
  }
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', resume);
  return {
    receive,
    sync,
    stop,
    dispose() {
      if (disposed) return;
      stop(true);
      disposed = true;
      window.removeEventListener('pagehide', suspend);
      window.removeEventListener('pageshow', resume);
    },
  };
}
module.exports = { createTitleAttention };
