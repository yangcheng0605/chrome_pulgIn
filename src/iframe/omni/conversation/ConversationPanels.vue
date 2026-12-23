<template>
  <div class="session-actions">
    <a-button ref="infoTrigger" type="text" class="context-trigger" :aria-label="t('workbench.conversationInfo')"
      aria-haspopup="dialog" :aria-expanded="infoOpen" @click="changePane('customer')">
      <InfoCircleOutlined aria-hidden="true" />
    </a-button>
    <a-button v-if="showActions" ref="actionsTrigger" type="text" class="session-more"
      :aria-label="t('workbench.moreActions')" aria-haspopup="dialog" :aria-expanded="actionsOpen" @click="changePane('actions')">
      <MoreOutlined aria-hidden="true" />
    </a-button>
    <a-drawer root-class-name="omni-context-drawer" :open="infoOpen" placement="right" width="90%"
      :closable="false" :get-container="false" :autofocus="false" :keyboard="false" :push="false" destroy-on-close
      :root-style="drawerStyle" :body-style="drawerBody" @close="close" @after-open-change="focusInfo">
      <section class="context-info" role="dialog" aria-modal="true" :aria-label="t('workbench.conversationInfo')"
        @keydown.esc.stop="onInfoEscape">
        <header>
          <strong>{{ t('workbench.conversationInfo') }}</strong>
          <a-button ref="infoClose" type="text" :aria-label="t('workbench.close')" @click="close">
            <CloseOutlined aria-hidden="true" />
          </a-button>
        </header>
        <dl class="context-overview">
          <div class="context-source">
            <div>
              <dt class="sr-only">{{ t('workbench.channel') }}</dt>
              <dd><img v-if="channelIcons[channel]" :src="channelIcons[channel]" alt="" />{{ channelName || '—' }}</dd>
            </div>
            <div class="context-skillset">
              <dt class="sr-only">{{ t('workbench.skillset') }}</dt>
              <dd><span aria-hidden="true">·</span> {{ conversation.skillset_name || '—' }}</dd>
            </div>
            <div v-if="whatsappWindow?.enabled" class="context-wa-window">
              <dt class="sr-only">{{ t('workbench.whatsappWindow.label') }}</dt>
              <dd><WhatsappWindow :state="whatsappWindow.state" @retry="whatsappWindow.refresh" /></dd>
            </div>
          </div>
          <div class="context-id">
            <dt>{{ t('workbench.conversationId') }}</dt>
            <dd>{{ conversation.conversation_id || '—' }}</dd>
          </div>
        </dl>
        <a-tabs class="info-tabs" :active-key="pane" :tab-bar-gutter="0" @change="changePane">
          <a-tab-pane v-if="contextAvailable" key="context" :tab="t('workbench.context.title')">
            <div v-if="state.status === 'loading'" class="context-notice" role="status"><WorkbenchLoading /></div>
            <div v-else-if="state.status === 'failed'" class="context-notice" role="alert">
              {{ t('workbench.context.loadFailed') }}
              <a-button type="text" class="context-retry" @click="retry">{{ t('workbench.retry') }}</a-button>
            </div>
            <p v-else-if="!state.sections?.length" class="context-notice">{{ t('workbench.context.empty') }}</p>
            <section v-for="section in state.sections" v-else :key="section.key" class="context-section">
              <h3 v-if="section.key !== 'raw'">{{ t('workbench.context.' + section.key) }}</h3>
              <dl>
                <div v-for="(item, index) in section.items" :key="index">
                  <dt>{{ item.label }}</dt>
                  <dd>{{ item.value }}</dd>
                </div>
              </dl>
            </section>
          </a-tab-pane>
          <a-tab-pane key="customer" :tab="t('workbench.detailTabs.customer')">
            <slot v-if="pane === 'customer'" name="customer" />
          </a-tab-pane>
          <a-tab-pane key="details" :tab="t('workbench.detailTabs.summary')">
            <slot v-if="pane === 'details'" name="details" />
          </a-tab-pane>
        </a-tabs>
      </section>
    </a-drawer>
    <a-drawer root-class-name="omni-actions-drawer" :open="actionsOpen" placement="bottom" height="auto"
      :closable="false" :get-container="false" :autofocus="false" :keyboard="false" :push="false" destroy-on-close
      :root-style="drawerStyle" :body-style="drawerBody" @close="close" @after-open-change="focusActions">
      <section class="actions-panel" role="dialog" aria-modal="true" :aria-label="t('workbench.conversationActions')"
        @keydown.esc.stop.prevent="close">
        <header>
          <strong>{{ t('workbench.conversationActions') }}</strong>
          <a-button ref="actionsClose" type="text" :aria-label="t('workbench.close')" @click="close">
            <CloseOutlined aria-hidden="true" />
          </a-button>
        </header>
        <div class="action-grid"><slot name="actions" /></div>
      </section>
    </a-drawer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Tabs as ATabs } from 'ant-design-vue';
