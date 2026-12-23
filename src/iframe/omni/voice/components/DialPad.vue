<!-- 组件：主动外呼拨号盘，管理号码、国家归属、路由配置和拨打入口。 -->
<template>
  <div class="dial-backdrop" @click.self="close" @keydown.esc="close">
    <section
      class="dial-sheet"
      :class="{ configuring }"
      role="dialog"
      aria-modal="true"
      :aria-label="t('workbench.dial')"
    >
      <div class="handle" aria-hidden="true"></div>
      <header>
        <strong v-if="configuring">{{ t('workbench.outboundConfigure') }}</strong>
        <a-button type="text" ref="closeButton" :aria-label="t('workbench.close')" @click="close">
          <CloseOutlined />
        </a-button>
      </header>
      <template v-if="configuring">
        <div class="config-scroll">
          <OutboundSelection
            :state="outbound.state"
            :selection="outbound"
            :allow-default-route="allowDefaultRoute"
          />
          <p v-if="issue" class="issue" role="alert">{{ t('workbench.outboundRequired') }}</p>
        </div>
        <footer class="config-actions">
          <a-button type="text" @click="cancelConfig">{{ t('workbench.cancel') }}</a-button
          ><a-button
            type="text"
            class="primary"
            :disabled="outbound.state.loading"
            @click="saveConfig"
          >
            {{ t('workbench.outboundSave') }}
          </a-button>
        </footer>
      </template>
      <template v-else>
        <div class="dial-config">
          <a-button type="text" @click="openConfig">{{ t('workbench.outboundConfigure') }}</a-button
          ><strong>{{ summary.skillset || t('workbench.selectTransferSkillset') }}</strong
          ><span
            >{{ summary.route || t('workbench.outboundRequired')
            }}<template v-if="summary.number"> · {{ summary.number }}</template></span
          >
        </div>
        <a-select
          :list-height="192"
          class="country-select"
          :value="countryId || undefined"
          :options="countryOptions"
          :placeholder="t('workbench.outboundCountry')"
          :loading="countriesLoading"
          :disabled="lockedTarget || countriesLoading || countriesFailed || !countries.length"
          show-search
          allow-clear
          option-filter-prop="label"
          :get-popup-container="popupContainer"
          @change="selectCountry"
        />
        <p v-if="countriesFailed" class="issue" role="alert">
          {{ t('workbench.transferLoadFailed') }}
          <a-button type="text" @click="loadCountries">{{ t('workbench.retry') }}</a-button>
        </p>
        <a-input
          v-model:value="number"
          class="dial-number"
          type="tel"
          :readonly="lockedTarget"
          :placeholder="t('workbench.outboundNumberPlaceholder')"
          :aria-label="t('workbench.phone')"
          @keydown.enter.prevent="call"
        />
        <p class="call-state" role="status">{{ issue ? t('workbench.taskDialFailed') : '' }}</p>
        <div class="keypad">
          <a-button
            type="text"
            v-for="digit in '123456789*0#'"
            :key="digit"
            :disabled="lockedTarget"
            @click="appendDigit(digit)"
          >
            {{ digit }}<span>{{ letters[digit] || '' }}</span>
          </a-button>
        </div>
        <footer class="dial-actions">
          <a-button
            type="text"
            :aria-label="t('workbench.outboundClear')"
            class="clear"
            :disabled="lockedTarget"
            @click="number = ''"
          >
            <span class="clear-icon" aria-hidden="true" />
          </a-button>
          <a-button
            type="text"
            class="call"
            :disabled="!canDial || !number || busy || countriesLoading || countriesFailed"
            :aria-label="t('workbench.callNow')"
            @click="call"
          >
            <img src="../img/answer.svg" alt="" />
          </a-button>
          <a-button
            type="text"
            :aria-label="t('workbench.outboundBackspace')"
            :disabled="lockedTarget"
            @click="number = number.slice(0, -1)"
          >
            ⌫
          </a-button>
        </footer>
      </template>
    </section>
  </div>
</template>
<script>
import i18n from '../../i18n_config.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { CloseOutlined } from '@ant-design/icons-vue';
import { Input, Button, Select } from 'ant-design-vue';
import OutboundSelection from './OutboundSelection.vue';
const { t } = i18n.global;

