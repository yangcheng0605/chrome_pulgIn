<template>
  <ConfigProvider :theme="omniTheme" :locale="componentLocale" :get-popup-container="popupContainer">
  <main class="workbench omni-phone" data-workbench="omni" :data-phone-status="phoneStatus"
    :inert="switchingTeam" :aria-busy="switchingTeam">
    <header v-if="!showingConversation" class="phone-header">
      <span class="brand"><img src="./assets/brand.svg" alt="NXLink" /></span>
      <span class="capacity" :aria-label="t('workbench.capacity')">◉ &nbsp;{{ capacity.current }} / {{ capacity.max }}</span>
      <a-button v-if="session.voiceSeat !== false && (phoneStatus !== 'other-device' || liveCall)" type="text" class="quick-action"
        :aria-label="t(liveCall ? 'workbench.ongoingCall' : 'workbench.dial')"
        :title="t(liveCall ? 'workbench.ongoingCall' : 'workbench.dial')"
        :disabled="signingOut || lineTesting || networkTesting || (!liveCall && (manualDialDisabled || hostVoiceConfigLoading))"
        @click="openPhone">
        <span class="dial-icon" aria-hidden="true" />
      </a-button>
      <a-button type="text" class="quick-action notification-action" :aria-label="t('workbench.notifications')"
        :title="t('workbench.notifications')" @click="messageCenter.open()">
        <BellOutlined />
        <span v-if="centerState.hasUnread" class="notification-dot" aria-hidden="true" />
      </a-button>
    </header>
    <button v-else-if="liveCall?.phase === 'active' && view !== 'call' && !selectedLiveCall" class="ongoing-call-link" type="button" @click="openPhone">
      <PhoneOutlined aria-hidden="true" /> {{ t('workbench.ongoingCall') }}
    </button>

    <section v-if="navigation === 'workbench' && !showingConversation" class="agent-card">
      <span class="agent-avatar" aria-hidden="true" :style="{ backgroundColor: statusColor }">{{ initials }}</span>
      <div class="agent-info">
        <strong :title="agentName">{{ agentName }}</strong>
        <span v-if="agentProfile.loaded" :title="agentProfile.skillsets.join('、')">
          {{ t('workbench.skillset') }} · {{ agentProfile.skillsets.join('、') ||
            (agentProfile.hasSkill ? '—' : t('workbench.noSkill')) }}
        </span>
        <WorkbenchLoading v-else-if="agentProfile.loading" />
        <p v-if="agentProfile.error === 'load'" class="warning">
          {{ t('workbench.agentLoadFailed') }}
          <a-button type="link" class="retry-link" @click="agent.load()">{{ t('workbench.retry') }}</a-button>
        </p>
        <p v-if="agentProfile.error === 'mode'" class="warning">{{ t('workbench.modeFailed') }}</p>
        <div class="device-status">
          <div class="seat-status" :style="{ color: statusColor }">
            <AgentStatusMenu v-if="socketConnected && statusMenu.length" :items="statusMenu"
              :title="t('workbench.selectStatus')" :label="seatStatusLabel"
              :status="agentStatus" :disabled="statusSwitchPending || !workModeAvailable"
              :selection-blocked="!!liveCall"
              @select="selectStatus" />
            <template v-else>
              <span class="status-dot" aria-hidden="true" />
              <span role="status">{{ seatStatusLabel }}</span>
            </template>
            <WorkbenchLoading v-if="statusOptionsLoading" />
          </div>
          <a-select v-if="agentProfile.loaded && agentProfile.hasSkill" size="small" :bordered="false" class="mode-picker"
            :value="agentProfile.mode" :options="modeChoices" :aria-label="t('workbench.workMode')"
            :disabled="agentProfile.saving || !workModeAvailable" :get-popup-container="popupContainer"
            :dropdown-match-select-width="false"
            popup-class-name="omni-work-mode-menu" @change="changeWorkMode" />
        </div>
        <p v-if="statusOptionsUnavailable" class="warning status-options-unavailable">
          {{ t('workbench.statusUnavailable') }} ·
          <a-button type="link" size="small" class="retry-link status-options-retry"
            :disabled="switchingTeam || signingOut || hostSignOutPending" @click="loadStatusOptions">
            {{ t('workbench.retry') }}
          </a-button>
        </p>
        <p v-if="!microphone && session.voiceSeat !== false" class="warning" role="alert">{{ t('workbench.microphoneUnavailable') }}</p>
        <p v-else-if="retryable && session.voiceSeat !== false" class="warning" role="status">
          {{ statusLabel }}
          <a-button type="link" class="retry-link" @click="retry">{{ t('workbench.retry') }}</a-button>
        </p>
      </div>
    </section>
    <nav v-if="navigation === 'workbench' && !showingConversation && session.textSeat !== false && view === 'voice'"
      class="entry-tabs" :aria-label="t('workbench.workbench')">
      <button type="button" data-view="digital" :aria-pressed="view === 'digital'" @click="view = 'digital'">
        {{ t('workbench.workbench') }}
      </button>
      <button type="button" data-view="voice" :aria-pressed="view === 'voice'" @click="showVoiceView">
        <PhoneOutlined aria-hidden="true" /> {{ t('workbench.voiceCall') }}
      </button>
    </nav>
    <DigitalWorkbench ref="digitalWorkbench" v-if="session.textSeat !== false || liveVoiceConversation || selectedLiveCall || view === 'call' || voiceOnlyAcw"
      v-show="showingDigitalWorkbench"
      :api="api" :user="user" :preference-origin="session.identity.origin"
      :connected="socketConnected && !signingOut" :background-url="chatBackgroundUrl"
      :voice-only="session.textSeat === false"
      :visible="showingDigitalWorkbench && !signingOut && !switchingTeam"
      :voice-call="liveCall" :pending-call="view === 'call'" :show-voice-survey="showSurvey" :can-voice-survey="canSurvey"
      :show-supervised-transfer="consultState.phase !== 'conference'" :can-supervised-transfer="canTransfer"
      :can-dial-whatsapp="canDialWhatsapp && !switchingTeam"
      :has-customer-phone-seat="session.voiceSeat !== false && !!sipNum && phoneStatus !== 'other-device'"
      :can-dial-customer-phone="canDial && !customerCallbackDisabled && !hostVoiceConfigLoading &&
        !switchingTeam && consultState.phase === 'idle' && !hostDraft"
      :dial-customer-phone="dialConversationCustomer"
      :phone-status="socketConnected ? 'registered' : phoneStatus" :show-callback="callbackEnabled"
      :can-create-callback="!!createCallbackContext"
      @retry="retry" @open-task="callbacks.openTask" @create-callback="callbacks.openCreate"
      @leave-pending-call="returnFromCall" @voice-survey="survey" @supervised-transfer="openSupervisedTransfer">
      <template #call-status><VoiceCallStatus :call="liveCall" /></template>
      <template #call-footer="{ canSwitch, switchToDigital }">
        <VoiceCallControls v-bind="voiceControls" v-on="voiceControlActions"
          :can-switch-digital="canSwitch" @switch-digital="switchToDigital" />
      </template>
    </DigitalWorkbench>
    <CustomersPage v-if="navigation === 'customers'" ref="customersPage" :api="api.customers" :tenant-id="user.defaultTenantId"
      :connected="socketConnected && !signingOut" :can-dial="canDial && !!outbound.getSelection()"
      :send-contact="contactCustomer" :dial-contact="dialCustomer" />
    <AgentDirectory v-if="navigation === 'directory' && directoryEnabled" class="directory-panel"
      :fetch-agents="api.getDirectoryAgents" :dial-block="directoryDialBlock"
      :dial="callDirectoryAgent" @configure="openDial" />
    <SettingsPage v-if="navigation === 'settings'" :user="user" :settings-api="api.settings"
      :current-device-id="session.identity.deviceId" :notice-scope="session.identity.origin" :sip-num="sipNum"
      :current-locale="locale" :apply-language="applyLanguage" :general-settings="generalSettings"
      :apply-general-settings="applyGeneralSettings" :general-loading="generalLoading"
      :general-error="tenantSettingsLoaded && !generalSettings"
      :switch-team="session.switchTeam" :connected-call="connectedCall" :transitioning="switchingTeam"
      :diagnostics="diagnostics"
      :signing-out="signingOut || hostSignOutPending" @retry-general="refreshGeneralSettings" @sign-out="signOut" />

    <CallbackTaskView v-if="selectedCallbackTask" :key="selectedCallbackTask.task_id" :task="selectedCallbackTask" :user="user"
      :can-act="canActOnCallback" :can-dial="canDialCallback" :completion-pending="callbackNeedsCompletion"
      :fetch-task="api.conversation.getCallbackTask" :cancel-task="callbacks.cancel" :dial-task="callbacks.place"
      :retry-completion="callbacks.retryCompletion" @back="callbacks.closeTaskView" />
    <CreateCallback v-if="creatingCallback" :key="creatingCallback.conversation_id" :conversation="creatingCallback"
      :default-timezone="getWorkbenchTimezone()" :fetch-skillsets="api.getVoiceSkillsets" :fetch-timezones="api.settings.getTimeZones"
      :save="callbacks.save" @cancel="callbacks.closeCreate" />

    <div v-show="navigation === 'workbench' && view === 'voice' && !selectedCallbackTask && !showingDigitalWorkbench" class="voice-panel">

    <section class="idle">
      <a-button type="primary" class="dial-trigger" :disabled="!canDial || manualDialDisabled || hostVoiceConfigLoading" @click="openDial">
        <PhoneOutlined />{{ t('workbench.dial') }}
      </a-button>
      <template v-if="session.textSeat === false">
        <a-button v-for="task in callbackItems" :key="task.task_id" class="voice-callback-task" @click="callbacks.openTask(task)">
          <span>{{ t('workbench.callbackTask') }}</span><strong>{{ task.phone || '—' }}</strong><time>{{ formatCallbackTime(task) }}</time>
        </a-button>
      </template>
    </section>

    </div>

    <div v-if="hostButton?.show" class="host-button-row">
      <a-button type="text" class="host-custom-button" :style="hostButton.style"
        :disabled="signingOut || switchingTeam || hostAppearanceLoading" @click="clickHostButton">
        {{ hostButton.buttonText || t('workbench.hostButtonText') }}
      </a-button>
    </div>
    <nav v-if="!showingConversation" class="bottom-nav" :class="{ 'with-directory': directoryEnabled }"
      :aria-label="t('workbench.workbench')">
      <button v-for="item in navigationItems" :key="item.id" type="button" :data-navigation="item.id"
        :aria-current="navigation === item.id ? 'page' : undefined"
        :disabled="(networkTesting || lineTesting) && item.id !== navigation" @click="switchNavigation(item.id)">
        <ContactsOutlined v-if="item.id === 'directory'" class="directory-nav-icon" aria-hidden="true" />
        <span v-else class="nav-icon" aria-hidden="true" />
        <span>{{ t(item.label) }}</span>
      </button>
    </nav>

    <audio id="remoteAudio" ref="remoteAudio" autoplay playsinline />
    <audio id="playAudio" autoplay playsinline />
    <Transition name="iframe-dial" :duration="{ enter: 280, leave: 200 }">
      <DialPad v-if="dialOpen && phoneStatus !== 'other-device'" :outbound="outbound"
        :key="hostDraft ? 'host:' + hostDraft.callee + ':' + hostDraft.countryCode :
          customerDialDraft ? 'customer:' + customerDialDraft.displayNumber + ':' + customerDialDraft.countryCode : 'manual'"
        :fetch-countries="api.getOutboundCountries" :country-storage-key="countryStorageKey"
        :can-dial="canDialFromPad" :allow-default-route="allowDefaultRoute"
        :initial-number="hostDraft?.callee || customerDialDraft?.displayNumber || ''" :initial-country-code="hostDraft?.countryCode || customerDialDraft?.countryCode || ''"
        :locked-target="!!hostDraft || !!customerDialDraft" :dial="dialFromPad" :play-key-tone="playKeyTone" @close="closeDial" />
    </Transition>
    <MessageCenter v-if="centerState.visible" :messages="centerState.messages" :time-zone="getWorkbenchTimezone()"
      :is-current="canExportNotifications" @close="messageCenter.close()" />
    <IncomingCall v-if="liveCall && liveCall.phase !== 'active'" :call="liveCall"
      :answer-disabled="signingOut || hostSignOutPending"
      @answer="answer" @hangup="hangup" />
    <Transition name="iframe-keypad">
      <CallKeypad v-if="callKeypadOpen && canUseKeypad" :send-digit="sendDigit" @close="closeCallKeypad" />
    </Transition>
    <Transition name="iframe-target" :duration="220">
      <TransferConversation v-if="target && controlsReady" :key="target" voice :consult="target === 'consult'"
        :supervised="target === 'supervised'" :current-agent-id="user.id"
        :fetch-routes="api.getOutboundRoutings" :fetch-numbers="api.getOutboundNumbers"
        :fetch-skillsets="api.getVoiceSkillsets" :fetch-agents="fetchTransferAgents"
        :submit="submitTransfer" @cancel="closeVoiceTarget" />
    </Transition>
    <WorkbenchToast ref="toast" :close-label="t('workbench.close')" />
  </main>
  </ConfigProvider>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef, watch } from 'vue';
