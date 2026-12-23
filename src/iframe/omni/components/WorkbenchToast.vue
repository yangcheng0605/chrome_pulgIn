<template>
  <div v-if="content" class="workbench-toast" :class="`workbench-toast--${type}`"
    :role="type === 'error' ? 'alert' : 'status'" :aria-live="type === 'error' ? 'assertive' : 'polite'">
    <component :is="statusIcons[type]" class="toast-icon" aria-hidden="true" />
    <span class="toast-content">{{ content }}</span>
    <button v-if="sticky" type="button" :aria-label="closeLabel" @click="close">
      <CloseOutlined aria-hidden="true" />
    </button>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue';
import { CheckCircleFilled, CloseCircleFilled, CloseOutlined, ExclamationCircleFilled, InfoCircleFilled } from '@ant-design/icons-vue';

defineProps({ closeLabel: { type: String, required: true } });
const statusIcons = {
  success: CheckCircleFilled, warning: ExclamationCircleFilled, error: CloseCircleFilled, info: InfoCircleFilled,
};
const content = ref('');
const type = ref('success');
const sticky = ref(false);
let timer;

function close() {
  clearTimeout(timer);
  content.value = '';
}

function show(text, kind = 'success', duration = 3000) {
  close();
  type.value = Object.hasOwn(statusIcons, kind) ? kind : 'success';
  content.value = text;
  sticky.value = duration === 0;
  if (!sticky.value) timer = setTimeout(close, duration);
}

onBeforeUnmount(close);
defineExpose({ show });
</script>

<style scoped>
.workbench-toast {
  position: absolute;
  z-index: 1200;
  top: calc(16px + env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: min(320px, calc(100% - 32px));
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid rgba(255, 255, 255, .12);
  border-radius: 8px;
  background: rgba(32, 33, 36, .9);
  color: #fff;
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, .14);
  pointer-events: none;
  font-size: 13px;
  line-height: 1.5;
}
.toast-content { flex: 1; min-width: 0; overflow-wrap: anywhere; text-align: left; }
.toast-icon { flex: none; font-size: 16px; line-height: 1; }
.workbench-toast button {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  pointer-events: auto;
  opacity: .75;
}
.workbench-toast button:hover, .workbench-toast button:focus-visible { opacity: 1; background: rgba(255, 255, 255, .12); }
.workbench-toast--info .toast-icon { color: #91caff; }
.workbench-toast--success .toast-icon { color: #95de64; }
.workbench-toast--warning .toast-icon { color: #ffd666; }
.workbench-toast--error .toast-icon { color: #ffa39e; }
</style>
