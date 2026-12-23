<!-- 组件：选择外呼技能组、路由和显号，复用 PC 外呼配置规则。 -->
<template>
  <section class="outbound-selection">
    <p v-if="state.loading" role="status"><WorkbenchLoading /></p>
    <p v-if="state.error" class="issue" role="alert">
      {{ t('workbench.transferLoadFailed') }}
      <a-button type="text" @click="selection.refresh">{{
        t('workbench.retry')
      }}</a-button>
    </p>
    <label for="callback-outbound-skillset">{{ t('workbench.skillset') }}</label>
    <a-select
      :list-height="192"
      id="callback-outbound-skillset"
      :value="state.skillsetId"
      :options="state.skillsets.map((item) => ({ value: item.id, label: item.name }))"
      :placeholder="t('workbench.selectTransferSkillset')"
      :disabled="disabled || state.loading || state.error"
      show-search
      option-filter-prop="label"
      :get-popup-container="popupContainer"
      @change="selection.selectSkillset"
    />
    <label for="callback-outbound-route">{{ t('workbench.outboundRoute') }}</label>
    <a-select
      :list-height="192"
      id="callback-outbound-route"
      :value="state.routeId"
      :options="
        state.routes.map((item) => ({
          value: item.id,
          label: item.isDefault ? t('workbench.outboundDefault') : item.name,
          disabled: item.isDefault && !allowDefaultRoute,
        }))
      "
      :placeholder="t('workbench.outboundRoute')"
      :disabled="disabled || !state.skillsetId || state.loading"
      show-search
      option-filter-prop="label"
      :get-popup-container="popupContainer"
      @change="selectRoute"
    />
    <template v-if="state.routeId === '0'">
      <label for="callback-outbound-number">{{ t('workbench.outboundNumber') }}</label>
      <a-select
        :list-height="192"
        id="callback-outbound-number"
        :value="state.numberId"
        :options="
          state.numbers.map((item) => ({
            value: item.id,
            label: item.id === '0' ? t('workbench.outboundRandom') : item.number,
          }))
        "
        :placeholder="t('workbench.outboundNumber')"
        :disabled="disabled || state.loading"
        show-search
        option-filter-prop="label"
        :get-popup-container="popupContainer"
        @change="selection.selectNumber"
      />
    </template>
  </section>
</template>
<script>
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import i18n from '../../i18n_config.js';
import { Button, Select } from 'ant-design-vue';
const { t } = i18n.global;

export default {
  name: 'IframeOutboundSelection',
  components: { AButton: Button, WorkbenchLoading, ASelect: Select },
  props: {
    selection: { type: Object, required: true },
    state: { type: Object, required: true },

    disabled: { type: Boolean, default: false },
    allowDefaultRoute: { type: Boolean, default: false },
  },
  setup(props) {
    const popupContainer = (trigger) => trigger.closest('.workbench') || trigger.parentElement;
    return { t, popupContainer, selectRoute: (value) => props.selection.selectRoute(value) };
  },
};
</script>
<style lang="less" scoped>
@import '../../styles/controls.less';
.workbench-button-layout();

.outbound-selection {
  padding: 12px;
  border: 1px solid #e8f0ec;
  border-radius: 12px;
  background: #fff;
  font-size: 12px;
  label {
    display: block;
    margin: 10px 0 6px;
    color: #536e63;
  }
  label:first-child { margin-top: 0; }
  :deep(.ant-select) { width: 100%; min-width: 0; }
  :deep(.ant-select-single .ant-select-selector) {
    min-height: 38px;
    border-color: #dce8e2;
    border-radius: 9px;
  }
  :deep(.ant-select-single .ant-select-selection-item),
  :deep(.ant-select-single .ant-select-selection-placeholder) { line-height: 36px; }

  .issue {
    color: #b54343;
    button {
      border: 0;
      padding: 6px;
      color: inherit;
      background: #fff0ef;
      cursor: pointer;
    }
  }
}
</style>
