<!-- 组件：数字转接、语音转接和咨询的目标选择表单，按业务类型加载可用候选。 -->
<template>
  <div
    class="transfer-backdrop"
    :class="{ 'voice-target-sheet': voice }"
    @click.self="$emit('cancel')"
    @keydown.esc="$emit('cancel')"
  >
    <section
      class="transfer-panel"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
    >
      <div v-if="voice" class="sheet-handle" aria-hidden="true"></div>
      <header>
        <a-button
          type="text"
          v-if="voice"
          ref="closeButton"
          :aria-label="t('workbench.close')"
          @click="$emit('cancel')"
        >
          <CloseOutlined />
        </a-button>
        <WorkbenchBackButton
          v-else
          ref="closeButton"
          :label="t('workbench.back')"
          @click="$emit('cancel')"
        />
        <strong>{{ title }}</strong>
      </header>
      <p v-if="loading && targetType === 'internal'" role="status"><WorkbenchLoading /></p>
      <div v-if="issue && targetType === 'internal'" class="issue" role="alert">
        {{ t('workbench.transferLoadFailed') }}
        <a-button type="text" @click="loadSkillsets">{{
          t('workbench.transferRetry')
        }}</a-button>
      </div>
      <form @submit.prevent="confirm">
        <div class="transfer-fields">
          <template v-if="voice && !supervised">
            <label for="iframe-transfer-target">{{
              consult ? t('workbench.consultTarget') : t('workbench.voiceTransferTarget')
            }}</label>
            <a-select
              :list-height="192"
              id="iframe-transfer-target"
              v-model:value="targetType"
              :disabled="busy"
              :options="[
                { value: 'internal', label: t('workbench.voiceTransferInternal') },
                { value: 'external', label: t('workbench.voiceTransferExternal') },
              ]"
              :get-popup-container="popupContainer"
            />
          </template>
          <template v-if="targetType === 'internal'">
            <label for="iframe-transfer-skillset">{{ t('workbench.skillset') }}</label>
            <a-select
              :list-height="192"
              id="iframe-transfer-skillset"
              :value="skillsetId || undefined"
              :placeholder="t('workbench.selectTransferSkillset')"
              :options="skillsets.map((item) => ({ value: String(item.id), label: item.name }))"
              :disabled="loading || busy || !!issue"
              :get-popup-container="popupContainer"
              show-search
              allow-clear
              option-filter-prop="label"
              @change="skillsetId = $event || ''"
            />
            <label for="iframe-transfer-agent">{{
              consult || supervised ? t('workbench.consultAgent') : t('workbench.transferAgent')
            }}</label>
            <a-select
              :list-height="192"
              id="iframe-transfer-agent"
              :value="agentId || undefined"
              :placeholder="t('workbench.selectTransferAgent')"
              :options="
                agents.map((item) => ({
                  value: String(item.id),
                  label: item.nick_name || item.user_name,
                }))
              "
              :disabled="!skillsetId || loadingAgents || busy || !!agentIssue"
              :get-popup-container="popupContainer"
              show-search
              allow-clear
              option-filter-prop="label"
              @change="agentId = $event || ''"
            />
            <p v-if="loadingAgents" role="status"><WorkbenchLoading /></p>
            <div v-if="agentIssue" class="issue" role="alert">
              {{ t('workbench.transferLoadFailed') }}
              <a-button type="text" @click="loadAgents">{{
                t('workbench.transferRetry')
              }}</a-button>
            </div>
          </template>
          <template v-else>
            <label for="iframe-transfer-external">{{ t('workbench.voiceTransferExternal') }}</label>
            <a-input
              id="iframe-transfer-external"
              v-model:value="externalNumber"
              type="tel"
              maxlength="33"
              :disabled="busy"
            />
            <label for="iframe-transfer-route">{{ t('workbench.outboundRoute') }}</label>
            <a-select
              :list-height="192"
              id="iframe-transfer-route"
              v-model:value="routeId"
              :options="externalRoutes"
              :disabled="busy || externalLoading || externalIssue"
              :placeholder="t('workbench.outboundRoute')"
              :get-popup-container="popupContainer"
            />
            <template v-if="routeId === '0'">
              <label for="iframe-transfer-caller">{{ t('workbench.outboundNumber') }}</label>
              <a-select
                :list-height="192"
                id="iframe-transfer-caller"
                v-model:value="numberId"
                :options="numberOptions"
                :disabled="busy || externalLoading || externalIssue"
                :placeholder="t('workbench.outboundNumber')"
                :get-popup-container="popupContainer"
              />
            </template>
            <p v-if="externalLoading" role="status"><WorkbenchLoading /></p>
            <p v-if="externalIssue" class="issue" role="alert">
              {{ t('workbench.transferLoadFailed') }}
              <a-button type="text" @click="loadExternal">{{
                t('workbench.retry')
              }}</a-button>
            </p>
          </template>
          <p v-if="supervised" class="supervised-transfer-hint">
            <InfoCircleOutlined aria-hidden="true" />
            <span>{{ t('workbench.supervisedTransferHint') }}</span>
          </p>
          <p v-if="submitIssue" class="issue" role="alert">
            {{ consult ? t('workbench.consultFailed') : t('workbench.transferFailed') }}
          </p>
        </div>
        <footer>
          <a-button type="text" class="cancel" @click="$emit('cancel')">
            {{ t('workbench.cancel') }}
          </a-button>
          <a-button type="text" html-type="submit" class="confirm" :disabled="!canSubmit">
            {{ supervised ? t('workbench.startSupervisedTransfer') : title }}
          </a-button>
        </footer>
      </form>
    </section>
  </div>