import { CloseOutlined, InfoCircleOutlined, MoreOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import WhatsappWindow from './WhatsappWindow.vue';
import channelIcons, { getChannelName } from './utils/channelIcons';
import { contextChannel, contextReference, createContextReader } from './utils/context';

const props = defineProps({ api: { type: Object, required: true }, conversation: { type: Object, required: true },
  whatsappWindow: Object, visible: Boolean, showActions: Boolean, pane: String, changePane: Function });
const { t } = i18n.global;
const ATabPane = ATabs.TabPane;
const infoTrigger = ref(null), actionsTrigger = ref(null), infoClose = ref(null), actionsClose = ref(null);
const infoOpen = computed(() => props.visible && ['customer', 'details', 'context'].includes(props.pane));
const actionsOpen = computed(() => props.visible && props.pane === 'actions');
let shouldRestoreInfoFocus = false;
let shouldRestoreActionsFocus = false;
watch(infoOpen, open => { if (open) shouldRestoreInfoFocus = true; }, { flush: 'sync', immediate: true });
watch(actionsOpen, open => { if (open) shouldRestoreActionsFocus = true; }, { flush: 'sync' });
const drawerStyle = { position: 'absolute', zIndex: 25, overflow: 'clip' };
const drawerBody = { padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' };
const state = shallowRef({ status: 'hidden' });
const reference = computed(() => contextReference(props.conversation));
const channel = computed(() => {
  const value = contextChannel(props.conversation);
  return value === 'zalo_oa' ? 'zoa' : value;
});
const channelName = computed(() => getChannelName(channel.value, t));
const contextAvailable = computed(() => state.value.status === 'loading'
  ? props.pane === 'context' : state.value.status !== 'hidden');
const reader = createContextReader(props.api, next => { state.value = next; });
const load = () => reader.load(infoOpen.value ? reference.value : null);
watch([infoOpen, () => reference.value?.contextId, () => reference.value?.skillsetId, () => reference.value?.channel],
  load, { flush: 'sync' });
watch(() => state.value.status, status => {
  if (status === 'hidden' && infoOpen.value && props.pane === 'context') props.changePane('customer');
});
onBeforeUnmount(reader.cancel);

function focus(button) {
  (button?.$el || button)?.focus({ preventScroll: true });
}
function close() { void props.changePane('messages'); }
function onInfoEscape(event) {
  if (!event.target?.closest?.('.ant-select, .ant-select-dropdown, .ant-picker, .ant-picker-dropdown')) close();
}
function retry() { focus(infoClose.value); void load(); }
function focusInfo(open) {
  if (open !== infoOpen.value) return;
  const active = document.activeElement;
  if (props.visible && (open || (shouldRestoreInfoFocus &&
    (active === document.body || active?.closest('.omni-context-drawer'))))) {
    focus(open ? infoClose.value : infoTrigger.value);
  }
  if (!open) shouldRestoreInfoFocus = false;
}
function focusActions(open) {
  if (open !== actionsOpen.value) return;
  const active = document.activeElement;
  if (props.visible && (open || (shouldRestoreActionsFocus &&
    (active === document.body || active?.closest('.omni-actions-drawer'))))) {
    focus(open ? actionsClose.value : actionsTrigger.value);
  }
  if (!open) shouldRestoreActionsFocus = false;
}
</script>

<style scoped>
.session-actions { display: flex; flex: none; gap: 2px; }
.session-actions > :deep(button) {
  display: grid; place-items: center; width: 32px; height: 34px; padding: 0; color: #44685b; font-size: 17px;
}
:deep(.omni-context-drawer .ant-drawer-content-wrapper) { max-width: 360px; }
:deep(.omni-context-drawer .ant-drawer-content) { border-radius: 16px 0 0 16px; overflow: hidden; }
:deep(.omni-actions-drawer .ant-drawer-content) { border-radius: 20px 20px 0 0; overflow: hidden; }
.context-info {
  box-sizing: border-box; display: flex; flex-direction: column; height: 100%; padding: 0 14px 12px;
  color: #18372e; background: #fff;
}
.context-info header {
  display: flex; flex: none; justify-content: space-between; align-items: center; gap: 8px; min-height: 56px;
  font-size: 14px;
}
.context-info header :deep(button) {
  display: grid; flex: none; place-items: center; width: 32px; height: 32px; padding: 0;
  color: #71867c; border: 1px solid #e3ebe6; border-radius: 8px;
}
.context-overview { flex: none; margin: 0 0 12px; font-size: 11px; line-height: 1.6; }
.context-overview dd { min-width: 0; margin: 0; }
.context-source { display: flex; align-items: flex-start; gap: 6px; min-height: 22px; }
.context-source dd { display: flex; align-items: center; gap: 4px; min-height: 22px; }
.context-source img { flex: none; width: 20px; height: 20px; object-fit: contain; }
.context-skillset { min-width: 0; color: #71867c; overflow-wrap: anywhere; }
.context-wa-window { flex: none; margin-left: auto; }
.context-id { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; margin-top: 7px; font-size: 10px; }
.context-id dd { overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); }
.info-tabs { flex: 1; min-height: 0; }
.info-tabs :deep(.ant-tabs-nav) { margin: 0; padding: 4px; border-radius: 8px; background: #f0f5f2; }
.info-tabs :deep(.ant-tabs-nav::before), .info-tabs :deep(.ant-tabs-ink-bar),
.info-tabs :deep(.ant-tabs-nav-operations) { display: none; }
.info-tabs :deep(.ant-tabs-nav-list) {
  display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 3px; width: 100%; transform: none !important;
}
.info-tabs :deep(.ant-tabs-tab) {
  justify-content: center; min-width: 0; padding: 7px 2px; border-radius: 6px; color: #567868; font-size: 12px;
}
.info-tabs :deep(.ant-tabs-tab-active) { color: #008957; background: #fff; }
.info-tabs :deep(.ant-tabs-tab-btn) {
  max-width: 100%; font-size: inherit; text-align: center; white-space: normal; overflow-wrap: anywhere; text-shadow: none;
  line-height: 1.3;
}
.info-tabs :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) { color: #008957; font-weight: 600; }
.info-tabs :deep(.ant-tabs-content-holder) { min-height: 0; overflow: auto; scrollbar-color: #c1d5cc transparent; }
.actions-panel { box-sizing: border-box; width: 100%; max-height: 85vh; overflow: auto;
  padding: 16px; color: #18372e; background: #fff; }
.actions-panel header { display: flex; align-items: center; justify-content: space-between; font-size: 14px; }
.actions-panel header :deep(button) { display: grid; place-items: center; flex: none; width: 32px; height: 32px;
  padding: 0; border: 0; border-radius: 6px; color: #71867c; }
.action-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 4px; padding: 12px 0; }
.action-grid :deep(.session-action) { display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
  gap: 7px; min-width: 0; height: auto; padding: 0; border: 0; border-radius: 8px; color: #537568;
  background: transparent; white-space: normal; font-size: 11px; line-height: 1.4; }
.action-grid :deep(.session-action:disabled) { opacity: .5; }
.action-grid :deep(.session-action-label) { max-width: 100%; overflow-wrap: anywhere; }
.action-grid :deep(.session-action-icon) { box-sizing: border-box; display: grid; place-items: center; width: 40px; height: 40px;
  border-radius: 13px; border: 1px solid #e5e6eb; font-size: 20px; }
.action-grid :deep(.session-action-icon img) { display: block; width: 20px; height: 20px; }
.action-grid :deep(.unmark-icon) { filter: grayscale(1); }
.action-grid :deep(.session-action-icon.action-icon-danger) { background: #ef454c; }
.action-grid :deep(.session-action:not(:disabled):hover .session-action-icon:not(.action-icon-danger)) { background: #edf8f2; }
.action-grid :deep(.session-action:not(:disabled):hover .action-icon-danger) { background: #db3841; }
.context-notice { padding: 22px 8px; color: #71847c; font-size: 12px; line-height: 1.6; }
.context-retry.ant-btn { margin: 4px 0 4px 6px; padding: 4px 8px; color: #008957; background: #edf7f2; border-radius: 6px; }
.context-section { margin-top: 12px; padding: 12px; border: 1px solid #e8f0ec; border-radius: 12px; background: #fff; }
.context-section h3 { margin: 0 0 12px; font-size: 13px; }
.context-section dl { margin: 0; }
.context-section dl > div + div { margin-top: 12px; }
.context-section dt { margin-bottom: 4px; color: #71847c; font-size: 11px; overflow-wrap: anywhere; }
.context-section dd { margin: 0; font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