import { ConfigProvider } from 'ant-design-vue';
import antIdID from 'ant-design-vue/es/locale/id_ID';
import antPtBR from 'ant-design-vue/es/locale/pt_BR';
import 'dayjs/locale/id';
import 'dayjs/locale/pt-br';
import { BellOutlined, ContactsOutlined, PhoneOutlined } from '@ant-design/icons-vue';
import i18n, { getOmniUiLocale } from './i18n_config';
import DialPad from './voice/components/DialPad.vue';
import CallKeypad from './voice/components/CallKeypad.vue';
import IncomingCall from './voice/components/IncomingCall.vue';
import VoiceCallStatus from './voice/components/VoiceCallStatus.vue';
import VoiceCallControls from './voice/components/VoiceCallControls.vue';
import acwModule from './voice/utils/acw';
import TransferConversation from './conversation/TransferConversation.vue';
import CreateCallback from './conversation/CreateCallback.vue';
import CallbackTaskView from './conversation/CallbackTaskView.vue';
import { formatCallbackTime } from './conversation/utils/display';
import { useOmniVoice } from './voice/useOmniVoice';
import DigitalWorkbench from './workbench/DigitalWorkbench.vue';
import { useDigitalWorkbench } from './workbench/useDigitalWorkbench';
import { useCallbackTasks } from './workbench/useCallbackTasks';
import CustomersPage from './customers/CustomersPage.vue';
import SettingsPage from './settings/SettingsPage.vue';
import WorkbenchLoading from './components/WorkbenchLoading.vue';
import AgentStatusMenu from './agent/AgentStatusMenu.vue';
import AgentDirectory from './agent/AgentDirectory.vue';
import { isAgentDirectoryEnabled } from './agent/directory';
import { resolveVoiceSeatDisplay } from './agent/status';
import agentProfileModule from './agent/profile';
import capacityModule from './agent/capacity';
import MessageCenter from './notifications/MessageCenter.vue';
import { createMessageCenter } from './notifications/center';
import WorkbenchToast from './components/WorkbenchToast.vue';
import protocol from './socket/protocol';
import { createHostAcknowledgements } from './bridge/acknowledgements.mjs';
import { defaultHostVoiceConfig } from './bridge/hostConfig.mjs';
import { buildCustomerContactRequest, createCustomerContactFocus } from './customers/utils/contact';
import activeModule from './conversation/utils/active';
import { isCurrentIdentity, notifyBackground } from '../session';

