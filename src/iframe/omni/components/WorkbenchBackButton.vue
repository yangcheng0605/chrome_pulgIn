<!-- 公共组件：工作台统一返回按钮，支持标签、禁用及焦点恢复。 -->
<template>
  <a-button
    type="text"
    ref="button"
    class="workbench-back-button"
    html-type="button"
    :aria-label="label || t('workbench.back')"
    :title="label || t('workbench.back')"
    :disabled="disabled"
    @click="goBack"
  >
    <left-outlined class="back-arrow" aria-hidden="true" />
  </a-button>
</template>

<script>
import { ref } from 'vue';
import { Button } from 'ant-design-vue';
import { LeftOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';

const { t } = i18n.global;

export default {
  name: 'IframeWorkbenchBackButton',
  components: { AButton: Button, LeftOutlined },
  props: {
    label: { type: String, default: '' },
    disabled: { type: Boolean, default: false },
  },
  emits: ['click'],
  setup(props, { emit, expose }) {
    const button = ref(null);
    function goBack(event) {
      if (!props.disabled) emit('click', event);
    }
    expose({ focus: (options) => button.value?.$el?.focus?.(options) });
    return { t, button, goBack };
  },
};
</script>

<style lang="less" scoped>
button.workbench-back-button {
  position: relative;
  display: inline-grid;
  flex: 0 0 30px;
  place-items: center;
  box-sizing: border-box;
  width: 30px;
  height: 30px;
  min-width: 30px;
  min-height: 30px;
  margin: 0;
  padding: 0;
  border: 1px solid #dce8e2;
  border-radius: 8px;
  background: #fff;
  vertical-align: middle;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 0.15s ease, border-color 0.15s ease;

  .back-arrow {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--workbench-primary-color, #00a062);
    font-size: 14px;
    line-height: 1;
  }

  :deep(svg) {
    display: block;
    width: 12px;
    height: 12px;
  }

  &:hover:not(:disabled) {
    background: var(--workbench-back-hover-background, #e1f1e9);
  }
  &:active:not(:disabled) {
    background: var(--workbench-back-active-background, #d5ebdf);
  }
  &:focus-visible {
    outline: none;
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

@media (prefers-reduced-motion: reduce) {
  button.workbench-back-button {
    transition: none;
  }
}
</style>
