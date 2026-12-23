<!-- 组件：创建预约回呼任务的时间、号码、技能组及坐席表单。 -->
<template>
  <section
    class="callback-create"
    role="dialog"
    aria-modal="true"
    :aria-label="t('workbench.callbackTask')"
    @keydown.esc.stop="!busy && $emit('cancel')"
  >
    <header>
      <WorkbenchBackButton ref="backButton" :label="t('workbench.back')" @click="!busy && $emit('cancel')" />
      <strong>{{ t('workbench.callbackTask') }}</strong>
    </header>
    <form @submit.prevent="submit">
      <div class="form-content">
        <div class="form-card">
          <p v-if="loading" role="status"><WorkbenchLoading /></p>
          <p v-if="loadFailed" class="error" role="alert">
            {{ t('workbench.callbackLoadFailed') }}
            <a-button type="text" @click="load">{{
              t('workbench.retry')
            }}</a-button>
          </p>
          <label for="callback-schedule">{{ t('workbench.callbackSchedule') }} <em>*</em></label>
          <a-date-picker
            id="callback-schedule"
            v-model:value="schedule"
            show-time
            format="YYYY-MM-DD HH:mm:ss"
            value-format="YYYY-MM-DDTHH:mm:ss"
            :placeholder="t('workbench.callbackSchedule')"
            :get-popup-container="popupContainer"
            popup-class-name="omni-filter-dates"
            required
            :disabled="busy"
          />
          <label for="callback-timezone">{{ t('workbench.timezone') }} <em>*</em></label>
          <a-select
            :list-height="192"
            id="callback-timezone"
            :value="zoneId || undefined"
            :options="zoneOptions"
            :placeholder="t('workbench.timezone')"
            :disabled="loading || busy || loadFailed"
            show-search
            option-filter-prop="label"
            :get-popup-container="popupContainer"
            @change="zoneId = $event"
          />
          <label for="callback-phone">{{ t('workbench.phone') }} <em>*</em></label>
          <a-input id="callback-phone" v-model:value="phone" type="tel" required :disabled="busy" />
          <label for="callback-remark">{{ t('workbench.remark') }}</label>
          <a-textarea id="callback-remark" v-model:value="comment" :rows="3" :disabled="busy" />
          <a-checkbox class="checkbox-row" v-model:checked="sticky" :disabled="busy">{{
            t('workbench.callbackSticky')
          }}</a-checkbox>
          <template v-if="!sticky">
            <label for="callback-skillset">{{ t('workbench.skillset') }} <em>*</em></label>
            <a-select
              :list-height="192"
              id="callback-skillset"
              :value="skillsetId || undefined"
              :options="skillsetOptions"
              :placeholder="t('workbench.selectTransferSkillset')"
              :disabled="loading || busy || loadFailed"
              show-search
              allow-clear
              option-filter-prop="label"
              :get-popup-container="popupContainer"
              @change="skillsetId = $event || ''"
            />
            <a-checkbox class="checkbox-row" v-model:checked="prefer" :disabled="busy">{{
              t('workbench.callbackPrefer')
            }}</a-checkbox>
          </template>
          <p v-if="issue" class="error" role="alert">{{ t(`workbench.${issue}`) }}</p>
        </div>
      </div>
      <footer>
        <a-button type="text" html-type="submit" :disabled="busy || loading || loadFailed">
          <WorkbenchLoading v-if="busy" /><span>{{ t('workbench.callbackSave') }}</span>
        </a-button>
      </footer>
    </form>
  </section>
</template>
<script>
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { DatePicker, Checkbox, Input, Button, Select } from 'ant-design-vue';
import { buildCallbackPayload } from './utils/callbackTask';

const { t } = i18n.global;