const props = defineProps({ session: { type: Object, required: true }, signingOut: Boolean,
  switchingTeam: Boolean, hostSignOutPending: Boolean });
const emit = defineEmits(['sign-out', 'session-invalid']);
const { t, locale, availableLocales } = i18n.global;
locale.value = getOmniUiLocale();
const componentLocales = { 'id-ID': antIdID, 'pt-BR': antPtBR };
const componentLocale = computed(() => componentLocales[locale.value]);
const toast = ref(null);
const showToast = (content, type, duration) => toast.value?.show(content, type, duration);
const report = (key, level = 'warning', params = {}) => showToast(t(`workbench.${key}`, params), level);
provide('omniToast', showToast);
const remoteAudio = ref(null);
const hostAppearance = shallowRef(null);
const hostAppearanceLoading = ref(false);
const hostVoiceConfigLoading = ref(true);
const chatBackgroundUrl = computed(() => hostAppearance.value?.backgroundUrl || '');
const hostButton = computed(() => hostAppearance.value?.button);
let hostAppearanceRevision = 0;
let hostAppearanceRequest;
const target = ref('');
const customersPage = ref(null);
const view = ref(props.session.textSeat === false ? 'voice' : 'digital');
const navigation = ref('workbench');
const directoryEnabled = computed(() => isAgentDirectoryEnabled(user));
const navigationItems = computed(() => [
  { id: 'workbench', label: 'workbench.workbench' },
  { id: 'customers', label: 'omniNavigation.customers' },
  ...(directoryEnabled.value ? [{ id: 'directory', label: 'agentDirectory.title' }] : []),
  { id: 'settings', label: 'omniNavigation.settings' },
]);
const centerState = reactive({});
const messageCenter = createMessageCenter({ state: centerState, storage: sessionStorage });
const canExportNotifications = () => !props.signingOut && !props.hostSignOutPending && !props.switchingTeam &&
  !props.session.signal.aborted && isCurrentIdentity(props.session.identity);
