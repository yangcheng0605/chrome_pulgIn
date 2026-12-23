<template>
  <div ref="root" class="agent-status-control" @focusout="dismissOnBlur"
    @keydown.tab="leaveByTab" @keydown.enter="ignoreRepeatedEnter">
    <button ref="trigger" type="button" class="agent-picker" :aria-label="label ? `${label} · ${title}` : title"
      :aria-disabled="disabled" aria-haspopup="menu" :aria-controls="menuOpen ? 'omni-agent-status-items' : undefined" :aria-expanded="menuOpen"
      @click="toggleMenu" @keydown.down.prevent="openMenu(0)" @keydown.up.prevent="openMenu(-1)"
      @keydown.esc="escapeTrigger">
      <span class="status-dot" aria-hidden="true" />
      <span class="agent-status-label">{{ label }}</span>
      <DownOutlined class="status-arrow" aria-hidden="true" />
    </button>
    <div v-if="menuOpen" class="omni-agent-status-menu">
      <div id="omni-agent-status-items" ref="mainList" class="status-main" role="menu" :aria-label="title"
        @keydown="onMenuKey($event, false)">
        <button v-for="item in items" :key="item.status" type="button" tabindex="-1" :data-status="item.status"
          :role="item.type === 'group' ? 'menuitem' : 'menuitemradio'"
          :aria-checked="item.type === 'option' ? isSelected(item) : undefined"
          :aria-haspopup="item.type === 'group' ? 'menu' : undefined"
          :aria-expanded="item.type === 'group' ? activeGroup?.status === item.status : undefined"
          :aria-controls="activeGroup?.status === item.status ? 'omni-agent-status-reasons' : undefined"
          @mouseenter="hoverItem(item, $event)" @click="chooseItem(item)">
          <span class="status-dot" aria-hidden="true" :style="{ color: item.color === 'yellow' ? '#e2a920' : item.color || '#8b9e94' }" />
          <span class="status-name">{{ item.name }}</span>
          <RightOutlined v-if="item.type === 'group'" class="status-arrow" aria-hidden="true" />
        </button>
      </div>
      <div v-if="activeGroup" id="omni-agent-status-reasons" ref="reasonList" class="status-reasons"
        role="menu" :aria-label="activeGroup.name" @keydown="onMenuKey($event, true)">
        <button v-for="item in activeGroup.options" :key="item.reasonCode" type="button" tabindex="-1"
          role="menuitemradio" :aria-checked="isSelected(item)" @click="chooseItem(item)">
          <span class="status-name">{{ item.name }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { DownOutlined, RightOutlined } from '@ant-design/icons-vue';

const props = defineProps({
  items: { type: Array, required: true },
  title: { type: String, required: true },
  label: { type: String, required: true },
  status: Object,
  disabled: Boolean,
  selectionBlocked: Boolean,
});
const emit = defineEmits(['select']);
const root = ref(null);
const trigger = ref(null);
const mainList = ref(null);
const reasonList = ref(null);
const menuOpen = ref(false);
const groupStatus = ref('');
const activeGroup = computed(() => props.items.find(item => item.type === 'group' && item.status === groupStatus.value));

function isSelected(item) {
  if (props.status?.status !== item.status) return false;
  const code = props.status.status_reason_code;
  return String(item.reasonCode) === String(item.status === 'READY' && !Number(code) ? 67 : code);
}

function buttonsIn(container) { return Array.from(container?.querySelectorAll('button') || []); }

async function openMenu(position) {
  if (props.disabled) return;
  menuOpen.value = true;
  await nextTick();
  buttonsIn(mainList.value).at(position)?.focus();
}

function closeMenu(restoreFocus = false) {
  menuOpen.value = false;
  groupStatus.value = '';
  if (restoreFocus) trigger.value?.focus();
}

function toggleMenu() {
  if (menuOpen.value) closeMenu();
  else void openMenu(0);
}

function escapeTrigger(event) {
  if (!menuOpen.value) return;
  event.stopPropagation();
  closeMenu();
}

function leaveByTab() { if (menuOpen.value) closeMenu(true); }

function ignoreRepeatedEnter(event) { if (event.repeat) event.preventDefault(); }

function dismissOnBlur(event) {
  if (menuOpen.value && !root.value?.contains(event.relatedTarget)) closeMenu();
}

function hoverItem(item, event) {
  const nextGroup = item.type === 'group' ? item.status : '';
  if (nextGroup !== groupStatus.value && reasonList.value?.contains(document.activeElement)) event.currentTarget.focus();
  groupStatus.value = nextGroup;
}

async function chooseItem(item) {
  if (props.disabled) return;
  if (item.type === 'group') {
    groupStatus.value = item.status;
    await nextTick();
    buttonsIn(reasonList.value)[0]?.focus();
    return;
  }
  if (props.selectionBlocked || !isSelected(item)) emit('select', item);
  if (props.selectionBlocked) return;
  closeMenu(true);
}

function onMenuKey(event, inReasons) {
  const items = buttonsIn(event.currentTarget);
  const focused = items.indexOf(event.target);
  if (focused < 0) return;
  const positions = {
    ArrowDown: (focused + 1) % items.length, ArrowUp: (focused - 1 + items.length) % items.length,
    Home: 0, End: items.length - 1,
  };
  if (Object.hasOwn(positions, event.key)) {
    event.preventDefault();
    items[positions[event.key]].focus();
  } else if (event.key === 'Escape' || (inReasons && event.key === 'ArrowLeft')) {
    event.preventDefault();
    event.stopPropagation();
    if (inReasons) {
      const parent = buttonsIn(mainList.value).find(button => button.dataset.status === groupStatus.value);
      groupStatus.value = '';
      parent?.focus();
    } else closeMenu(true);
  } else if (!inReasons && event.key === 'ArrowRight' && props.items[focused]?.type === 'group') {
    event.preventDefault();
    void chooseItem(props.items[focused]);
  }
}

watch(() => props.disabled, disabled => { if (disabled && menuOpen.value) closeMenu(true); });
watch(menuOpen, (open, _, onCleanup) => {
  if (!open) return;
  const dismissOutside = event => { if (!root.value?.contains(event.target)) closeMenu(); };
  document.addEventListener('pointerdown', dismissOutside);
  onCleanup(() => document.removeEventListener('pointerdown', dismissOutside));
});
</script>

<style scoped>
.agent-status-control { position: relative; min-width: 0; max-width: 100%; }
.agent-picker {
  display: flex; align-items: center; min-height: 28px; max-width: 100%; gap: 5px; padding: 0 4px 0 0;
  border: 0; border-radius: 6px; color: inherit; background: transparent; cursor: pointer; font: inherit;
}
.agent-picker[aria-disabled='true'] { opacity: .55; cursor: not-allowed; }
.agent-status-label, .status-name { min-width: 0; overflow-wrap: anywhere; }
.status-dot { flex: 0 0 6px; width: 6px; height: 6px; background: currentColor; border-radius: 50%; }
.status-arrow { flex: none; margin-inline-start: auto; font-size: 9px; color: var(--omni-muted); }
.omni-agent-status-menu {
  position: absolute; z-index: 20; top: 100%; inset-inline-start: -46px; display: grid;
  width: min(290px, calc(100vw - 40px)); grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; align-items: start;
}
.status-main, .status-reasons {
  min-width: 0; max-height: min(240px, 45dvh); overflow: auto; padding: 5px; border: 1px solid var(--omni-line);
  border-radius: 12px; background: #fff; box-shadow: 0 10px 24px rgba(29, 67, 52, .16);
}
.omni-agent-status-menu button {
  display: flex; align-items: center; gap: 6px; width: 100%; min-height: 36px; padding: 6px 8px;
  border: 0; border-radius: 7px; background: transparent; color: var(--omni-muted); cursor: pointer;
  font: inherit; text-align: start; white-space: normal;
}
.omni-agent-status-menu button:hover, .omni-agent-status-menu button[aria-expanded='true'],
.omni-agent-status-menu button[aria-checked='true'] { background: var(--omni-tint); color: var(--omni-accent); }
</style>
