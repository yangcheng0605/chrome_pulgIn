/** 模块：管理 WhatsApp 邀请／授权呼叫能力、有效期、确认及异步请求隔离。 */
import whatsappSession from '../../shared/views/omni/chat/components/whatsappSession.js';
import channels from '../../voice/utils/omniChannelUtils.js';

export function supportsWhatsappCalling(conversation) {
  const sub = channels.getDigitalSubChannels(conversation.sub_channel);
  return sub.length === 1 && sub[0] === 'whatsapp' && !conversation.isHistoryConversation &&
    !['unallocated', 'robot'].includes(conversation.conversationStatus) && !channels.isVoiceConversationEntity(conversation);
}

export function whatsappCallingScope(conversation, tenantId, agentId) {
  return JSON.stringify([tenantId, agentId, conversation.conversation_id, conversation.customer_id || conversation.id,
    conversation.service_account, conversation.sub_channel, conversation.skillset_id, !!conversation.isHistoryConversation,
    conversation.whats_app_phone, conversation.customer_info?.phone, conversation.cdpProfile?.whats_app_phone,
    conversation.isEncrypt, conversation.hasEncrypt, conversation.desensitize]);
}

/** PC uses the WhatsApp number, never the ordinary phone or a BSUID as a call target. */
export function whatsappCallNumber(value) {
  return typeof value === 'string' && /^\+?\d{6,32}$/.test(value.trim())
    ? value.trim().replace(/^\+/, '') : '';
}

export function whatsappCallCapabilities(raw, loadedAt, now = Date.now()) {
  const session = whatsappSession.normalizeWhatsappSession(raw);
  return {
    enabled: session.callingEnabled === 1,
    granted: session.callingEnabled === 1 && session.callingReply === 1 &&
      (session.expirationTimestamp === null || Math.floor(now / 1000) <= session.expirationTimestamp),
    messageOpen: session.reply && now < loadedAt + session.remainingTime * 1000,
    authorizationDeadline: session.expirationTimestamp === null ? Infinity : (session.expirationTimestamp + 1) * 1000,
    messageDeadline: session.reply ? loadedAt + session.remainingTime * 1000 : Infinity,
  };
}

