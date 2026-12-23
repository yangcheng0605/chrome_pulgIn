<template>
  <section class="history" :aria-label="t('iframeCustomers.sessionRecords')">
    <div v-if="!items.length" class="history-status">
      <WorkbenchLoading v-if="loading" />
      <div v-else-if="failed" class="notice" role="alert">
        {{ t('iframeCustomers.recordsFailed') }}
        <button type="button" class="history-action" @click="load">{{ t('workbench.retry') }}</button>
      </div>
      <p v-else class="notice" role="status">{{ t('iframeCustomers.noRecords') }}</p>
    </div>
    <div v-show="items.length" ref="messagesBox" class="messages" @scroll="handleScroll">
      <div ref="messagesContent" @load.capture="restoreMediaPosition" @loadedmetadata.capture="restoreMediaPosition">
        <div v-if="hasMore || failed" class="history-pagination">
          <p v-if="failed" class="notice" role="alert">{{ t('iframeCustomers.recordsFailed') }}</p>
          <button type="button" class="history-action" :disabled="loading" @click="load">
            <WorkbenchLoading v-if="loading" />
            {{ t(failed ? 'workbench.retry' : 'iframeCustomers.olderMessages') }}
          </button>
        </div>
        <article v-for="(row, index) in items" :key="row.id || row.message_id || index" class="history-item">
          <time v-if="row.create_time || row.create_time_display" class="history-time">{{ formatMessageTime(row)
            }}</time>
          <p v-if="row.method && row.method !== 'send'" class="event">{{ eventText(row) }}</p>
          <div v-else class="message-row" :class="{ self: isSelf(row) }">
            <a-avatar class="avatar" :size="32" aria-hidden="true">{{ avatar(row) }}</a-avatar>
            <div class="message-content">
              <div class="bubble" :class="{ 'white-bubble': isSurveyMessage(row) || isEmailRow(row) }">
                <CustomerHistoryMessage :row="row" :api="api" :tenant-id="tenantId" :incoming="!isSelf(row)"
                  :audio-active="visible" />
              </div>
              <MessageReactions :row="row" :self="isSelf(row)" />
              <div v-if="row.role === 'agent' && row.message_type !== 'call-summary' && row.status" class="delivery"
                :class="{ error: row.status === 'failed' }">
                {{ t('workbench.messageDelivery.' + row.status, row.status) }}
                <a-tooltip v-if="row.status === 'failed' && row.error_reason" :title="row.error_reason"
                  :trigger="['hover', 'focus']" :overlay-style="{ maxWidth: 'min(300px, calc(100vw - 32px))' }">
                  <button type="button" :aria-label="row.error_reason">
                    <ExclamationCircleOutlined aria-hidden="true" />
                  </button>
                </a-tooltip>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { inject, nextTick, onBeforeUnmount, onMounted, provide, ref, toRef, watch } from 'vue';
import { Avatar as AAvatar, Tooltip as ATooltip } from 'ant-design-vue';
import { ExclamationCircleOutlined } from '@ant-design/icons-vue';
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import MessageReactions from '../../conversation/MessageReactions.vue';
import { formatEvent, formatMessageTime, getChannel, isSurveyMessage } from '../../conversation/utils/display.js';
import { attachmentViewActiveKey } from '../../conversation/utils/attachmentView';
import i18n from '../i18n.js';
import { createHistoryScroll } from '../utils/historyScroll.js';
import CustomerHistoryMessage from './CustomerHistoryMessage.vue';

const props = defineProps({
  api: { type: Object, required: true },
  customerId: { type: [String, Number], required: true },
  customerName: { type: String, default: '' },
  tenantId: [String, Number],
  visible: { type: Boolean, default: true },
});
const { t } = i18n.global;
provide(attachmentViewActiveKey, toRef(props, 'visible'));
const flowPreview = inject('omniFlowPreview', null);
if (flowPreview) {
  provide('omniFlowPreview', {
    fetchPreview: flowPreview.fetchPreview,
    available: () => false,
    carouselAvailable: () => props.visible && !!props.customerId && flowPreview.availableInCustomerHistory?.() === true,
    getScope: () => JSON.stringify([flowPreview.getScope(), props.tenantId, props.customerId, props.visible]),
  });
}
const messagesBox = ref(null), messagesContent = ref(null);
const items = ref([]), loading = ref(false), failed = ref(false), hasMore = ref(false);
const limit = 30;
let cursor = '', active = true, pendingBottom = false, settling = false;
const scroll = createHistoryScroll({
  getBox: () => messagesBox.value, getContent: () => messagesContent.value,
  isVisible: () => active && props.visible && !loading.value && !settling,
});

function isSelf(row) {
  return row.message_type === 'call-summary' || (row.chat_type != null
    ? Number(row.chat_type) === 0
    : !['visitor', 'customer', 'contact', 'user'].includes(String(row.role || '').toLowerCase()));
}

function avatar(row) {
  return String(row.from_name || row.user_name || (isSelf(row) ? t('workbench.me') : props.customerName) || '—').slice(0, 1);
}

function eventText(row) {
  if (row.method === 'visitor-contact') {
    return row.message?.text || row.message?.content || t('iframeCustomers.visitorContact');
  }
  return formatEvent(row, t);
}

function isEmailRow(row) {
  return row.message_type === 'email' ||
    ((!row.message_type || row.message_type === 'text') && getChannel(row) === 'email');
}

