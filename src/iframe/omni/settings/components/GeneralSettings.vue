<!-- 组件：编辑自动接听、延时、时区和音量，遵循租户强制配置。 -->
<template>
  <section class="general">
    <header>
      <WorkbenchBackButton :disabled="busy" :label="t('settings.back')" @click="$emit('back')" /><strong>{{
        t('settings.general')
      }}</strong>
    </header>
    <div class="card">
      <label class="row"
        ><span>{{ t('settings.autoAnswer') }}</span
        ><a-switch v-model:checked="draft.enabled" :disabled="settings.globalLocked || busy" :aria-label="t('settings.autoAnswer')" /></label>
      <p class="hint">{{ t(settings.globalLocked ? 'settings.globalLocked' : 'settings.autoHint') }}</p>
      <label class="row"
        ><span>{{ t('settings.delay') }}</span
        ><a-input-number v-model:value="draft.delay" class="delay" :min="0" :max="10" :step="1" :controls="false" :disabled="settings.globalLocked || !draft.enabled || busy" /></label>
    </div>
    <div class="card">
      <label class="field"
        ><span>{{ t('settings.timezone') }}</span>
        <a-select
          class="timezone-select"
          popup-class-name="omni-timezone-options"
          :aria-label="t('settings.timezone')"
          :virtual="false"
          :value="
            zones.some((zone) => zone.value === draft.timeZoneId) ? draft.timeZoneId : undefined
          "
          @change="draft.timeZoneId = $event"
          :placeholder="t('settings.chooseTimezone')"
          :options="zones"
          :loading="zonesLoading"
          :disabled="busy || zonesLoading"
          :get-popup-container="popupContainer"
        />
      </label>
      <p v-if="zonesFailed" role="alert">
        {{ t('settings.loadFailed') }}
        <a-button html-type="button" @click="loadZones">{{ t('settings.retry') }}</a-button>
      </p>
    </div>
    <div class="card sound-card">
      <label class="field">
        <span class="field-heading">
          <span>{{ t('settings.playVolume') }}</span>
          <output>{{ draft.playVolume }}%</output>
        </span>
        <a-slider
          v-model:value="draft.playVolume"
          :min="0"
          :max="100"
          :step="10"
          :disabled="busy"
          :aria-label-for-handle="t('settings.playVolume')"
        />
      </label>
      <label class="field">
        <span class="field-heading">
          <span>{{ t('settings.callVolume') }}</span>
          <output>{{ draft.callVolume }}%</output>
        </span>
        <a-slider
          v-model:value="draft.callVolume"
          :min="0"
          :max="100"
          :step="10"
          :disabled="busy"
          :aria-label-for-handle="t('settings.callVolume')"
        />
      </label>
    </div>
    <p v-if="failed" role="alert">{{ t('settings.saveFailed') }}</p>
    <a-button html-type="button" class="save" :disabled="busy || !valid" @click="save" :loading="busy">
      {{ t('settings.save') }}
    </a-button>
  </section>
