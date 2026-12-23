<!-- 公共组件：工作台统一的轻量加载指示及无障碍提示。 -->
<template>
  <span class="workbench-loading" role="status" :aria-label="t('workbench.loading')">
    <a-spin size="small" />
  </span>
</template>
<script>
import { Spin } from 'ant-design-vue';
import i18n from '../i18n_config.js';

export default {
  name: 'IframeWorkbenchLoading',
  components: { ASpin: Spin },
  setup() {
    return { t: i18n.global.t };
  },
};
</script>
<style lang="less" scoped>
.workbench-loading {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  min-height: 16px;
  vertical-align: middle;
  color: inherit;
  :deep(.ant-spin) {
    color: inherit;
  }
  :deep(.ant-spin-dot-item) {
    background-color: currentColor;
  }
}
</style>
