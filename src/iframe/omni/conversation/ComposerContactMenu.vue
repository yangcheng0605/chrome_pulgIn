<template>
  <div ref="root" class="composer-contact-menu">
    <Popover v-model:open="menuOpen" trigger="click" placement="topLeft" :get-popup-container="container"
      overlay-class-name="omni-channel-popover">
      <template #content>
        <div ref="menu" class="contact-menu-options" :aria-label="t('workbench.channels.title')" @keydown.esc.stop="closeMenu">
          <strong class="contact-menu-title">{{ t('workbench.channels.title') }}</strong>
          <small v-if="accountName" class="contact-menu-account">{{ accountName }}</small>
          <a-button v-for="channel in channels" :key="channel" type="text" class="contact-menu-action contact-channel"
            :class="{ 'is-selected': channel === selectedChannel }" :data-channel="channel" :aria-pressed="channel === selectedChannel"
            :disabled="disabled || calling" @click="selectChannel(channel)">
            <DeploymentUnitOutlined v-if="!channel" /><WhatsAppOutlined v-else-if="channel === 'whatsapp'" />
            <CommentOutlined v-else />
            <span>{{ channel ? getChannelName(channel, t) : t('workbench.channels.active') }}
              <small>{{ contactLabel(channel) }}</small>
            </span>
            <CheckOutlined v-if="channel === selectedChannel" />
          </a-button>
          <div v-if="loadingContact" class="contact-menu-notice" role="status"><WorkbenchLoading /></div>
          <div v-else-if="contactFailed" class="contact-menu-notice" role="alert">
            {{ t('workbench.channels.loadFailed') }}
            <a-button type="link" @click="loadContact">{{ t('workbench.retry') }}</a-button>
          </div>
          <template v-else>
            <a-button v-if="contact?.phone" class="contact-menu-action contact-call" type="text"
              :disabled="calling || !canDial" @click="callCustomer">
              <PhoneOutlined /><span>{{ t('workbench.channels.call') }}<small>{{ contact.phone }}</small></span>
            </a-button>
            <a-button v-if="contact?.phone" class="contact-menu-action contact-sms" type="text"
              :disabled="calling" @click="openSms">
              <MessageOutlined /><span>{{ t('workbench.channels.sms') }}<small>{{ contact.phone }}</small></span>
            </a-button>
            <a-button v-if="contact?.email" class="contact-menu-action contact-email" type="text"
              :disabled="calling" @click="emailCustomer">
              <MailOutlined /><span>{{ t('workbench.channels.email') }}<small>{{ contact.email }}</small></span>
            </a-button>
          </template>
        </div>
      </template>
      <a-button ref="trigger" class="contact-menu-trigger" type="text" :disabled="disabled || calling"
        :aria-label="t('workbench.channels.title')" :title="selectedChannel ? getChannelName(selectedChannel, t) : t('workbench.channels.active')"
        :aria-expanded="menuOpen" @keydown.enter.space="focusMenuOnOpen = true" @keydown.esc.stop="closeMenu">
        <DeploymentUnitOutlined /><span v-if="selectedChannel" class="contact-channel-dot" aria-hidden="true" />
      </a-button>
    </Popover>

    <a-modal v-if="recipient" :open="true" :footer="null" :closable="false" :keyboard="!sending"
      :mask-closable="!sending" :focus-trigger-after-close="false" :get-container="container"
      :aria-label="t('workbench.channels.sms')" class="omni-sms-modal"
      width="calc(100% - 24px)" :style="{ maxWidth: '360px' }" centered @cancel="closeSms">
      <form class="sms-composer" @submit.prevent="sendSms">
        <header>
          <strong>{{ t('workbench.channels.sms') }}</strong>
          <a-button type="text" html-type="button" :disabled="sending" :aria-label="t('workbench.close')" @click="closeSms">
            <CloseOutlined />
          </a-button>
        </header>
        <div class="sms-fields">
          <label for="omni-sms-recipient">
            {{ t('workbench.channels.to') }}
            <a-input id="omni-sms-recipient" :value="recipientChanged ? '' : recipient.phone" readonly />
          </label>
          <WorkbenchLoading v-if="loadingTemplates" />
          <p v-else-if="templatesFailed" class="sms-issue" role="alert">
            {{ t('workbench.channels.loadFailed') }}
            <a-button type="link" html-type="button" @click="loadTemplates">{{ t('workbench.retry') }}</a-button>
          </p>
          <p v-else-if="!templates.length" class="contact-menu-notice" role="status">{{ t('workbench.channels.noSmsTemplates') }}</p>
          <label for="omni-sms-template">
            {{ t('workbench.channels.smsTemplate') }}
            <a-select id="omni-sms-template" v-model:value="templateId" allow-clear show-search option-filter-prop="label"
              :options="templateOptions" :disabled="sending || loadingTemplates || templatesFailed || recipientChanged"
              :placeholder="t('workbench.channels.smsTemplate')" :get-popup-container="templateContainer"
              @change="sendFailed = false" />
          </label>
          <label for="omni-sms-preview">
            {{ t('workbench.channels.body') }}
            <a-textarea id="omni-sms-preview" :value="selectedTemplate?.sms_template_content || ''" readonly :rows="5" />
          </label>
          <p v-if="recipientChanged || sendFailed" class="sms-issue" role="alert">
            {{ t(recipientChanged ? 'workbench.channels.recipientChanged' : 'workbench.channels.sendFailed') }}
          </p>
        </div>
        <footer>
          <a-button html-type="button" :disabled="sending" @click="closeSms">{{ t('workbench.cancel') }}</a-button>
          <a-button class="sms-send" type="primary" html-type="submit" :loading="sending"
            :disabled="disabled || sending || loadingTemplates || !selectedTemplate || recipientChanged">
            {{ t(sendFailed ? 'workbench.retry' : 'workbench.send') }}
          </a-button>
        </footer>
      </form>
    </a-modal>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Popover } from 'ant-design-vue';
