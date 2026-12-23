<!-- 组件：客户创建与编辑共用表单，处理字段权限、校验、保存和未保存离开确认。 -->
<template>
  <div ref="editorRoot" class="create-customer" :class="{ 'inline-field-form': inlineField }"
    @focusout="onFieldBlur">
    <header v-if="!inlineField">
      <WorkbenchBackButton
        :disabled="saving"
        :label="t('iframeCustomers.back')"
        @click="requestLeave()"
      /><strong>{{ t(editing ? 'iframeCustomers.edit' : 'iframeCustomers.add') }}</strong>
    </header>
    <form novalidate @submit.prevent="submit">
      <label v-for="field in shownScalarFields" :key="field.name">
        <span v-if="!inlineField">{{ label(field) }} <b v-if="required(field)">*</b></span>
        <a-input v-if="!readable(field)" :value="customerFieldInput(customer, field)" disabled />
        <a-select
          v-else-if="isSelect(field)"
          :ref="(node) => setControl(field.name, node)"
          :aria-label="label(field)"
          :aria-invalid="errorField === field.name"
          :show-search="field.name === 'country' || isCustomerOwnerField(field)"
          :filter-option="isCustomerOwnerField(field) ? false : undefined"
          @search="searchOptions(field, $event)"
          @dropdown-visible-change="onPopupChange(field.name, $event)"
          v-model:value="form[field.name]"
          :mode="isMultiple(field) ? 'multiple' : undefined"
          :options="options(field)"
          :loading="optionState(field).loading"
          :placeholder="label(field)"
          :disabled="
            !canEdit(field) ||
            saving ||
            (optionState(field).loading && !isCustomerOwnerField(field))
          "
          allow-clear
          :get-popup-container="popupContainer"
        />
        <a-textarea
          v-else-if="field.name === 'remark'"
          :ref="(node) => setControl(field.name, node)"
          v-model:value="form[field.name]"
          :aria-label="label(field)"
          :aria-invalid="errorField === field.name"
          :disabled="!canEdit(field) || saving"
          :required="required(field)"
          :rows="3"
        />
        <a-date-picker
          v-else-if="isDateField(field)"
          :ref="(node) => setControl(field.name, node)"
          :value="form[field.name] || null"
          v-bind="dateOptions(!field.is_preset && field.field_type === 6)"
          :aria-label="label(field)"
          :aria-invalid="errorField === field.name"
          :disabled="!canEdit(field) || saving"
          :disabled-date="field.name === 'birthday' ? birthdayDisabledDate : undefined"
          :placeholder="label(field)"
          :get-popup-container="popupContainer"
          popup-class-name="customer-directory-dates"
          @change="changeDate(field, $event)"
          @open-change="onPopupChange(field.name, $event)"
        />
        <a-input
          v-else
          :ref="(node) => setControl(field.name, node)"
          :aria-label="label(field)"
          :aria-invalid="errorField === field.name"
          v-model:value="form[field.name]"
          :type="inputType(field)"
          :required="required(field)"
          :maxlength="maxLength(field)"
          :max="field.name === 'birthday' ? today : undefined"
          @focus="startBirthdayEdit(field)"
          @blur="finishBirthdayEdit(field)"
          @press-enter="finishBirthdayEdit(field)"
          :disabled="!canEdit(field) || saving"
          :placeholder="label(field)"
        />
        <span v-if="errorField === field.name" class="error" role="alert">{{ errorMessage }}</span>
        <span v-if="optionState(field).failed" class="option-error" role="alert">
          {{ t('iframeCustomers.optionsFailed', { field: label(field) }) }}
          <a-button
            type="text"
            html-type="button"
            :disabled="saving || optionState(field).loading"
            @click.prevent="retryOptions(field)"
          >
            {{ t('workbench.retry') }}
          </a-button>
        </span>
      </label>
      <fieldset
        v-for="field in shownObjectFields"
        :key="field.name"
        class="object-field"
        :disabled="!canEdit(field) || saving"
      >
        <legend>{{ label(field) }}</legend>
        <p v-if="!readable(field)">{{ customerFieldInput(customer, field) }}</p>
        <section
          v-for="(row, rowIndex) in objectRows[field.name]"
          :key="row.key"
          class="object-row"
        >
          <div class="object-heading">
            <strong>{{ t('iframeCustomers.objectIndex', { number: rowIndex + 1 }) }}</strong
            ><a-button
              type="text"
              v-if="canEdit(field) && objectRows[field.name].length > 1"
              html-type="button"
              @click="removeObject(field, rowIndex)"
            >
              {{ t('iframeCustomers.removeObject') }}
            </a-button>
          </div>
          <label v-for="child in objectDefinition(field)" :key="child.id">
            <span>{{ child.name }}</span>
            <a-date-picker
              v-if="['Date', 'Time'].includes(child.type)"
              :ref="(node) => setControl(field.name + ':' + row.key + ':' + child.id, node)"
              :value="row.values[child.id] || null"
              v-bind="dateOptions(child.type === 'Time')"
              :aria-invalid="errorField === field.name + ':' + row.key + ':' + child.id"
              :disabled="!canEdit(field) || saving"
              :placeholder="child.name"
              :get-popup-container="popupContainer"
              popup-class-name="customer-directory-dates"
              @change="row.values[child.id] = $event || ''"
              @open-change="onPopupChange(field.name + ':' + row.key + ':' + child.id, $event)"
            />
            <a-input
              v-else
              :ref="(node) => setControl(field.name + ':' + row.key + ':' + child.id, node)"
              :aria-invalid="errorField === field.name + ':' + row.key + ':' + child.id"
              v-model:value="row.values[child.id]"
              :type="objectInputType(child)"
              :maxlength="child.type === 'String' ? 255 : undefined"
              :placeholder="child.name"
            />
          </label>
        </section>
        <a-button
          type="text"
          html-type="button"
          class="add-object"
          v-if="canEdit(field)"
          :disabled="objectRows[field.name].length >= 10"
          @click="addObject(field)"
        >
          {{ t('iframeCustomers.addObject') }}
        </a-button>
      </fieldset>
      <p v-if="unsupportedRequired" class="error" role="alert">
        {{ t('iframeCustomers.unsupportedRequired') }}
      </p>
      <p v-if="error" class="error" role="alert">
        {{ errorMessage || t('iframeCustomers.saveFailed') }}
      </p>
      <a-button v-if="!inlineField" type="primary" :loading="saving" class="save" html-type="submit"
        :disabled="readonly || saving || unsupportedRequired || (editing && !changed)">
        {{ t('iframeCustomers.save') }}
      </a-button>
    </form>
    <a-button v-if="inlineField && error" type="text" class="inline-retry" :disabled="saving || readonly" @click="submit">
      {{ t('workbench.retry') }}
    </a-button>
    <WorkbenchLoading v-if="inlineField && saving" />
    <a-modal
      v-if="!inlineField"
      :open="leavePrompt"
      :title="t('iframeCustomers.unsavedTitle')"
      wrap-class-name="customer-unsaved-modal"
      :closable="false"
      :get-container="modalContainer"
      :mask-closable="false"
      width="calc(100% - 32px)"
      :style="{ maxWidth: '360px' }"
      centered
      @ok="discardAndLeave"
      @cancel="continueEditing"
    >
      <template #title>
        <div class="unsaved-heading">
          <span class="unsaved-icon" aria-hidden="true">
            <EditOutlined />
          </span>
          <span>{{ t('iframeCustomers.unsavedTitle') }}</span>
        </div>
      </template>
      <p class="unsaved-description">{{ t('iframeCustomers.unsavedDescription') }}</p>
      <template #footer>
        <div class="unsaved-actions">
          <a-button @click="continueEditing">
            {{ t('iframeCustomers.continueEditing') }}
          </a-button>
          <a-button type="primary" ghost danger @click="discardAndLeave">
            {{ t('iframeCustomers.discardChanges') }}
          </a-button>
        </div>
      </template>
    </a-modal>
  </div>