export default {
  name: 'IframeCreateCallback',
  components: {
    AInput: Input,
    ATextarea: Input.TextArea,
    ACheckbox: Checkbox,
    ADatePicker: DatePicker,
    AButton: Button,
    WorkbenchBackButton,
    WorkbenchLoading,
    ASelect: Select,
  },
  props: {
    conversation: { type: Object, required: true },
    defaultTimezone: { type: String, required: true },
    fetchSkillsets: { type: Function, required: true },
    fetchTimezones: { type: Function, required: true },
    save: { type: Function, required: true },
  },
  emits: ['cancel'],
  setup(props) {
    const schedule = ref('');
    const phone = ref(props.conversation.phone_number || props.conversation.phone || '');
    const comment = ref('');
    const sticky = ref(false);
    const prefer = ref(false);
    const skillsetId = ref('');
    const zoneId = ref('');
    const skillsets = ref([]);
    const zones = ref([]);
    const loading = ref(false);
    const loadFailed = ref(false);
    const busy = ref(false);
    const issue = ref('');
    const backButton = ref(null);
    let disposed = false;
    let previousFocus;
    const zoneOptions = computed(() =>
      zones.value.map((item) => ({
        value: String(item.id),
        label: `(${item.time_zone}) ${item.area || ''}`,
      }))
    );
    const skillsetOptions = computed(() =>
      skillsets.value.map((item) => ({
        value: String(item.id),
        label: item.name,
      }))
    );
    const popupContainer = (trigger) => trigger.closest('.workbench') || trigger.parentElement;
    watch(sticky, () => {
      skillsetId.value = '';
      prefer.value = false;
    });
    async function load() {
      if (loading.value) return;
      loading.value = true;
      loadFailed.value = false;
      try {
        const [groups, timezones] = await Promise.all([
          props.fetchSkillsets(),
          props.fetchTimezones(),
        ]);
        if (disposed) return;
        if (
          groups?.data?.code !== 0 ||
          timezones?.data?.code !== 0 ||
          !Array.isArray(groups.data.data?.records) ||
          !Array.isArray(timezones.data.data)
        )
          throw new Error('Invalid options');
        skillsets.value = groups.data.data.records;
        zones.value = timezones.data.data;
        const initial = zones.value.find((item) => item.time_zone === props.defaultTimezone);
        zoneId.value = initial ? String(initial.id) : '';
      } catch (_) {
        if (!disposed) loadFailed.value = true;
      } finally {
        if (!disposed) loading.value = false;
      }
    }
    async function submit() {
      if (busy.value || loading.value || loadFailed.value) return false;
      issue.value = '';
      const { payload, error } = buildCallbackPayload({
        conversation: props.conversation, schedule: schedule.value, phone: phone.value, comment: comment.value,
        sticky: sticky.value, prefer: prefer.value,
        zone: zones.value.find(item => String(item.id) === zoneId.value),
        skillset: skillsets.value.find(item => String(item.id) === skillsetId.value),
      });
      if (!payload) { issue.value = error; return false; }
      busy.value = true;
      try {
        const saved = await props.save(payload);
        if (!disposed && !saved) issue.value = 'callbackSaveFailed';
        return !!saved;
      } catch (_) {
        if (!disposed) issue.value = 'callbackSaveFailed';
        return false;
      } finally {
        if (!disposed) busy.value = false;
      }
    }
    onMounted(() => {
      previousFocus = document.activeElement;
      nextTick(() => (backButton.value?.$el || backButton.value)?.focus({ preventScroll: true }));
      load();
    });
    onBeforeUnmount(() => {
      disposed = true;
      previousFocus?.focus?.();
    });
    return {
      t,
      schedule,
      phone,
      comment,
      sticky,
      prefer,
      skillsetId,
      zoneId,
      zoneOptions,
      skillsetOptions,
      loading,
      loadFailed,
      busy,
      issue,
      backButton,
      popupContainer,
      load,
      submit,
    };
  },
};
</script>
<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.callback-create {
  position: absolute;
  z-index: 35;
  inset: 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #f7faf8;
  color: #18372e;
  font-size: 12px;
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 56px;
    padding: 6px 12px;
    background: #fff;
    border-bottom: 1px solid #e5eee9;
    font-size: 13px;
  }
  button:not(.workbench-back-button) {
    border: 0;
    border-radius: 9px;
    font: inherit;
    cursor: pointer;
  }

  form {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .form-content {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 14px;
  }
  .form-card {
    min-width: 0;
    padding: 14px;
    border: 1px solid #e8f0ec;
    border-radius: 15px;
    background: #fff;
  }
  label {
    display: block;
    margin: 12px 0 7px;
    color: #536e63;
  }
  em {
    color: #e75353;
    font-style: normal;
  }
  :deep(.ant-select) {
    display: block;
    width: 100%;
    min-width: 0;
  }
  :deep(.ant-select-single .ant-select-selector) {
    min-height: 40px;
    min-width: 0;
    border-color: #dfeae4;
    border-radius: 9px;
  }
  :deep(.ant-select-single .ant-select-selection-item),
  :deep(.ant-select-single .ant-select-selection-placeholder) {
    line-height: 38px;
  }
  :deep(.ant-input),
  :deep(.ant-picker) {
    display: block;
    width: 100%;
    min-width: 0;
    min-height: 40px;
    padding: 10px;
    border: 1px solid #dfeae4;
    border-radius: 9px;
    background: #fff;
    color: #234638;
    font: inherit;
  }
  :deep(textarea.ant-input) {
    resize: vertical;
    min-height: 80px;
  }
  label.checkbox-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    margin: 8px 0 0;
    :deep(.ant-checkbox) { flex: none; top: 0; }
    :deep(.ant-checkbox + span) { min-width: 0; padding: 0; overflow-wrap: anywhere; }
  }
  input[type='checkbox'] {
    accent-color: #18b778;
    cursor: pointer;
  }

  .error {
    color: #b54343;
    overflow-wrap: anywhere;
    button {
      padding: 6px;
      color: inherit;
      background: #fff0ef;
    }
  }
  :disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  footer {
    flex: none;
    padding: 12px 14px;
    border-top: 1px solid #e5eee9;
    background: #fff;
    button {
      width: 100%;
      min-height: 44px;
      background: #18b778;
      color: #fff;
    }
  }
}
</style>
