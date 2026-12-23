<template>
  <section class="customer-profile" :aria-label="t('workbench.customer')">
    <WorkbenchLoading v-if="loading" />
    <p v-else-if="failed" role="alert">
      {{ t('iframeCustomers.failed') }}
      <a-button type="link" @click="load">{{ t('workbench.retry') }}</a-button>
    </p>
    <p v-else-if="!lookup" class="unlinked-customer" role="status">{{ t('workbench.customerLookup.missing') }}</p>
    <p v-else-if="!record" role="status">{{ t('workbench.customerLookup.empty') }}</p>
    <p v-else-if="!fields.length" role="status">{{ t('iframeCustomers.noFields') }}</p>
    <dl v-else>
      <div v-for="field in fields" :key="field.name" class="field" :data-field="field.name">
        <dt>{{ label(field) }}</dt>
        <dd v-if="editing?.name === field.name" class="field-editor">
          <CustomerCreate :ref="node => setEditor(field, node)" :key="field.name" editing scope="all"
            :inline-field="field.name" :api="editorApi" :customer="record" :fields="definitions" :readonly="readonly"
            @back="editing = null" @saved="afterSave" />
        </dd>
        <dd v-else>
          <button v-if="canEdit(field)" class="field-value field-edit-value" type="button"
            :disabled="switching || !!calling" :aria-label="t('workbench.edit') + ' ' + label(field)" @click="open(field)">
            {{ fieldLabels[field.name] ?? formatCustomerValue(record, field, t) }}
          </button>
          <span v-else class="field-value">{{ fieldLabels[field.name] ?? formatCustomerValue(record, field, t) }}</span>
          <a-button v-if="hasPhoneSeat && showCustomerPhoneAction(record, field)" class="field-call"
            size="small" type="text" :loading="calling === field.name" :disabled="!canDialPhone || !!calling || switching"
            :aria-label="t('workbench.dial') + ' ' + label(field)" @click="callPhone(field)">
            <PhoneOutlined />
          </a-button>
        </dd>
      </div>
    </dl>
    <p v-if="phoneError" role="alert">{{ t('iframeCustomers.contactFailed') }}</p>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { PhoneOutlined } from '@ant-design/icons-vue';
import i18n from './i18n.js';
import CustomerCreate from './components/CustomerCreate.vue';
import { prepareContactCustomer } from './utils/contactEncryption.js';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { customerLookup, customerItems } from '../conversation/utils/customerLookup';
import {
  canViewCustomerField, canReadCustomerField, canWriteCustomerField,
} from '../shared/utils/customer/customerFieldPermissionsCore.mjs';
import {
  canEditCustomerValue, canRoundTripCustom, confirmedCustomerPhone, customerPhoneTarget, customValues,
  formatCustomerValue, isEncryptedCustomerField, isSystemCustomerPhone, normalizeCustomerFields,
  showCustomerPhoneAction, supportsCustomerFieldEdit,
} from './utils/fields';

const props = defineProps({
  api: { type: Object, required: true },
  conversation: { type: Object, required: true },
  tenantId: [String, Number],
  readonly: Boolean,
  hasPhoneSeat: Boolean,
  canDialPhone: Boolean,
  dialPhone: Function,
});
const emit = defineEmits(['updated']);
const { t, locale } = i18n.global;
const record = shallowRef(null);
const fields = shallowRef([]);
const definitions = shallowRef([]);
const editing = shallowRef(null);
const editor = ref(null);
const fieldLabels = shallowRef({});
const loading = ref(false);
const failed = ref(false);
const switching = ref(false);
const calling = ref('');
const phoneError = ref(false);
let phoneChanged = false;
let revision = 0;
let loadedScope;
let loadedApi;
const lookup = computed(() => customerLookup(props.conversation));
const scopeKey = computed(() => JSON.stringify([
  props.tenantId, props.conversation.conversation_id, props.conversation.skillset_id, lookup.value,
]));
const editorApi = computed(() => ({ ...props.api, update: updateCustomer }));

function label(field) {
  const key = { 'en-US': 'display_en_name', 'es-MX': 'display_sp_name',
    'id-ID': 'display_id_name', 'pt-BR': 'display_pt_br_name' }[locale.value];
  return field[key] || field.display_name || field.label || field.name;
}

