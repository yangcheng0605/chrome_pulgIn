/** 模块：解析坐席通讯录并检查内部分机呼叫目标。 */
import hostDialModule from '../voice/utils/hostDial.js';

export function isAgentDirectoryEnabled(user) {
  return [true, 1, '1'].includes(user?.enableAgentInternalCall);
}

export function parseAgentDirectory(response) {
  const body = response?.data;
  const records = body?.data?.records ?? body?.data?.list;
  if (![0, '0'].includes(body?.code) || !Array.isArray(records)) {
    throw new Error('Invalid agent directory');
  }
  return records
    .filter(agent => agent?.id != null && String(agent.id).trim())
    .map(agent => ({
      id: String(agent.id),
      name: String(agent.nick_name || agent.user_name || agent.id),
      account: String(agent.user_name || ''),
      skillsets: Array.isArray(agent.skillsets)
        ? agent.skillsets.map(skillset => skillset?.name).filter(Boolean).join(', ')
        : '',
      extension: String(agent.extension_number ?? '').trim(),
      sip: String(agent.sip_number ?? '').trim(),
      online: [true, 1, '1'].includes(agent.online),
    }))
    .sort((left, right) => Number(right.online) - Number(left.online));
}

export function canCallDirectoryAgent(agent) {
  return Boolean(agent?.online && agent.extension && agent.extension !== '—' &&
    hostDialModule.isHostDialToken(agent.sip));
}
