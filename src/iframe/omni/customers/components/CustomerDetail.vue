<template>
  <CustomerCreate v-if="editing" ref="editor" editing scope="all" :api="api" :customer="customer"
    :fields="definitions" @back="editing = false" @saved="afterEdit" />
  <div v-else class="customer-detail">
    <header class="customer-header">
      <WorkbenchBackButton :label="t('iframeCustomers.back')" @click="emit('back')" />
      <div class="customer-identity">
        <strong :title="displayName">{{ displayName }}</strong>
        <small :title="String(customerId)">ID: {{ customerId }}</small>
      </div>
      <a-button v-if="tab === 'detail' && canEdit" class="edit-customer" type="text" html-type="button"
        :aria-label="t('iframeCustomers.edit')" :title="t('iframeCustomers.edit')" @click="editing = true">
        <EditOutlined />
      </a-button>
      <span v-else class="header-action-space" aria-hidden="true"></span>
    </header>
    <a-tabs v-model:active-key="tab" class="detail-tabs" :tab-bar-gutter="24"
      :aria-label="t('iframeCustomers.detail')" @change="selectTab">
      <a-tab-pane key="detail" :tab="t('iframeCustomers.detail')" />
      <a-tab-pane key="history" :tab="t('iframeCustomers.sessionRecords')" />
    </a-tabs>
    <WorkbenchLoading v-if="loading" />
    <p v-else-if="failed" class="notice" role="alert">
      {{ t('iframeCustomers.failed') }}
      <a-button type="text" html-type="button" @click="load">{{ t('workbench.retry') }}</a-button>
    </p>
    <template v-else-if="customer">
      <div v-if="tab === 'detail'" class="details-content">
        <p v-if="!displayFields.length" class="notice" role="status">{{ t('iframeCustomers.noFields') }}</p>
        <dl v-else class="details-card">
          <div v-for="field in displayFields" :key="field.name" class="field-row">
            <dt>{{ label(field) }}</dt>
            <dd>{{ value(field) }}</dd>
          </div>
        </dl>
        <a-button v-if="sendContact && dialContact" class="contact-customer" type="primary" block
          :disabled="!connected" @click="contactOpen = true">
          <MessageOutlined /> {{ t('iframeCustomers.contact') }}
        </a-button>
        <p v-if="sendContact && dialContact && !connected" class="notice" role="status">
          {{ t('iframeCustomers.contactOffline') }}
        </p>
      </div>
      <CustomerHistory v-if="historyVisited" v-show="tab === 'history'" :visible="tab === 'history'"
        :api="api" :customer-id="customerId" :tenant-id="tenantId" :customer-name="displayName" />
    </template>
    <CustomerContact v-if="contactOpen && customer" :api="api" :customer="customer" :fields="definitions"
      :connected="connected" :can-dial="canDial" :send-contact="sendContact" :dial-contact="dialContact"
      @close="contactOpen = false" />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { Button as AButton, Tabs as ATabs } from 'ant-design-vue';
import { EditOutlined, MessageOutlined } from '@ant-design/icons-vue';
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import { canViewCustomerField }
  from '../../shared/utils/customer/customerFieldPermissionsCore.mjs';
import { customerItems } from '../../conversation/utils/customerLookup';
import i18n from '../i18n.js';
import CustomerContact from './CustomerContact.vue';
import CustomerCreate from './CustomerCreate.vue';
import CustomerHistory from './CustomerHistory.vue';
import { prepareContactCustomer } from '../utils/contactEncryption.js';
import {
  canEditCustomerValue, canRoundTripCustom, customerPresetFields, formatCustomerValue, normalizeCustomerFields,
} from '../utils/fields.js';

const props = defineProps({
  api: { type: Object, required: true },
  customerId: { type: [String, Number], required: true },
  fields: { type: Array, required: true },
  tenantId: [String, Number],
  connected: Boolean,
  canDial: Boolean,
  sendContact: Function,
  dialContact: Function,
});
const emit = defineEmits(['back', 'updated']);
const ATabPane = ATabs.TabPane;
const { t, locale } = i18n.global;
const definitions = computed(() => normalizeCustomerFields(props.fields));
const customer = ref(null);
const editing = ref(false);
const editor = ref(null);
const contactOpen = ref(false);
const failed = ref(false);
const loading = ref(true);
const tab = ref('detail');
const historyVisited = ref(false);
let revision = 0;
const supportedCustomTypes = [1, 2, 3, 4, 5, 6, 10, 11];
const extraPresetFields = ['web', 'source_type', 'source_channel_key', 'created_at', 'updated_at', 'time_zone'];
const displayFields = computed(() => definitions.value.filter(field =>
  ![false, 0, '0', 'false'].includes(field.is_display) && canViewCustomerField(field) &&
  (field.is_preset ? customerPresetFields.includes(field.name) || extraPresetFields.includes(field.name)
    : supportedCustomTypes.includes(field.field_type))
));
const canEdit = computed(() => customer.value && displayFields.value.some(field =>
  (field.is_preset ? customerPresetFields.includes(field.name) : canRoundTripCustom(customer.value)) &&
  canEditCustomerValue(customer.value, field)
));
const displayName = computed(() => {
  const field = displayFields.value.find(item => item.name === 'full_name');
  const name = field && customer.value ? value(field) : '';
  return name && name !== '—' ? name : t('iframeCustomers.unnamed');
});

