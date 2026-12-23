<!-- 组件：展示输入联想得到的 FAQ 建议及选取操作。 -->
<template>
  <section class="faq-suggestions" :aria-label="t('workbench.faqAutocomplete')">
    <span class="match-count">{{ t('workbench.faqMatchCount', { count }) }}</span>
    <a-button type="text" class="view" :disabled="busy" @click="$emit('open')">
      {{ t('workbench.faqViewMatches') }}
    </a-button>
    <a-button
      type="text"
      class="close"
      :aria-label="t('workbench.close')"
      @click="$emit('dismiss')"
    >
      <CloseOutlined />
    </a-button>
  </section>
</template>
<script>
import { Button } from 'ant-design-vue';
import { CloseOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';

const { t } = i18n.global;

export default {
  name: 'IframeFaqSuggestions',
  components: { AButton: Button, CloseOutlined },
  props: {
    count: { type: Number, required: true },
    busy: { type: Boolean, default: false },
  },
  emits: ['open', 'dismiss'],
  setup() {
    return { t };
  },
};
</script>
<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.faq-suggestions {
  position: absolute;
  z-index: 36;
  right: 8px;
  bottom: 8px;
  left: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #dcebe2;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 -5px 20px rgba(36, 77, 59, 0.08);
  color: #5a7a68;
  font-size: 12px;
  .match-count {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  button {
    flex-shrink: 0;
    border: 0;
    border-radius: 7px;
    padding: 7px 9px;
    color: #0a8d5c;
    background: #eef8f1;
    cursor: pointer;
    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  }
  .close {
    display: grid;
    place-items: center;
    padding: 7px;
    background: transparent;
  }
}
</style>