/** One conversation's permission lifecycle; Socket acceptance and SDK start are not delivery/connection. */
export function createWhatsappCalling({ getContext, request, sendInvitation, resolveNumber, resolveSessionPhone, placeCall,
  onChange, onNotice = () => {}, now = Date.now, schedule = setTimeout, cancel = clearTimeout }) {
  let disposed = false, generation = 0, operation = 0, requestId = 0, timer = null;
  let session = null, loadedAt = 0;
  let state = { status: 'idle', enabled: false, granted: false, messageOpen: false,
    action: '', confirmation: null };
  const key = () => getContext().scope;
  const eligible = context => context.eligible && context.connected && context.conversationId &&
    context.customerId && ['string', 'number'].includes(typeof context.serviceAccount) &&
    String(context.serviceAccount).trim();
  function publish(patch) { state = { ...state, ...patch }; onChange({ ...state }); }
  function stopTimer() { if (timer !== null) cancel(timer); timer = null; }
  function updateCapabilities() {
    const caps = whatsappCallCapabilities(session, loadedAt, now());
    publish({ enabled: caps.enabled, granted: caps.granted, messageOpen: caps.messageOpen,
      ...(!caps.granted ? { confirmation: null } : {}) });
    stopTimer();
    const deadlines = [caps.messageDeadline, caps.authorizationDeadline].filter(value => Number.isFinite(value) && value > now());
    if (deadlines.length) {
      const version = generation, scope = key();
      timer = schedule(() => {
        if (!disposed && version === generation && scope === key()) updateCapabilities();
      }, Math.min(2147483647, Math.max(1, Math.min(...deadlines) - now())));
    }
    return caps;
  }
  function reset() {
    generation++; operation++; requestId++; stopTimer(); session = null;
    publish({ status: 'idle', enabled: false, granted: false, messageOpen: false, action: '', confirmation: null });
  }
  async function refresh({ customerPhone = '' } = {}) {
    const context = getContext();
    if (disposed || !eligible(context)) return null;
    const version = generation, id = ++requestId, scope = key();
    const valid = () => !disposed && version === generation && id === requestId && scope === key() && eligible(getContext());
    publish({ status: 'loading' });
    try {
      const params = { customer_id: context.customerId };
      if (customerPhone) params.customer_phone = customerPhone;
      else {
        // The current sessions API returns calling_reply=0 without a phone.
        // Contact lookup failure still permits querying the digital invitation window.
        let phone;
        try { phone = await resolveSessionPhone?.(context, valid); } catch (_) { /* no readable WhatsApp contact */ }
        if (!valid()) return null;
        if (phone) params.customer_phone = phone;
      }
      const response = await request(context.serviceAccount, params);
      if (!valid()) return null;
      const raw = response?.data?.data;
      if (response?.data?.code !== 0 || !raw || Array.isArray(raw) || typeof raw !== 'object') throw Error('Invalid WhatsApp capabilities');
      session = raw; loadedAt = now();
      publish({ status: 'ready' });
      return updateCapabilities();
    } catch (_) {
      if (valid()) {
        stopTimer(); session = null;
        publish({ status: 'failed', enabled: false, granted: false, messageOpen: false, confirmation: null });
      }
      return null;
    }
  }
  function begin(action, capability) {
    const context = getContext();
    if (disposed || state.action || !eligible(context) || !context[capability]) return null;
    const attempt = ++operation, version = generation, scope = key();
    publish({ action });
    const current = () => !disposed && attempt === operation && version === generation && scope === key();
    const valid = () => current() && eligible(getContext()) && getContext()[capability];
    valid.current = current;
    return valid;
  }
  async function invite() {
    const valid = begin('invite', 'canInvite');
    if (!valid) return false;
    try {
      const caps = await refresh();
      if (!valid()) return false;
      if (!caps) { onNotice('loadFailed'); return false; }
      if (!caps.enabled || caps.granted) return false;
      if (!caps.messageOpen) { onNotice('windowClosed'); return false; }
      const echo = sendInvitation(key());
      if (!echo) { onNotice('inviteFailed'); return false; }
      onNotice('inviteSubmitted');
      return true;
    } catch (_) { if (valid()) onNotice('inviteFailed'); return false; }
    finally { if (valid.current()) publish({ action: '' }); }
  }
  async function prepareCall() {
    const valid = begin('prepare', 'canCall');
    if (!valid) return false;
    try {
      const target = await resolveNumber(getContext(), valid);
      if (!valid()) return false;
      const number = whatsappCallNumber(target?.number);
      if (!number) { onNotice('numberMissing'); return false; }
      const caps = await refresh({ customerPhone: number });
      if (!valid()) return false;
      if (!caps) { onNotice('loadFailed'); return false; }
      if (!caps.granted) { onNotice('permissionChanged'); return false; }
      if (typeof target.displayNumber !== 'string' || !target.displayNumber) throw Error('Missing call display');
      publish({ confirmation: { number, displayNumber: target.displayNumber,
        desensitization: target.desensitization === 1 ? 1 : 0 } });
      return true;
    } catch (_) { if (valid()) onNotice('numberFailed'); return false; }
    finally { if (valid.current()) publish({ action: '' }); }
  }
  async function confirmCall() {
    const confirmation = state.confirmation;
    if (!confirmation) return false;
    const valid = begin('call', 'canCall');
    if (!valid) return false;
    try {
      const target = await resolveNumber(getContext(), valid);
      if (!valid()) return false;
      if (whatsappCallNumber(target?.number) !== confirmation.number) {
        publish({ confirmation: null }); onNotice('numberChanged'); return false;
      }
      const caps = await refresh({ customerPhone: confirmation.number });
      if (!valid()) return false;
      if (!caps) { onNotice('loadFailed'); return false; }
      if (!caps.granted) { onNotice('permissionChanged'); return false; }
      if (typeof target.displayNumber !== 'string' || !target.displayNumber) throw Error('Missing call display');
      const prepared = { number: confirmation.number, displayNumber: target.displayNumber,
        desensitization: target.desensitization === 1 ? 1 : 0 };
      if (!placeCall(prepared, key())) { onNotice('callFailed'); return false; }
      publish({ confirmation: null });
      return true;
    } catch (_) { if (valid()) onNotice('callFailed'); return false; }
    finally { if (valid.current()) publish({ action: '' }); }
  }
  return { refresh, invite, prepareCall, confirmCall, reset,
    cancel() {
      operation++; requestId++;
      publish({ action: '', confirmation: null, status: session ? 'ready' : 'idle' });
    },
    getState: () => ({ ...state }),
    dispose() { reset(); disposed = true; },
  };
}
