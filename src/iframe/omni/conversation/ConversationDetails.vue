<!-- 组件：会话标签和总结的紧凑编辑表单，处理失焦提交及失败重试。 -->
<template>
  <div class="conversation-details">
    <div v-if="state.loading" class="notice" role="status"><WorkbenchLoading /></div>
    <div v-if="state.failed" class="notice" role="alert">
      {{ t('workbench.sessionDetails.loadFailed') }}
      <a-button type="text" @click="controller.load">{{ t('workbench.retry') }}</a-button>
    </div>
    <a-form class="details-form" layout="vertical" :colon="false">
      <a-form-item :label="null" html-for="conversation-tags-input">
        <div v-if="readonly" class="tags">
          <span v-for="tag in displayTags" :key="tag" class="tag">{{ tag }}</span>
          <span v-if="!displayTags.length" class="muted">{{
            t('workbench.sessionDetails.noTags')
          }}</span>
        </div>
        <template v-if="!readonly">
          <a-select
            id="conversation-tags-input"
            mode="multiple"
            :value="state.tags"
            :options="tagOptions"
            :placeholder="t('workbench.sessionDetails.addTags')"
            :aria-label="t('workbench.sessionDetails.tags')"
            :loading="state.tagsLoading"
            :disabled="!connected || !state.loaded || !tagCatalogReady"
            :get-popup-container="popupContainer"
            allow-clear
            @change="controller.editTags"
            @blur="finishEdit('tags')"
          />
          <div v-if="state.tagsFailed" class="notice" role="alert">
            {{ t('workbench.sessionDetails.tagsFailed') }}
            <a-button type="text" @click="controller.loadTags">{{ t('workbench.retry') }}</a-button>
          </div>
        </template>
      </a-form-item>
      <a-form-item
        :label="null"
        html-for="conversation-summary-input"
      >
        <p v-if="readonly" class="summary-text">
          {{ state.originalRemark || t('workbench.sessionDetails.noSummary') }}
        </p>
        <a-textarea
          v-else
          id="conversation-summary-input"
          :value="state.remark"
          :aria-label="t('workbench.sessionDetails.summary')"
          :placeholder="t('workbench.sessionDetails.summary')"
          :auto-size="{ minRows: 3, maxRows: 8 }"
          :maxlength="2000"
          :disabled="!connected || !state.loaded"
          @input="controller.editRemark($event.target.value)"
          @blur="finishEdit('remark')"
        />
      </a-form-item>
    </a-form>
    <p v-if="state.issue" class="notice error" role="alert">
      {{ t(`workbench.sessionDetails.${state.issue}`) }}
      <a-button type="text" v-if="!readonly && connected" @click="finishEdit(state.issueKind)">
        {{ t('workbench.retry') }}
      </a-button>
    </p>
    <p v-if="state.submitted" class="notice" role="status">
      {{ t('workbench.sessionDetails.submitted') }}
    </p>
  </div>
</template>
<script>
import { computed, onBeforeUnmount, watch, shallowRef } from 'vue';
import { Input, Button, Select, Form } from 'ant-design-vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
import { createConversationDetails, conversationInfoScope } from './utils/details.js';
const { t } = i18n.global;
export default {
  name: 'IframeConversationDetails',
  components: {
    AForm: Form,
    AFormItem: Form.Item,
    ATextarea: Input.TextArea,
    AButton: Button,
    ASelect: Select,
    WorkbenchLoading,
  },
  props: {
    api: { type: Object, required: true },
    conversation: { type: Object, required: true },
    tenantId: { type: [String, Number], default: '' },
    agentId: { type: [String, Number], default: '' },
    readonly: { type: Boolean, default: true },
    connected: Boolean,
    save: { type: Function, required: true },
  },
  setup(props, { expose }) {
    const state = shallowRef({ loading: true, tags: [], tagOptions: [] });
    const controller = createConversationDetails({
      api: props.api,
      save: props.save,
      getContext: () => ({
        scope: conversationInfoScope(props.tenantId, props.agentId, props.conversation),
        conversationId: props.conversation.conversation_id,
        tenantId: props.tenantId,
        customerId: props.conversation.customer_id,
        conversation: props.conversation,
        readonly: props.readonly,
        connected: props.connected,
      }),
      onChange: (value) => (state.value = value),
    });
    expose({ commit: controller.flush, refresh: controller.load });
    const tagCatalogReady = computed(
      () => state.value.tagsLoaded && !state.value.tagsLoading && !state.value.tagsFailed
    );
    const finishEdit = (kind) => controller.submit(kind);
    const tagOptions = computed(() =>
      [...new Set([...state.value.tagOptions, ...state.value.tags])].map((value) => ({
        value,
        label: value,
      }))
    );
    const popupContainer = (node) => node.closest('.workbench') || node.parentElement;
    const displayTags = computed(() =>
      props.readonly ? state.value.originalTags || [] : state.value.tags
    );
    watch(
      () => conversationInfoScope(props.tenantId, props.agentId, props.conversation),
      () => {
        controller.select();
      },
      { immediate: true }
    );
    watch(
      () => props.readonly,
      (readonly) => {
        if (!readonly && !state.value.tagsLoaded) controller.loadTags();
      }
    );
    onBeforeUnmount(controller.dispose);
    return {
      t,
      state,
      controller,
      tagOptions,
      displayTags,
      popupContainer,
      tagCatalogReady,
      finishEdit,
    };
  },
};
</script>
<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.details-form {
  padding-top: 12px;
}
:deep(.ant-form-item) {
  margin-bottom: 14px;
}
:deep(.ant-form-item-label) {
  padding: 0 0 6px;
  > label {
    height: auto;
    color: #365549;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.6;
  }
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 0;
}
.tag {
  max-width: 100%;
  padding: 4px 7px;
  border-radius: 6px;
  background: #e9f5ee;
  color: #14734c;
  font-size: 11px;
  overflow-wrap: anywhere;
}
.muted,
.notice {
  color: #71847c;
  font-size: 11px;
  line-height: 1.6;
}
.notice button {
  border: 0;
  border-radius: 6px;
  background: #edf7f2;
  color: #008957;
  padding: 5px 8px;
  margin-left: 6px;
  cursor: pointer;
}
.error {
  color: #b34949;
}
:deep(.ant-select) {
  width: 100%;
  font-size: 12px;
}
:deep(.ant-select-selector) {
  border-color: #dce8e2 !important;
  border-radius: 8px !important;
  box-shadow: none !important;
}
textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  max-height: 180px;
  padding: 9px;
  border: 1px solid #dce8e2;
  border-radius: 8px;
  background: #fff;
  color: #365549;
  font: inherit;
  font-size: 12px;
  resize: none;
  outline: none;
  box-shadow: none;
  &:focus {
    border-color: #08a969;
    outline: none;
    box-shadow: none;
  }
}
.summary-text {
  margin: 0;
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
