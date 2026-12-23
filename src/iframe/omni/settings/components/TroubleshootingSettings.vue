<!-- 组件：话机故障排查入口，组织麦克风、扬声器、节点和测试呼叫结果。 -->
<template>
  <section class="troubleshooting">
    <header>
      <WorkbenchBackButton :label="t('settings.back')" @click="back" />
      <strong>{{ t('equipment.problemCheck') }}</strong>
    </header>
    <div class="diagnostic-content">
      <template v-if="!mode">
        <p class="hint">{{ t('equipment.clickTips') }}</p>
        <a-button v-for="(type, index) in [0, 1, 2, 2, 2]" :key="index" class="problem" @click="select(type)">
          <span>{{ t(`equipment.pro_${index + 1}`) }}</span>
          <RightOutlined />
        </a-button>
      </template>
      <template v-else-if="mode === 'device'">
        <p class="section-title">{{ t('equipment.deviceTest') }}</p>
        <a-button v-if="phase === 'intro'" type="primary" class="primary" :disabled="busyCall"
          @click="startMicrophone()">{{ t('equipment.startTest') }}</a-button>
        <template v-if="phase === 'mic'">
          <label>{{ t('equipment.microphoneOption') }}</label>
          <a-select :value="microphone || undefined" :options="inputs" :loading="loadingMic" :disabled="loadingMic"
            :get-popup-container="popupContainer" @change="startMicrophone" />
          <p class="hint">{{ t('equipment.trySaying') }}</p>
          <a-button v-if="!micGranted && !loadingMic" :disabled="busyCall"
            @click="startMicrophone(microphone || undefined)">{{ t('equipment.reCheck') }}</a-button>
          <div class="level-bars" role="meter" aria-valuemin="0" aria-valuemax="20" :aria-valuenow="level"
            :aria-label="t('equipment.microphone')">
            <span v-for="n in 20" :key="n" :class="{ lit: n <= level }"></span>
          </div>
          <p>{{ t('equipment.ableToSeeLine') }}</p>
          <div class="actions"><a-button :disabled="loadingMic" @click="confirmMic(false)">{{
            t('equipment.seeNoMicLine') }}</a-button><a-button type="primary" :disabled="loadingMic || !micGranted"
              @click="confirmMic(true)">{{ t('equipment.seeYesMicLine') }}</a-button></div>
        </template>
        <template v-if="phase === 'speaker'">
          <label>{{ t('equipment.speakerOption') }}</label>
          <a-select :value="speaker || undefined" :options="outputs" :disabled="!canSelectOutput"
            :get-popup-container="popupContainer" @change="changeSpeaker" />
          <p v-if="!canSelectOutput" class="hint">{{ t('diagnostics.systemOutput') }}</p>
          <p class="hint">{{ t('equipment.turnUpVolume') }}</p>
          <audio ref="player" controls preload="none" :src="ringTone" @play="played = true" />
          <p>{{ t('equipment.hearSound') }}</p>
          <div class="actions"><a-button @click="confirmSpeaker(false)">{{ t('equipment.listenNoMicLine')
              }}</a-button><a-button type="primary" :disabled="!played" @click="confirmSpeaker(true)">{{
                t('equipment.listenYesMicLine') }}</a-button></div>
        </template>
        <div v-if="phase === 'result'" ref="report" class="report">
          <section class="result-card">
            <strong>{{ t('equipment.deviceStatus') }}</strong>
            <dl>
              <dt>{{ t('equipment.microphone') }}</dt>
              <dd :class="micPassed ? 'normal' : 'abnormal'">{{ result(micPassed) }}</dd>
              <dt>{{ t('equipment.speaker') }}</dt>
              <dd :class="speakerPassed ? 'normal' : 'abnormal'">{{ result(speakerPassed) }}</dd>
            </dl>
            <dl>
              <dt>{{ t('equipment.whetherAuthorizeMicrophone') }}</dt>
              <dd>{{ t(micGranted ? 'equipment.yes' : 'equipment.no') }}</dd>
            </dl>
            <p>{{ t('equipment.currentMicrophoneDevice') }} {{inputs.find(item => item.value === microphone)?.label ||
              '—' }}
            </p>
            <p>{{ t('equipment.speakerDevice') }}: {{outputs.find(item => item.value === speaker)?.label ||
              t('diagnostics.systemOutput') }}</p>
          </section>
          <section class="result-card"><strong>{{ t('equipment.browserSupport') }}</strong>
            <dl><template v-for="row in capabilities" :key="row.key">
                <dt>{{ t(`equipment.${row.key}`) }}</dt>
                <dd :class="row.value ? 'normal' : 'abnormal'">{{ result(row.value) }}</dd>
              </template>
            </dl>
            <dl class="environment"><template v-for="row in environment" :key="row.key">
                <dt>{{ t(`equipment.${row.key}`) }}</dt>
                <dd>{{ row.value }}</dd>
              </template></dl>
            <p class="environment">UA: {{ userAgent }}</p>
          </section>
          <section class="result-card"><strong>{{ t('equipment.networkstatus') }}</strong>
            <dl>
              <dt>{{ t('equipment.apiTesting') }}</dt>
              <dd>
                <WorkbenchLoading v-if="checkingApi" /><span v-else :class="apiOk ? 'normal' : 'abnormal'">{{ apiOk ?
                  `${t('equipment.networkNormal')} ${latency}ms` : t('equipment.networkError') }}</span>
              </dd>
              <dt>{{ t('equipment.webSocketConnectionTest') }}</dt>
              <dd :class="connected ? 'normal' : 'abnormal'">{{ t(connected ? 'equipment.connectionNormal' :
                'equipment.connectionError') }}</dd>
            </dl>
          </section>
        </div>
      </template>
      <template v-else-if="mode === 'line'">
        <section class="line-test">
          <div class="line-heading">
            <strong>{{ t('equipment.lineTest') }}</strong>
            <span class="line-number">9196</span>
          </div>
          <p v-if="!lineStarted" class="hint">{{ t('diagnostics.lineHint') }}</p>
          <a-button v-if="!lineStarted" type="primary" class="primary"
            :disabled="!canTestCall || !startLineTest || busyCall" @click="testCall">{{ t('equipment.startTest')
            }}</a-button>
          <div v-if="lineStarted" class="line-status" role="status">
            <span class="line-status-dot" aria-hidden="true"></span>
            <p>{{ t('diagnostics.lineStarted') }}</p>
          </div>
          <a-button v-if="lineStarted" class="stop" :loading="lineStopping" :disabled="lineStopping"
            @click="stopCall">{{ t('diagnostics.endTest') }}</a-button>
        </section>
      </template>
      <template v-else-if="mode === 'network'">
        <p class="section-title">{{ t('equipment.netCheck') }}</p>
        <p class="hint">{{ t('diagnostics.networkHint') }}</p>
        <a-button v-if="!networkTakenOver && !needsRestart" type="primary" class="primary" :loading="loadingNodes"
          :disabled="busyCall || loadingNodes || !prepareNetworkTest" @click="startNetwork">{{ t('equipment.startTest')
          }}</a-button>
        <p v-if="currentEndpoint">{{ t('equipment.nowBaseLine') }}: {{ currentEndpoint }}</p>
        <div v-for="item in endpoints" :key="item.key" class="endpoint">
          <span>{{ item.name }}</span><span>
            <WorkbenchLoading v-if="item.status === 'checking'" />{{ endpointStatus(item) }}
          </span>
        </div>
        <div v-if="networkTakenOver && !testingNodes" class="network-recommendation" role="status">
          <p>{{ t('equipment.bestLines') }}: <strong>{{ recommended?.name || '—' }}</strong></p>
          <p v-if="recommended && recommended.mos == null" class="hint">{{ t('diagnostics.recommendationWithoutMos') }}
          </p>
          <p v-if="recommended" class="hint">{{ t('equipment.needCompanyManager') }}</p>
        </div>
        <a-button v-if="needsRestart" type="primary" class="primary" @click="restartWorkbench">{{
          t('diagnostics.restartWorkbench') }}</a-button>
        <a-button v-else-if="networkTakenOver" class="primary" :loading="restoringNodes" :disabled="restoringNodes"
          :type="testingNodes ? 'default' : 'primary'" @click="back">{{ t(testingNodes ? 'diagnostics.stopAndRestore' :
          'diagnostics.restore') }}</a-button>
      </template>
      <p v-if="(mode === 'line' && !startLineTest) || (mode === 'network' && !prepareNetworkTest)" class="hint"
        role="status">
        {{ t('settings.diagnosticsUnavailable') }}</p>
      <p v-if="busyCall && !networkTakenOver && !(mode === 'line' && lineStarted)" class="hint" role="status">{{
        t('diagnostics.callBlocked') }}</p>
      <p v-if="issue" class="error" role="alert">{{ t(issue) }}</p>
      <p v-if="feedback" class="normal" role="status">{{ t(feedback) }}</p>
    </div>
    <footer v-if="mode === 'device' && phase === 'result'"><a-button @click="resetDevice">{{ t('equipment.reCheck')
        }}</a-button><a-button :disabled="checkingApi" @click="copyReport">{{ t('equipment.copy') }}</a-button></footer>
    <audio id="omni-diagnostic-remote" hidden></audio><audio id="omni-diagnostic-play" hidden></audio>
  </section>
