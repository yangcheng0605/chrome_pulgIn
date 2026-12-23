<template>
  <section ref="root" class="settings-page" :class="{ 'settings-home': !page || page === 'teams' }"
    :aria-label="st('settings.title')">
    <AboutSettings v-if="page === 'about'"
      :options-opening-failed="openingFailed" :transitioning="transitioning"
      @open-options="openOptions" @back="closePage" />
    <TroubleshootingSettings v-else-if="page === 'troubleshooting'" :api="settingsApi" v-bind="diagnostics"
      @back="closePage" />
    <DeviceSettings v-else-if="page === 'devices'" :api="settingsApi" :current-device-id="currentDeviceId"
      :notice-key="noticeKey" :sip-num="sipNum" @back="closePage" />
    <LanguageSettings v-else-if="page === 'language'" :current-locale="currentLocale || locale"
      :apply-language="applyLanguage" @back="closePage" />
    <GeneralSettings v-else-if="page === 'general' && generalSettings" :api="settingsApi" :settings="generalSettings"
      :apply-settings="applyGeneralSettings" @back="closePage" />
    <template v-else>
      <div class="team-card">
        <small>{{ st('settings.currentTeam') }}</small>
        <div class="team-row">
          <div class="team-info">
            <strong>{{ st('settings.company') }}: {{ user.company || '—' }}</strong>
            <span>{{ st('settings.tenant') }}: {{ user.tenantName || user.tenantNickName || '—' }}</span>
            <span>{{ st('settings.tenantId') }}: {{ user.defaultTenantId ?? '—' }}</span>
          </div>
          <button type="button" data-settings="teams" :disabled="!settingsApi?.getTeams || !switchTeam || transitioning"
            @click="openPage('teams', $event)">
            {{ st('settings.switchTeam') }}
          </button>
        </div>
      </div>

      <div class="settings-group">
        <button v-for="item in menu" :key="item.id" type="button" class="setting-row" :data-settings="item.id"
          :disabled="item.disabled || transitioning" @click="item.open($event)">
          <img :src="item.icon" class="setting-icon" alt="" />
          <span>{{ item.label }}</span>
          <span class="setting-arrow" aria-hidden="true">›</span>
        </button>
      </div>
      <p v-if="generalLoading" class="settings-notice">
        <WorkbenchLoading />
      </p>
      <p v-else-if="generalError || openingFailed" class="settings-notice" role="alert">
        {{ st('settings.loadFailed') }}
        <button v-if="generalError" type="button" :disabled="transitioning" @click="emit('retry-general')">
          {{ st('settings.retry') }}
        </button>
      </p>

      <button class="sign-out" type="button" :disabled="signingOut || !logoutAvailable || transitioning"
        @click="confirming = true">
        <PoweroffOutlined aria-hidden="true" /> {{ st('settings.logout') }}
      </button>
    </template>

    <TeamSettings v-if="page === 'teams'" :api="settingsApi" :switch-team="switchTeam"
      :current-team-id="user.defaultTenantId" :connected-call="connectedCall" :transitioning="transitioning"
      @back="closePage" />
    <a-modal :open="confirming" centered :width="320" :get-container="false"
      wrap-class-name="iframe-settings-logout-modal" :title="st('settings.logout')" :ok-text="st('settings.logout')"
      :cancel-text="st('settings.cancel')"
      :ok-button-props="{ disabled: signingOut || !logoutAvailable || transitioning }" @ok="confirmSignOut"
      @cancel="confirming = false">
      <p>{{ st('settings.confirmLogout') }}</p>
    </a-modal>
  </section>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue';
import { theme } from 'ant-design-vue';
import { PoweroffOutlined } from '@ant-design/icons-vue';
import generalIcon from './icons/general.svg';
import languageIcon from './icons/language.svg';
import devicesIcon from '../../setting/img/device.svg';
import diagnosticsIcon from './icons/problemCheck.svg';
import helpIcon from './icons/help.svg';
import aboutIcon from './icons/about.svg';
import i18n from '../i18n_config';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import AboutSettings from './components/AboutSettings.vue';
import DeviceSettings from './components/DeviceSettings.vue';
import GeneralSettings from './components/GeneralSettings.vue';
import LanguageSettings from './components/LanguageSettings.vue';
import TeamSettings from './components/TeamSettings.vue';
import TroubleshootingSettings from './components/TroubleshootingSettings.vue';
import { t as st } from './i18n';

const props = defineProps({
  user: { type: Object, required: true },
  settingsApi: { type: Object, default: null },
  currentDeviceId: { type: String, default: '' },
  noticeScope: { type: String, default: '' },
  sipNum: { type: String, default: '' },
  switchTeam: Function,
  connectedCall: Boolean,
  currentLocale: String,
  applyLanguage: Function,
  generalSettings: { type: Object, default: null },
  applyGeneralSettings: Function,
  generalLoading: Boolean,
  generalError: Boolean,
  diagnostics: { type: Object, default: () => ({}) },
  transitioning: Boolean,
  signingOut: Boolean,
  logoutAvailable: { type: Boolean, default: true },
});
const emit = defineEmits(['sign-out', 'retry-general']);
const { locale, t } = i18n.global;
const { token } = theme.useToken();
const settingsPrimary = computed(() => token.value.colorPrimary);
const root = ref(null);
const page = ref('');
const confirming = ref(false);
const openingFailed = ref(false);
const noticeKey = computed(() => props.noticeScope && props.currentDeviceId
  ? JSON.stringify([props.noticeScope, props.user.id, props.user.defaultTenantId, props.currentDeviceId]) : '');