const customerContact = createCustomerContactFocus();
messageCenter.setIdentity({ origin: props.session.identity.origin, userId: props.session.userInfo.id,
  tenantId: props.session.userInfo.defaultTenantId });
const capacity = shallowRef(capacityModule.readCapacity(localStorage, props.session.userInfo));
const popupContainer = node => node?.closest('.workbench') || document.body;
const omniTheme = { token: {
  colorPrimary: '#10b879', colorPrimaryHover: '#10a970', colorPrimaryActive: '#087b52',
  controlOutline: 'rgba(16, 184, 121, 0.22)',
} };
provide('iframeRemoteAudio', () => remoteAudio.value);

const {
  user, api, outbound, allowDefaultRoute, countryStorageKey, phoneStatus, microphone,
  generalSettings, generalLoading, tenantSettings, tenantSettingsLoaded, refreshGeneralSettings, applyGeneralSettings, sipNum,
  lineTesting, lineStopping, lineStopFailures, networkTesting, networkRecovery, startLineTest, prepareNetworkTest, quiesce,
  callbackEnabled, callbackConversation, canDialCallback, getWorkbenchTimezone, canDialWhatsapp, placeWhatsappCall,
  socketConnected, call, acwCards, callKeypadOpen, dialOpen, hostDraft, customerDialDraft, holdBusy, canDial,
  manualDialDisabled, customerCallbackDisabled, canDialFromPad,
  directoryDialBlock, dialDirectoryAgent,
  controlsReady, canHold, canMute, canUseKeypad, canTransfer, showSurvey, canSurvey, consultState, activeVoiceConversation, statusMenu, statusDisplay, agentStatus, statusSwitchPending,
  seatAcw, statusOptionsLoading, statusOptionsUnavailable, loadStatusOptions,
  transferPending, closeDial, openDial, dialFromPad, dialCustomerNumber, dialConversationCustomer, toggleHold, selectStatus, transfer, retry,
  beforeSignOut, canHostSignOut, completeSignOut, handleBackgroundMessage: handleVoiceBackgroundMessage, isOmniPopupCurrent,
  hangup, survey, startConsult, cancelConsult, mergeConsult, cancelConsultPreparation,
  transferConsult, sendConversation, refreshConversations, answer, toggleMute, openCallKeypad, closeCallKeypad, sendDigit, playKeyTone,
} = useOmniVoice(props.session, {
  invalidate: () => emit('session-invalid'),
  unavailable: () => report('ongoingCall'),
  report,
  isSigningOut: () => props.signingOut,
  isSwitchingTeam: () => props.switchingTeam,
  isHostSignOutPending: () => props.hostSignOutPending,
  getHostVoiceConfig: () => hostAppearance.value?.voiceConfig || defaultHostVoiceConfig,
  isHostVoiceConfigLoading: () => hostVoiceConfigLoading.value,
  loadHostVoiceConfig: refreshHostAppearance,
  getSelectedConversation: () => digital.selected.value,
  onEvent: receiveWorkbenchEvent,
});
const hostAcknowledgements = createHostAcknowledgements({
  getContext: () => ({
    enabled: !!props.session.identity.token && !!user.id && !props.signingOut && !props.switchingTeam &&
      !props.session.signal.aborted && isCurrentIdentity(props.session.identity),
    scope: props.session.scope,
    user, sipNum: sipNum.value, url: window.location.href, userAgent: navigator.userAgent,
  }),
  report: api.host.reportAcknowledgement,
});
onBeforeUnmount(hostAcknowledgements.dispose);
const callbackItems = shallowRef([]);
const digitalWorkbench = ref(null);
const liveVoiceConversation = computed(() => {
  const row = activeVoiceConversation.value;
  return call.value?.phase === 'active' && row && acwModule.isPureVoice(row) ? row : null;
});
const digital = useDigitalWorkbench(props.session, {
  api, socketConnected, send: sendConversation, refresh: () => !props.switchingTeam && refreshConversations(), report, navigation,
  visible: computed(() => navigation.value === 'workbench' && view.value === 'digital'),
  signingOut: computed(() => props.signingOut),
  getLocale: () => locale.value,
  tenantSettings,
  taskItems: callbackItems,
  voiceAcwItems: acwCards,
  liveVoiceConversation,
  openCallbackTask: item => callbacks.openTask(item),
  placeWhatsappCall: (target, conversation) => !props.switchingTeam && placeWhatsappCall(target, conversation),
  microphoneBusy: computed(() => (!!call.value && call.value.phase !== 'ended') || lineTesting.value ||
    networkTesting.value || props.switchingTeam),
});
const createCallbackContext = computed(() => navigation.value === 'workbench' && callbackEnabled.value &&
  socketConnected.value && !props.signingOut && !props.switchingTeam &&
  (view.value === 'digital' && !selectedLiveCall.value ? digital.callbackConversation.value :
    controlsReady.value && callbackConversation.value));
const callbacks = useCallbackTasks({
  api: api.conversation, user, items: callbackItems, connected: socketConnected, canDial: canDialCallback,
  current: () => !props.session.signal.aborted && !props.signingOut && !props.switchingTeam && isCurrentIdentity(props.session.identity),
  visible: computed(() => navigation.value === 'workbench'), createContext: () => createCallbackContext.value,
  dial: dialCustomerNumber, send: sendConversation, refresh: digital.refreshActive, report,
  openVoice: () => { closeDial(); navigation.value = 'workbench'; view.value = 'voice'; },
});
const { selected: selectedCallbackTask, selectedNeedsCompletion: callbackNeedsCompletion,
  creatingFor: creatingCallback, canAct: canActOnCallback } = callbacks;
