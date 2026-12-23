<template>
  <div v-if="!actions && result" class="translated-content">
    <span>{{ t(result.source === 'inbound' ? 'workbench.translation.automaticResult' : 'workbench.translation.result',
      { language: state.languageLabel(result.targetLanguage) }) }}</span>
    <div>{{ result.content }}</div>
  </div>
  <div v-else-if="actions && state.canTranslate(row)" class="message-translation"
    :class="{ 'is-active': message.loading || message.error }">
    <a-button type="text" size="small" :disabled="!state.ready || message.loading" :loading="message.loading"
      :aria-busy="message.loading" :aria-label="label" @click="state.translate(row)">
      <TranslationOutlined v-if="!message.loading" aria-hidden="true" />{{ label }}
    </a-button>
    <span v-if="message.error" class="translation-error" role="status">
      {{ t('workbench.translation.errors.' + message.error.replace('manual-translation-', '')) }}
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { TranslationOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';

const props = defineProps({ state: { type: Object, required: true }, row: { type: Object, required: true }, actions: Boolean });
const { t } = i18n.global;
const message = computed(() => props.state.stateFor(props.row));
const result = computed(() => message.value.result);
const label = computed(() => t(message.value.error ? 'workbench.translation.retry' : 'workbench.translation.translate'));
</script>

<style scoped>
.translated-content { margin-top: 8px; border-top: 1px solid #cfdfd6; padding-top: 6px;
  white-space: pre-wrap; overflow-wrap: anywhere; }
.translated-content span { display: block; margin-bottom: 4px; font-size: 11px; color: #526b5f; }
.message-translation { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 4px;
  position: absolute; z-index: 3; right: 0; bottom: 100%; width: max-content;
  max-width: min(280px, calc(100vw - 56px)); padding-bottom: 3px; }
.message-translation :deep(.ant-btn) { display: inline-flex; align-items: center; min-height: 28px; gap: 4px;
  padding: 2px 4px; color: #61796d; font-size: 10px; border: 1px solid #e0e8e3; border-radius: 5px;
  background: #fff; box-shadow: 0 2px 6px rgb(27 63 46 / 8%); }
.message-translation :deep(.ant-btn:disabled) { color: #60776d; opacity: .65; }
.translation-error { padding: 2px 4px; border-radius: 4px; background: #fff; color: #a23324; font-size: 10px; }
@media (hover: hover) and (pointer: fine) {
  .message-translation:not(.is-active) { opacity: 0; pointer-events: none; transition: opacity 150ms ease; }
  .message-translation:focus-within:not(.is-active) { opacity: 1; pointer-events: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .message-translation:not(.is-active) { transition: none; }
}
</style>
