<!-- 组件：结束会话确认面板，保留坐席填写普通备注的入口。 -->
<template>
  <a-drawer
    class="iframe-end-confirm-drawer"
    :open="true"
    placement="bottom"
    height="auto"
    :closable="false"
    :get-container="false"
    :autofocus="false"
    :push="false"
    :root-style="{ position: 'absolute', zIndex: 25 }"
    :body-style="{ padding: 0 }"
    :mask-closable="!busy"
    :keyboard="!busy"
    @close="$emit('cancel')"
  >
    <section
      class="confirm-panel"
      role="dialog"
      aria-modal="true"
      :aria-label="t('workbench.endConversation')"
    >
      <header>
        <strong>{{ t('workbench.endConversation') }}</strong>
        <a-button
          type="text"
          ref="closeButton"
          :disabled="busy"
          :aria-label="t('workbench.close')"
          @click="$emit('cancel')"
        >
          <CloseOutlined />
        </a-button>
      </header>
      <div class="confirm-content">
        <p>{{ t('workbench.endConfirmMessage') }}</p>
        <section v-if="summary.available" class="end-ai-summary" :aria-busy="summary.status === 'loading'">
          <a-button type="text" class="assistant-button" :disabled="busy || summary.status === 'loading'"
            @click="$emit('generate-summary')">
            <img class="assistant-generate-icon" :src="assistantGenerateIcon" alt="" />
            {{ summary.name || t('workbench.aiSummary') }}
          </a-button>
          <p v-if="summary.status === 'loading'" role="status">{{ t('workbench.summaryLoading') }}</p>
          <p v-else-if="summary.status === 'error'" class="summary-error" role="alert">{{ t('workbench.summaryFailed') }}</p>
          <template v-else-if="summary.status === 'ready' && !dismissed">
            <p class="summary-content">{{ summary.text }}</p>
            <div class="summary-actions">
              <a-button type="text" :disabled="busy" @click="dismissed = true; regenerating = false">{{ t('workbench.summaryReject') }}</a-button>
              <a-button type="text" :disabled="busy" @click="regenerating = true">{{ t('workbench.summaryRegenerate') }}</a-button>
              <a-button type="text" :disabled="busy" @click="acceptSummary">{{ t('workbench.summaryAccept') }}</a-button>
            </div>
          </template>
          <template v-if="regenerating">
            <label for="iframe-summary-instruction">{{ t('workbench.summaryInstruction') }}</label>
            <a-textarea id="iframe-summary-instruction" v-model:value="instruction" :rows="2" maxlength="1000" :disabled="busy" />
            <a-button type="text" class="assistant-button regenerate-summary" :disabled="busy || summary.status === 'loading'"
              @click="regenerate">{{ t('workbench.summaryRegenerate') }}</a-button>
          </template>
        </section>
        <label for="iframe-end-remark">{{ t('workbench.remark') }}</label>
        <a-textarea id="iframe-end-remark" v-model:value="remark" :rows="3" maxlength="1000" :disabled="busy" />
      </div>
      <footer>
        <a-button type="text" class="cancel" :disabled="busy" @click="$emit('cancel')">
          {{ t('workbench.cancel') }}
        </a-button>
        <a-button
          type="text"
          class="confirm"
          :disabled="busy"
          @click="$emit('confirm', { remark })"
        >
          {{ t('workbench.endConversation') }}
        </a-button>
      </footer>
    </section>
  </a-drawer>
</template>

<script>
import { Input, Drawer, Button } from 'ant-design-vue';
import i18n from '../i18n_config.js';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { CloseOutlined } from '@ant-design/icons-vue';
import assistantGenerateIcon from '../assets/assistant-generate.svg';

const { t } = i18n.global;

export default {
  name: 'IframeEndConversationConfirm',
  components: {
    ADrawer: Drawer,
    ATextarea: Input.TextArea,
    AButton: Button,
    CloseOutlined,
  },
  props: {
    conversation: { type: Object, required: true },
    busy: { type: Boolean, default: false },
    summary: { type: Object, default: () => ({ available: false }) },
  },
  emits: ['cancel', 'confirm', 'generate-summary'],
  setup(props, { emit }) {
    const remark = ref(props.conversation.remark || '');
    const closeButton = ref(null);
    const dismissed = ref(false), regenerating = ref(false), instruction = ref('');
    watch(() => props.summary, () => { dismissed.value = false; });

    function acceptSummary() {
      remark.value = `${t('workbench.aiSummary')}：${props.summary.text}`.slice(0, 1000);
      dismissed.value = true;
      regenerating.value = false;
    }

    function regenerate() {
      emit('generate-summary', instruction.value);
      regenerating.value = false;
    }
    let previousFocus;
    onMounted(() => {
      previousFocus = document.activeElement;
      nextTick(() => (closeButton.value?.$el || closeButton.value)?.focus({ preventScroll: true }));
    });
    onBeforeUnmount(() => previousFocus?.focus?.({ preventScroll: true }));
    return { t, remark, closeButton, dismissed, regenerating, instruction, acceptSummary, regenerate, assistantGenerateIcon };
  },
};
</script>

<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.confirm-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: 85vh;
  overflow: hidden;
  border-radius: 20px 20px 0 0;
  background: #fff;
  color: #18372e;
  font-size: 12px;
  header {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px;
    font-size: 14px;
    strong { min-width: 0; overflow-wrap: anywhere; }
    button {
      flex: none;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border: 0;
      background: transparent;
      color: #71867c;
      cursor: pointer;
    }
  }
  .confirm-content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 16px 16px;
    overflow-wrap: anywhere;
  }
  p {
    margin: 12px 0;
  }
  label {
    display: block;
    margin-bottom: 6px;
  }
  textarea {
    display: block;
    width: 100%;
    min-height: 72px;
    padding: 8px;
    border: 1px solid #dce8e2;
    border-radius: 10px;
    font: inherit;
    resize: vertical;
  }
  .end-ai-summary {
    margin: 12px 0;
    padding: 8px;
    border: 1px solid #dce8e2;
    border-radius: 10px;
    background: #f2faf6;
    .assistant-button, .summary-actions button { height: auto; min-height: 30px; padding: 4px 6px;
      color: #087e54; white-space: normal; }
    .assistant-button { display: inline-flex; align-items: center; gap: 6px; }
    .assistant-generate-icon { flex: none; width: 16px; height: 16px; }
    .summary-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px; }
    .summary-content { white-space: pre-wrap; }
    .summary-error { color: #a23324; }
  }
  footer {
    display: flex;
    flex: none;
    gap: 8px;
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
    border-top: 1px solid #e5eee9;
    button {
      flex: 1;
      min-width: 0;
      min-height: 42px;
      border: 0;
      border-radius: 10px;
      cursor: pointer;
      &:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
    }
    .cancel {
      background: #edf7f2;
      color: #31594a;
    }
    .confirm {
      background: #e9494f;
      color: #fff;
    }
  }
}
:deep(.ant-drawer-content) {
  border-radius: 20px 20px 0 0;
}
:deep(.ant-drawer-content-wrapper) {
  max-height: 85%;
}
:deep(.ant-drawer-body) {
  min-height: 0;
  overflow: hidden;
}
</style>
