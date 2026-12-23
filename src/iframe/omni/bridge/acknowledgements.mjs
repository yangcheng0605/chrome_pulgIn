export function isSerializedAcknowledgement(value) {
  return typeof value === 'string' && value.length <= 16384 && value.startsWith('{');
}

export function serializeAcknowledgement(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return '';
  try {
    const value = JSON.stringify(content);
    return isSerializedAcknowledgement(value) ? value : '';
  } catch (_) {
    return '';
  }
}

export function createHostAcknowledgements({ getContext, report, now = () => new Date() }) {
  let disposed = false;

  async function receive(receipt) {
    if (disposed || !isSerializedAcknowledgement(receipt)) return false;
    try {
      const { enabled, scope, user, sipNum, url, userAgent } = getContext();
      if (!enabled) return false;
      const page = new URL(url);
      page.username = '';
      page.password = '';
      page.search = '';
      page.hash = page.hash.split('?')[0];
      const message = {
        url: page.href,
        local_time: now().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
        message: receipt,
      };
      if (user?.tenantNickName) message.tenant_nick_name = user.tenantNickName;
      if (user?.defaultTenantId != null) message.tenant_id = String(user.defaultTenantId);
      if (user?.id != null) message.user_id = String(user.id);
      if (sipNum) message.sip_num = sipNum;

      const current = () => {
        if (disposed) return false;
        const live = getContext();
        return live.enabled && live.scope === scope;
      };
      await Promise.resolve();
      if (!current()) return false;
      const response = await report([{
        from: 'saas-frontend-iframe', user_agent: userAgent, type: 'ackMessage', message,
      }]);
      return current() && [0, '0'].includes(response?.data?.code);
    } catch (_) {
      return false;
    }
  }
  return { receive, dispose: () => { disposed = true; } };
}