provide('omniDigitalWorkbench', digital);
const canPreviewFlow = () => !props.signingOut && !props.switchingTeam && !props.session.signal.aborted &&
  isCurrentIdentity(props.session.identity) && !!user.id;
provide('omniFlowPreview', {
  fetchPreview: api.templates.getFlowPreview,
  available: () => navigation.value === 'workbench' && view.value === 'digital' && canPreviewFlow(),
  availableInCustomerHistory: () => navigation.value === 'customers' && canPreviewFlow(),
  getScope: () => JSON.stringify([props.session.scope, navigation.value, view.value,
    digital.selected.value?.conversation_id, digital.pane.value]),
});
const agentProfile = shallowRef({});
const agent = agentProfileModule.createAgentProfile(api, state => { agentProfile.value = state; });
onMounted(() => {
  if (user.id && user.defaultTenantId) void agent.load();
});
onBeforeUnmount(() => {
  agent.dispose();
  messageCenter.dispose();
  customerContact.cancel();
});
const voiceOnlyAcw = computed(() => props.session.textSeat === false && acwCards.value.length > 0);
const showingConversation = computed(() => !!selectedCallbackTask.value || (showingDigitalWorkbench.value &&
  (!!digital.selected.value || (view.value === 'call' && liveCall.value?.phase === 'active'))));
const showingDigitalWorkbench = computed(() => navigation.value === 'workbench' && !selectedCallbackTask.value &&
  (view.value === 'digital' || view.value === 'call' || (voiceOnlyAcw.value && !liveCall.value)));
const teamName = computed(() => user.tenantNickName || user.tenantName || user.company || '');
const agentName = computed(() => user.name || user.userName || user.email || teamName.value || 'Omni');
const initials = computed(() => Array.from(agentName.value.trim()).slice(0, 2).join('').toUpperCase());
const statusColor = computed(() => statusDisplay.value.color === 'yellow' ? '#a66c12' :
  statusDisplay.value.color || (socketConnected.value ? '#079e66' : '#60796d'));

const liveCall = computed(() => call.value?.phase !== 'ended' ? call.value : null);
const selectedLiveCall = computed(() => liveCall.value?.conversationId && digital.selected.value &&
  !digital.selected.value.isHistoryConversation && !digital.selected.value.__voiceAcwEnded &&
  String(digital.selected.value.conversation_id) === String(liveCall.value.conversationId));
const voiceControls = computed(() => ({ call: liveCall.value, consult: consultState, controlsReady: controlsReady.value,
  canHold: canHold.value, canMute: canMute.value, canUseKeypad: canUseKeypad.value, canTransfer: canTransfer.value,
  holdBusy: holdBusy.value, transferPending: transferPending.value }));
const voiceControlActions = {
  hold: toggleHold, mute: toggleMute, hangup, keypad: openCallKeypad,
  transfer: () => { target.value = 'transfer'; }, consult: () => { target.value = 'consult'; },
  'cancel-consult': cancelConsult, 'merge-consult': mergeConsult,
  'transfer-consult': transferConsult,
};
const connectedCall = computed(() => liveCall.value?.phase === 'active' || consultState.phase === 'conference');
const canSwitchTeam = () => !props.session.signal.aborted && isCurrentIdentity(props.session.identity) &&
  !connectedCall.value && !lineTesting.value && !networkTesting.value;
const diagnostics = computed(() => ({
  connected: socketConnected.value,
  busyCall: !!liveCall.value || lineTesting.value,
  lineStopping: lineStopping.value,
  lineStopFailures: lineStopFailures.value,
  canTestCall: canDial.value,
  startLineTest,
  prepareNetworkTest,
  networkReleaseFailed: networkRecovery.value,
  restartWorkbench: () => window.location.reload(),
}));
function refreshHostAppearance(hostChanged = false) {
  const revision = ++hostAppearanceRevision;
  hostAppearanceLoading.value = true;
  if (hostChanged) hostVoiceConfigLoading.value = true;
  const load = () => notifyBackground({ active: 'getOmniHostAppearance' });
  const request = load().then(async appearance => {
    if (appearance === undefined && !props.session.signal.aborted && revision === hostAppearanceRevision) {
      appearance = await load();
    }
    if (props.session.signal.aborted) return;
    if (revision !== hostAppearanceRevision) return hostAppearanceRequest;
    if (appearance || hostVoiceConfigLoading.value) hostAppearance.value = appearance || null;
    hostAppearanceLoading.value = false;
    hostVoiceConfigLoading.value = false;
  });
  hostAppearanceRequest = request;
  return request;
}
async function clickHostButton() {
  if (hostAppearanceLoading.value || props.signingOut || props.switchingTeam ||
      props.session.signal.aborted || !isCurrentIdentity(props.session.identity)) return;
  const appearance = hostAppearance.value;
  if (!appearance?.button?.show) return;
  if (!appearance.button.hasEvent) {
    report('hostButtonMissingEvent');
    return;
  }
  const sent = await notifyBackground({ active: 'clickOmniHostButton', scope: props.session.scope,
    tabId: appearance.tabId, revision: appearance.button.revision });
  if (sent !== true && !props.session.signal.aborted) void refreshHostAppearance();
}
function handleBackgroundMessage(message) {
  if (message.active === 'omniHostAppearanceChanged') {
    void refreshHostAppearance(message.hostChanged);
  } else if (message.active === 'omniHostAcknowledgement') {
    void hostAcknowledgements.receive(message.receipt);
  } else {
    handleVoiceBackgroundMessage(message);
  }
}
function reportHostSignOutFailure(blocked = false) {
  report(blocked ? 'ongoingCall' : 'hostSignOutFailed');
}
defineExpose({ handleBackgroundMessage, isOmniPopupCurrent, completeSignOut, canHostSignOut,
  reportHostSignOutFailure, canSwitchTeam, quiesce });