let previousControl;

function openPage(value, event) {
  openingFailed.value = false;
  previousControl = event.currentTarget;
  page.value = value;
}

function closePage() {
  const previousPage = page.value;
  openingFailed.value = false;
  page.value = '';
  nextTick(() => {
    const control = previousControl?.isConnected ? previousControl
      : root.value?.querySelector(`[data-settings="${previousPage}"]`);
    control?.focus({ preventScroll: true });
  });
}

function section(id, icon, disabled = false, label = st(`settings.${id}`)) {
  return { id, icon, disabled, label, open: event => openPage(id, event) };
}

const menu = computed(() => [
  section('general', generalIcon, !props.settingsApi?.getTimeZones || !props.generalSettings ||
    !props.applyGeneralSettings || props.generalLoading),
  section('language', languageIcon, !props.applyLanguage),
  section('devices', devicesIcon, !props.settingsApi?.getDevices || !props.currentDeviceId),
  section('troubleshooting', diagnosticsIcon, !props.settingsApi?.checkConnection, st('equipment.problemCheck')),
  { id: 'extension', icon: generalIcon, label: t('omniNavigation.extensionSettings'), open: openOptions },
  { id: 'help', icon: helpIcon, label: st('settings.help'), open: openHelp },
  section('about', aboutIcon),
]);

async function openTab(url) {
  const openedFrom = page.value;
  openingFailed.value = false;
  try {
    await chrome.tabs.create({ url });
  } catch (_) {
    if (page.value === openedFrom) openingFailed.value = true;
  }
}

function openOptions() {
  void openTab(chrome.runtime.getURL('options.html'));
}

function openHelp() {
  void openTab('https://help.nxlink.ai' + ((props.currentLocale || locale.value) === 'zh-CN' ? '' : '/en'));
}

function confirmSignOut() {
  if (!confirming.value || props.signingOut || !props.logoutAvailable || props.transitioning) return;
  confirming.value = false;
  emit('sign-out');
}
</script>

<style scoped>
.settings-page {
  --settings-primary: v-bind(settingsPrimary);
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 0 14px 12px;
  color: var(--omni-ink, #18372e);
}
.settings-home {
  display: flex;
  flex-direction: column;
}
.team-card {
  box-sizing: border-box;
  flex: none;
  display: grid;
  align-content: start;
  gap: 8px;
  min-height: 112px;
  padding: 19px 13px 12px;
  border-radius: 15px;
  background: linear-gradient(120deg, #0b6b50, #15976e);
  color: #fff;
}
.team-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.team-info {
  display: grid;
  gap: 5px;
  min-width: 0;
}
.team-card small,
.team-info span {
  color: #e4f4ed;
  font-size: 11px;
  line-height: 1.4;
}
.team-info strong {
  font-size: 12px;
  line-height: 18px;
}
.team-info strong,
.team-info span {
  overflow-wrap: anywhere;
}
.team-row button {
  flex: none;
  max-width: 44%;
  min-height: 28px;
  padding: 5px 9px;
  border: 0;
  border-radius: 6px;
  background: #fff;
  color: #087b52;
  font-size: 12px;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.settings-group {
  flex: none;
  margin: 14px 0 16px;
  border-radius: 15px;
  background: #fff;
  box-shadow: 0 4px 18px rgba(33, 70, 57, 0.05);
}
.setting-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 46px;
  padding: 10px 13px;
  border: 0;
  background: transparent;
  color: #2d493e;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.setting-row:first-child {
  border-radius: 15px 15px 0 0;
}
.setting-row:last-child {
  border-radius: 0 0 15px 15px;
}
.setting-row:not(:last-child) {
  border-bottom: 1px solid #edf2ef;
}
.setting-row > span:not(.setting-arrow) {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.setting-row .setting-icon {
  flex: none;
  width: 23px;
  height: 18px;
  object-fit: contain;
}
.setting-row .setting-arrow {
  flex: none;
  color: #9aa9a4;
  font-size: 13px;
  line-height: 1;
}
.setting-row:hover:enabled {
  background: var(--omni-tint, #f0f8f4);
}
.settings-notice {
  flex: none;
  margin: 0 0 12px;
  color: #536d60;
  font-size: 12px;
}
.settings-notice button {
  margin-left: 6px;
  padding: 6px 8px;
  border: 0;
  border-radius: 7px;
  color: #087b52;
  background: #f0f8f4;
  cursor: pointer;
}
.sign-out {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 42px;
  width: 100%;
  margin-top: auto;
  border: 1px solid #f3e5e5;
  border-radius: 12px;
  background: #fff;
  color: #c43e40;
  font-size: 12px;
  cursor: pointer;
}
.sign-out:hover:enabled {
  background: #fff5f4;
}
button:disabled {
  opacity: .55;
  cursor: default;
}
</style>

<style lang="less">
@import './styles/confirmation-modal.less';
</style>
