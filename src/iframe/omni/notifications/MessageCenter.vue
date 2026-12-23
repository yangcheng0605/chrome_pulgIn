<template>
  <section ref="panel" class="message-center" role="dialog" aria-modal="true"
    :aria-label="t('messageCenter.title')" @keydown="handleKeydown">
    <header>
      <WorkbenchBackButton ref="back" :label="t('messageCenter.close')" @click="emit('close')" />
      <strong>{{ t('messageCenter.title') }}</strong>
      <a-button type="text" class="notice-export" :disabled="!messages.length || !isCurrent()"
        :loading="exporting" :aria-label="t('messageCenter.export')" :title="t('messageCenter.export')"
        @click="exportAll">
        <DownloadOutlined aria-hidden="true" />
      </a-button>
    </header>
    <div class="notice-filters">
      <a-select v-model:value="categories" class="notice-category" mode="multiple" allow-clear
        :max-tag-count="1" :options="categoryOptions" :list-height="192" :get-popup-container="popupContainer"
        :aria-label="t('messageCenter.categoryFilter')" :placeholder="t('messageCenter.categoryFilter')" />
      <a-select v-model:value="sources" class="notice-source" mode="multiple" allow-clear
        :max-tag-count="1" :options="sourceOptions" :list-height="192" :get-popup-container="popupContainer"
        :aria-label="t('messageCenter.sourceFilter')" :placeholder="t('messageCenter.sourceFilter')" />
    </div>
    <p class="notice-scope">{{ t('messageCenter.scope') }}</p>
    <div ref="list" class="notice-list">
      <a-empty v-if="!filtered.length" :description="t('workbench.notificationsEmpty')" />
      <article v-for="item in pageItems" :key="item.id" class="notice-card">
        <div class="notice-meta">
          <span class="notice-level" :class="'level-' + levelKey(item.level)">{{ formatLevel(item.level) }}</span>
          <span>{{ formatMessageSource(item.source) }}</span>
          <span v-if="item.count > 1">×{{ item.count }}</span>
          <time>{{ formatTime(item.time) }}</time>
        </div>
        <p class="notice-content">{{ item.content || item.title || t('messageCenter.objectMessage') }}</p>
        <p v-if="item.traceId" class="notice-trace">{{ t('messageCenter.traceId') }}: {{ item.traceId }}</p>
        <details v-if="item.detailsRaw && typeof item.detailsRaw === 'object'">
          <summary>{{ t('workbench.notificationDetails') }}</summary>
          <pre>{{ JSON.stringify(item.detailsRaw, null, 2) }}</pre>
        </details>
      </article>
    </div>
    <footer v-if="filtered.length > pageSize">
      <a-pagination v-model:current="page" :page-size="pageSize" :total="filtered.length"
        :show-size-changer="false" :aria-label="t('messageCenter.pagination')" simple />
    </footer>
  </section>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { DownloadOutlined } from '@ant-design/icons-vue';
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';
import i18n from '../i18n_config';
import { filterMessageCenter, formatMessageSource, formatMessageTime, messageCategories, messageSources } from './presentation.mjs';
import { exportMessageWorkbook } from './export.mjs';

const props = defineProps({
  messages: { type: Array, default: () => [] },
  timeZone: { type: String, required: true },
  isCurrent: { type: Function, required: true },
});
const emit = defineEmits(['close']);
const { t, te } = i18n.global;
const showToast = inject('omniToast');
const panel = ref(null);
const list = ref(null);
const back = ref(null);
const categories = ref([]);
const sources = ref([]);
const page = ref(1);
const pageSize = 10;
const exporting = ref(false);
const previous = document.activeElement;
let disposed = false;

const popupContainer = () => panel.value;
const categoryOptions = computed(() => messageCategories.map(value => ({ value, label: t('messageCenter.category.' + value) })));
const sourceOptions = messageSources.map(value => ({ value, label: formatMessageSource(value) }));
const filtered = computed(() => filterMessageCenter(props.messages, categories.value, sources.value));
const pageItems = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const formatTime = value => formatMessageTime(value, props.timeZone);
const levelKey = level => ['error', 'warn', 'info', 'critical'].includes(level) ? level : 'info';
const formatLevel = level => {
  const key = 'messageCenter.level.' + level;
  return te(key) ? t(key) : String(level || '').toUpperCase();
};

