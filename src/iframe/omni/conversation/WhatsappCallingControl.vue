<!-- 组件：WhatsApp 通话邀请和授权呼叫入口，管理能力查询、确认及错误重试。 -->
<template>
  <span v-if="supported" ref="root" class="whatsapp-calling">
    <a-button v-if="state.enabled || state.status === 'failed'" type="text" class="whatsapp-call-trigger"
      :loading="!!state.action || state.status === 'loading'"
      :disabled="disabled || (state.granted ? !callAvailable : !state.messageOpen && state.status !== 'failed')"
      :aria-label="label" :title="label" @click="activate">
      <ReloadOutlined v-if="state.status === 'failed'" />
      <PhoneOutlined v-else aria-hidden="true" />
    </a-button>
    <a-modal :open="!!state.confirmation" class="iframe-wa-call-modal" :title="t('confirmTitle')" :footer="null"
      :closable="false" :get-container="container" width="calc(100% - 24px)" :style="{ maxWidth: '360px' }" centered
      :after-close="restoreFocus" @cancel="runtime.cancel">
      <p class="wa-call-description">{{ t('confirmNumber', { number: state.confirmation?.displayNumber || '' }) }}</p>
      <p v-if="modalIssue" class="wa-call-error" role="alert">{{ t(modalIssue) }}</p>
      <div class="wa-call-actions">
        <a-button :aria-label="common('cancel')" @click="runtime.cancel">{{ common('cancel') }}</a-button>
        <a-button type="primary" :aria-label="t('call')" :loading="!!state.action"
          :disabled="disabled || !callAvailable || !state.granted" @click="confirmCall">{{ t('confirmCall')
          }}</a-button>
      </div>
    </a-modal>
  </span>
</template>
<script>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { Button, Modal } from 'ant-design-vue';
import { PhoneOutlined, ReloadOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';
import { createWhatsappCalling, supportsWhatsappCalling, whatsappCallingScope } from './utils/whatsappCalling.js';
import { resolveWhatsappCallContact, prepareWhatsappCallContact } from './utils/whatsappCallContact.js';

const t = (key, args) => i18n.global.t(`workbench.whatsappCall.${key}`, args);
const common = key => i18n.global.t(`workbench.${key}`);
export default {
  name: 'IframeWhatsappCallingControl',
  components: { AButton: Button, AModal: Modal, PhoneOutlined, ReloadOutlined },
  props: {
    conversation: { type: Object, required: true }, tenantId: { type: [String, Number], default: '' },
    agentId: { type: [String, Number], default: '' }, connected: Boolean, disabled: Boolean, canCall: Boolean,
    customerApi: { type: Object, default: null }, getSession: { type: Function, required: true },
    sendInvitation: { type: Function, required: true }, placeCall: { type: Function, default: null },
    refreshVersion: { type: Number, default: 0 },
  },
  emits: ['notice', 'open'],
  setup(props, { emit }) {
    const root = ref(null), state = ref({ status: 'idle', enabled: false, granted: false, messageOpen: false, action: '', confirmation: null });
    const modalIssue = ref('');
    const callAvailable = computed(() => props.canCall && !!props.placeCall);
    const container = () => root.value?.closest('.workbench') || document.body;
    const supported = computed(() => supportsWhatsappCalling(props.conversation));
    const scope = computed(() => whatsappCallingScope(props.conversation, props.tenantId, props.agentId));
    const context = () => ({
      scope: scope.value, eligible: supported.value, connected: props.connected,
      conversationId: props.conversation.conversation_id,
      customerId: props.conversation.customer_id || props.conversation.id || '',
      serviceAccount: props.conversation.service_account,
      canInvite: !props.disabled, canCall: !props.disabled && props.canCall && !!props.placeCall,
    });
    const runtime = createWhatsappCalling({
      getContext: context,
      request: (...args) => props.getSession(...args),
      sendInvitation: (...args) => props.sendInvitation(...args),
      resolveSessionPhone: async (_, current) => (await resolveWhatsappCallContact(props.conversation, props.customerApi, props.tenantId, current))?.number || '',
      resolveNumber: (_, current) => prepareWhatsappCallContact(props.conversation, props.customerApi, props.tenantId, current),
      placeCall: (...args) => props.placeCall?.(...args) || false,
      onChange: value => { state.value = value; },
      onNotice: key => {
        if (state.value.confirmation) modalIssue.value = key;
        else emit('notice', key);
      },
    });
    const label = computed(() => t(state.value.status === 'failed' ? 'loadFailed' :
      state.value.granted ? (callAvailable.value ? 'call' : 'phoneUnavailable') :
        state.value.messageOpen ? 'invite' : 'windowClosed'));
    function restoreFocus() { root.value?.querySelector('button')?.focus({ preventScroll: true }); }
    async function activate() {
      if (props.disabled) return;
      modalIssue.value = '';
      emit('open');
      if (state.value.status === 'failed') await runtime.refresh();
      else if (state.value.granted) await runtime.prepareCall();
      else await runtime.invite();
    }
    function confirmCall() { modalIssue.value = ''; return runtime.confirmCall(); }
    watch([scope, supported, () => props.connected], () => {
      runtime.reset(); modalIssue.value = '';
      if (supported.value && props.connected) runtime.refresh();
    }, { immediate: true, flush: 'sync' });
    watch([() => props.disabled, callAvailable], ([disabled, canCall]) => {
      if ((state.value.action || state.value.confirmation) &&
        (disabled || (!canCall && state.value.confirmation))) runtime.cancel();
    }, { flush: 'sync' });
    watch(() => props.refreshVersion, () => {
      if (supported.value && props.connected) void runtime.refresh();
    });
    onBeforeUnmount(runtime.dispose);
    return { t, common, root, supported, callAvailable, state, modalIssue, container, label, runtime, activate, confirmCall, restoreFocus };
  },
};
</script>
<style lang="less" scoped>
.whatsapp-calling {
  display: inline-flex;
  min-width: 0;
}

.whatsapp-call-trigger {
  padding: 6px 5px;
  color: #008957;
}

:global(.iframe-wa-call-modal .ant-modal-content) {
  overflow: hidden;
  border-radius: 16px;
}

:global(.iframe-wa-call-modal .ant-modal-header) {
  padding: 14px 16px;
}

:global(.iframe-wa-call-modal .ant-modal-title) {
  color: #173b30;
  font-size: 14px;
}

:global(.iframe-wa-call-modal .ant-modal-body) {
  padding: 16px;
}

.wa-call-description {
  color: #42665a;
  font-size: 13px;
  overflow-wrap: anywhere;
}

.wa-call-error {
  color: #b54343;
  font-size: 12px;
}

.wa-call-actions {
  display: flex;
  gap: 8px;
  margin-top: 16px;

  button {
    flex: 1;
    min-width: 0;
    height: auto;
    min-height: 34px;
    border-color: #dce8e2;
    border-radius: 8px;
    color: #31594a;
    font-size: 12px;
    white-space: normal;
    box-shadow: none;
  }

  :deep(.ant-btn-primary) {
    border-color: var(--workbench-primary-color, #00a062);
    background: var(--workbench-primary-color, #00a062);
    color: #fff;
  }

  :deep(.ant-btn-primary:not(:disabled):hover),
  :deep(.ant-btn-primary:not(:disabled):focus-visible) {
    border-color: #087e54;
    background: #087e54;
  }

  :deep(.ant-btn-primary:disabled) {
    border-color: #e3ebe6;
    background: #f4f7f5;
    color: #93a39c;
  }
}
</style>