</template>
<script>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { Button, Select } from 'ant-design-vue';
import { RightOutlined } from '@ant-design/icons-vue';
import md5 from 'js-md5';
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import { t } from '../i18n';
import { bestEndpoint, createEndpointProbe, createMicrophoneProbe } from '../diagnostics.mjs';
export default {
  name: 'IframeTroubleshootingSettings',
  components: { AButton: Button, ASelect: Select, RightOutlined, WorkbenchBackButton, WorkbenchLoading },
  props: {
    api: { type: Object, required: true }, connected: Boolean, busyCall: Boolean, canTestCall: Boolean,
    lineStopping: Boolean, lineStopFailures: Number,
    startLineTest: Function,
    prepareNetworkTest: Function,
    networkReleaseFailed: Boolean,
    restartWorkbench: Function,
  },
  emits: ['back'],
  setup(props, { emit }) {
    const mode = ref(''), phase = ref('intro'), issue = ref(''), feedback = ref('');
    const level = ref(0), microphone = ref(''), speaker = ref(''), inputs = ref([]), outputs = ref([]);
    const loadingMic = ref(false), micGranted = ref(false), micPassed = ref(false), speakerPassed = ref(false), played = ref(false);
    const player = ref(null), report = ref(null), checkingApi = ref(false), apiOk = ref(false), latency = ref(0);
    const lineStarted = ref(false), loadingNodes = ref(false), testingNodes = ref(false), networkTakenOver = ref(false);
    const endpoints = ref([]), currentEndpoint = ref('');
    const restoringNodes = ref(false), restoreFailed = ref(false);
    const needsRestart = computed(() => props.networkReleaseFailed || restoreFailed.value);
    let pendingNetworkLease, restoringNetwork;
    let generation = 0, disposed = false, endpointProbe, networkLease, stopOwnedCall;
    let returnAfterLine = false;
    const audioSrcPath = chrome.runtime.getURL('assets/media');
    const ringTone = chrome.runtime.getURL('assets/media/ringin.wav');
    const Context = window.AudioContext || window.webkitAudioContext;
    const probe = createMicrophoneProbe({
      mediaDevices: navigator.mediaDevices, createContext: () => new Context(),
      onLevel: value => level.value = value, requestFrame: fn => requestAnimationFrame(fn), cancelFrame: id => cancelAnimationFrame(id)
    });
    const canSelectOutput = computed(() => typeof player.value?.setSinkId === 'function' && outputs.value.length > 0);
    const recommended = computed(() => bestEndpoint(endpoints.value, currentEndpoint.value));
    const endpointStatus = item => {
      if (item.status === 'waiting') return t('equipment.waitCheck');
      if (item.mos != null) return `MOS ${item.mos.toFixed(1)}`;
      const reason = item.status === 'checking' ? item.stage || 'connecting'
        : item.serviceCode === 811 ? 'countryRestricted'
          : item.reason === 'timeout' && item.stage === 'registering' ? 'registrationTimeout'
            : item.reason || 'failed';
      return `${t(`diagnostics.${reason}`)}${item.code != null ? ` (${item.code})` : ''}${item.serviceCode != null ? ` · ${t('diagnostics.serviceCode', { code: item.serviceCode })}` : ''}`;
    };
    const capabilities = [{ key: 'webrtcSupport', value: !!window.RTCPeerConnection }, { key: 'webAudioSupport', value: !!Context }, { key: 'webSocketSupport', value: !!window.WebSocket }];
    const userAgent = navigator.userAgent;
    const environment = [
      { key: 'operatingSystem', value: navigator.userAgentData?.platform || navigator.platform || '—' },
      { key: 'screenResolution', value: `${screen.width} × ${screen.height}` },
      { key: 'numberProcessors', value: navigator.hardwareConcurrency || '—' },
    ];
    const popupContainer = trigger => trigger.closest('.omni-phone') || trigger.parentElement;
    const result = passed => t(passed ? 'equipment.normal' : 'equipment.abnormal');
    function pauseAudio() { player.value?.pause(); }
    function resetDevice() { generation++; probe.stop(); pauseAudio(); phase.value = 'intro'; issue.value = ''; feedback.value = ''; played.value = false; micGranted.value = false; }
    function select(type) { mode.value = ['device', 'line', 'network'][type]; issue.value = ''; }
    async function startMicrophone(id) {
      if (props.busyCall || loadingMic.value) return;
      if (!navigator.mediaDevices?.getUserMedia || !Context) { issue.value = 'equipment.notSupportMicrophone'; return; }
      phase.value = 'mic'; loadingMic.value = true; issue.value = ''; micGranted.value = false; played.value = false;
      const attempt = ++generation;
      try {
        const devices = await probe.start(typeof id === 'string' ? id : undefined);
        if (disposed || attempt !== generation || !devices) return;
        const options = kind => devices.filter(item => item.kind === kind && item.deviceId !== 'communications').map((item, index) => ({ value: item.deviceId, label: item.label || `${t(kind === 'audioinput' ? 'equipment.microphoneDevice' : 'equipment.speakerDevice')} ${index + 1}` }));
        inputs.value = options('audioinput'); outputs.value = options('audiooutput');
        microphone.value = typeof id === 'string' ? id : inputs.value[0]?.value || '';
        speaker.value = outputs.value[0]?.value || ''; micGranted.value = true;
      } catch (_) { if (!disposed && attempt === generation) issue.value = 'equipment.checkWhetherMicrophone'; }
      finally { if (!disposed && attempt === generation) loadingMic.value = false; }
    }
    function confirmMic(passed) { micPassed.value = passed && micGranted.value; probe.stop(); phase.value = 'speaker'; issue.value = ''; }
    async function changeSpeaker(value) {
      try { await player.value.setSinkId(value); speaker.value = value; issue.value = ''; }
      catch (_) { issue.value = 'diagnostics.outputFailed'; }
    }
    async function confirmSpeaker(passed) {
      speakerPassed.value = passed && played.value; pauseAudio(); phase.value = 'result'; checkingApi.value = true; apiOk.value = false; issue.value = '';
      const attempt = ++generation, started = performance.now();
      try { const response = await props.api.checkConnection(); if (!disposed && attempt === generation) { apiOk.value = response?.data?.code === 0; latency.value = Math.round(performance.now() - started); } }
      catch (_) { /* an error is represented in the report */ }
      finally { if (!disposed && attempt === generation) checkingApi.value = false; }
    }
    async function copyReport() {
      issue.value = '';
      feedback.value = '';
      try {
        await navigator.clipboard.writeText(report.value.innerText);
        if (!disposed) feedback.value = 'equipment.copiedSuccessfully';
      } catch (_) {
        if (!disposed) issue.value = 'settings.clipboardFailed';
      }
    }
    function testCall() {
      if (lineStarted.value || !props.canTestCall || props.busyCall || !props.startLineTest) return;
      issue.value = '';
      try {
        const stop = props.startLineTest();
        if (typeof stop !== 'function') throw new Error('Line test did not start');
        stopOwnedCall = stop;
        lineStarted.value = true;
      } catch (_) {
        issue.value = 'diagnostics.callFailed';
      }
    }
    function stopCall() {
      if (!stopOwnedCall || props.lineStopping) return;
      issue.value = '';
      if (!stopOwnedCall()) {
        returnAfterLine = false;
        if (!disposed) issue.value = 'diagnostics.lineStopFailed';
      }
    }
    watch(() => props.lineStopFailures, failures => {
      if (!failures) return;
      returnAfterLine = false;
      issue.value = 'diagnostics.lineStopFailed';
    });
    watch(() => props.busyCall, value => {
      if (value) {
        probe.stop(); pauseAudio(); micGranted.value = false;
        if (loadingMic.value) { generation++; loadingMic.value = false; }
      }
      else {
        stopOwnedCall = null;
        lineStarted.value = false;
        if (returnAfterLine) {
          returnAfterLine = false;
          void back();
        }
      }
    });
    async function startNetwork() {
      if (loadingNodes.value || networkTakenOver.value || props.busyCall || needsRestart.value || !props.prepareNetworkTest) return;
      loadingNodes.value = true; issue.value = '';
      const attempt = ++generation;
      try {
        const response = await props.api.getDiagnosticEndpoints();
        const data = response?.data?.data;
        if (disposed || attempt !== generation) return;
        if (response.data?.code !== 0 || !data?.email || !data?.sipNum || !Array.isArray(data.webCallRegisters) || !data.webCallRegisters.length) throw Error('Invalid endpoints');
        if (!data.webCallRegisters.every(item => item.url && item.domain && item.utcDate)) throw Error('Incomplete endpoints');
        const sdkModule = await import('../../voice/utils/nxwebrtc');
        if (disposed || attempt !== generation) return;
        pendingNetworkLease = Promise.resolve().then(() => props.prepareNetworkTest()).then(lease => {
          if (lease) {
            networkLease = lease;
            networkTakenOver.value = true;
          }
          return lease;
        }).finally(() => { pendingNetworkLease = null; });
        const lease = await pendingNetworkLease;
        if (disposed || attempt !== generation) {
          await restoreNetwork();
          return;
        }
        if (!lease) {
          issue.value = 'diagnostics.callBlocked';
          return;
        }
        if (!lease.token) throw Error('Missing diagnostic session');
        testingNodes.value = true; currentEndpoint.value = data.userEndPointName || '';
        endpoints.value = data.webCallRegisters.map((item, index) => ({ ...item, key: index, status: 'waiting', mos: null }));
        const test = createEndpointProbe({
          createSdk: options => new sdkModule.default(options), hash: md5,
          token: lease.token, audioSrcPath
        });
        endpointProbe = test;
        await nextTick();
        for (const item of endpoints.value) {
          if (disposed || attempt !== generation) break;
          item.status = 'checking'; item.mos = await test.test(item, data, update => {
            if (!disposed && attempt === generation) Object.assign(item, update);
          });
          if (!disposed && attempt === generation) item.status = item.mos == null ? 'error' : 'done';
        }
      } catch (_) {
        await restoreNetwork();
        if (!disposed && attempt === generation) issue.value = 'diagnostics.networkFailed';
      } finally {
        if (!disposed && attempt === generation) { loadingNodes.value = false; testingNodes.value = false; }
      }
    }
    async function restoreNetwork() {
      if (restoringNetwork) return restoringNetwork;
      if (!networkLease && !pendingNetworkLease) return true;
      restoringNodes.value = true;
      restoringNetwork = (async () => {
        try {
          await pendingNetworkLease;
          const lease = networkLease;
          if (!lease) return true;
          await endpointProbe?.cancel();
          await lease.restore();
          if (networkLease === lease) {
            networkLease = null;
            endpointProbe = null;
            networkTakenOver.value = false;
          }
          return true;
        } catch (_) {
          if (!disposed && networkLease) {
            restoreFailed.value = true;
            issue.value = 'diagnostics.networkFailed';
          }
          return false;
        } finally {
          restoringNetwork = null;
          restoringNodes.value = false;
        }
      })();
      return restoringNetwork;
    }
    async function back() {
      if (needsRestart.value) return;
      if (lineStarted.value) {
        returnAfterLine = true;
        stopCall();
        return;
      }
      generation++;
      probe.stop();
      pauseAudio();
      loadingMic.value = false;
      loadingNodes.value = false;
      testingNodes.value = false;
      checkingApi.value = false;
      if (!await restoreNetwork() || disposed) return;
      if (!mode.value) {
        emit('back');
        return;
      }
      mode.value = '';
      phase.value = 'intro';
      issue.value = '';
      feedback.value = '';
      endpoints.value = [];
      currentEndpoint.value = '';
    }
    onBeforeUnmount(() => {
      disposed = true;
      generation++;
      probe.stop();
      pauseAudio();
      stopCall();
      void restoreNetwork();
    });
    return { t, ringTone, mode, phase, issue, feedback, level, microphone, speaker, inputs, outputs, loadingMic, micGranted, micPassed, speakerPassed, played, player, report, checkingApi, apiOk, latency, lineStarted, loadingNodes, testingNodes, restoringNodes, networkTakenOver, needsRestart, endpoints, currentEndpoint, canSelectOutput, recommended, endpointStatus, capabilities, userAgent, environment, popupContainer, result, resetDevice, select, startMicrophone, confirmMic, changeSpeaker, confirmSpeaker, copyReport, testCall, stopCall, startNetwork, back };
  },
};
</script>
<style lang="less" scoped>
.troubleshooting {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  color: #2d493e;
  font-size: 12px;
}

