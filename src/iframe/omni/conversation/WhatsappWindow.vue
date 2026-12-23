<template>
  <Popover placement="bottomRight" :trigger="['hover', 'click', 'focus']" :get-popup-container="container">
    <template #content>
      <div class="window-hint">
        <strong class="window-status">{{ statusText }}</strong>
        <span>{{ t('workbench.whatsappWindow.rule') }}</span>
        <a-button v-if="state.status === 'failed'" type="text" class="window-retry" @click="$emit('retry')">
          {{ t('workbench.retry') }}
        </a-button>
      </div>
    </template>
    <a-button type="text" class="whatsapp-window" :data-window-status="state.status" :aria-label="statusText">
      <WorkbenchLoading v-if="state.status === 'loading'" />
      <QuestionCircleOutlined v-else-if="['idle', 'failed'].includes(state.status)" aria-hidden="true" />
      <ClockCircleOutlined v-else aria-hidden="true" />
    </a-button>
  </Popover>
</template>

<script setup>
import { computed } from 'vue';
import { Popover } from 'ant-design-vue';
import { ClockCircleOutlined, QuestionCircleOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';

const props = defineProps({ state: { type: Object, required: true } });
defineEmits(['retry']);
const { t } = i18n.global;
const statusText = computed(() => {
  const seconds = props.state.remaining;
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
  return t('workbench.whatsappWindow.' + props.state.status, { time });
});
const container = node => node.closest('.context-info') || node.parentElement;
</script>

<style scoped>
.whatsapp-window.ant-btn { display: inline-grid; place-items: center; width: 24px; height: 24px; padding: 0;
  color: #65796e; }
.whatsapp-window[data-window-status='open'] { color: #008957; }
.whatsapp-window[data-window-status='closed'] { color: #965e27; }
.window-hint { display: grid; gap: 6px; max-width: min(190px, calc(100vw - 56px)); font-size: 12px; line-height: 1.6; }
.window-retry.ant-btn { justify-self: start; height: auto; padding: 2px 6px; color: #008957; }
</style>
