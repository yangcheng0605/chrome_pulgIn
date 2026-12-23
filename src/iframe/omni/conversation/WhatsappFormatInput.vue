<!-- 组件：适配 PC WhatsApp 格式编辑器，维护输入选区、格式工具与 iframe 快捷键。 -->
<template>
  <WhatsAppFormatEditor
    ref="editor"
    class="iframe-wa-format-input notranslate"
    :value="value"
    :toolbar-visible="toolbarVisible"
    :disabled="disabled"
    :placeholder="t('workbench.inputMessage')"
    :toolbar-label="t('workbench.formatting.toolbar')"
    :translate="translate"
    respect-prevented-keydown
    separate-inline-formats
    @update:value="$emit('update:value', $event)"
    @keydown="$emit('keydown', $event)"
    @keyup="$emit('keyup', $event)"
    @blur="$emit('blur', $event)"
    @compositionstart="$emit('compositionstart', $event)"
    @compositionend="$emit('compositionend', $event)"
  />
</template>

<script>
import { ref } from 'vue';
import WhatsAppFormatEditor from '../shared/WhatsAppFormatEditor.vue';
import i18n from '../i18n_config.js';
import { formatTranslationKey } from './utils/whatsappFormat.js';

export default {
  components: { WhatsAppFormatEditor },
  props: { value: { type: String, default: '' }, toolbarVisible: Boolean, disabled: Boolean },
  emits: ['update:value', 'keydown', 'keyup', 'blur', 'compositionstart', 'compositionend'],
  setup(_, { expose }) {
    const editor = ref(null);
    const { t } = i18n.global;
    expose({ focus: () => editor.value?.focus(), insertText: text => editor.value?.insertText(text) });
    return { editor, t, translate: key => t(formatTranslationKey(key)) };
  },
};
</script>

<style lang="less" scoped>
.iframe-wa-format-input {
  flex: 1;
  min-width: 0;
  width: auto;
  height: auto;
  min-height: 36px;
  overflow: hidden;
  border: 1px solid #dce8e2;
  border-radius: 10px;
  &:focus-within { border-color: #00a062; }
  :deep(.whatsapp-format-toolbar-reveal) {
    position: relative;
    height: 0;
  }
  &.whatsapp-format-editor--toolbar-visible :deep(.whatsapp-format-toolbar-reveal) {
    height: 30px;
  }
  :deep(.whatsapp-format-toolbar) {
    min-height: 30px;
    gap: 0;
    padding: 2px 3px;
  }
  :deep(.whatsapp-format-button) {
    flex: 1 1 0;
    min-width: 0;
    width: auto;
    max-width: 28px;
    height: 26px;
    outline: none;
    svg { width: 16px; height: 16px; }
  }
  :deep(.whatsapp-format-button--bulletList),
  :deep(.whatsapp-format-button--quote) {
    margin-left: 4px;
    &::before { left: -2px; top: 5px; height: 16px; }
  }
  :deep(.format-letter) { font-size: 14px; }
  :deep(.format-letter--code) { font-size: 10px; }
  :deep(.format-letter--quote) { font-size: 22px; }
  :deep(.whatsapp-format-content) {
    position: relative;
    inset: auto;
    min-height: 36px;
    max-height: 96px;
    padding: 7px 10px;
    color: #27463b;
    font: inherit;
    font-size: 12px;
    line-height: 20px;
    overscroll-behavior: contain;
    transition: none;
    &:empty::before, &[data-empty='true']::before { top: 7px; left: 10px; }
    .wa-format-line, li { min-height: 20px; }
  }
}
</style>