</template>
<script>
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Input, Button, Select } from 'ant-design-vue';
import { CloseOutlined, InfoCircleOutlined } from '@ant-design/icons-vue';
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';

const { t } = i18n.global;

export default {
  name: 'IframeTransferConversation',
  components: {
    AInput: Input,
    AButton: Button,
    WorkbenchBackButton,
    WorkbenchLoading,
    CloseOutlined,
    InfoCircleOutlined,
    ASelect: Select,
  },
  props: {
    fetchSkillsets: { type: Function, required: true },
    fetchAgents: { type: Function, required: true },
    submit: { type: Function, required: true },
    voice: { type: Boolean, default: false },
    consult: { type: Boolean, default: false },
    supervised: Boolean,
    currentAgentId: { type: [String, Number], default: '' },
    fetchRoutes: { type: Function, default: null },
    fetchNumbers: { type: Function, default: null },
  },
  emits: ['cancel'],
  setup(props) {
    const title = computed(() => t(props.supervised ? 'workbench.supervisedTransfer' :
      props.consult ? 'workbench.consult' : 'workbench.transfer'));
    const skillsets = ref([]);
    const agents = ref([]);
    const skillsetId = ref('');
    const agentId = ref('');
    const loading = ref(false);
    const loadingAgents = ref(false);
    const busy = ref(false);
    const issue = ref(false);
    const agentIssue = ref(false);
    const submitIssue = ref(false);
    const closeButton = ref(null);
    const targetType = ref('internal');
    const externalNumber = ref('');
    const externalRoutes = ref([]);
    const externalNumbers = ref([]);
    const routeId = ref(undefined);
    const numberId = ref(undefined);
    const externalLoading = ref(false);
    const externalIssue = ref(false);
    let externalGeneration = 0;
    const numberOptions = computed(() =>
      externalNumbers.value.map((item) => ({
        value: String(item.id),
        label:
          Number(item.id) === 0 || Number(item.type) === -1
            ? t('workbench.outboundRandom')
            : item.number,
      }))
    );
    const canSubmit = computed(() => {
      if (busy.value) return false;
      if (targetType.value === 'internal')
        return (
          (!(props.consult || props.supervised) ||
            !!agents.value.find((item) => String(item.id) === agentId.value)?.user_id) &&
          !!skillsetId.value &&
          !loading.value &&
          !loadingAgents.value &&
          !issue.value &&
          !agentIssue.value
        );
      return (
        props.voice && !props.supervised &&
        !externalLoading.value &&
        !externalIssue.value &&
        /^\+?\d{1,32}$/.test(externalNumber.value.trim()) &&
        externalRoutes.value.some((item) => item.value === routeId.value) &&
        (routeId.value !== '0' ||
          externalNumbers.value.some((item) => String(item.id) === numberId.value))
      );
    });
    let generation = 0;
    let disposed = false;
    let previousFocus;
    function records(response) {
      if (response?.data?.code !== 0 || !Array.isArray(response.data.data?.records))
        throw new Error('Invalid candidates');
      return response.data.data.records;
    }
    async function loadSkillsets() {
      loading.value = true;
      issue.value = false;
      try {
        const items = records(await props.fetchSkillsets());
        if (!disposed) skillsets.value = items;
      } catch (_) {
        if (!disposed) {
          skillsets.value = [];
          issue.value = true;
        }
      } finally {
        if (!disposed) loading.value = false;
      }
    }
    async function loadAgents() {
      const attempt = ++generation;
      agentId.value = '';
      agents.value = [];
      agentIssue.value = false;
      submitIssue.value = false;
      if (!skillsetId.value) {
        loadingAgents.value = false;
        return;
      }
      loadingAgents.value = true;
      try {
        const items = records(await props.fetchAgents(skillsetId.value));
        if (!disposed && attempt === generation) {
          agents.value = props.supervised
            ? items.filter(agent => agent.user_id && String(agent.user_id) !== String(props.currentAgentId))
            : items;
        }
      } catch (_) {
        if (!disposed && attempt === generation) agentIssue.value = true;
      } finally {
        if (!disposed && attempt === generation) loadingAgents.value = false;
      }
    }
    watch(skillsetId, loadAgents);
    async function loadExternal() {
      const attempt = ++externalGeneration;
      externalLoading.value = true;
      externalIssue.value = false;
      try {
        const [routes, numbers] = await Promise.all([props.fetchRoutes(), props.fetchNumbers()]);
        if (disposed || attempt !== externalGeneration) return;
        if (
          routes?.data?.code !== 0 ||
          numbers?.data?.code !== 0 ||
          !Array.isArray(routes.data.data) ||
          !Array.isArray(numbers.data.data)
        )
          throw new Error('Invalid options');
        externalNumbers.value = numbers.data.data;
        externalRoutes.value = routes.data.data
          .filter((item) => item.name !== null)
          .map((item) => ({ value: String(item.id), label: item.name }));
        if (
          externalNumbers.value.length &&
          !externalRoutes.value.some((item) => item.value === '0')
        ) {
          externalRoutes.value.push({ value: '0', label: t('workbench.outboundDefault') });
        }
      } catch (_) {
        if (!disposed && attempt === externalGeneration) externalIssue.value = true;
      } finally {
        if (!disposed && attempt === externalGeneration) externalLoading.value = false;
      }
    }
    watch(targetType, (value) => {
      generation++;
      externalGeneration++;
      agentId.value = '';
      skillsetId.value = '';
      agents.value = [];
      loadingAgents.value = false;
      agentIssue.value = false;
      submitIssue.value = false;
      externalNumber.value = '';
      routeId.value = undefined;
      numberId.value = undefined;
      if (value === 'external') loadExternal();
    });
    watch(routeId, (value) => {
      numberId.value =
        value === '0' && externalNumbers.value.length
          ? String(externalNumbers.value[0].id)
          : undefined;
    });
    async function confirm() {
      if (!canSubmit.value) return;
      const agent = agents.value.find((item) => String(item.id) === agentId.value);
      if (targetType.value === 'internal' && agentId.value && !agent) return;
      let target = { skillset_id: skillsetId.value, agent };
      if (targetType.value === 'external') {
        const number = externalNumbers.value.find((item) => String(item.id) === numberId.value);
        target = {
          targetType: 'external',
          routeId: routeId.value,
          externalNumber: externalNumber.value.trim(),
        };
        if (
          routeId.value === '0' &&
          number &&
          Number(number.id) !== 0 &&
          Number(number.type) !== -1
        )
          target.outCallerNumber = number.number;
      }
      busy.value = true;
      submitIssue.value = false;
      try {
        const sent = await props.submit(target);
        if (!disposed && !sent) submitIssue.value = true;
      } catch (_) {
        if (!disposed) submitIssue.value = true;
      } finally {
        if (!disposed) busy.value = false;
      }
    }
    onMounted(() => {
      previousFocus = document.activeElement;
      nextTick(() => (closeButton.value?.$el || closeButton.value)?.focus({ preventScroll: true }));
      loadSkillsets();
    });
    onBeforeUnmount(() => {
      disposed = true;
      generation++;
      externalGeneration++;
      previousFocus?.focus?.({ preventScroll: true });
    });
    const popupContainer = (trigger) => trigger.closest('.workbench') || trigger.parentElement;
    return {
      t,
      title,
      popupContainer,
      targetType,
      externalNumber,
      externalRoutes,
      routeId,
      numberId,
      numberOptions,
      externalLoading,
      externalIssue,
      canSubmit,
      loadExternal,
      skillsets,
      agents,
      skillsetId,
      agentId,
      loading,
      loadingAgents,
      busy,
      issue,
      agentIssue,
      submitIssue,
      closeButton,
      loadSkillsets,
      loadAgents,
      confirm,
    };
  },
};
</script>
<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();
.supervised-transfer-hint {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 4px 0 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: #f4f6f8;
  color: #475467;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  :deep(.anticon) { flex: none; margin-top: 2px; }
}

