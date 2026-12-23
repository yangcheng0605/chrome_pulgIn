/** 模块：管理外呼技能组、路由和显号选择缓存，并构造 WhatsApp 专用关联头。 */
import {
  createOutboundSelectionState,
  createOutboundSkillsetSelection,
} from './outboundSkillsetSelection.mjs';

/** One outbound configuration per workbench, shared by dial pad and callback tasks. */
export function createOutboundConfiguration({ api, getUser, storage, state, origin }) {
  Object.assign(state, createOutboundSelectionState());
  const selection = createOutboundSkillsetSelection(state, {
    getAgent: api.getCurrentAgent,
    getSkillset: api.getSkillset,
    getRoutings: api.getOutboundRoutings,
    getNumbers: api.getOutboundNumbers,
  });
  let generation = 0;
  const key = () => {
    const user = getUser();
    return `omni-outbound-selection:${origin}:${user.defaultTenantId || 'unknown'}:${user.id || 'unknown'}`;
  };
  const allowDefault = () => Number(getUser().enablePlatformDefaultLineRouting) === 1;
  function getSelection() {
    const value = selection.getSelection(true);
    return value?.routeId === '0' && !allowDefault() ? null : value;
  }
  async function refresh() {
    const attempt = ++generation;
    const storageKey = key();
    await selection.refresh(!!getUser().id);
    if (attempt !== generation || storageKey !== key() || state.error) return;
    try {
      const saved = JSON.parse(storage.getItem(storageKey) || 'null');
      if (!saved) return;
      if (!selection.restoreSelection(saved) || !getSelection()) {
        selection.restoreDraft(null);
        storage.removeItem(storageKey);
      }
    } catch (_) {
      // Invalid or restricted storage leaves the current catalog available for configuration.
    }
  }
  function save() {
    const current = getSelection();
    if (!current) return false;
    try {
      storage.setItem(
        key(),
        JSON.stringify({
          skillsetId: current.skillsetId,
          routeId: current.routeId,
          numberId: current.number?.id || '',
        })
      );
    } catch (_) {
      // The in-memory selection remains usable when iframe storage is unavailable.
    }
    return true;
  }
  function selectRoute(value) {
    if (String(value) === '0' && !allowDefault()) return;
    selection.selectRoute(value);
  }
  function reset() {
    generation++;
    selection.reset();
  }
  return {
    state,
    refresh,
    reset,
    save,
    getSelection,
    selectRoute,
    selectSkillset: selection.selectSkillset,
    selectNumber: selection.selectNumber,
    restoreDraft: selection.restoreDraft,
  };
}

/** WhatsApp uses the business account and links the call to its existing conversation. */
export function buildWhatsappDialHeaders(serviceAccount, conversationId) {
  const headerValue = value => ['string', 'number'].includes(typeof value) ? String(value).trim() : '';
  const account = headerValue(serviceAccount);
  const id = headerValue(conversationId);
  if (!/^\+?\d+$/.test(account) || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  return [`X-NXCC-Out-Caller-Number: ${account}`, "X-Callee-Country-Code: ''", `X-Omni-Call-Conversation-ID: ${id}`];
}