function label(field) {
  const key = { 'en-US': 'display_en_name', 'es-MX': 'display_sp_name',
    'id-ID': 'display_id_name', 'pt-BR': 'display_pt_br_name' }[locale.value];
  return field[key] || field.display_name || field.name;
}

function value(field) {
  return formatCustomerValue(customer.value, field, t);
}

function selectTab(next) {
  if (next === 'history') historyVisited.value = true;
}

function requestLeave(leave) {
  if (editor.value) editor.value.requestLeave(leave);
  else leave();
}

function afterEdit(patch) {
  editing.value = false;
  emit('updated', patch);
  void load();
}

async function load() {
  const run = ++revision;
  loading.value = true;
  failed.value = false;
  customer.value = null;
  try {
    const response = await props.api.list({
      page_number: 1, page_size: 0, customer_ids: [props.customerId],
    });
    if (run !== revision) return;
    const matches = customerItems(response).filter(item => item &&
      String(item.customer_id ?? item.id) === String(props.customerId) &&
      (item.tenant_id == null || String(item.tenant_id) === String(props.tenantId)));
    if (matches.length !== 1) throw Error('Customer unavailable');
    const prepared = await prepareContactCustomer(matches[0], definitions.value, props.api.contactSettings);
    if (run === revision) customer.value = { ...prepared, id: props.customerId };
  } catch (_) {
    if (run === revision) failed.value = true;
  } finally {
    if (run === revision) loading.value = false;
  }
}

watch(() => [props.api, props.customerId, props.tenantId, props.fields], load, { immediate: true });
onBeforeUnmount(() => { revision++; });
defineExpose({ requestLeave });
</script>

<style lang="less" scoped>
@import '../styles/controls.less';
.customer-detail {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
}
.customer-header {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  min-height: 64px;
  padding: 10px 0 4px;
}
.customer-identity {
  flex: 1;
  min-width: 0;
}
.customer-identity strong,
.customer-identity small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.customer-identity strong { color: #203c32; font-size: 14px; font-weight: 650; }
.customer-identity small { margin-top: 4px; color: #819087; font-size: 11px; }
.edit-customer,
.header-action-space {
  display: grid;
  flex: 0 0 44px;
  place-items: center;
  width: 44px;
  height: 44px;
}
.edit-customer {
  padding: 0;
  border: 0;
  border-radius: 10px;
  color: #078b59;
  font-size: 17px;
}
.edit-customer:not(:disabled):hover { background: #f3f8f5; color: #078b59; }
.detail-tabs {
  flex: none;
  color: #7a8c84;
  .customer-tab-bar(46px; #203c32; 650; 2px; #079566);
  :deep(.ant-tabs-tab) {
    min-height: 40px;
    color: #666;
    font-size: 13px;
  }
}
@media (max-width: 280px) {
  .detail-tabs :deep(.ant-tabs-nav-list) { width: 100%; }
  .detail-tabs :deep(.ant-tabs-nav-operations) { display: none; }
  .detail-tabs :deep(.ant-tabs-tab) {
    flex: 1 1 0; justify-content: center; min-width: 0;
    margin-inline-start: 0 !important; padding: 8px 3px; font-size: 11px;
  }
  .detail-tabs :deep(.ant-tabs-tab-btn) { min-width: 0; white-space: normal; text-align: center; }
}
.details-content {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #c5d5ce transparent;
}
.details-card {
  margin: 22px 0 12px;
  padding: 0 12px;
  font-size: 12px;
}
.field-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 16px 0;
  border-bottom: 1px solid #eef3f0;
}
.field-row:first-child { padding-top: 0; }
.field-row:last-child { border-bottom: 0; }
dt, dd { min-width: 0; overflow-wrap: anywhere; }
dt { flex: 0 1 40%; color: #61796d; }
dd {
  flex: 1;
  margin: 0;
  color: #365549;
  text-align: right;
  white-space: pre-wrap;
}
.contact-customer { margin: 20px 0 12px; min-height: 44px; height: auto; white-space: normal; }
.notice { padding: 16px 0; color: #61796d; font-size: 12px; text-align: center; }
</style>
