/** 模块：查询并计时 WhatsApp 会话有效期，管理刷新、失败与旧请求失效。 */
import whatsappSession from '../../shared/views/omni/chat/components/whatsappSession.js';
import channelUtils from '../../voice/utils/omniChannelUtils.js';

const isWhatsapp = value => ['whatsapp', '2'].includes(value);

export function whatsappSessionParams(conversation) {
  const customerId = conversation.customer_id || conversation.cdpProfile?.customer_id || conversation.cdpProfile?.id || conversation.id || '';
  const phone = conversation.customer_info?.phone || conversation.cdpProfile?.whats_app_phone;
  return { customer_id: customerId, ...(phone ? { customer_phone: phone } : {}) };
}

export function isWhatsappWindowInbound(event, conversation) {
  if (event?.method !== 'send' || ['event', 'call-summary'].includes(event.message_type)) return false;
  const incoming = event.chat_type == null
    ? ['visitor', 'customer', 'contact', 'user'].includes(String(event.role || '').toLowerCase())
    : Number(event.chat_type) === 1;
  if (!incoming) return false;
  const explicit = channelUtils.normalizeChannelList(event.channel).filter(value => value !== 'digital');
  if (explicit.length === 1) return isWhatsapp(explicit[0]);
  const subchannels = channelUtils.normalizeChannelList(event.sub_channel);
  const source = subchannels.length ? subchannels : explicit;
  if (source.length) return source.every(isWhatsapp);
  const selectedChannels = channelUtils.getDigitalSubChannels(conversation?.sub_channel);
  return selectedChannels.length > 0 && selectedChannels.every(isWhatsapp);
}

/** WA window clock for display and recording entry; each send still checks the server. */
export function createWhatsappWindow({
  getContext,
  request,
  onChange,
  now = Date.now,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  let version = 0,
    disposed = false,
    timer = null,
    deadline = 0;
  let state = { status: 'idle', remaining: 0 };
  const key = () => JSON.stringify(getContext());
  function publish(next) {
    state = next;
    onChange({ ...state });
  }
  function stop() {
    if (timer !== null) cancel(timer);
    timer = null;
  }
  function tick() {
    if (disposed) return;
    const remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
    publish({ status: remaining > 0 ? 'open' : 'closed', remaining });
    if (remaining > 0) timer = schedule(tick, 1000);
  }
  function reset() {
    version++;
    stop();
    publish({ status: 'idle', remaining: 0 });
  }
  async function refresh({ keepOpen = false } = {}) {
    if (disposed) return;
    const current = ++version,
      context = getContext(),
      scope = key();
    if (!keepOpen || state.status !== 'open' || deadline <= now()) {
      stop();
      publish({ status: 'loading', remaining: 0 });
    }
    const valid = () => !disposed && current === version && scope === key();
    try {
      const account = context.serviceAccount;
      if (
        !context.conversationId ||
        !context.customerId ||
        !['string', 'number'].includes(typeof account) ||
        !String(account).trim()
      )
        throw Error('Missing WhatsApp context');
      const params = { customer_id: context.customerId };
      if (context.phone) params.customer_phone = context.phone;
      const response = await request(account, params);
      if (!valid()) return;
      const raw = response?.data?.data;
      if (
        response?.data?.code !== 0 ||
        !raw ||
        typeof raw.reply !== 'boolean' ||
        !Number.isFinite(Number(raw.remaining_time))
      )
        throw Error('Invalid WhatsApp window');
      const normalized = whatsappSession.normalizeWhatsappSession(raw);
      stop();
      if (normalized.noSession) {
        publish({ status: 'closed', remaining: 0 });
        return;
      }
      deadline = now() + normalized.remainingTime * 1000;
      tick();
    } catch (_) {
      if (valid()) {
        stop();
        publish({ status: 'failed', remaining: 0 });
      }
    }
  }
  return {
    refresh,
    reset,
    getState: () => ({ ...state }),
    dispose: () => {
      disposed = true;
      version++;
      stop();
    },
  };
}