function handleKeydown(event) {
  if (event.key === 'Escape' && !panel.value?.querySelector('.ant-select-open')) {
    event.stopPropagation();
    emit('close');
  }
  if (event.key !== 'Tab' || !panel.value) return;
  const controls = [...panel.value.querySelectorAll('button, input, summary, [tabindex="0"]')]
    .filter(item => !item.disabled && item.tabIndex >= 0 && item.getClientRects().length > 0);
  const end = event.shiftKey ? controls[0] : controls.at(-1);
  if (document.activeElement !== end) return;
  event.preventDefault();
  (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
}

async function exportAll() {
  const isActive = () => !disposed && props.isCurrent();
  if (exporting.value || !props.messages.length || !isActive()) return;
  exporting.value = true;
  try {
    const headers = ['time', 'levelLabel', 'source', 'content', 'traceId', 'count']
      .map(key => t('messageCenter.' + key)).concat(t('workbench.notificationDetails'));
    const exported = await exportMessageWorkbook({
      messages: props.messages, headers, formatTime, formatLevel, formatSource: formatMessageSource, isActive,
    });
    if (exported && isActive()) showToast(t('messageCenter.exportSuccess'), 'success');
  } catch (_) {
    if (isActive()) showToast(t('messageCenter.exportFailed'), 'error');
  } finally {
    if (!disposed) exporting.value = false;
  }
}

watch([categories, sources], () => { page.value = 1; });
watch(() => filtered.value.length, length => {
  page.value = Math.min(page.value, Math.max(1, Math.ceil(length / pageSize)));
});
watch([page, categories, sources], () => { if (list.value) list.value.scrollTop = 0; });
onMounted(() => back.value?.focus({ preventScroll: true }));
onBeforeUnmount(() => {
  disposed = true;
  previous?.focus?.({ preventScroll: true });
});
</script>

<style scoped>
.message-center {
  position: absolute;
  z-index: 34;
  inset: 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #fff;
  color: var(--omni-ink);
  font-size: 13px;
}
header {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 54px;
  padding: 0 12px;
  border-bottom: 1px solid var(--omni-line);
  font-size: 16px;
}
.notice-export {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  margin-left: auto;
  border: 1px solid var(--omni-line);
  border-radius: 8px;
  color: var(--omni-accent);
}
.notice-filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  flex: none;
  gap: 8px;
  padding: 12px 14px 0;
}
.notice-scope { flex: none; margin: 8px 14px; color: var(--omni-muted); font-size: 11px; line-height: 1.5; }
.notice-list { flex: 1; min-height: 0; overflow: auto; padding: 2px 14px 12px; }
.notice-card { margin-bottom: 9px; padding: 11px; border: 1px solid var(--omni-line); border-radius: 12px; background: #fbfdfc; }
.notice-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; color: var(--omni-muted); font-size: 11px; line-height: 1.45; }
.notice-meta time { margin-left: auto; }
.notice-level { padding: 2px 5px; border-radius: 5px; background: #eaf6ff; color: #286e9a; }
.level-error, .level-critical { background: #fff0f0; color: #a23332; }
.level-warn { background: #fff5df; color: #896510; }
.notice-content { margin: 9px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; line-height: 1.65; }
.notice-trace { margin: 7px 0 0; color: var(--omni-muted); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
summary { margin-top: 8px; color: var(--omni-accent); line-height: 1.5; cursor: pointer; }
pre { max-height: 180px; margin: 8px 0 0; padding: 8px; overflow: auto; border-radius: 8px; background: #f0f5f2;
  overflow-wrap: anywhere; white-space: pre-wrap; font-size: 11px; line-height: 1.55; }
footer { display: flex; flex: none; justify-content: center; padding: 10px 12px; border-top: 1px solid var(--omni-line); }
@media (max-width: 300px) {
  .notice-filters { grid-template-columns: minmax(0, 1fr); }
}
</style>
