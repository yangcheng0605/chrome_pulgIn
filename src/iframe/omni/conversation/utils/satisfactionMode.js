/** 公共模块：归一化数字和语音满意度模式，处理会话配置与租户回退。 */
function normalizeSatisfactionMode(mode) {
  if (['manual', 'auto', 'disabled'].includes(mode)) return mode;
  if (mode === 1 || mode === '1') return 'manual';
  if (mode === 2 || mode === '2') return 'auto';
  if (mode === 0 || mode === '0') return 'disabled';
  return null;
}

function digitalSatisfactionMode(conversation = {}) {
  const mode =
    conversation.satisfaction_digital_mode ??
    conversation.satisfactionDigitalMode ??
    conversation.parameters?.satisfaction_digital_mode ??
    conversation.satisfaction?.digital_mode;
  return normalizeSatisfactionMode(mode) || 'disabled';
}

function voiceSatisfactionMode(call = {}, tenantMode = null) {
  return (
    normalizeSatisfactionMode(call?.satisfactionIvrMode) ||
    normalizeSatisfactionMode(tenantMode) ||
    'disabled'
  );
}

module.exports = { normalizeSatisfactionMode, digitalSatisfactionMode, voiceSatisfactionMode };