header {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 16px;
}

header strong {
  min-width: 0;
  overflow-wrap: anywhere;
}

.diagnostic-content {
  flex: 1;
  min-width: 0;
  padding: 8px 0 16px;
  overflow-wrap: anywhere;
}

.hint {
  margin: 10px 0 16px;
  color: #72857c;
  line-height: 1.7;
}

.section-title {
  margin: 6px 0 16px;
  font-weight: 600;
  font-size: 14px;
}

.line-test {
  padding: 14px;
  border: 1px solid #e2ebe6;
  border-radius: 12px;
  background: #fff;
}

.line-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.line-heading strong {
  min-width: 0;
  font-size: 14px;
}

.line-number {
  flex: none;
  padding: 3px 8px;
  border-radius: 6px;
  background: #eef8f3;
  color: #087e54;
  font-variant-numeric: tabular-nums;
}

.line-test .hint {
  margin: 12px 0 18px;
}

.line-status {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 16px 0;
  padding: 12px;
  border-radius: 9px;
  background: #f1f9f5;
  color: #315e4c;
  line-height: 1.7;
}

.line-status p {
  min-width: 0;
  margin: 0;
}

.line-status-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-top: 7px;
  border-radius: 50%;
  background: #00a062;
}

.problem {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  padding: 12px 4px;
  border: 0;
  border-bottom: 1px solid #edf2ef;
  background: #fff;
  color: #2d493e;
  text-align: left;
  border-radius: 0px;
}