export default {
  name: 'IframeDialPad',
  components: { AInput: Input, AButton: Button, OutboundSelection, CloseOutlined, ASelect: Select },
  props: {
    outbound: { type: Object, required: true },
    fetchCountries: { type: Function, required: true },
    countryStorageKey: { type: String, required: true },

    initialNumber: { type: String, default: '' },
    initialCountryCode: { type: String, default: '' },
    lockedTarget: { type: Boolean, default: false },
    canDial: { type: Boolean, default: false },
    allowDefaultRoute: { type: Boolean, default: false },
    dial: { type: Function, required: true },
    playKeyTone: { type: Function, default: () => false },
  },
  emits: ['close'],
  setup(props, { emit }) {
    const configuring = ref(false);
    const number = ref(props.initialNumber);
    const countries = ref([]);
    const countryId = ref(props.lockedTarget ? props.initialCountryCode : '');
    const countriesLoading = ref(true);
    const countriesFailed = ref(false);
    let disposed = false;
    const letters = {
      2: 'ABC',
      3: 'DEF',
      4: 'GHI',
      5: 'JKL',
      6: 'MNO',
      7: 'PQRS',
      8: 'TUV',
      9: 'WXYZ',
      0: '+',
    };
    const countryOptions = computed(() =>
      props.lockedTarget
        ? props.initialCountryCode
          ? [{ value: props.initialCountryCode, label: props.initialCountryCode }]
          : []
        : countries.value.map((item) => ({
            value: String(item.id),
            label: `+${String(item.code).replace(/^\+/, '')} - ${item.iso_2 || item.iso2 || ''}`,
          }))
    );
    const popupContainer = (trigger) => trigger.closest('.workbench') || trigger.parentElement;
    function selectCountry(value) {
      countryId.value = value || '';
      try {
        localStorage.setItem(props.countryStorageKey, countryId.value);
      } catch (_) {
        /* In-memory selection remains usable. */
      }
    }
    async function loadCountries() {
      if (props.lockedTarget) {
        countriesLoading.value = false;
        return;
      }
      countriesLoading.value = true;
      countriesFailed.value = false;
      try {
        const response = await props.fetchCountries();
        if (disposed) return;
        if (response?.data?.code !== 0 || !Array.isArray(response.data.data))
          throw new Error('Country request failed');
        countries.value = response.data.data.filter(
          (item) => item.id != null && /^\+?\d+$/.test(String(item.code))
        );
        let saved;
        try {
          saved = localStorage.getItem(props.countryStorageKey);
        } catch (_) {
          /* Restricted iframe storage. */
        }
        const preset = countries.value.find(
          (item) =>
            !!props.initialCountryCode &&
            (String(item.code).replace(/^\+/, '') === props.initialCountryCode ||
              String(item.iso_2 || item.iso2 || '').toUpperCase() ===
                props.initialCountryCode.toUpperCase())
        );
        countryId.value = props.initialNumber
          ? String(preset?.id ?? '')
          : saved === ''
          ? ''
          : String(
              countries.value.find((item) => String(item.id) === saved)?.id ??
                countries.value[0]?.id ??
                ''
            );
      } catch (_) {
        if (!disposed) countriesFailed.value = true;
      } finally {
        if (!disposed) countriesLoading.value = false;
      }
    }
    const issue = ref(false);
    const busy = ref(false);
    const closeButton = ref(null);
    let draft;
    let previousFocus;
    const summary = computed(() => {
      const state = props.outbound.state;
      const route = state.routes.find((item) => item.id === state.routeId);
      const caller = state.numbers.find((item) => item.id === state.numberId);
      return {
        skillset: state.skillsets.find((item) => item.id === state.skillsetId)?.name,
        route: route?.isDefault ? t('workbench.outboundDefault') : route?.name,
        number: caller ? (caller.id === '0' ? t('workbench.outboundRandom') : caller.number) : '',
      };
    });
    function appendDigit(digit) {
      if (props.lockedTarget) return;
      if (!/^[0-9*#]$/.test(String(digit))) return;
      number.value += digit;
      try {
        props.playKeyTone(digit);
      } catch (_) {
        /* Tone failure must not discard the digit. */
      }
    }
    function openConfig() {
      const state = props.outbound.state;
      draft = { skillsetId: state.skillsetId, routeId: state.routeId, numberId: state.numberId };
      issue.value = false;
      configuring.value = true;
    }
    function cancelConfig() {
      props.outbound.restoreDraft(draft);
      configuring.value = false;
      issue.value = false;
    }
    function saveConfig() {
      if (!props.outbound.save()) {
        issue.value = true;
        return false;
      }
      configuring.value = false;
      issue.value = false;
      return true;
    }
    function close() {
      if (configuring.value) cancelConfig();
      else emit('close');
    }
    async function call() {
      if (
        !props.canDial ||
        !number.value ||
        busy.value ||
        countriesLoading.value ||
        countriesFailed.value
      )
        return false;
      issue.value = false;
      if (!props.outbound.getSelection()) {
        openConfig();
        issue.value = true;
        return false;
      }
      busy.value = true;
      try {
        const country = countries.value.find((item) => String(item.id) === countryId.value);
        const started = await props.dial(
          props.lockedTarget ? props.initialNumber : number.value,
          props.lockedTarget ? props.initialCountryCode : country?.code || ''
        );
        issue.value = !started;
        return !!started;
      } catch (_) {
        issue.value = true;
        return false;
      } finally {
        busy.value = false;
      }
    }
    onMounted(() => {
      loadCountries();
      previousFocus = document.activeElement;
      nextTick(() => (closeButton.value?.$el || closeButton.value)?.focus({ preventScroll: true }));
    });
    onBeforeUnmount(() => {
      disposed = true;
      if (configuring.value) props.outbound.restoreDraft(draft);
      previousFocus?.focus?.({ preventScroll: true });
    });
    return {
      t,
      configuring,
      number,
      appendDigit,
      issue,
      busy,
      closeButton,
      summary,
      openConfig,
      cancelConfig,
      saveConfig,
      close,
      call,
      letters,
      countries,
      countryId,
      countryOptions,
      countriesLoading,
      countriesFailed,
      selectCountry,
      loadCountries,
      popupContainer,
    };
  },
};
</script>
<style lang="less" scoped>
@import '../../styles/controls.less';
.workbench-button-layout();

.dial-backdrop {
  position: absolute;
  inset: 0;
  z-index: 36;
  display: flex;
  align-items: flex-end;
  background: rgba(16, 41, 32, 0.32);
}
.dial-sheet {
  width: 100%;
  max-height: 100%;
  overflow: auto;
  padding: 12px 20px 20px;
  border-radius: 28px 28px 0 0;
  background: #fff;
  color: #18372e;
  font-size: 12px;
  .handle {
    width: 42px;
    height: 5px;
    margin: 2px auto 14px;
    border-radius: 4px;
    background: #d5e0da;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    font-size: 14px;
    button {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      padding: 0;
    }
  }
  button {
    border: 0;
    border-radius: 10px;
    padding: 8px;
    color: #5c7169;
    background: #f0f5f2;
    font: inherit;
    cursor: pointer;
  }
  .dial-config {
    margin: 10px 0;
    padding: 10px;
    font-size: 12px;
    border: 1px solid #dbe8e2;
    border-radius: 10px;
    background: #fbfdfc;
    strong,
    span {
      display: block;
      overflow-wrap: anywhere;
    }
    span {
      margin-top: 4px;
      color: #7d9088;
    }
    button {
      float: right;
      color: #0aa46a;
      background: transparent;
    }
  }
  :deep(.country-select) {
    width: 100%;
    margin-bottom: 5px;
    font-size: 11px;
  }
  :deep(.country-select.ant-select-single .ant-select-selector) {
    min-height: 40px;
    border-color: #dce8e2;
    border-radius: 9px;
  }
  :deep(.country-select.ant-select-single .ant-select-selection-item),
  :deep(.country-select.ant-select-single .ant-select-selection-placeholder) {
    line-height: 38px;
  }
  :deep(.country-select:not(.ant-select-disabled) .ant-select-clear) {
    opacity: 1;
    color: #59786a;
  }
  :deep(.country-select:has(.ant-select-clear) .ant-select-arrow) {
    inset-inline-end: 32px;
  }
  :deep(.country-select.ant-select-single:has(.ant-select-clear) .ant-select-selection-item),
  :deep(.country-select.ant-select-single:has(.ant-select-clear) .ant-select-selection-search) {
    padding-inline-end: 42px;
  }

  .call-state {
    min-height: 18px;
    margin: 0;
    font-size: 10px;
    line-height: 18px;
    text-align: center;
    color: #b54343;
  }
  .dial-number {
    width: 100%;
    min-width: 0;
    height: 36px;
    padding: 7px 12px;
    font-weight: 800;
    letter-spacing: 1px;
    border: 0;
    border-radius: 9px;
    text-align: center;
    font-size: 22px;
    color: #193c31;
    background: #fff;
    &:focus,
    &:focus-visible {
      outline: none;
      border-color: transparent;
      box-shadow: none;
    }
    &::placeholder {
      color: #a1b0aa;
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0;
    }
  }
  .keypad {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin: 10px 6px 13px;
    button {
      justify-self: center;
      width: 54px;
      height: 54px;
      min-height: 54px;
      display: grid;
      place-content: center;
      padding: 0;
      border-radius: 50%;
      font-size: 20px;
      background: #f2f5f3;
      color: #26463a;
      line-height: 1;
      span {
        display: block;
        min-height: 8px;
        margin-top: 1px;
        color: #81948b;
        font-size: 9px;
        letter-spacing: 0.13em;
      }
      &:active {
        background: #e3eee8;
      }
    }
  }
  .dial-actions {
    display: grid;
    grid-template-columns: 58px 1fr 58px;
    align-items: center;
    gap: 12px;
    > button {
      display: grid;
      place-content: center;
      padding: 0;
      min-height: 44px;
      border-radius: 13px;
      font-size: 18px;
    }
    .clear {
      color: #b24848;
      .clear-icon { width: 16px; height: 16px; background: currentColor; mask: url('../../assets/clear.svg') center / contain no-repeat; }
    }

    .call {
      justify-self: center;
      width: 54px;
      height: 54px;
      min-height: 54px;
      border-radius: 50%;
      background: #18b778;
      box-shadow: 0 6px 14px rgba(16, 184, 121, 0.25);
      img {
        width: 24px;
        height: 24px;
        filter: brightness(0) invert(1);
      }
    }
  }
  .issue {
    color: #b54343;
    margin-top: 8px;
  }
  :disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  &.configuring {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: 12px;
    overflow: hidden;
    padding: 12px 14px max(12px, env(safe-area-inset-bottom));
    border-radius: 0;
    .handle { display: none; }
    header { justify-content: space-between; gap: 8px; min-height: 34px; }
    header button { flex: none; }
  }
  .config-scroll { min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; }
  .config-actions {
    display: flex;
    gap: 8px;
    button {
      flex: 1;
      min-width: 0;
      min-height: 40px;
      height: auto;
      padding: 6px 8px;
      line-height: 1.3;
      white-space: normal;
    }
    :deep(button > span) {
      min-width: 0;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .primary {
      color: #fff;
      background: #18b778;
    }
  }
}
@media (max-height: 500px) {
  .dial-sheet .keypad {
    gap: 6px;
    button {
      width: 42px;
      height: 42px;
      min-height: 42px;
      font-size: 18px;
    }
  }
}
.iframe-dial-enter-active,
.iframe-dial-leave-active {
  transition: background-color 0.28s ease;
  .dial-sheet {
    transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
}
.iframe-dial-enter-from,
.iframe-dial-leave-to {
  background-color: transparent;
  .dial-sheet {
    transform: translateY(105%);
  }
}
.iframe-dial-leave-active {
  transition-duration: 0.2s;
  .dial-sheet {
    transition-duration: 0.2s;
  }
}
@media (prefers-reduced-motion: reduce) {
  .iframe-dial-enter-active,
  .iframe-dial-leave-active {
    transition-duration: 0.01ms;
    .dial-sheet {
      transition-duration: 0.01ms;
    }
  }
}
</style>