.transfer-backdrop {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  align-items: stretch;
  background: #f7faf8;
}
.transfer-panel {
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #f7faf8;
  color: #18372e;
  font-size: 12px;
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 56px;
    padding: 6px 12px;
    background: #fff;
    border-bottom: 1px solid #e5eee9;
    font-size: 13px;
  }
  button:not(.workbench-back-button) {
    min-height: 40px;
    border: 0;
    border-radius: 10px;
    padding: 8px 12px;
    cursor: pointer;
    font: inherit;
  }
  form {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    padding: 14px;
    overflow: auto;
  }
  .transfer-fields {
    padding: 14px;
    min-width: 0;
    background: #fff;
    border: 1px solid #e8f0ec;
    border-radius: 15px;
    :deep(.ant-select) {
      display: block;
      width: 100%;
      min-width: 0;
    }
    :deep(.ant-select-single .ant-select-selector) {
      min-height: 40px;
      border-color: #d6e5dc;
      border-radius: 9px;
    }
    :deep(.ant-select-single .ant-select-selection-item),
    :deep(.ant-select-single .ant-select-selection-placeholder) {
      line-height: 38px;
    }
  }
  header button:not(.workbench-back-button) {
    display: grid;
    place-items: center;
    background: transparent;
    color: #71867c;
  }
  label {
    display: block;
    margin: 12px 0 6px;
  }
  input {
    width: 100%;
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid #dfeae4;
    border-radius: 9px;
    font: inherit;
    color: inherit;
  }

  :disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .issue {
    margin-top: 8px;
    color: #b54343;
    button {
      background: #fff0ef;
      color: inherit;
    }
  }
  footer {
    display: flex;
    gap: 8px;
    margin-top: auto;
    padding-top: 16px;
    button {
      flex: 1;
    }
  }
  .cancel {
    background: #edf7f2;
    color: #31594a;
  }
  .confirm {
    background: #18b778;
    color: #fff;
  }
}
.transfer-backdrop:not(.voice-target-sheet) {
  .transfer-panel > p,
  .transfer-panel > .issue {
    flex: none;
    margin: 8px 14px 0;
  }
  form {
    padding: 14px 0 0;
    overflow: hidden;
  }
  .transfer-fields {
    margin: 0 14px 12px;
    overflow-y: auto;
    overscroll-behavior: contain;
    label:first-child { margin-top: 0; }
  }
  footer {
    flex: none;
    padding: 10px 14px max(10px, env(safe-area-inset-bottom));
    border-top: 1px solid #e5eee9;
    background: #fff;
    button { min-height: 44px; }
  }
}
.voice-target-sheet {
  align-items: flex-end;
  background: rgba(16, 41, 32, 0.32);
  .transfer-panel {
    height: auto;
    max-height: ~'min(85%, 560px)';
    border-radius: 20px 20px 0 0;
    background: #fff;
  }
  .sheet-handle {
    flex: none;
    width: 42px;
    height: 4px;
    margin: 12px auto 0;
    border-radius: 4px;
    background: #d5e0da;
  }
  header {
    flex: none;
    min-height: 48px;
    padding: 6px 16px 10px;
    border: 0;
    strong {
      flex: 1;
      order: 1;
    }
    button {
      order: 2;
      width: 36px;
      min-height: 36px;
      padding: 0;
    }
  }
  > .transfer-panel > p,
  > .transfer-panel > .issue {
    flex: none;
    margin: 4px 16px 8px;
  }
  form {
    flex: 0 1 auto;
    padding: 0;
    overflow: hidden;
  }
  .transfer-fields {
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 16px 16px;
    border: 0;
    border-radius: 0;
    label {
      margin: 10px 0 5px;
      color: #567568;
    }
    label:first-child {
      margin-top: 0;
    }
    :deep(.ant-select-single .ant-select-selector) {
      min-height: 38px;
    }
    :deep(.ant-select-single .ant-select-selection-item),
    :deep(.ant-select-single .ant-select-selection-placeholder) {
      line-height: 36px;
    }
  }
  footer {
    flex: none;
    margin-top: 0;
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
    border-top: 1px solid #e5eee9;
    background: #fff;
  }
}
.voice-target-sheet.iframe-target-enter-active,
.voice-target-sheet.iframe-target-leave-active {
  transition: background-color 0.22s ease;
  .transfer-panel {
    transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
}
.voice-target-sheet.iframe-target-enter-from,
.voice-target-sheet.iframe-target-leave-to {
  background-color: transparent;
  pointer-events: none;
  .transfer-panel {
    transform: translateY(100%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .voice-target-sheet.iframe-target-enter-active,
  .voice-target-sheet.iframe-target-leave-active {
    transition-duration: 0.01ms;
    .transfer-panel {
      transition-duration: 0.01ms;
    }
  }
}
</style>