function canEdit(field) {
  const row = record.value;
  if (!row || !supportsCustomerFieldEdit(field) || (!field.is_preset && !canRoundTripCustom(row))) return false;
  const birthday = field.name === 'age' && definitions.value.find(item => item.name === 'birthday');
  return canEditCustomerValue(row, field, props.readonly) &&
    (!birthday || canEditCustomerValue(row, birthday, props.readonly));
}

function setEditor(field, node) {
  if (node || !editing.value || editing.value.name === field.name) editor.value = node;
}

async function open(field) {
  if (!canEdit(field) || switching.value || calling.value) return;
  const run = revision;
  switching.value = true;
  try {
    if (!(await commit()) || run !== revision || !canEdit(field)) return;
    editing.value = field;
    await nextTick();
    if (run === revision) await editor.value?.focusInput();
  } finally {
    if (run === revision) switching.value = false;
  }
}

async function commit() {
  if (!editing.value) return true;
  const field = editing.value;
  if (!(await editor.value?.commit())) return false;
  if (editing.value === field) editing.value = null;
  return true;
}

async function callPhone(field) {
  if (!props.canDialPhone || !props.hasPhoneSeat || !props.dialPhone || calling.value || switching.value ||
      !showCustomerPhoneAction(record.value, field)) return;
  const run = revision;
  let revoked = false;
  let targetRecord;
  const stopWatchingPermission = watch(() => props.canDialPhone, allowed => {
    if (!allowed) revoked = true;
  }, { flush: 'sync' });
  const current = () => run === revision && (!targetRecord || record.value === targetRecord) && scopeKey.value === loadedScope && props.api === loadedApi &&
    !revoked && props.hasPhoneSeat && props.canDialPhone && !!props.dialPhone;
  calling.value = field.name;
  phoneError.value = false;
  try {
    if (!await commit() || !current()) return;
    const row = record.value;
    targetRecord = row;
    let source = row;
    const systemEdited = isSystemCustomerPhone(field) && phoneChanged;
    if (systemEdited) {
      const id = row.customer_id ?? row.id;
      const result = await loadedApi.list({ page_number: 1, page_size: 0, customer_ids: [id] });
      if (!current()) return;
      const matches = customerItems(result).filter(item =>
        String(item.customer_id ?? item.id) === String(id) &&
        (item.tenant_id == null || String(item.tenant_id) === String(props.tenantId)));
      if (matches.length !== 1) throw Error('Saved phone not found');
      source = matches[0];
    }
    if (!showCustomerPhoneAction(source, field)) throw Error('Phone not available');
    if (isEncryptedCustomerField(source, field)) {
      // Resolve the actual dial target only when the field is readable. Keep the displayed mask.
      source = await prepareContactCustomer({ ...source, desensitize: 0 }, [field], () => loadedApi.contactSettings());
    }
    if (!current()) return;
    const target = systemEdited ? confirmedCustomerPhone(row.sms_phone, source, field) : customerPhoneTarget(source, field);
    if (!target || !await props.dialPhone({ ...target, displayNumber: formatCustomerValue(row, field, t) }, current))
      throw Error('Could not call customer');
  } catch (_) {
    if (current()) phoneError.value = true;
  } finally {
    stopWatchingPermission();
    if (run === revision) calling.value = '';
  }
}

function updateCustomer(patch) {
  const row = record.value;
  if (!row || scopeKey.value !== loadedScope || props.api !== loadedApi || !editing.value ||
      !canEdit(editing.value) || String(patch.id) !== String(row.customer_id ?? row.id)) {
    return Promise.reject(Error('Customer scope changed'));
  }
  return loadedApi.update(patch);
}

function afterSave(patch, displayLabel) {
  const field = editing.value;
  const row = record.value;
  if (!field || !row || props.readonly || scopeKey.value !== loadedScope || props.api !== loadedApi ||
      String(patch.id) !== String(row.customer_id ?? row.id)) return;
  if ('sms_phone' in patch && patch.sms_phone !== row.sms_phone) phoneChanged = true;
  const updated = { ...row, ...patch };
  if ('customize_field' in patch) {
    // The write omits protected values. Keep their existing masks in the local record.
    updated.customize_field = JSON.stringify({ ...customValues(row), ...customValues(patch) });
  }
  if ('tags' in patch) updated.tag_ids = patch.tags;
  if ('his_tags' in patch) updated.his_tag_ids = patch.his_tags;
  if (typeof displayLabel === 'string') {
    fieldLabels.value = { ...fieldLabels.value, [field.name]: displayLabel || '—' };
  }
  record.value = updated;
  editing.value = null;
  emit('updated');
}