const retryable = computed(() => ['failed', 'other-device'].includes(phoneStatus.value));
const seatClock = ref(Date.now());
watch(() => seatAcw.value?.expiresAt, (expiresAt, _, onCleanup) => {
  seatClock.value = Date.now();
  if (!(expiresAt > seatClock.value)) return;
  const timer = setInterval(() => {
    seatClock.value = Date.now();
    if (seatClock.value >= expiresAt) clearInterval(timer);
  }, 1000);
  onCleanup(() => clearInterval(timer));
}, { flush: 'sync' });
const seatStatusLabel = computed(() => {
  const activity = resolveVoiceSeatDisplay(call.value, seatAcw.value, seatClock.value);
  if (activity) {
    const label = t(`workbench.${activity.label}`);
    return activity.remaining > 0 ? `${label} ${activity.remaining}s` : label;
  }
  if (statusDisplay.value.name) return statusDisplay.value.name;
  return {
    connecting: t('workbench.phoneConnecting'),
    'no-phone': t('workbench.phoneUnavailable'),
    'other-device': t('workbench.phoneUnavailable'),
    registered: '',
  }[phoneStatus.value] ?? t('workbench.disconnected');
});
const statusLabel = computed(() => t(`workbench.${{
  failed: 'phoneFailed', 'no-phone': 'phoneUnavailable', 'other-device': 'phoneOtherDevice',
}[phoneStatus.value] || (phoneStatus.value === 'registered' && socketConnected.value
  ? 'phoneReady' : 'phoneConnecting')}`));
const modeChoices = computed(() => [
  { value: 'auto-in', label: t('workbench.autoIn') },
  { value: 'manual-in', label: t('workbench.manualIn') },
]);
const workModeAvailable = computed(() => !props.signingOut && !props.hostSignOutPending &&
  !props.switchingTeam && !props.session.signal.aborted);
watch(controlsReady, value => { if (!value) target.value = ''; });
watch([() => call.value?.dialogId || call.value?.callId, () => call.value?.conversationId], () => {
  if (target.value === 'supervised') closeVoiceTarget();
});
watch(voiceOnlyAcw, available => {
  if (!available && props.session.textSeat === false && !liveCall.value && view.value === 'digital') view.value = 'voice';
});
watch([navigation, socketConnected], ([page, connected]) => {
  if (page !== 'customers' || !connected) customerContact.cancel();
});
watch(() => call.value?.phase, (phase, previous) => {
  if (phase === 'active') {
    callbacks.closeTaskView();
    openPhone();
  } else if (previous === 'active' && (phase === 'ended' || !phase)) {
    const current = digital.selected.value;
    if (current && acwModule.isPureVoice(current) && !selectedLiveCall.value && !current.__voiceAcwEnded) digital.back(false);
    if (navigation.value === 'workbench' && (view.value === 'call' || !digital.selected.value)) {
      view.value = props.session.textSeat === false ? 'voice' : 'digital';
    }
  }
});
watch(activeVoiceConversation, row => {
  if (row && navigation.value === 'workbench' && view.value === 'call' && liveCall.value?.phase === 'active') openPhone();
});
watch(() => phoneStatus.value, (value, previous) => {
  if (value === 'other-device' && dialOpen.value) closeDial();
  if (value === 'failed' && previous !== value) {
    messageCenter.appendClientStatus({ source: 'webrtc', level: 'error', content: t('workbench.phoneFailed') });
  }
});
function receiveWorkbenchEvent(event) {
  const currentRecipient = event?.to == null || event.to === '' || String(event.to) === String(user.id);
  const currentTenant = event?.tenant_id == null || String(event.tenant_id) === String(user.defaultTenantId);
  if (event?.message_type === 'notification' && currentRecipient && currentTenant) {
    if (messageCenter.appendNotification(event)) {
      const notification = protocol.getNotificationToast(event);
      if (notification) showToast(notification.content, notification.type, notification.duration);
    }
  }
  const body = event?.message;
  if (event?.message_type === 'event' && event.method === 'agent-status' && body &&
      currentRecipient && currentTenant &&
      (body.agent_id == null || String(body.agent_id) === String(user.id))) {
    capacity.value = capacityModule.applyCapacity(localStorage, user, capacity.value, body);
  }
  digital.receive(event);
  callbacks.receive(event);
  if (navigation.value === 'customers' && currentRecipient && currentTenant && event?.method === 'pumpup') {
    const snapshot = activeModule.parseActiveSnapshot(event);
    if (snapshot) customerContact.receive(snapshot.filter(item =>
      item.tenant_id == null || String(item.tenant_id) === String(user.defaultTenantId)));
  }
}
function customerPageActive(signal) {
  return navigation.value === 'customers' && !signal?.aborted && !props.session.signal.aborted &&
    !props.signingOut && !props.switchingTeam && isCurrentIdentity(props.session.identity);
}
async function switchNavigation(page) {
  if (page === navigation.value || networkTesting.value || lineTesting.value) return;
  if (navigation.value === 'workbench' && digitalWorkbench.value &&
      !await digitalWorkbench.value.confirmVoiceLeave()) return;
  if (navigation.value === 'customers' && customersPage.value?.requestLeave) {
    customersPage.value.requestLeave(() => { navigation.value = page; });
  } else navigation.value = page;
}
async function showVoiceView() {
  if (!digitalWorkbench.value || await digitalWorkbench.value.confirmVoiceLeave()) view.value = 'voice';
}
async function contactCustomer(target, { signal } = {}) {
  if (!customerPageActive(signal) || !socketConnected.value || props.session.textSeat === false) return false;
  const command = buildCustomerContactRequest(user, target);
  if (!command) return false;
  const ready = customerContact.wait(target, signal);
  if (!sendConversation(command)) {
    customerContact.cancel();
    return false;
  }
  digital.refreshActive();
  const conversation = await ready;
  if (!conversation || !socketConnected.value || !customerPageActive(signal)) return false;
  view.value = 'digital';
  navigation.value = 'workbench';
  digital.selectTab('active');
  digital.openConversation(conversation);
  return true;
}
async function dialCustomer(number, { signal } = {}) {
  if (!await dialCustomerNumber(number, () => customerPageActive(signal))) return false;
  navigation.value = 'workbench';
  return true;
}
async function changeWorkMode(value) {
  if (!workModeAvailable.value || !isCurrentIdentity(props.session.identity)) return;
  const saved = await agent.setMode(value);
  if (!workModeAvailable.value || !isCurrentIdentity(props.session.identity)) return;
  if (saved === true) {
    report('switchedTo', 'success', { name: modeChoices.value.find(item => item.value === value).label });
  } else if (saved === false) report('modeFailed', 'error');
}
async function applyLanguage(value) {
  if (!availableLocales.includes(value) || props.signingOut || props.hostSignOutPending || liveCall.value) return false;
  const { data } = await api.settings.switchLanguage(value);
  if (data?.code !== 0 || props.session.signal.aborted || props.signingOut || props.hostSignOutPending ||
    !isCurrentIdentity(props.session.identity)) return false;
  localStorage.setItem('omniUiLocale', value);
  locale.value = value;
  if (!liveCall.value && socketConnected.value) retry();
  return true;
}
function callDirectoryAgent(agent) {
  if (navigation.value !== 'directory' || !dialDirectoryAgent(agent)) return false;
  navigation.value = 'workbench';
  return true;
}
function openSupervisedTransfer() {
  if (canTransfer.value && selectedLiveCall.value) target.value = 'supervised';
}
function closeVoiceTarget() {
  if (target.value === 'supervised') cancelConsultPreparation();
  target.value = '';
}
const fetchTransferAgents = id => api.getAvailableAgents(id, target.value === 'transfer' ? 'ready' : 'available');
async function submitTransfer(to) {
  const mode = target.value;
  const result = mode === 'transfer' ? transfer(to) :
    !!mode && await startConsult(to, { supervised: mode === 'supervised' });
  if (result) target.value = '';
  return result;
}
function signOut() {
  if (!props.signingOut && !props.hostSignOutPending && beforeSignOut()) emit('sign-out');
}
function openPhone() {
  if (!liveCall.value) return openDial();
  navigation.value = 'workbench';
  if (liveCall.value.phase !== 'active') { view.value = 'voice'; return; }
  digital.selectTab('active');
  const row = activeVoiceConversation.value;
  if (row && (selectedLiveCall.value || digital.openConversation(row))) {
    view.value = 'digital';
  } else {
    digital.back(false);
    view.value = 'call';
  }
}
function returnFromCall() { view.value = props.session.textSeat === false ? 'voice' : 'digital'; }
</script>

