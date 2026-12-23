<template>
  <div ref="root" class="compose-tools" role="toolbar" :aria-label="label" @keydown.esc.stop="close">
    <template v-if="portal">
      <span v-for="item in items" :key="item" class="composer-tool-host" :class="{ parked: hidden.includes(item) }">
        <Teleport :to="portal" :disabled="!hidden.includes(item)">
          <span :ref="element => observeItem(item, element)" class="composer-tool" :style="{ order: items.indexOf(item) }">
            <slot :name="item" />
          </span>
        </Teleport>
      </span>
    </template>
    <Popover v-if="hidden.length" v-model:open="open" trigger="click" placement="topRight" :get-popup-container="container">
      <template #content>
        <div :ref="setMenu" role="toolbar" class="composer-more-tools" :aria-label="label"
          @keydown.esc.stop="close" @click="closeAfterAction" />
      </template>
      <a-button ref="trigger" type="text" class="composer-more-trigger" :aria-label="label" :title="label"
        :aria-expanded="open"><EllipsisOutlined /></a-button>
    </Popover>
    <span ref="trailing" class="composer-tools-trailing"><slot name="trailing" /></span>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { Popover } from 'ant-design-vue';
import { EllipsisOutlined } from '@ant-design/icons-vue';

const props = defineProps({ items: { type: Array, required: true }, label: { type: String, required: true } });
const root = ref(null), trailing = ref(null), trigger = ref(null), portal = shallowRef(null);
const hidden = shallowRef([]), open = ref(false);
const elements = new Map(), widths = new Map();
const moreWidth = 28;
let observer, frame;

function measure() {
  frame = null;
  const gap = Number.parseFloat(getComputedStyle(root.value).columnGap) || 0;
  for (const [item, element] of elements) {
    const width = element.getBoundingClientRect().width;
    if (width > 0) widths.set(item, width);
  }
  const trailingWidth = trailing.value.getBoundingClientRect().width;
  const used = count => props.items.slice(0, count).reduce((width, item) => width + (widths.get(item) || 0), 0) +
    Math.max(0, count - 1) * gap + (trailingWidth ? trailingWidth + gap : 0);
  let visibleCount = props.items.length;
  if (used(visibleCount) > root.value.clientWidth) {
    while (visibleCount > 2 && used(visibleCount) + moreWidth + gap > root.value.clientWidth) visibleCount--;
  }
  const next = props.items.slice(visibleCount);
  if (next.join('|') !== hidden.value.join('|')) hidden.value = next;
  if (!next.length) open.value = false;
}

function schedule() {
  if (frame == null) frame = requestAnimationFrame(measure);
}

function observeItem(item, element) {
  const previous = elements.get(item);
  if (previous === element) return;
  if (previous) observer.unobserve(previous);
  if (element) { elements.set(item, element); observer.observe(element); }
  else { elements.delete(item); widths.delete(item); }
  schedule();
}

function setMenu(element) { if (element) element.appendChild(portal.value); }
function close() {
  if (!open.value) return;
  open.value = false;
  nextTick(() => trigger.value?.$el?.focus({ preventScroll: true }));
}
function closeAfterAction(event) { if (event.target.closest('button:enabled')) close(); }
const container = () => root.value?.closest('.workbench') || document.body;

onMounted(() => {
  observer = new ResizeObserver(schedule);
  observer.observe(root.value);
  observer.observe(trailing.value);
  portal.value = document.createElement('div');
  portal.value.style.display = 'contents';
});
watch(() => props.items.join('|'), schedule);
onBeforeUnmount(() => { observer?.disconnect(); cancelAnimationFrame(frame); });
onUnmounted(() => { cancelAnimationFrame(frame); portal.value?.remove(); });
</script>

<style scoped>
.compose-tools { position: relative; display: flex; align-items: center; gap: 4px; min-width: 0; }
.composer-tool-host, .composer-tool { display: inline-flex; flex: none; align-items: center; gap: 4px; white-space: nowrap; }
.composer-tool-host.parked { position: absolute; visibility: hidden; pointer-events: none; }
.composer-tools-trailing { display: inline-flex; flex: none; align-items: center; margin-left: auto; }
.composer-tools-trailing:empty { display: none; }
.composer-more-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; max-width: min(248px, calc(100vw - 48px)); }
.composer-tool :deep(.composer-action), .composer-more-trigger.ant-btn { display: inline-flex; align-items: center;
  justify-content: center; flex: none; width: 28px; min-width: 28px; height: 28px; padding: 4px;
  color: #42665a; border-radius: 6px; }
.composer-tool :deep(.composer-action .anticon) { font-size: 15px; }
.composer-tool :deep(.composer-faq) { width: auto; font-size: 12px; }
.composer-tool :deep(.composer-retry) { width: auto; }
</style>