</template>
<script>
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { Button, DatePicker, Input, Modal, Select } from 'ant-design-vue';
import { EditOutlined } from '@ant-design/icons-vue';
import {
  canViewCustomerField,
  canReadCustomerField,
  canWriteCustomerField,
  isCustomerFieldRequired,
  isUnreadableCustomerFieldValue,
} from '../../shared/utils/customer/customerFieldPermissionsCore.mjs';
import i18n from '../i18n.js';
import {
  customerFieldOptions,
  supportsCustomerFieldEdit,
  canEditCustomerValue,
  customerFieldInput,
  rawCustomerValue,
  fieldDateInput,
  readableCustomValues,
  normalizeCustomerFields,
  canRoundTripCustom,
  isCustomerOwnerField,
} from '../utils/fields.js';

export default {
  name: 'IframeCustomerCreate',
  components: {
    WorkbenchBackButton,
    WorkbenchLoading,
    ASelect: Select,
    AModal: Modal,
    AButton: Button,
    EditOutlined,
    AInput: Input,
    ADatePicker: DatePicker,
    ATextarea: Input.TextArea,
  },
  props: {
    api: { type: Object, required: true },
    scope: { type: String, required: true },
    fields: { type: Array, required: true },
    editing: { type: Boolean, default: false },
    customer: { type: Object, default: () => ({}) },
    readonly: { type: Boolean, default: false },
    inlineField: { type: String, default: '' },
  },
  emits: ['back', 'saved'],
  setup(props, { emit, expose }) {
    const { t } = i18n.global;
    const fieldDefinitions = computed(() => props.inlineField ? props.fields : normalizeCustomerFields(props.fields));
    const editorRoot = ref(null);
    const leavePrompt = ref(false);
    let pendingLeave = null;
    const modalContainer = () => editorRoot.value?.closest('.workbench') || document.body;
    function requestLeave(leave = () => emit('back')) {
      if (!active || saving.value || leavePrompt.value) return;
      if (changed.value) {
        pendingLeave = leave;
        leavePrompt.value = true;
      } else leave();
    }
    function continueEditing() {
      leavePrompt.value = false;
      pendingLeave = null;
    }
    function discardAndLeave() {
      if (!active || saving.value || !leavePrompt.value) return;
      const leave = pendingLeave;
      continueEditing();
      leave?.();
    }
    function beforeUnload(event) {
      if (changed.value) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    let pendingSubmission = null;
    const baselineRevision = ref(0);
    const openPopups = new Set();
    let blurTimer;
    function inFieldScope(field) {
      return !props.inlineField || field.name === props.inlineField ||
        (['age', 'birthday'].includes(props.inlineField) && ['age', 'birthday'].includes(field.name));
    }
    function onFieldBlur(event) {
      if (!props.inlineField || editorRoot.value?.contains(event.relatedTarget)) return;
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (active && !openPopups.size && !editorRoot.value?.contains(document.activeElement)) void commit();
      }, 0);
    }
    function onPopupChange(key, open) {
      if (!props.inlineField) return;
      if (open) openPopups.add(key);
      else {
        openPopups.delete(key);
        onFieldBlur({ relatedTarget: null });
      }
    }
    async function commit() {
      await nextTick();
      if (!active || props.readonly) return false;
      if (pendingSubmission) return pendingSubmission;
      return !changed.value || submit();
    }
    async function focusInput() {
      await nextTick();
      if (active) (controls.get(props.inlineField) || controls.values().next().value)?.focus?.();
    }
    expose?.({ requestLeave, commit, focusInput });
    const form = reactive(props.editing ? {} : { weight: 5 });
    const original = {};
    const initialCustomerId = props.customer?.customer_id || props.customer?.id;
    const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);
    const countries = ref([]);
    const agents = ref([]);
    const tags = ref([]);
    const today = new Date().toLocaleDateString('en-CA');
    const saving = ref(false);
    const error = ref(false);
    const errorMessage = ref('');
    const errorField = ref('');
    const controls = new Map();
    function setControl(key, node) {
      if (node) controls.set(key, node);
      else controls.delete(key);
    }
    function invalid(field, reason = 'invalidField', key = field.name) {
      error.value = true;
      errorField.value = key;
      errorMessage.value = t(`iframeCustomers.${reason}`, {
        field: label(field),
      });
      nextTick(() => {
        if (active) controls.get(key)?.focus?.();
      });
    }
    const optionVersions = { countries: 0, agents: 0, tags: 0 };
    let agentQuery = '';
    let agentSearchTimer;
    function searchOptions(field, query) {
      if (!isCustomerOwnerField(field) || !canEdit(field) || saving.value) return;
      agentQuery = String(query || '').trim();
      clearTimeout(agentSearchTimer);
      optionVersions.agents += 1;
      optionStates.agents.loading = false;
      agentSearchTimer = setTimeout(() => {
        if (active) loadOptions('agents');
      }, 1000);
    }
    const optionStates = reactive({
      countries: { loading: false, failed: false },
      agents: { loading: false, failed: false },
      tags: { loading: false, failed: false },
    });
    const idleOptions = { loading: false, failed: false };
    function optionKey(field) {
      if (isCustomerOwnerField(field)) return 'agents';
      if (!field.is_preset) return '';
      return (
        {
          country: 'countries',
          tags: 'tags',
          his_tags: 'tags',
        }[field.name] || ''
      );
    }
    function optionState(field) {
      return optionStates[optionKey(field)] || idleOptions;
    }
    async function loadOptions(key) {
      const state = optionStates[key];
      if (!active || !state || state.loading) return;
      const version = ++optionVersions[key];
      state.loading = true;
      state.failed = false;
      try {
        const response =
          key === 'agents' ? await props.api.agents(agentQuery) : await props.api[key]();
        if (response.data?.code !== 0) throw new Error('Options unavailable');
        const data = response.data.data;
        const rows = key === 'tags' ? data?.items : key === 'agents' ? data?.records : data;
        if (!Array.isArray(rows)) throw new Error('Invalid option response');
        if (!active || version !== optionVersions[key]) return;
        if (key === 'countries')
          countries.value = rows
            .filter((item) => item.iso2)
            .map((item) => ({ value: item.iso2, label: item.name }));
        if (key === 'agents') {
          const selectedIds = new Set([form.belong_seat_user, form.seat_user_id]);
          const options = new Map(agents.value
            .filter(item => selectedIds.has(item.value))
            .map(item => [item.value, item]));
          for (const item of rows) {
            const value = String(item?.user_id ?? '');
            if (/^[1-9]\d*$/.test(value)) options.set(value, { value, label: item.nick_name || value });
          }
          agents.value = [...options.values()];
        }
        if (key === 'tags')
          tags.value = rows.map((item) => ({
            value: item.id,
            label: item.tag_name,
          }));
      } catch (e) {
        if (active && version === optionVersions[key]) state.failed = true;
      } finally {
        if (active && version === optionVersions[key]) state.loading = false;
      }
    }
    function retryOptions(field) {
      return loadOptions(optionKey(field));
    }
    function backendMessage(response) {
      const data = response?.data;
      const message = data?.message || data?.msg;
      return typeof message === 'string' ? message : '';
    }
    let active = true;
    onBeforeUnmount(() => {
      active = false;
      clearTimeout(agentSearchTimer);
      clearTimeout(blurTimer);
      controls.clear();
      pendingLeave = null;
      if (typeof window !== 'undefined') window.removeEventListener('beforeunload', beforeUnload);
    });
    const objectDefinition = customerFieldOptions;
    const objectRows = reactive({});
    let objectKey = 0;
    function addObject(field) {
      if (!canEdit(field) || saving.value) return;
      if (!objectRows[field.name]) objectRows[field.name] = [];
      if (objectRows[field.name].length < 10)
        objectRows[field.name].push({ key: ++objectKey, values: {} });
    }
    function removeObject(field, index) {
      if (!canEdit(field) || saving.value || !(objectRows[field.name]?.length > 1)) return;
      const [removed] = objectRows[field.name].splice(index, 1);
      if (removed) for (const key of openPopups) {
        if (key.startsWith(`${field.name}:${removed.key}:`)) openPopups.delete(key);
      }
    }
    function objectInputType(child) {
      return child.type === 'Long' ? 'number' : 'text';
    }
    const editableFields = computed(() =>
      fieldDefinitions.value
        .filter(
          (field) =>
            inFieldScope(field) && canViewCustomerField(field) &&
            supportsCustomerFieldEdit(field) &&
            (!props.editing || ![false, 0, '0', 'false'].includes(field.is_display))
        )
    );
    const objectFields = computed(() =>
      editableFields.value.filter((field) => !field.is_preset && field.field_type === 10)
    );
    const scalarFields = computed(() =>
      editableFields.value.filter((field) => field.is_preset || field.field_type !== 10)
    );
    const shownScalarFields = computed(() => scalarFields.value.filter(field => !props.inlineField || field.name === props.inlineField));
    const shownObjectFields = computed(() => objectFields.value.filter(field => !props.inlineField || field.name === props.inlineField));
    for (const field of objectFields.value) {
      objectRows[field.name] = [];
      if (canEdit(field)) addObject(field);
    }
    const unsupportedRequired = computed(
      () =>
        !props.editing &&
        fieldDefinitions.value.some(
          (field) =>
            canViewCustomerField(field) && isCustomerFieldRequired(field) && !supportsCustomerFieldEdit(field)
        )
    );
    function canEdit(field) {
      return (
        !props.readonly &&
        canViewCustomerField(field) &&
        (!props.editing || field.is_preset || canRoundTripCustom(props.customer)) &&
        canReadCustomerField(field) &&
        canWriteCustomerField(field) &&
        (!props.editing || canEditCustomerValue(props.customer, field, props.readonly))
      );
    }
    function readable(field) {
      return canReadCustomerField(field) && !isUnreadableCustomerFieldValue(customerFieldInput(props.customer, field));
    }
    function required(field) {
      return isCustomerFieldRequired(field);
    }
    function label(field) {
      const key = {
        'en-US': 'display_en_name',
        'es-MX': 'display_sp_name',
        'id-ID': 'display_id_name',
        'pt-BR': 'display_pt_br_name',
      }[i18n.global.locale.value];
      return field[key] || field.display_name || field.label || field.name;
    }
    function isSelect(field) {
      return field.is_preset
        ? [
            'weight',
            'belong_seat_user',
            'seat_user_id',
            'country',
            'gender',
            'tags',
            'his_tags',
          ].includes(field.name)
        : [3, 4].includes(field.field_type);
    }
    function isMultiple(field) {
      return (
        ['tags', 'his_tags'].includes(field.name) || (!field.is_preset && field.field_type === 4)
      );
    }
    function options(field) {
      if (field.name === 'weight' && field.is_preset)
        return [1, 2, 3, 4, 5].map((value) => ({
          value,
          label: String(value),
        }));
      if (field.name === 'gender' && field.is_preset)
        return [
          { value: 0, label: t('iframeCustomers.female') },
          { value: 1, label: t('iframeCustomers.male') },
        ];
      if (field.name === 'country' && field.is_preset) return countries.value;
      if (isCustomerOwnerField(field)) {
        const selected = form[field.name];
        if (!selected || agents.value.some(option => option.value === selected)) return agents.value;
        return [{ value: selected, label: props.customer.belong_seat_user || selected }, ...agents.value];
      }
      if (['tags', 'his_tags'].includes(field.name) && field.is_preset) return tags.value;
      return customerFieldOptions(field).filter(value => value?.id != null).map((value) => ({
        label: value.name,
        value: value.id,
      }));
    }
    function maxLength(field) {
      return {
        full_name: 255,
        first_name: 128,
        last_name: 128,
        line: 50,
        whats_app_phone: 128,
        whatsapp_bsuid: 128,
      }[field.name];
    }
    function isDateField(field) {
      return field.is_preset ? field.name === 'birthday' : [5, 6].includes(field.field_type);
    }
    function dateOptions(withTime = false) {
      return {
        valueFormat: withTime ? 'YYYY-MM-DD[T]HH:mm' : 'YYYY-MM-DD',
        format: withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD',
        showTime: withTime ? { format: 'HH:mm' } : false,
      };
    }
    function birthdayDisabledDate(date) {
      return !!date && date.format('YYYY-MM-DD') > today;
    }
    function changeDate(field, value) {
      const next = value || '';
      if ((form[field.name] || '') === next) return;
      form[field.name] = next;
      if (field.is_preset && field.name === 'birthday') syncBirthday(field);
    }
    function inputType(field) {
      if (field.name === 'email') return 'email';
      if (!field.is_preset && field.field_type === 2) return 'number';
      return 'text';
    }
    const birthdayFocusValues = new Map();
    function startBirthdayEdit(field) {
      if (field.is_preset && ['age', 'birthday'].includes(field.name)) {
        birthdayFocusValues.set(field.name, form[field.name]);
      }
    }
    function finishBirthdayEdit(field) {
      if (!birthdayFocusValues.has(field.name)) return;
      const previous = birthdayFocusValues.get(field.name);
      if (String(previous ?? '') !== String(form[field.name] ?? '')) syncBirthday(field);
      birthdayFocusValues.set(field.name, form[field.name]);
    }
    function birthdayFromAge(value) {
      if (value == null || value === '') return '';
      const date = new Date();
      date.setFullYear(date.getFullYear() - Number(value));
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')].join('-');
    }
    function syncBirthday(field) {
      if (!field.is_preset) return;
      if (field.name === 'birthday') {
        if (!form.birthday) {
          form.age = '';
          return;
        }
        const birth = new Date(`${form.birthday}T00:00:00`);
        const current = new Date();
        let age = current.getFullYear() - birth.getFullYear();
        if (
          current.getMonth() < birth.getMonth() ||
          (current.getMonth() === birth.getMonth() && current.getDate() < birth.getDate())
        )
          age -= 1;
        form.age = age;
      } else if (field.name === 'age') {
        if (form.age === '') {
          form.birthday = '';
          return;
        }
        if (!/^([1-9][0-9]{0,2}|1000|0)$/.test(String(form.age))) return;
        form.birthday = birthdayFromAge(form.age);
      }
    }
    if (props.editing) {
      for (const field of scalarFields.value) {
        let value = customerFieldInput(props.customer, field);
        if (isCustomerOwnerField(field) && readable(field)) {
          const id = String(props.customer.seat_user_id ?? value);
          value = /^[1-9]\d*$/.test(id) ? id : undefined;
        }
        form[field.name] = Array.isArray(value) ? [...value] : value;
        original[field.name] = value === undefined ? value : JSON.parse(JSON.stringify(value));
      }
      for (const field of objectFields.value) {
        if (!readable(field)) {
          objectRows[field.name] = [];
          continue;
        }
        const rows = rawCustomerValue(props.customer, field);
        objectRows[field.name] = (Array.isArray(rows) ? rows : []).map((row) => ({
          key: ++objectKey,
          source: JSON.parse(JSON.stringify(Array.isArray(row) ? row : [])),
          values: Object.fromEntries(
            objectDefinition(field).map((child) => {
              const value = (Array.isArray(row) ? row : []).find(
                (item) => String(item.id) === String(child.id)
              )?.value;
              return [
                child.id,
                ['Date', 'Time'].includes(child.type)
                  ? fieldDateInput(value, child.type === 'Time')
                  : value ?? '',
              ];
            })
          ),
        }));
        for (const row of objectRows[field.name])
          row.initialValues = JSON.parse(JSON.stringify(row.values));
        if (!objectRows[field.name].length) addObject(field);
        original[field.name] = JSON.stringify(objectRows[field.name].map((row) => row.values));
      }
    } else {
      Object.assign(original, form);
      for (const field of objectFields.value) {
        original[field.name] = JSON.stringify(objectRows[field.name].map(row => row.values));
      }
    }
    const fieldChanged = (field) =>
      field.field_type === 10 && !field.is_preset
        ? JSON.stringify((objectRows[field.name] || []).map((row) => row.values)) !==
          original[field.name]
        : !equal(form[field.name], original[field.name]);
    const changed = computed(() => {
      baselineRevision.value;
      return editableFields.value.some(field => canEdit(field) && fieldChanged(field));
    });
    function popupContainer(node) {
      return node.closest('.workbench') || document.body;
    }
    async function performSubmit() {
      if (
        !active ||
        leavePrompt.value ||
        props.readonly ||
        saving.value ||
        unsupportedRequired.value ||
        (props.editing &&
          (!changed.value ||
            !initialCustomerId ||
            String(initialCustomerId) !== String(props.customer.customer_id || props.customer.id)))
      )
        return false;
      error.value = false;
      errorMessage.value = '';
      errorField.value = '';
      const inputSnapshot = JSON.parse(JSON.stringify(form));
      const objectSnapshot = Object.fromEntries(
        objectFields.value.map((field) => [
          field.name,
          JSON.stringify((objectRows[field.name] || []).map((row) => row.values)),
        ])
      );
      const payload = {};
      const custom = {};
      for (const field of scalarFields.value) {
        if (!canEdit(field) || (props.editing && !fieldChanged(field)))
          continue;
        let value = form[field.name];
        if (typeof value === 'string') value = value.trim();
        const empty = value == null || value === '' || (Array.isArray(value) && !value.length);
        if (required(field) && empty) {
          invalid(field, 'requiredField');
          return false;
        }
        if (empty) {
          if (props.editing) {
            if (isCustomerOwnerField(field)) payload.seat_user_id = 0;
            else if (field.is_preset)
              payload[field.name] = Array.isArray(form[field.name]) ? [] : '';
            else
              custom[field.name] =
                field.field_type === 4 ? [] : [3, 5, 6].includes(field.field_type) ? null : '';
          }
          continue;
        }
        if (isUnreadableCustomerFieldValue(value)) {
          invalid(field);
          return false;
        }
        if (
          field.name === 'email' &&
          !/^\w+([-+.']\w+)*@\w+([-.]\w+)*\.\w+([-.]\w+)*$/.test(value)
        ) {
          invalid(field);
          return false;
        }
        if (
          (['sms_phone', 'viber_phone', 'zalo'].includes(field.name) ||
            (!field.is_preset && field.field_type === 11)) &&
          !/^[0-9]{6,20}$/.test(value)
        ) {
          invalid(field);
          return false;
        }
        if (['messenger', 'instagram'].includes(field.name) && !/^[0-9]+$/.test(value)) {
          invalid(field);
          return false;
        }
        if (field.name === 'age' && !/^([1-9][0-9]{0,2}|1000|0)$/.test(String(value))) {
          invalid(field);
          return false;
        }
        if (field.name === 'birthday' && value > today) {
          invalid(field);
          return false;
        }
        if (maxLength(field) && String(value).length > maxLength(field)) {
          invalid(field);
          return false;
        }
        if (!field.is_preset && [5, 6].includes(field.field_type))
          value = new Date(value).getTime();
        if (!field.is_preset && field.field_type === 2) value = Number(value);
        if (typeof value === 'number' && !Number.isFinite(value)) {
          invalid(field);
          return false;
        }
        if (field.is_preset)
          payload[isCustomerOwnerField(field) ? 'seat_user_id' : field.name] = value;
        else custom[field.name] = value;
      }
      if (Object.prototype.hasOwnProperty.call(payload, 'age') && !Object.prototype.hasOwnProperty.call(payload, 'birthday')) {
        const birthday = fieldDefinitions.value.find((field) => field.name === 'birthday');
        if (birthday && (!canViewCustomerField(birthday) || !canReadCustomerField(birthday) || !canWriteCustomerField(birthday)))
          return false;
        // Age edits persist their source even when the display profile hides birthday.
        payload.birthday = birthdayFromAge(payload.age);
      }
      for (const field of objectFields.value) {
        if (!canEdit(field) || (props.editing && !fieldChanged(field)))
          continue;
        const rows = [];
        for (const row of objectRows[field.name]) {
          const definition = objectDefinition(field);
          const values = props.editing
            ? (row.source || []).filter(
                (item) => !definition.some((child) => String(child.id) === String(item.id))
              )
            : [];
          for (const child of definition) {
            let value = row.values[child.id];
            if (isUnreadableCustomerFieldValue(value)) {
              invalid(field, 'invalidField', `${field.name}:${row.key}:${child.id}`);
              return false;
            }
            if (props.editing && row.initialValues && equal(value, row.initialValues[child.id])) {
              const existing = row.source.find((item) => String(item.id) === String(child.id));
              if (existing) values.push({ id: existing.id, value: existing.value });
              continue;
            }
            if (value == null || value === '') {
              if (props.editing)
                values.push({ id: child.id, value: child.type === 'String' ? '' : null });
              continue;
            }
            if (child.type === 'Long') {
              if (
                !Number.isFinite(Number(value)) ||
                String(value).replace(/[-.]/g, '').length > 15
              ) {
                invalid(
                  { ...field, display_name: child.name },
                  'invalidField',
                  `${field.name}:${row.key}:${child.id}`
                );
                return false;
              }
              value = Number(value);
            } else if (['Date', 'Time'].includes(child.type)) {
              value = new Date(value).getTime();
              if (!Number.isFinite(value)) {
                invalid(
                  { ...field, display_name: child.name },
                  'invalidField',
                  `${field.name}:${row.key}:${child.id}`
                );
                return false;
              }
            } else if (String(value).length > 255) {
              invalid(
                { ...field, display_name: child.name },
                'invalidField',
                `${field.name}:${row.key}:${child.id}`
              );
              return false;
            }
            values.push({ id: child.id, value });
          }
          if (values.some((item) => item.value != null && item.value !== '')) rows.push(values);
        }
        if (!rows.length && required(field)) {
          invalid(field, 'requiredField');
          return false;
        }
        if (rows.length || props.editing) custom[field.name] = rows;
      }
      if (Object.keys(custom).length)
        payload.customize_field = JSON.stringify(
          props.editing ? { ...readableCustomValues(props.customer, fieldDefinitions.value), ...custom } : custom
        );
      if (props.editing && !Object.keys(payload).length) return false;
      saving.value = true;
      try {
        const submitted = props.editing
          ? { id: props.customer.customer_id || props.customer.id, ...payload }
          : payload;
        // The chat update API accepts a field patch. The directory PUT expects a complete record.
        const patchUpdate = props.inlineField || Object.hasOwn(payload, 'seat_user_id');
        const response = props.editing
          ? await (patchUpdate ? props.api.update(submitted) : props.api.updateDirectory(submitted))
          : await props.api.add(props.scope, submitted);
        if (response.data?.code !== 0) {
          if (active) {
            error.value = true;
            errorMessage.value = backendMessage(response);
          }
          return false;
        }
        if (active && !props.readonly) {
          for (const field of editableFields.value) {
            original[field.name] = field.field_type === 10 && !field.is_preset
              ? objectSnapshot[field.name] : inputSnapshot[field.name];
          }
          baselineRevision.value++;
          const field = editableFields.value.find(item => item.name === props.inlineField);
          const optionLabels = field && isSelect(field) && options(field);
          const selected = field ? inputSnapshot[field.name] : null;
          const displayLabel = optionLabels && (Array.isArray(selected) ? selected : [selected])
            .filter(value => value !== undefined && value !== null && value !== '')
            .map(value => optionLabels.find(option => String(option.value) === String(value))?.label ?? value)
            .join(', ');
          emit('saved', props.editing ? submitted : undefined, displayLabel);
          return true;
        }
      } catch (e) {
        if (active) {
          error.value = true;
          errorMessage.value = backendMessage(e.response);
        }
      } finally {
        if (active) saving.value = false;
      }
    }
    function submit() {
      if (pendingSubmission) return pendingSubmission;
      pendingSubmission = performSubmit().finally(() => {
        pendingSubmission = null;
      });
      return pendingSubmission;
    }
    onMounted(() => {
      if (typeof window !== 'undefined') window.addEventListener('beforeunload', beforeUnload);
      const keys = new Set(
        editableFields.value.filter(canEdit).map(optionKey).filter(Boolean)
      );
      return Promise.all([...keys].map(loadOptions));
    });
    return {
      t,
      onPopupChange,
      onFieldBlur,
      editorRoot,
      leavePrompt,
      requestLeave,
      continueEditing,
      discardAndLeave,
      modalContainer,
      beforeUnload,
      form,
      changed,
      saving,
      error,
      errorMessage,
      errorField,
      setControl,
      searchOptions,
      isCustomerOwnerField,
      optionState,
      retryOptions,
      editableFields,
      shownScalarFields,
      shownObjectFields,
      objectRows,
      objectDefinition,
      objectInputType,
      addObject,
      removeObject,
      unsupportedRequired,
      required,
      readable,
      customerFieldInput,
      canEdit,
      label,
      options,
      isSelect,
      isMultiple,
      inputType,
      isDateField,
      dateOptions,
      birthdayDisabledDate,
      changeDate,
      maxLength,
      today,
      syncBirthday,
      startBirthdayEdit,
      finishBirthdayEdit,
      popupContainer,
      submit,
    };
  },
};
</script>
<style lang="less" scoped>
@import '../styles/controls.less';
.customer-button-layout();
.inline-field-form {
  flex: 1;
  min-width: 0;
  form { padding: 0; }
  label { margin: 0; }
  .object-field { margin: 0; padding: 6px; }
}
header {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  color: #18372e;
  font-size: 14px;
}
form {
  padding: 4px 0 16px;
}
label {
  display: block;
  margin: 12px 0;
  color: #526b5e;
  font-size: 12px;
}
label > span:not(.ant-picker) {
  display: block;
  margin-bottom: 6px;
}
label b {
  color: #c44;
}
.ant-input,
.ant-select,
.ant-picker {
  width: 100%;
  min-height: 40px;
}
.ant-input,
.ant-picker {
  padding: 8px 10px;
  border: 1px solid #dce9e1;
  border-radius: 9px;
  color: #18372e;
}
.error {
  color: #b53b3b;
  font-size: 12px;
}
.object-field {
  min-width: 0;
  margin: 16px 0;
  padding: 12px;
  border: 1px solid #dce9e1;
  border-radius: 12px;
}
.object-field legend {
  width: auto;
  margin: 0;
  padding: 0 4px;
  color: #526b5e;
  font-size: 12px;
}
.object-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}
.object-row + .object-row {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #edf2ef;
}
.object-field button {
  min-height: 32px;
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: #edf7f1;
  color: #078b59;
}
.object-field button:disabled {
  opacity: 0.5;
  cursor: default;
}
.option-error {
  margin-top: 6px;
  color: #b53b3b;
  line-height: 1.5;
}
.option-error button {
  min-height: 32px;
  margin-left: 6px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #078b59;
}
.save {
  width: 100%;
  min-height: 44px;
  border: 0;
  border-radius: 10px;
  background: #10b879;
  color: white;
  font-weight: 700;
}
.save:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>