import { CheckOutlined, CloseOutlined, CommentOutlined, DeploymentUnitOutlined, MailOutlined,
  MessageOutlined, PhoneOutlined, WhatsAppOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { getChannelName } from './utils/channelIcons';
import { contactDialTarget } from './utils/channels';
import { loadComposerContact } from './utils/composerContacts';

const props = defineProps({
  api: { type: Object, required: true }, customerApi: { type: Object, required: true },
  conversation: { type: Object, required: true }, tenantId: [String, Number],
  scope: { type: String, required: true }, isCurrent: { type: Function, required: true },
  channels: { type: Array, required: true }, selectedChannel: { type: String, default: '' },
  disabled: Boolean, canDial: Boolean, dial: Function, openEmail: Function,
});
const emit = defineEmits(['open', 'select']);
const { t } = i18n.global;
const showToast = inject('omniToast');
const root = ref(null);
const trigger = ref(null);
const menu = ref(null);
const menuOpen = ref(false), calling = ref(false), loadingContact = ref(false), contactFailed = ref(false);
const contact = shallowRef(null), recipient = shallowRef(null), templates = shallowRef([]);
const templateId = ref(), loadingTemplates = ref(false), templatesFailed = ref(false);
const sending = ref(false), sendFailed = ref(false), recipientChanged = ref(false);
const templateOptions = computed(() => templates.value.map(item => ({
  value: item.id, label: item.sms_template_name || String(item.id),
})));
const selectedTemplate = computed(() => templates.value.find(item => item.id === templateId.value));
const accountName = computed(() => [props.conversation.service_account_name].flat().filter(Boolean).join(' / '));
const container = () => root.value?.closest('.workbench') || document.body;
const templateContainer = node => node.closest('.sms-composer') || container();
let contactRevision = 0, dialRevision = 0;
let operation;
let focusMenuOnOpen = false;

function current(scope) { return !props.disabled && props.scope === scope && props.isCurrent(scope); }

function contactLabel(channel) {
  const visitor = props.conversation.customer_name || props.conversation.customer_info?.name;
  if (channel === 'whatsapp') return contact.value?.whatsapp || t('workbench.channels.noContact');
  if (channel === 'webchat') return visitor || t('workbench.channels.webVisitor');
  return visitor || contact.value?.phone || contact.value?.email || t('workbench.channels.noContact');
}

function closeMenu() {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  nextTick(() => trigger.value?.$el?.focus({ preventScroll: true }));
}

function selectChannel(channel) {
  if (!current(props.scope)) return;
  emit('select', channel);
  closeMenu();
}

async function loadContact() {
  const revision = ++contactRevision;
  const scope = props.scope;
  const valid = () => revision === contactRevision && menuOpen.value && current(scope);
  loadingContact.value = true;
  contactFailed.value = false;
  contact.value = null;
  try {
    const details = await loadComposerContact(props.customerApi, props.conversation, props.tenantId, valid);
    if (valid()) contact.value = details;
  } catch (_) {
    if (valid()) contactFailed.value = true;
  } finally {
    if (valid()) loadingContact.value = false;
  }
}

watch(menuOpen, value => {
  if (!value) { focusMenuOnOpen = false; contactRevision++; return; }
  emit('open');
  void loadContact();
});
watch([menu, menuOpen], ([element, open], _, onCleanup) => {
  if (!element || !open || !focusMenuOnOpen) return;
  // Ant mounts the overlay lazily on its own render cycle.
  const frame = requestAnimationFrame(() => {
    focusMenuOnOpen = false;
    element.querySelector('.is-selected:enabled')?.focus({ preventScroll: true });
  });
  onCleanup(() => cancelAnimationFrame(frame));
}, { flush: 'post' });

async function callCustomer() {
  const scope = props.scope;
  if (!props.canDial || !contact.value?.phone || calling.value || !current(scope)) return;
  const { phone, profile } = contact.value;
  const target = contactDialTarget(phone, profile);
  if (!target) return;
  const revision = ++dialRevision;
  const valid = () => revision === dialRevision && props.canDial && current(scope);
  calling.value = true;
  menuOpen.value = false;
  try {
    const accepted = await props.dial({ ...target, displayNumber: phone }, valid);
    if (accepted && valid()) emit('select', '');
    if (!accepted && valid()) showToast(t('iframeCustomers.contactFailed'), 'error');
  } catch (_) {
    if (valid()) showToast(t('iframeCustomers.contactFailed'), 'error');
  } finally {
    if (revision === dialRevision) calling.value = false;
  }
}

function emailCustomer() {
  if (contact.value?.email && current(props.scope) && props.openEmail(contact.value.email, props.scope)) {
    menuOpen.value = false;
  }
}

function closeSms() {
  operation?.abort();
  operation = null;
  recipient.value = null;
  templates.value = [];
  templateId.value = undefined;
  loadingTemplates.value = templatesFailed.value = sending.value = sendFailed.value = recipientChanged.value = false;
}

function openSms() {
  if (!contact.value?.phone || !current(props.scope) || recipient.value) return;
  recipient.value = { id: contact.value.id, phone: contact.value.phone, scope: props.scope };
  menuOpen.value = false;
  void loadTemplates();
}

async function loadTemplates() {
  const target = recipient.value;
  if (!target || !current(target.scope) || sending.value || loadingTemplates.value) return;
  const handle = new AbortController();
  operation = handle;
  const valid = () => operation === handle && recipient.value === target && current(target.scope);
  loadingTemplates.value = true;
  templatesFailed.value = false;
  try {
    const response = await props.api.templates(handle.signal);
    if (!valid()) return;
    const data = response?.data;
    const items = data?.data?.list ?? data?.list;
    if (data?.code !== 0 || !Array.isArray(items)) throw Error('Invalid SMS template list');
    templates.value = items.filter(item => (typeof item?.id === 'string' || typeof item?.id === 'number') &&
      typeof item.sms_template_content === 'string' && item.sms_template_content.trim());
  } catch (_) {
    if (valid()) templatesFailed.value = true;
  } finally {
    if (operation === handle) {
      operation = null;
      loadingTemplates.value = false;
    }
  }
}

async function sendSms() {
  const target = recipient.value, template = selectedTemplate.value;
  if (!target || !template || sending.value || loadingTemplates.value || recipientChanged.value || !current(target.scope)) return;
  const handle = new AbortController();
  operation = handle;
  const valid = () => operation === handle && recipient.value === target && current(target.scope);
  sending.value = true;
  sendFailed.value = false;
  try {
    const fresh = await loadComposerContact(props.customerApi, props.conversation, props.tenantId, valid);
    if (!valid()) return;
    if (fresh?.id !== target.id || fresh.phone !== target.phone) {
      contact.value = null;
      recipientChanged.value = true;
      return;
    }
    const response = await props.api.send({
      phone: target.phone, sms_template_id: template.id, content: template.sms_template_content, channel_type: 'nx',
    }, handle.signal);
    if (!valid()) return;
    if (response?.data?.code !== 0) throw Error('SMS send failed');
    closeSms();
    showToast(t('workbench.messageDelivery.sent'), 'success');
  } catch (_) {
    if (valid()) sendFailed.value = true;
  } finally {
    if (operation === handle) {
      operation = null;
      sending.value = false;
    }
  }
}

function reset() {
  contactRevision++;
  dialRevision++;
  menuOpen.value = false;
  contact.value = null;
  contactFailed.value = loadingContact.value = calling.value = false;
  closeSms();
}

watch([() => props.scope, () => props.disabled], reset, { flush: 'sync' });
onBeforeUnmount(reset);
</script>

<style scoped>
.contact-menu-trigger.ant-btn { position: relative; display: grid; place-items: center; width: 30px; height: 30px;
  padding: 0; border-radius: 7px; color: #42665a; }
.contact-channel-dot { position: absolute; top: 3px; right: 3px; width: 5px; height: 5px;
  border-radius: 50%; background: #0ba56b; }
.contact-menu-options { width: min(260px, calc(100vw - 48px)); max-height: min(360px, 55vh);
  overflow: auto; color: #254b3e; }
.contact-menu-options > .contact-menu-title { display: block; margin: 0 4px 6px; font-size: 12px; }
.contact-menu-options > .contact-menu-account { margin: 0 4px 8px; }
.contact-menu-action.ant-btn { display: flex; align-items: center; width: 100%; min-height: 42px;
  height: auto; gap: 9px; padding: 8px; text-align: left; font-size: 12px; color: #345d4b; border-radius: 7px; }
.contact-menu-action > span:nth-child(2) { flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere; }
.contact-menu-action :deep(.anticon) { flex: none; font-size: 15px; }
.contact-menu-action.is-selected { background: #edf8f2; color: #008957; }
.contact-menu-options small { display: block; margin-top: 2px; color: #6b8176; font-size: 11px;
  white-space: normal; overflow-wrap: anywhere; }
:global(.omni-channel-popover .ant-popover-inner) { border-radius: 3px; padding: 12px 16px; }
.contact-menu-notice { margin: 0; padding: 6px; color: #63796d; font-size: 12px; white-space: normal; }
.contact-menu-notice :deep(button), .sms-issue :deep(button) { padding-inline: 4px; height: auto; }
.sms-composer { display: grid; gap: 12px; color: #18372e; }
.sms-composer header, .sms-composer footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sms-composer header :deep(button) { width: 32px; padding: 0; color: #63796d; }
.sms-fields { display: grid; gap: 12px; max-height: 58vh; overflow-y: auto; padding: 1px; }
.sms-fields label { display: grid; gap: 5px; font-size: 12px; color: #536d60; }
.sms-fields :deep(.ant-select) { width: 100%; }
.sms-fields :deep(textarea) { resize: none; }
.sms-composer footer { justify-content: flex-end; }
.sms-issue { margin: 0; color: #a33c37; font-size: 12px; }
</style>