async function load() {
  if (!active || loading.value || settling) return;
  const box = messagesBox.value;
  const append = !!cursor;
  loading.value = true;
  failed.value = false;
  try {
    const params = { customer_id: props.customerId, limit };
    if (cursor) params.message_id = cursor;
    const response = await props.api.transcripts(params);
    if (!active) return;
    if (![0, 200].includes(response.data?.code) && response.data?.success !== true) {
      throw Error('Customer transcripts unavailable');
    }
    const data = response.data.data;
    const rows = Array.isArray(data) ? data : data?.transcripts || data?.list || data?.items;
    if (!Array.isArray(rows)) throw Error('Invalid customer transcripts');
    const ids = new Set(items.value.map(item => item.id || item.message_id).filter(Boolean).map(String));
    const added = [];
    for (const row of rows) {
      if (!row || row.method === 'answer-contact') continue;
      const id = row.id || row.message_id;
      if (id && ids.has(String(id))) continue;
      if (id) ids.add(String(id));
      added.push(row);
    }
    const nextCursor = rows[0]?.id || rows[0]?.message_id || '';
    // Measure an existing message so changes in the pagination row do not move the reading position.
    const anchor = append && props.visible ? messagesContent.value?.querySelector('.history-item') : null;
    const previousTop = anchor?.getBoundingClientRect().top;
    settling = true;
    items.value = [...added, ...items.value];
    hasMore.value = rows.length >= limit && !!nextCursor && nextCursor !== cursor && (!append || !!added.length);
    cursor = nextCursor;
    loading.value = false;
    await nextTick();
    if (!active || !box) return;
    if (props.visible) {
      if (!append) box.scrollTop = box.scrollHeight;
      else if (anchor) box.scrollTop += anchor.getBoundingClientRect().top - previousTop;
    } else if (!append) pendingBottom = true;
  } catch (_) {
    if (active) failed.value = true;
  } finally {
    settling = false;
    if (active) {
      loading.value = false;
      scroll.capture();
      scroll.observe();
    }
  }
}

function restoreMediaPosition() { nextTick(scroll.restore); }
function handleScroll() {
  const box = messagesBox.value;
  scroll.capture();
  if (props.visible && !failed.value && hasMore.value &&
    box && box.scrollHeight > box.clientHeight && box.scrollTop <= 24) void load();
}

watch(() => props.visible, async visible => {
  if (!visible) return;
  await nextTick();
  if (pendingBottom) {
    scroll.bottom();
    pendingBottom = false;
  } else scroll.restore();
});
onMounted(load);
onBeforeUnmount(() => { active = false; scroll.dispose(); });
</script>

<style scoped>
.history {
  display: flex;
  flex: 1;
  min-height: 0;
  min-width: 0;
  margin: 10px 0;
  overflow: hidden;
  border-radius: 12px;
  background: #f6f6f6;
  color: var(--omni-ink, #18372e);
}

.history-status {
  display: grid;
  flex: 1;
  min-width: 0;
  place-items: center;
  padding: 12px;
  color: var(--omni-accent, #087b52);
}

.messages {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overflow-anchor: none;
  padding: 12px 14px 16px;
  scrollbar-width: thin;
  scrollbar-color: #c5d5ce transparent;
}

.history-pagination {
  display: grid;
  min-height: 40px;
  justify-items: center;
}

.history-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 4px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--omni-accent, #087b52);
  font: inherit;
  font-size: 12px;
  text-align: center;
  cursor: pointer;
}

.history-action:hover:not(:disabled) {
  background: #eaf4ee;
}

.history-action:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}

.history-action:disabled {
  cursor: default;
}

.notice,
.history-time {
  display: block;
  margin: 0;
  padding: 10px 4px;
  color: #67796e;
  font-size: 11px;
  line-height: 1.5;
  text-align: center;
  overflow-wrap: anywhere;
}

.notice .history-action {
  margin-left: 4px;
}

.history-time:empty {
  display: none;
}

.event {
  width: fit-content;
  max-width: 100%;
  margin: 0 auto 8px;
  padding: 4px 12px;
  border-radius: 10px;
  background: #ededed;
  color: #999;
  font-size: 11px;
  line-height: 1.5;
  text-align: center;
  overflow-wrap: anywhere;
}

.message-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 8px 0;
}

.message-row.self {
  flex-direction: row-reverse;
}

.avatar {
  flex: none;
  color: #fff;
  background: #3d95e5;
  font-size: 13px;
}

.self .avatar {
  background: #31c67e;
}

.message-content {
  min-width: 0;
  max-width: calc(100% - 40px);
}

.bubble {
  min-width: 0;
  padding: 8px 12px;
  border-radius: 10px 10px 10px 0;
  background: #d5e4fa;
  color: #23453a;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.self .bubble {
  border-radius: 10px 10px 0 10px;
  background: #fff;
}

.bubble.white-bubble {
  border-radius: 10px;
  background: #fff;
}

.bubble :deep(a),
.bubble :deep(.ant-btn-link) {
  color: var(--omni-accent, #087b52);
}

.bubble :deep(a:hover),
.bubble :deep(.ant-btn-link:not(:disabled):hover) {
  color: #065c3c;
  text-decoration: underline;
}

.delivery {
  margin-top: 5px;
  text-align: right;
  color: #536d60;
  font-size: 11px;
}

.delivery.error {
  color: #b53b3b;
  overflow-wrap: anywhere;
}

.delivery button {
  padding: 2px;
  color: inherit;
  background: transparent;
  border: 0;
}
</style>
