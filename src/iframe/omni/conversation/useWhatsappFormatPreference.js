import { computed, onBeforeUnmount, ref, watch } from 'vue';

const storagePrefix = 'omni-whatsapp-format-toolbar:';

export function useWhatsappFormatPreference(getScope) {
  const visible = ref(true);
  const storageKey = computed(() => {
    const { origin, tenantId, agentId } = getScope();
    if (!origin || tenantId == null || tenantId === '' || agentId == null || agentId === '') return '';
    return storagePrefix + JSON.stringify([origin, String(tenantId), String(agentId)]);
  });

  function load() {
    const key = storageKey.value;
    try { visible.value = !key || localStorage.getItem(key) !== 'false'; }
    catch (_) { visible.value = true; }
  }

  function toggle() {
    const key = storageKey.value;
    if (!key) return;
    visible.value = !visible.value;
    try { localStorage.setItem(key, String(visible.value)); }
    catch (_) { /* The preference still applies in the current popup. */ }
  }

  function onStorage(event) {
    if (event.key === storageKey.value || event.key === null) load();
  }

  watch(storageKey, load, { immediate: true, flush: 'sync' });
  window.addEventListener('storage', onStorage);
  onBeforeUnmount(() => window.removeEventListener('storage', onStorage));
  return { visible, toggle };
}