</template>
<script>
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { Select, Slider, Switch, InputNumber, Button } from 'ant-design-vue';
import { t } from '../i18n';
export default {
  name: 'IframeGeneralSettings',
  components: { AButton: Button, WorkbenchBackButton, ASlider: Slider, ASelect: Select, ASwitch: Switch, AInputNumber: InputNumber },
  props: {
    api: { type: Object, required: true },
    settings: { type: Object, required: true },
    applySettings: { type: Function, required: true },
  },
  emits: ['back'],
  setup(props, { emit }) {
    const draft = reactive({
      enabled: props.settings.enabled,
      delay: props.settings.delay,
      timeZoneId: props.settings.timeZoneId == null ? undefined : String(props.settings.timeZoneId),
      playVolume: props.settings.playVolume,
      callVolume: props.settings.callVolume,
    });
    const zones = ref([]),
      zonesLoading = ref(false),
      zonesFailed = ref(false),
      busy = ref(false),
      failed = ref(false);
    let generation = 0;
    const valid = computed(
      () =>
        Number.isInteger(draft.delay) &&
        draft.delay >= 0 &&
        draft.delay <= 10 &&
        [draft.playVolume, draft.callVolume].every(
          (value) => Number.isFinite(value) && value >= 0 && value <= 100
        )
    );
    watch(
      () => [props.settings.globalLocked, props.settings.enabled, props.settings.delay],
      ([locked, enabled, delay], [previouslyLocked]) => {
        if (locked || previouslyLocked) {
          draft.enabled = enabled;
          draft.delay = delay;
        }
      }
    );
    const popupContainer = (trigger) => trigger.closest('.omni-phone') || trigger.parentNode;
    const loadZones = async () => {
      const id = ++generation;
      zonesLoading.value = true;
      zonesFailed.value = false;
      try {
        const response = await props.api.getTimeZones();
        if (response?.data?.code !== 0 || !Array.isArray(response.data.data))
          throw new Error('Time zone request failed');
        if (id === generation)
          zones.value = response.data.data.filter(item => item?.id != null).map((item) => ({
            value: String(item.id),
            label: `(${item.time_zone}) ${item.area}`,
            timeZone: item.time_zone,
          }));
      } catch (_) {
        if (id === generation) zonesFailed.value = true;
      } finally {
        if (id === generation) zonesLoading.value = false;
      }
    };
    const save = async () => {
      if (busy.value || !valid.value) return;
      busy.value = true;
      failed.value = false;
      try {
        const zone = zones.value.find((item) => item.value === draft.timeZoneId);
        if (String(draft.timeZoneId) !== String(props.settings.timeZoneId) && !zone)
          throw new Error('Unknown time zone');
        if (await props.applySettings({ ...draft, timeZone: zone?.timeZone }) === false)
          throw new Error('Settings could not be applied');
        emit('back');
      } catch (_) {
        failed.value = true;
      } finally {
        busy.value = false;
      }
    };
    onMounted(loadZones);
    onBeforeUnmount(() => {
      generation += 1;
    });
    return {
      t,
      draft,
      zones,
      zonesLoading,
      zonesFailed,
      busy,
      failed,
      valid,
      popupContainer,
      loadZones,
      save,
    };
  },
};
</script>
<style lang="less" scoped>
.general {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  box-sizing: border-box;
  padding-bottom: 12px;
  color: #2d493e;
  font-size: 12px;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  flex: none;
  font-size: 16px;
}

.card {
  flex: none;
  margin: 8px 0;
  padding: 10px 12px;
  border: 1px solid #e2ebe6;
  border-radius: 12px;
  background: #fff;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 42px;
  gap: 10px;
}
.row + .row {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #eef3f0;
}
.field-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.field-heading output {
  min-width: 42px;
  padding: 2px 6px;
  border-radius: 6px;
  background: #eef8f3;
  color: #087e54;
  font-size: 11px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.sound-card {
  margin-bottom: 16px;
}
.sound-card .field + .field {
  padding-top: 12px;
  border-top: 1px solid #eef3f0;
}
.delay {
  width: 72px;
  min-height: 38px;
  padding: 0;
  border: 1px solid #dce8e2;
  border-radius: 9px;
  background: #fff;
  color: #18372e;
}
.general :deep(.ant-switch) { flex: none; min-width: 42px; height: 24px; }
.general :deep(.ant-switch:not(.ant-switch-checked)) { background: #cbd8d1; }
.general :deep(.ant-switch-handle) { top: 3px; }
.general :deep(.ant-input-number-input) { height: 36px; padding: 0 9px; }
// Keep the volume track and spacing consistent with the iframe.
.general :deep(.ant-slider) {
  margin: 10px 7px;
}
.general :deep(.ant-slider-rail),
.general :deep(.ant-slider:hover .ant-slider-rail) {
  height: 6px;
  background: #e5ede9;
}
.general :deep(.ant-slider-track),
.general :deep(.ant-slider:hover .ant-slider-track) {
  height: 6px;
  background: var(--settings-primary, #00a062);
}
.general :deep(.ant-slider-handle) {
  border-color: var(--settings-primary, #00a062);
  background: var(--settings-primary, #00a062);
}
.answer-label {
  display: grid;
  gap: 4px;
}
.answer-label small {
  color: #72857c;
  font-size: 10px;
  line-height: 1.5;
}
.hint {
  padding: 8px 10px;
  border-radius: 8px;
  background: #f4f9f6;
  font-size: 11px;
  line-height: 1.6;
  margin: 4px 0 8px;
  color: #72857c;
}
.field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  margin: 4px 0;
  min-width: 0;
}
.timezone-select {
  width: 100%;
  min-width: 0;
}
.save {
  flex: none;
  margin-top: auto;
  width: 100%;
  min-height: 42px;
  border: 0;
  border-radius: 12px;
  background: #08a969;
  color: white;
}
.save:disabled {
  opacity: 0.5;
}
</style>

<style>
.omni-timezone-options .ant-select-item-option-content {
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