<style scoped>
.omni-phone {
  --workbench-primary-color: #00a062;
  --omni-ink: #18372e;
  --omni-muted: #536d60;
  --omni-line: #dce8e2;
  --omni-tint: #f0f8f4;
  --omni-accent: #087b52;
  --omni-focus: #10a970;
  --omni-focus-shadow: 0 0 0 2px rgb(16 184 121 / 22%);
  position: relative;
  display: flex;
  width: 100%;
  height: 100dvh;
  min-width: 0;
  flex-direction: column;
  background: #fff;
  color: var(--omni-ink);
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
  text-align: left;
  overflow: hidden;
}
.phone-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.phone-header { box-sizing: border-box; flex: none; min-height: 60px; padding: 6px 14px; gap: 6px; }
.brand { flex: 1; min-width: 0; }
.brand img { display: block; width: 90px; max-width: 100%; height: auto; }
.capacity {
  flex: none; padding: 8px; border-radius: 10px; background: #eaf9f2; color: #087c53;
  font-size: 11px; font-weight: 800; white-space: nowrap;
}
.phone-header button.quick-action {
  position: relative; display: grid; flex: none; place-items: center; width: 32px; height: 32px; padding: 0;
  line-height: 1; border: 1px solid #e3ece7; border-radius: 10px; color: #527168; background: #fff; font-size: 17px;
}
.phone-header .quick-action:disabled { color: var(--omni-muted); opacity: .55; }
.dial-icon, .nav-icon { display: block; background: currentColor; mask: var(--icon) center / contain no-repeat; }
.dial-icon { --icon: url('./assets/dial.svg'); width: 18px; height: 18px; }
.notification-dot { position: absolute; top: 6px; right: 6px; width: 6px; height: 6px; border-radius: 50%; background: #ef454c; }
.ongoing-call-link { flex: none; padding: 7px 12px; border: 0; border-bottom: 1px solid var(--omni-line);
  color: var(--omni-accent); background: var(--omni-tint); text-align: left; cursor: pointer; }
.host-button-row { flex: none; display: flex; min-width: 0; max-height: 52px; overflow: hidden; padding: 3px 12px 3px 25px; }
.host-custom-button.ant-btn { min-width: 44px; min-height: 44px; max-width: 100%; max-height: 46px;
  border: 0; border-radius: 10px; background: #eaf8f0; color: #087b50; }
.host-custom-button.ant-btn :deep(span) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.host-custom-button.ant-btn:focus-visible { outline: 2px solid var(--omni-focus); outline-offset: -2px; }
.agent-card {
  display: flex; flex: none; align-items: flex-start; gap: 10px; margin: 0 14px 12px; padding: 11px 12px;
  min-height: 92px; border-radius: 16px; background: #fff; box-shadow: 0 4px 18px rgba(22, 62, 46, .06);
}
.agent-avatar {
  flex: 0 0 36px; display: grid; place-items: center; height: 36px; border-radius: 12px;
  color: #fff; font-size: 12px; font-weight: 700;
}
.agent-info { flex: 1; min-width: 0; display: grid; gap: 3px; }
.agent-info > strong, .agent-info > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agent-info > strong { font-size: 14px; line-height: 1.4; }
.agent-info > span, .device-status, .limit { font-size: 12px; color: #71867c; }
.device-status { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 10px; margin-top: 4px; font-size: 13px; }
.seat-status { min-width: 0; display: inline-flex; align-items: center; gap: 4px; }
.status-dot { width: 6px; height: 6px; flex: none; border-radius: 50%; background: currentColor; }
.mode-picker.ant-select { max-width: 100%; font-size: inherit; }
.mode-picker.ant-select :deep(.ant-select-selector) { padding-inline-start: 0 !important; font-size: inherit; }
:deep(.omni-work-mode-menu.ant-select-dropdown) {
  width: max-content; min-width: 112px; max-width: calc(100% - 16px);
}
:deep(.omni-work-mode-menu .ant-select-item-option) { font-size: 13px; line-height: 1.45; }
:deep(.omni-work-mode-menu .ant-select-item-option-content) {
  white-space: normal; overflow-wrap: anywhere; text-overflow: clip;
}
.warning { margin: 0; color: #83570d; font-size: 12px; }
.retry-link { height: auto; padding: 0 3px; color: var(--omni-accent); }
.entry-tabs { display: flex; flex: none; gap: 4px; margin: 0 14px 5px; background: var(--omni-tint); border-radius: 10px; padding: 3px; }
.entry-tabs button { flex: 1; min-height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--omni-muted); cursor: pointer; }
.entry-tabs button[aria-pressed="true"] { background: #fff; color: var(--omni-accent); font-weight: 700; }
.bottom-nav {
  display: flex; flex: none; justify-content: space-between; gap: 4px; padding: 0 24px env(safe-area-inset-bottom, 0px);
  border-top: 1px solid #e5eee9; background: #fff;
}
.bottom-nav button {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  min-width: 48px; min-height: 48px; border: 0; border-radius: 8px;
  background: transparent; color: #71867c; font-size: 10px; cursor: pointer;
}
.bottom-nav button[aria-current="page"] { color: #079e66; font-weight: 800; }
.bottom-nav button:hover { background: var(--omni-tint); }
.bottom-nav.with-directory { padding-inline: 6px; }
.bottom-nav.with-directory button { flex: 1; min-width: 0; padding: 4px 2px; overflow-wrap: anywhere; }
.bottom-nav .directory-nav-icon { font-size: 19px; }
.nav-icon { width: 19px; height: 19px; }
[data-navigation="workbench"] .nav-icon { --icon: url('./assets/workbench.svg'); }
[data-navigation="customers"] .nav-icon { --icon: url('./assets/customers.svg'); }
[data-navigation="settings"] .nav-icon { --icon: url('./assets/settings.svg'); }
.directory-panel { flex: 1; height: auto; padding-inline: 14px; }
.voice-panel { flex: 1; min-height: 0; overflow: auto; padding: 8px 14px 14px; background: #f5f8f6; }
.idle { display: grid; justify-items: center; gap: 12px; margin: 4px 0 10px; }
.dial-trigger { min-height: 42px; width: 100%; }
.voice-callback-task.ant-btn { display: grid; width: 100%; height: auto; gap: 4px; padding: 8px; text-align: left; }
.omni-phone :deep(button.ant-btn-primary:not(.ant-btn-dangerous):not(:disabled)) {
  background: var(--omni-accent); border-color: var(--omni-accent); box-shadow: none;
}
.omni-phone :deep(button.ant-btn-primary:not(.ant-btn-dangerous):not(:disabled):hover) {
  background: #07643f; border-color: #07643f;
}
.omni-phone :deep(:focus), .omni-phone :deep(:focus-visible) { outline: none !important; }
.omni-phone :deep(:is(button, a[href], [tabindex]:not(input, textarea, select), [role='switch']):focus-visible) {
  box-shadow: inset 0 0 0 2px var(--omni-focus) !important;
}
.omni-phone :deep(:is(.ant-input:focus, .ant-input-affix-wrapper-focused, .ant-picker-focused,
  .ant-select-focused:not(.ant-select-disabled) .ant-select-selector)) {
  border-color: var(--omni-focus); box-shadow: var(--omni-focus-shadow);
}
.omni-phone :deep(.omni-filter-dates .ant-picker-panel-container) { max-height: calc(100dvh - 24px); overflow: auto; }
.omni-phone :deep(.omni-filter-dates .ant-picker-panel-layout) { flex-direction: column; }
.omni-phone :deep(.omni-filter-dates .ant-picker-panels) { flex-direction: column; }
.omni-phone :deep(.omni-filter-dates .ant-picker-date-panel) { width: min(280px, calc(100vw - 16px)); }
.omni-phone :deep(.omni-filter-dates .ant-picker-body) { padding: 8px; }
.omni-phone :deep(.omni-filter-dates .ant-picker-content) { width: 100%; }
.omni-phone :deep(.omni-filter-dates .ant-picker-datetime-panel) { flex-direction: column; }
.omni-phone :deep(.omni-filter-dates .ant-picker-time-panel) { width: 100%; border-inline-start: 0; }
.omni-phone :deep(.omni-filter-dates .ant-picker-time-panel-column) { flex: 1; height: 106px; }
.omni-phone :deep(.omni-filter-dates .ant-picker-presets) {
  order: 1; max-width: none; border-inline-end: 0; border-top: 1px solid var(--omni-line);
}
.omni-phone :deep(.omni-filter-dates .ant-picker-presets ul) {
  display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 6px 8px;
}
.omni-phone :deep(.omni-filter-dates .ant-picker-presets li) { margin: 0; }
.omni-phone :deep(*::-webkit-scrollbar) { width: 4px; height: 4px; }
.omni-phone :deep(*::-webkit-scrollbar-thumb) { background-color: #c5d5ce; border-radius: 4px; }
</style>
