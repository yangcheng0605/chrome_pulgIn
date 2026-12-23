<!-- 公共组件：展示普通或 WhatsApp 格式文本，供聊天及客户沟通记录复用。 -->
<template>
  <div v-if="formatted" class="message-text whatsapp-formatted-message" v-html="html"></div>
  <div v-else class="message-text">{{ text }}</div>
</template>

<script>
import { computed } from 'vue';
import { whatsappTextToHtml } from '../shared/utils/whatsappFormatting.js';
import { getMessageText, isWhatsappFormattedMessage } from './utils/messageText.js';

export default {
  name: 'IframeMessageText',
  props: {
    row: { type: Object, required: true },
    conversation: { type: Object, default: () => ({}) },
    fallback: { type: String, default: '' },
  },
  setup(props) {
    const text = computed(() => getMessageText(props.row) || props.fallback);
    const formatted = computed(() => isWhatsappFormattedMessage(props.row, props.conversation));
    return {
      text,
      formatted,
      html: computed(() => formatted.value ? whatsappTextToHtml(text.value) : ''),
    };
  },
};
</script>

<style lang="less" scoped>
.message-text {
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.whatsapp-formatted-message {
  :deep(.wa-format-line) { min-height: 20px; }
  :deep(.wa-format-list) { margin: 2px 0; padding-left: 22px; list-style: none; }
  :deep(ol.wa-format-list) { counter-reset: wa-list-item; }
  :deep(.wa-format-list > li) { display: list-item; position: relative; }
  :deep(ul.wa-format-list > li::before),
  :deep(ol.wa-format-list > li::before) {
    position: absolute;
    right: 100%;
    margin-right: 6px;
  }
  :deep(ul.wa-format-list > li::before) { content: '•'; }
  :deep(ol.wa-format-list > li::before) {
    counter-increment: wa-list-item;
    content: counter(wa-list-item) '.';
  }
  :deep(.wa-format-quote) {
    margin: 3px 0;
    padding-left: 9px;
    border-left: 3px solid #76aa8d;
    color: #52665a;
  }
  :deep(.wa-format-inline-code) {
    padding: 2px 4px;
    border-radius: 3px;
    background: #e7eeea;
    font: 12px/1.6 ui-monospace, SFMono-Regular, Consolas, monospace;
  }
  :deep(.wa-format-link) {
    color: #168d63;
    text-decoration: underline;
    overflow-wrap: anywhere;
  }
}
</style>