async function load() {
  const run = ++revision;
  const reference = lookup.value;
  const requestedScope = scopeKey.value;
  const api = props.api;
  loadedScope = loadedApi = null;
  record.value = null;
  fields.value = [];
  editing.value = null;
  definitions.value = [];
  fieldLabels.value = {};
  switching.value = false;
  calling.value = '';
  phoneError.value = false;
  phoneChanged = false;
  failed.value = false;
  loading.value = !!reference;
  if (!reference) return;
  try {
    const [fieldResponse, lookupResponse] = await Promise.all([
      api.fields(), reference.id ? null : api.list(reference.query),
    ]);
    if (run !== revision) return;
    if (fieldResponse?.data?.code !== 0 || !Array.isArray(fieldResponse.data.data))
      throw Error('Customer fields unavailable');
    const normalized = normalizeCustomerFields(fieldResponse.data.data);
    let visible = normalized.filter(field => ![false, 0, '0', 'false'].includes(field.is_display));
    if (props.conversation.skillset_id) {
      const display = await api.displayConfig(props.conversation.skillset_id);
      if (run !== revision) return;
      if (display?.data?.code !== 0) throw Error('Customer display unavailable');
      const config = display.data.data;
      if (!(config?.source === 'global' && config.fields === null)) {
        if (config?.source !== 'profile' || !Array.isArray(config.fields)) throw Error('Invalid customer display');
        visible = config.fields.map(({ definition }) => {
          const original = normalized.find(field => field.name === definition?.name);
          if (!original || !definition?.id) throw Error('Missing customer field permissions');
          return { ...original, ...definition, is_display: true, required: original.required, effective_permissions: {
            visible: canViewCustomerField(original) && canViewCustomerField(definition),
            readable: canReadCustomerField(original) && canReadCustomerField(definition),
            writable: canWriteCustomerField(original) && canWriteCustomerField(definition),
          } };
        });
      }
    }
    const response = lookupResponse || await api.list(reference.query);
    if (run !== revision) return;
    const rows = customerItems(response);
    if (rows.length > 1) throw Error('Ambiguous customer');
    const row = rows[0];
    if (!row) return;
    const id = row.customer_id || row.id;
    if (!id || (reference.id && String(id) !== reference.id) ||
        (row.tenant_id != null && String(row.tenant_id) !== String(props.tenantId))) throw Error('Unexpected customer');
    // Keep global definitions to round-trip unselected readable values in customize_field.
    const selected = visible.map(field => normalizeCustomerFields([field])[0]);
    const selectedByName = new Map(selected.map(field => [field.name, field]));
    const configuredFields = selected.filter(canViewCustomerField);
    const prepared = await prepareContactCustomer(row, configuredFields, () => api.contactSettings());
    if (run !== revision) return;
    definitions.value = normalized.map(field => selectedByName.get(field.name) || field);
    fields.value = configuredFields;
    loadedScope = requestedScope;
    loadedApi = api;
    record.value = prepared;
  } catch (_) {
    if (run === revision) failed.value = true;
  } finally {
    if (run === revision) loading.value = false;
  }
}
watch([scopeKey, () => props.api], load, { immediate: true });
watch(() => props.readonly, readonly => { if (readonly) editing.value = null; });
onBeforeUnmount(() => { revision++; });
defineExpose({ commit });
</script>

<style scoped>
.customer-profile { background: #fff; border-radius: 12px; padding: 8px 12px; }
.unlinked-customer { margin: 26px 0 0; color: #71867c; font-size: 12px; }
dl, dd { margin: 0; }
.field { display: grid; gap: 3px; padding: 9px 0; border-bottom: 1px solid var(--omni-line); }
dt { color: var(--omni-muted); font-size: 12px; }
dd { display: flex; min-width: 0; justify-content: space-between; align-items: center; gap: 5px; }
.field-value { min-width: 0; color: #315749; font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.field-edit-value { padding: 0; border: 0; background: transparent; text-align: left; cursor: pointer; }
.field-edit-value:not(:disabled):is(:hover, :focus-visible) {
  color: #008957; text-decoration: underline; text-underline-offset: 3px;
}
.field-edit-value:disabled { cursor: default; }
.field-call.ant-btn { flex: none; width: 24px; height: 20px; padding: 0; color: #008957; border-radius: 6px; }
.field-call.ant-btn:disabled { color: #91c7a8; }
.field-editor { display: block; min-width: 0; }
</style>
