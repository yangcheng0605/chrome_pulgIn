/** 公共模块：读取并校验通用设置、自动接听延时及租户强制项。 */
export const enabledSetting = (value) => [true, 1, '1', 'true'].includes(value);
export function normalizeAnswerDelay(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(10, Math.round(number))) : 0;
}
const volume = (value) => {
  if (value == null || value === '') return 100;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 100;
};

/** PC registration policy takes precedence; tenant settings provide the missing delay. */
export function getGeneralSettings(storage, tenant, registration = {}) {
  if (!tenant) return null;
  const locked = enabledSetting(registration.auto_answer_enable ?? tenant.auto_answer);
  const zone = storage.getItem('timeZoneId');
  return {
    globalLocked: locked,
    enabled: locked || enabledSetting(storage.getItem('autoAnswer')),
    delay: normalizeAnswerDelay(
      locked
        ? registration.auto_answer_delay ?? tenant.auto_answer_delay
        : storage.getItem('autoAnswerDelay')
    ),
    timeZoneId: zone == null || zone === '' ? 105 : /^\d+$/.test(zone) ? Number(zone) : zone,
    playVolume: volume(storage.getItem('playVolume')),
    callVolume: volume(storage.getItem('callVolume')),
  };
}

/** Check the current forced policy again when Save is pressed. */
export function validateGeneralSettings(input, current) {
  if (
    !current ||
    !input ||
    typeof input.enabled !== 'boolean' ||
    !Number.isInteger(input.delay) ||
    input.delay < 0 ||
    input.delay > 10 ||
    ![input.playVolume, input.callVolume].every(
      (value) => Number.isFinite(value) && value >= 0 && value <= 100
    )
  )
    throw new Error('Invalid general settings');
  if (current.globalLocked && (!input.enabled || input.delay !== current.delay))
    throw new Error('Auto-answer is controlled by the tenant');
  const changedZone = String(input.timeZoneId) !== String(current.timeZoneId);
  if (
    changedZone &&
    (input.timeZoneId == null || !/^UTC[+-]\d{2}:\d{2}$/.test(input.timeZone || ''))
  )
    throw new Error('Invalid time zone');
  return { ...input, globalLocked: current.globalLocked, changedZone };
}

/** Omni preferences are scoped independently of the legacy CC settings. */
export function createOmniGeneralStorage(storage, { origin, tenantId, userId }) {
  if (!origin || tenantId == null || userId == null) throw new Error('Missing Omni settings scope');
  const key = name => `nxlink-omni-general:${JSON.stringify([origin, String(tenantId), String(userId), name])}`;
  return {
    getItem: name => storage.getItem(key(name)),
    setItem: (name, value) => storage.setItem(key(name), value),
    removeItem: name => storage.removeItem(key(name)),
  };
}

/** Persist a validated draft. The caller owns voice-state updates and session reload. */
export function writeGeneralSettings(storage, next) {
  const updated = {
    playVolume: String(next.playVolume),
    callVolume: String(next.callVolume),
  };
  if (!next.globalLocked) {
    updated.autoAnswer = String(next.enabled);
    updated.autoAnswerDelay = String(next.delay);
  }
  if (next.changedZone) {
    updated.timeZoneId = String(next.timeZoneId);
    updated['nx-utc'] = next.timeZone;
  }
  const previous = Object.keys(updated).map(key => [key, storage.getItem(key)]);
  try {
    for (const [key, value] of Object.entries(updated)) storage.setItem(key, value);
  } catch (error) {
    for (const [key, value] of previous) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch (_) {
        // Report the original persistence failure below.
      }
    }
    throw error;
  }
}
