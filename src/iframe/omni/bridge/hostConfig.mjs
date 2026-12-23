export const defaultHostVoiceConfig = Object.freeze({
  dialDisabled: false,
  callbackDisabled: false,
  offlineDisable: false,
});

export function updateHostVoiceConfig(current, patch) {
  let next = current;
  for (const key of Object.keys(defaultHostVoiceConfig)) {
    if (!Object.hasOwn(patch, key) || typeof patch[key] !== 'boolean' || current[key] === patch[key]) continue;
    if (next === current) next = { ...current };
    next[key] = patch[key];
  }
  return next;
}
