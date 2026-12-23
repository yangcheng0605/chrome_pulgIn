<!-- 组件：展示已分配预约回呼任务及拨打、取消操作，区别于聊天会话。 -->
<template>
  <section ref="root" class="callback-detail">
    <header>
      <WorkbenchBackButton :label="t('workbench.back')" @click="$emit('back')" />
      <strong>{{ t('workbench.callbackTask') }}</strong>
    </header>
    <div class="task-content">
      <div v-if="loading" class="notice"><WorkbenchLoading /></div>
      <div v-if="failed" class="notice">
        {{ t('workbench.taskLoadFailed') }}
        <a-button type="text" @click="load">{{ t('workbench.retry') }}</a-button>
      </div>
      <div class="task-summary">
        <span class="task-status" :class="`status-${status}`">{{
          te(`workbench.callbackStatuses.${status}`)
            ? t(`workbench.callbackStatuses.${status}`)
            : t('workbench.callbackStatuses.pending')
        }}</span>
        <span class="task-call-icon"><PhoneOutlined /></span>
        <strong>{{ phone || '—' }}</strong>
        <span>{{ formatCallbackTime(merged) || '—' }}</span>
      </div>
      <dl>
        <dt>{{ t('workbench.skillset') }}</dt>
        <dd>{{ merged.routing?.skillset_name || merged.skillset_name || '—' }}</dd>
        <dt>{{ t('workbench.timezone') }}</dt>
        <dd>{{ merged.schedule?.timezone || merged.timezone || merged.time_zone || '—' }}</dd>
        <dt>{{ t('workbench.remark') }}</dt>
        <dd>{{ merged.comment || merged.remark || '—' }}</dd>
      </dl>
    </div>
    <footer>
      <a-button
        type="text"
        class="cancel-task"
        :disabled="loading || failed || cancelling || cancelled || dialling || terminal || !canAct || completionPending"
        @click="requestCancel"
      >
        <WorkbenchLoading v-if="cancelling" /><span>{{ t('workbench.cancel') }}</span>
      </a-button>
      <a-button
        type="text"
        :disabled="loading || cancelling || dialling || terminal || (completionPending ? !canAct : failed || !canDial)"
        @click="dial"
      >
        <WorkbenchLoading v-if="dialling" /><span>{{ t(completionPending ? 'workbench.taskRetryCompletion' : 'workbench.callNow') }}</span>
      </a-button>
    </footer>
    <a-modal
      :open="cancelConfirmation"
      wrap-class-name="iframe-callback-cancel-modal"
      :title="t('workbench.taskCancelTitle')"
      :get-container="container"
      :wrap-style="{ position: 'absolute', inset: 0 }"
      :mask-style="{ position: 'absolute', inset: 0 }"
      width="calc(100% - 24px)"
      :style="{ maxWidth: '360px' }"
      :footer="null"
      :z-index="30"
      :closable="false"
      :mask-closable="!cancelling"
      :keyboard="!cancelling"
      centered
      @cancel="closeCancel"
    >
      <p>{{ t('workbench.taskCancelConfirm') }}</p>
      <p v-if="cancelFailed" class="task-cancel-error" role="alert">{{ t('workbench.taskCancelFailed') }}</p>
      <div class="task-cancel-actions">
        <a-button :disabled="cancelling" @click="closeCancel">{{ t('workbench.taskKeep') }}</a-button>
        <a-button type="primary" danger :loading="cancelling" :disabled="terminal || cancelled || dialling || !canAct || completionPending" @click="cancel">
          {{ t('workbench.taskCancelAction') }}
        </a-button>
      </div>
    </a-modal>
  </section>
</template>

<script>
import { Button, Modal } from 'ant-design-vue';
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { PhoneOutlined } from '@ant-design/icons-vue';
import { formatCallbackTime } from './utils/display.js';
import { callbackTaskId, isTerminalCallbackTask, readCallbackTask } from './utils/callbackTask';

const { t, te } = i18n.global;