<style lang="less">
// The modal is teleported; keep every rule inside this dialog's own wrapper.
.customer-unsaved-modal {
  .ant-modal-content {
    overflow: hidden;
    border: 1px solid #e6eeea;
    border-radius: 16px;
    box-shadow: 0 16px 48px rgba(24, 55, 46, 0.16);
  }
  .ant-modal-header {
    padding: 22px 20px 0;
    border-bottom: 0;
    background: #fff;
  }
  .ant-modal-body {
    padding: 12px 20px 22px;
  }
  .ant-modal-footer {
    margin: 0;
    padding: 0 20px 20px;
    border-top: 0;
  }
  .unsaved-heading {
    display: flex;
    align-items: center;
    gap: 10px;
    color: #203c32;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .unsaved-icon {
    display: grid;
    flex: 0 0 32px;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 10px;
    background: #fff5df;
    color: #946213;
  }
  .unsaved-icon .anticon {
    font-size: 18px;
  }
  .unsaved-description {
    margin: 0;
    color: #61796d;
    font-size: 13px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }
  .unsaved-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .unsaved-actions .ant-btn {
    width: 100%;
    min-width: 0;
    height: auto;
    min-height: 32px;
    margin: 0;
    padding: 4px 8px;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>

<style lang="less">
.customer-directory-dates {
  max-width: calc(100vw - 16px);
  .ant-picker-panel-container { max-height: calc(100vh - 24px); overflow: auto; }
  .ant-picker-datetime-panel { flex-direction: column; }
  .ant-picker-time-panel { width: 100%; border-left: 0; }
  .ant-picker-time-panel-column { flex: 1; height: 110px; }
  .ant-picker-date-panel { width: ~"min(280px, calc(100vw - 16px))"; }
  .ant-picker-body { padding: 8px; }
  .ant-picker-content { width: 100%; }
  .ant-picker-footer { width: auto; }
}
</style>
