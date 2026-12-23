<!-- 组件：聊天顶部翻译状态和目标语言选择，提供暂停／恢复相关操作。 -->
<template>
  <section
    v-if="state.visible"
    class="translation-bar"
    :aria-label="t('workbench.translation.title')"
  >
    <a-button
      type="text"
      class="translation-summary"
      :aria-expanded="expanded"
      :aria-label="
        t(expanded ? 'workbench.translation.collapse' : 'workbench.translation.settings')
      "
      @click="expanded = !expanded"
    >
      <span
        class="translation-status"
        :class="{
          running:
            state.runtime.runtimeState?.policyEnabled && state.runtime.runtimeState?.sessionEnabled,
        }"
        :title="summaryText"
        >{{ t('workbench.translation.title') }}：{{ summaryText }}</span
      >
      <span
        v-if="!expanded && state.targetLanguage"
        class="translation-language"
        :title="state.languageLabel(state.targetLanguage)"
      >
        {{ state.languageLabel(state.targetLanguage) }}
      </span>
      <WorkbenchLoading v-if="state.runtime.loading" />
      <span class="translation-chevron" aria-hidden="true">
        <up-outlined v-if="expanded" />
        <down-outlined v-else />
      </span>
    </a-button>
    <div v-if="expanded" class="translation-settings">
      <div class="translation-language-fields">
        <label class="translation-field">
          <span>{{ t('workbench.translation.customerLanguage') }}</span>
          <a-select
            :value="state.customerLanguage || undefined"
            :placeholder="t('workbench.translation.chooseLanguage')"
            :options="options"
            :loading="state.catalogLoading || state.runtime.saving.customerLanguage"
            :disabled="selectDisabled || !state.runtime.runtimeState?.customerLanguage"
            :get-popup-container="popupContainer"
            :list-height="160"
            show-search
            option-filter-prop="label"
            @change="state.saveCustomerLanguage"
          />
        </label>
        <label class="translation-field">
          <span>{{ t('workbench.translation.target') }}</span>
          <a-select
            :value="state.targetLanguage || undefined"
            :placeholder="t('workbench.translation.chooseLanguage')"
            :options="options"
            :loading="state.catalogLoading || state.runtime.saving.agentLanguage"
            :disabled="selectDisabled"
            :get-popup-container="popupContainer"
            :list-height="160"
            show-search
            option-filter-prop="label"
            @change="state.saveLanguage"
          />
        </label>
      </div>
      <div class="translation-switch-row">
        <span>{{ t('workbench.translation.automatic') }}</span>
        <a-switch
          :checked="state.runtime.runtimeState?.sessionEnabled === true"
          :loading="state.runtime.saving.session"
          :disabled="!state.settingsReady || !state.runtime.runtimeState?.policyEnabled"
          size="small"
          @change="state.saveSession"
        />
      </div>
      <p v-if="state.runtime.runtimeState?.policyEnabled === false" class="translation-notice">
        {{ t('workbench.translation.policyDisabled') }}
      </p>
    </div>
    <p v-if="state.runtime.loadFailed" class="translation-notice" role="status">
      {{ t('workbench.translation.loadFailed') }}
      <a-button type="text" @click="state.refresh">{{
        t('workbench.retry')
      }}</a-button>
    </p>
    <p v-else-if="state.runtime.pendingConfirmation" class="translation-notice" role="status">
      {{ t('workbench.translation.pending') }}
      <a-button type="text" @click="state.refresh">{{
        t('workbench.retry')
      }}</a-button>
    </p>
    <p v-else-if="state.catalogFailed" class="translation-notice" role="status">
      {{ t('workbench.translation.languagesFailed') }}
      <a-button type="text" @click="state.loadLanguages">{{
        t('workbench.retry')
      }}</a-button>
    </p>
    <p v-else-if="state.issue" class="translation-notice" role="status">
      {{ t(`workbench.translation.${state.issue}`) }}
    </p>
    <p v-else-if="state.inbound.recoveryFailed" class="translation-notice" role="status">
      {{ t('workbench.translation.recoveryFailed') }}
      <a-button
        type="text"
        :disabled="state.inbound.recovering"
        @click="state.inbound.recover"
      >
        {{ t('workbench.retry') }}
      </a-button>
    </p>
  </section>
</template>

<script>
import { Button, Select, Switch } from 'ant-design-vue';
import { computed, ref } from 'vue';
import { DownOutlined, UpOutlined } from '@ant-design/icons-vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
const { t } = i18n.global;
export default {
  name: 'IframeTranslationBar',
  components: {
    AButton: Button,
    ASelect: Select,
    ASwitch: Switch,
    DownOutlined,
    UpOutlined,
    WorkbenchLoading,
  },
  props: { state: { type: Object, required: true } },
  setup(props) {
    const expanded = ref(false);
    const summaryText = computed(() =>
      props.state.runtime.runtimeState?.policyEnabled
        ? t(
            props.state.runtime.runtimeState.sessionEnabled
              ? 'workbench.translation.running'
              : 'workbench.translation.paused'
          )
        : t('workbench.translation.unavailable')
    );
    const options = computed(() =>
      props.state.languages.map((item) => ({ value: item.language, label: item.name }))
    );
    const selectDisabled = computed(
      () =>
        !props.state.settingsReady ||
        props.state.runtime.saving.agentLanguage ||
        props.state.catalogLoading ||
        props.state.catalogFailed
    );
    return {
      t,
      expanded,
      summaryText,
      options,
      selectDisabled,
      popupContainer: (node) => node.closest('.workbench') || document.body,
    };
  },
};
</script>

<style lang="less" scoped>

.translation-bar {
  flex: none;
  // margin: 6px 10px;
  // border: 1px solid var(--workbench-border-color, #dfe9e4);
  // border-radius: 8px;
  background: #fff;
  color: var(--workbench-text-color, #214638);
  font-size: 12px;
}
.translation-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 35px;
  padding: 5px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  font: inherit;
  cursor: pointer;
  &:hover {
    background: #f8fbf9;
  }
  &:focus-visible {
    outline: none;
  }
}
.translation-status {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #62776d;
  font-size: 12px;
  line-height: 20px;
  &.running {
    color: #21784d;
  }
}
.translation-language {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 42%;
  padding: 3px 6px;
  border-radius: 5px;
  background: #f3f6f4;
  color: #526b5f;
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.translation-chevron {
  flex: none;
  color: #778d81;
  font-size: 11px;
}
.translation-settings {
  padding: 0 12px 10px;
}
.translation-language-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  padding-top: 10px;
  // border-top: 1px solid #edf2ef;
}
.translation-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 6px;
  > span {
    flex: 1;
    color: #526b5f;
    line-height: 17px;
  }
  .ant-select {
    width: 100%;
    min-width: 0;
    font-size: 12px;
  }
  :deep(.ant-select-selector) {
    border-radius: 7px;
  }
}
.translation-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 36px;
  margin-top: 6px;
  > span {
    min-width: 0;
    line-height: 17px;
  }
  .ant-switch {
    flex: none;
    cursor: pointer;
  }
}
.translation-notice {
  margin: 0;
  padding: 6px 12px 10px;
  color: #987125;
  line-height: 1.6;
  overflow-wrap: anywhere;
  button {
    margin-left: 4px;
    padding: 0 3px;
    border: 0;
    background: transparent;
    color: var(--workbench-primary-color, #00a062);
    font: inherit;
    cursor: pointer;
  }
}
</style>