.problem span {
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}

label {
  display: block;
  margin: 12px 0 6px;
}

:deep(.ant-select) {
  width: 100%;
}

.level-bars {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 48px;
  padding: 12px 8px;
  border-radius: 10px;
  background: #f5f9f7;
}

.level-bars span {
  flex: 1;
  height: 100%;
  border-radius: 2px;
  background: #dce7e1;
}

.level-bars .lit {
  background: #00a062;
}

audio:not([hidden]) {
  width: 100%;
  max-width: 100%;
}

.actions,
footer {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.actions .ant-btn,
footer .ant-btn {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  height: auto;
  border-radius: 9px;
  white-space: normal;
  overflow-wrap: anywhere;
}

.primary {
  width: 100%;
  min-height: 42px;
  border-radius: 10px;
}

:deep(.ant-btn-primary) {
  border-color: #00a062;
  background: #00a062;
}

:deep(.ant-btn:disabled) {
  opacity: .5;
}

.result-card {
  margin-bottom: 12px;
  padding: 12px;
  border: 1px solid #e2ebe6;
  border-radius: 12px;
  background: #fff;
}

dl {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  margin: 12px 0;
}

dt {
  color: #72857c;
  font-weight: 400;
}

dd {
  margin: 0;
  text-align: right;
}

.environment {
  font-size: 10px;
  color: #72857c;
}

.normal {
  color: #087e54;
}

.abnormal,
.error {
  color: #c4443f;
}

.endpoint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid #edf2ef;
}

.endpoint>span {
  min-width: 0;
}

.endpoint>span:last-child {
  flex: 0 1 60%;
  text-align: right;
}

.network-recommendation {
  margin: 16px 0;
  line-height: 1.7;
}

.network-recommendation p {
  margin: 0;
}

.network-recommendation .hint {
  margin-top: 6px;
}

footer {
  flex: none;
  padding-bottom: 12px;
  margin-top: auto;
}

.stop {
  width: 100%;
  min-height: 42px;
  padding: 10px 12px;
  border-color: #f1d3d0;
  border-radius: 10px;
  background: #fff8f7;
  color: #c4443f;
}

.stop:enabled:hover {
  border-color: #e8b9b5;
  background: #fff0ef;
  color: #b83530;
}
</style>
