/** 模块：维护 iframe 独立 Omni Socket 的认证、心跳、消息分发和重连生命周期。 */
const {
  buildCurrentConversationsRequest,
  shouldReconnectOmni,
  getOmniReconnectDelay,
} = require('./protocol');
const { isVoiceEventChannel } = require('../voice/utils/omniChannelUtils');
const { createOmniDialer } = require('./omniDialer');

/** Independent iframe connection; context, credentials and timers are injected. */
function createIframeOmniSocket(options) {
  const {
    WebSocket,
    getToken,
    prepareHandshake,
    getUser,
    checkSkills,
    getVoiceRegistration,
    acceptAgentStatus = () => true,
    onEvent = () => {},
    onStatus = () => {},
    now = Date.now,
  } = options;
  if (typeof getVoiceRegistration !== 'function')
    throw new TypeError('Voice registration context is required');
  const schedule = options.setTimeout || setTimeout;
  const cancel = options.clearTimeout || clearTimeout;
  const repeat = options.setInterval || setInterval;
  const stopRepeat = options.clearInterval || clearInterval;
  let ws = null;
  let timer = null;
  let heartbeat = null;
  let attempts = 0;
  let disposed = false;
  let heartbeatInfo = null;
  let statusVersion = null;
  let connectionUser = null;
  let loginSent = false;
  let closing;
  function clearHeartbeat() {
    if (heartbeat !== null) stopRepeat(heartbeat);
    heartbeat = null;
    heartbeatInfo = null;
    statusVersion = null;
  }
  function send(message) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(message));
    return true;
  }
  const dialer = createOmniDialer({ getToken, prepareHandshake, WebSocket });
  function disconnected(event) {
    onStatus(event.code === 4001 ? 'token-expired' : 'disconnected', event);
    if (!disposed && shouldReconnectOmni({ code: event.code, hasToken: getToken() })) {
      attempts++;
      timer = schedule(() => {
        timer = null;
        connect();
      }, getOmniReconnectDelay(attempts));
    }
  }
  function connect() {
    if (disposed || ws || timer !== null) return;
    if (!getToken()) {
      dialer.cancel();
      onStatus('missing-token');
      return;
    }
    return dialer.open(attachSocket, disconnected);
  }
  function attachSocket(connection) {
    const user = { ...getUser() };
    connectionUser = user;
    ws = connection;
    connection.onopen = async () => {
      let allowed = false;
      try {
        allowed = await checkSkills();
      } catch (_) {
        allowed = false;
      }
      if (disposed || ws !== connection || connection.readyState !== WebSocket.OPEN) return;
      if (!allowed) {
        onStatus('skillset-unavailable');
        return;
      }
      let registration;
      try {
        registration = await getVoiceRegistration();
      } catch (_) {
        registration = null;
      }
      if (disposed || ws !== connection || connection.readyState !== WebSocket.OPEN) return;
      if (
        !registration ||
        typeof registration.required !== 'boolean' ||
        (registration.required && !registration.sipInfo?.sipNum)
      ) {
        onStatus('voice-unavailable');
        return;
      }
      const sipInfo = registration.sipInfo || {};
      attempts = 0;
      send({
        message_type: 'event',
        method: 'agent-status',
        visibility: 'public',
        tenant_id: user.defaultTenantId,
        role: 'agent',
        message: {
          agent_id: user.id,
          agent_name: user.tenantNickName,
          status_version: null,
          status: 'LOGGED_IN',
          status_reason_code: 0,
          kamailio_server: sipInfo.nodeIp || '',
          sip_number: sipInfo.sipNum || '',
        },
      });
      loginSent = true;
      send(buildCurrentConversationsRequest(user, {}, now));
      onStatus('connected');
      if (disposed || ws !== connection) return;
      heartbeat = repeat(
        () =>
          send({
            message_type: 'HEARTBEAT',
            method: 'agent-status',
            visibility: 'public',
            tenant_id: user.defaultTenantId,
            role: 'agent',
            channel: null,
            message: { agent_id: user.id, agent_name: user.tenantNickName, ...heartbeatInfo },
          }),
        30000
      );
    };
    connection.onmessage = (event) => {
      if (disposed || ws !== connection) return;
      if (event.data === 'ping') {
        if (connection.readyState === WebSocket.OPEN) connection.send('pong');
        return;
      }
      let message;
      try {
        message = JSON.parse(event.data);
      } catch (_) {
        onStatus('invalid-message');
        return;
      }
      if (
        message.status !== 'error' &&
        message.message_type === 'event' &&
        message.method === 'agent-status' &&
        (message.tenant_id == null || String(message.tenant_id) === String(user.defaultTenantId)) &&
        (message.to == null || message.to === '' || String(message.to) === String(user.id)) &&
        (!message.message?.agent_id || String(message.message.agent_id) === String(user.id))
      ) {
        const status = message.message || {};
        if (!acceptAgentStatus(message)) return;
        if (status.status_version != null) statusVersion = status.status_version;
        if (isVoiceEventChannel(message.channel || status.channel)) {
          heartbeatInfo = {
            status_reason_code: status.status_reason_code,
            status: status.status,
            status_version: status.status_version,
          };
        }
      }
      onEvent(message);
    };
    connection.onerror = () => {
      if (ws === connection && !disposed) onStatus('error');
    };
    connection.onclose = (event) => {
      if (ws !== connection || disposed) return;
      ws = null;
      loginSent = false;
      clearHeartbeat();
      disconnected(event);
    };
  }
  function dispose() {
    if (disposed) return closing;
    disposed = true;
    dialer.cancel();
    if (timer !== null) cancel(timer);
    timer = null;
    clearHeartbeat();
    const connection = ws;
    ws = null;
    connectionUser = null;
    loginSent = false;
    if (connection && connection.readyState !== (WebSocket.CLOSED ?? 3)) {
      closing = new Promise((resolve, reject) => {
        const previousClose = connection.onclose;
        connection.onclose = event => {
          try { previousClose?.(event); } finally { resolve(); }
        };
        try { connection.close(); } catch (error) { reject(error); }
      });
      void closing.catch(() => {});
    }
    return closing;
  }
  function changeAgentStatus(status, reasonCode) {
    if (
      !loginSent ||
      !connectionUser ||
      !['READY', 'NOT_READY', 'LOGGED_OUT'].includes(status) ||
      reasonCode == null
    )
      return false;
    return send({
      message_type: 'event',
      method: 'agent-status',
      visibility: 'public',
      tenant_id: connectionUser.defaultTenantId,
      role: 'agent',
      message: {
        agent_id: connectionUser.id,
        agent_name: connectionUser.tenantNickName,
        status_version: statusVersion,
        status_reason_code: reasonCode,
        status,
      },
    });
  }
  return { connect, send, dispose, changeAgentStatus };
}
module.exports = { createIframeOmniSocket };