export default {
  name: 'IframeCallbackTaskView',
  components: { AButton: Button, AModal: Modal, WorkbenchBackButton, WorkbenchLoading, PhoneOutlined },
  props: {
    task: { type: Object, required: true },
    user: { type: Object, required: true },
    canAct: Boolean,
    completionPending: Boolean,
    retryCompletion: { type: Function, required: true },
    fetchTask: { type: Function, required: true },
    cancelTask: { type: Function, required: true },
    canDial: { type: Boolean, default: false },
    dialTask: { type: Function, default: async () => false },
  },
  emits: ['back'],
  setup(props) {
    const root = ref(null);
    const detail = shallowRef({});
    const loading = ref(false);
    const failed = ref(false);
    const cancelling = ref(false);
    const cancelled = ref(false);
    const cancelConfirmation = ref(false);
    const cancelFailed = ref(false);
    const dialling = ref(false);
    let disposed = false;
    const container = () => root.value?.closest('.workbench') || root.value;
    const merged = computed(() => ({ ...props.task, ...detail.value }));
    const status = computed(() => merged.value.status || 'pending');
    const terminal = computed(() => isTerminalCallbackTask(props.task) || isTerminalCallbackTask(merged.value));
    const phone = computed(
      () =>
        detail.value.phone_number ||
        detail.value.phone ||
        detail.value.customer?.phone_number ||
        detail.value.customer?.phone ||
        props.task.phone ||
        props.task.phone_number ||
        ''
    );
    async function load() {
      if (loading.value) return;
      loading.value = true;
      failed.value = false;
      try {
        const response = await props.fetchTask(callbackTaskId(props.task));
        if (disposed) return;
        detail.value = readCallbackTask(response, callbackTaskId(props.task), props.user);
      } catch (_) {
        if (!disposed) failed.value = true;
      } finally {
        if (!disposed) loading.value = false;
      }
    }
    async function dial() {
      if (
        loading.value ||
        dialling.value ||
        cancelling.value ||
        terminal.value ||
        (props.completionPending ? !props.canAct : failed.value || !props.canDial)
      )
        return false;
      dialling.value = true;
      try {
        if (props.completionPending) return await props.retryCompletion(props.task);
        return await props.dialTask({
          ...merged.value,
          phone_number: phone.value,
          task_id: callbackTaskId(props.task),
        });
      } finally {
        if (!disposed) dialling.value = false;
      }
    }
    function requestCancel() {
      if (disposed || loading.value || failed.value || cancelling.value || cancelled.value || dialling.value || terminal.value || !props.canAct || props.completionPending) return;
      cancelFailed.value = false;
      cancelConfirmation.value = true;
    }
    function closeCancel() {
      if (!cancelling.value) cancelConfirmation.value = false;
    }
    async function cancel() {
      if (disposed || !cancelConfirmation.value || loading.value || failed.value || cancelling.value || cancelled.value || dialling.value || terminal.value || !props.canAct || props.completionPending) return;
      cancelling.value = true;
      cancelFailed.value = false;
      try {
        const success = await props.cancelTask({
          ...merged.value,
          task_id: callbackTaskId(props.task),
        });
        if (!disposed) {
          cancelled.value = success === true;
          cancelFailed.value = !cancelled.value;
          if (cancelled.value) cancelConfirmation.value = false;
        }
      } catch (_) {
        if (!disposed) cancelFailed.value = true;
      } finally {
        if (!disposed) cancelling.value = false;
      }
    }
    onMounted(load);
    onBeforeUnmount(() => {
      disposed = true;
    });
    return {
      t,
      te,
      root,
      container,
      cancelConfirmation,
      cancelFailed,
      requestCancel,
      closeCancel,
      loading,
      dialling,
      terminal,
      dial,
      failed,
      merged,
      phone,
      load,
      formatCallbackTime,
      status,
      cancelling,
      cancelled,
      cancel,
    };
  },
};
</script>

<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.callback-detail {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  background: #fff;
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 56px;
    padding: 0 12px;
    border-bottom: 1px solid #e5eee9;
    font-size: 14px;
  }
  button:not(.workbench-back-button) {
    min-height: 36px;
    border: 0;
    background: transparent;
    color: #008957;
    cursor: pointer;
  }
  .task-content {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 16px;
  }
  .notice {
    padding: 12px 0;
    font-size: 12px;
    color: #71867c;
  }
  .task-summary {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 48px 12px 24px;
    border-radius: 14px;
    background: #f3f6fa;
    strong {
      max-width: 100%;
      overflow-wrap: anywhere;
      font-size: 18px;
    }
    span {
      font-size: 12px;
      color: #71867c;
    }
  }
  .task-summary .task-call-icon {
    display: grid;
    place-items: center;
    width: 54px;
    height: 54px;
    border-radius: 50%;
    background: #128258;
    color: #fff;
    font-size: 25px;
    :deep(.anticon) {
      color: #fff;
      font-size: 25px;
    }
  }
  .task-summary .task-status {
    position: absolute;
    top: 12px;
    right: 12px;
    padding: 3px 9px;
    border-radius: 20px;
    background: #fff4e8;
    color: #a65e14;
    font-size: 11px;
    &.status-completed {
      background: #e8f6ee;
      color: #08784f;
    }
    &.status-failed,
    &.status-expired {
      background: #fff0ef;
      color: #a32f2b;
    }
    &.status-cancelled {
      background: #e9eeeb;
      color: #61796d;
    }
  }
  dl {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 14px;
    margin-top: 24px;
    font-size: 12px;
  }
  dt {
    color: #71867c;
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  footer {
    display: flex;
    gap: 10px;
    padding: 12px 16px;
    border-top: 1px solid #e5eee9;
    button {
      flex: 1;
      border-radius: 10px;
      background: #10b879;
      color: #fff;
      &:disabled {
        opacity: 0.5;
        cursor: default;
      }
    }
    .cancel-task {
      border: 1px solid #efc3c1;
      background: #fff5f4;
      color: #c4443f;
    }
  }
}
</style>

<style lang="less">
.iframe-callback-cancel-modal {
  .ant-modal { padding-bottom: 0; }
  .ant-modal-content { overflow: hidden; border-radius: 12px; }
  .ant-modal-header { padding: 14px 16px 10px; border-bottom: 0; }
  .ant-modal-title { color: #244c3d; font-size: 14px; }
  .ant-modal-body { padding: 0 16px 16px; color: #527163; font-size: 13px; }
  .task-cancel-error { color: #a32f2b; }
  .task-cancel-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
    button { height: auto; min-height: 34px; white-space: normal; border-radius: 8px; }
  }
}
</style>
