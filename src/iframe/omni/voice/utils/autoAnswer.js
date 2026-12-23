/** 模块：按通用／租户配置管理当前呼入的自动接听延时，避免与 SDK 计时竞争。 */
/** Match the PC's page-owned delayed answer; never race the SDK's built-in timer. */
function createAutoAnswer({
  getCall,
  getSettings,
  answer,
  setTimeout: schedule = setTimeout,
  clearTimeout: cancel = clearTimeout,
}) {
  let timer = null;
  let generation = 0;
  let answered = false;
  function clear() {
    generation++;
    if (timer !== null) cancel(timer);
    timer = null;
  }
  function reset() {
    clear();
    answered = false;
  }
  function update() {
    clear();
    const call = getCall();
    const settings = getSettings();
    if (answered || !settings?.enabled || call?.direction !== 'inbound' || call.phase !== 'ringing')
      return;
    const current = generation;
    const delay = Math.max(0, Math.min(10, Number(settings.delay) || 0));
    timer = schedule(() => {
      timer = null;
      const latest = getCall();
      if (
        current !== generation ||
        !getSettings()?.enabled ||
        latest?.phase !== 'ringing' ||
        latest.direction !== 'inbound' ||
        latest.callId !== call.callId
      )
        return;
      answered = true;
      answer(['X-NX-AutoAnswer: 1']);
    }, delay * 1000);
  }
  return { update, reset };
}

module.exports = { createAutoAnswer };
