<!-- 组件：录音消息的录制、停止、试听、删除、重录及发送预览区。 -->
<template>
  <section ref="container" class="voice-reply" :class="{ active }" :aria-label="t('record')">
    <template v-if="active">
      <p class="draft-hint">{{ t('draftKept') }}</p>
      <div class="recording-panel" :aria-busy="busy">
        <div class="recording-heading">
          <span :class="{ recording: state.stage === 'recording' }" role="status">
            <i v-if="state.stage === 'recording'" aria-hidden="true" />
            {{ t(stageLabel)
            }}<template v-if="state.stage === 'uploading' && uploadProgress > 0">
              {{ uploadProgress }}%</template
            >
          </span>
          <time
            >{{ formatTime(playing ? playbackSeconds : state.seconds)
            }}<span v-if="state.stage === 'recording'"> / 05:00</span></time
          >
        </div>
        <div class="recording-bar">
          <a-button
            v-if="!hasPreview"
            type="text"
            class="icon-button"
            :aria-label="t('cancel')"
            :title="t('cancel')"
            :disabled="confirmOpen"
            @click="discard"
            ><CloseOutlined
          /></a-button>
          <a-button
            v-else
            type="text"
            class="icon-button"
            :aria-label="t(playing ? 'pause' : 'play')"
            :title="t(playing ? 'pause' : 'play')"
            :disabled="disabled || busy || confirmOpen"
            @click="togglePlayback"
            ><PauseOutlined v-if="playing" /><CaretRightOutlined v-else
          /></a-button>
          <div v-if="state.stage === 'requesting' || state.stage === 'encoding'" class="processing">
            <WorkbenchLoading />
          </div>
          <div v-else class="wave" aria-hidden="true">
            <i
              v-for="(level, index) in levels"
              :key="index"
              :class="{ played: hasPreview && index / levels.length < playbackProgress }"
              :style="{ height: `${Math.max(3, level * 0.28)}px` }"
            />
          </div>
          <a-button
            v-if="state.stage === 'recording'"
            type="text"
            class="icon-button stop-button"
            :aria-label="t('stop')"
            :title="t('stop')"
            :disabled="confirmOpen"
            @click="stop"
            ><BorderOutlined
          /></a-button>
        </div>
        <div v-if="hasPreview" class="preview-actions">
          <a-button
            type="text"
            class="icon-button"
            :disabled="disabled || busy || confirmOpen"
            :aria-label="t('rerecord')"
            :title="t('rerecord')"
            @click="start"
            ><RedoOutlined
          /></a-button>
          <a-button
            type="text"
            class="icon-button"
            :disabled="busy || confirmOpen"
            :aria-label="t('delete')"
            :title="t('delete')"
            @click="discard"
            ><DeleteOutlined
          /></a-button>
          <a-button
            type="primary"
            class="send-button"
            :disabled="disabled || busy || confirmOpen"
            :loading="transferring"
            @click="submit"
            >{{ t(sendLabel) }}</a-button
          >
        </div>
      </div>
      <p v-if="state.stage === 'recording'" class="hint">{{ t('stopHint') }}</p>
      <p v-else-if="hasPreview && !busy" class="hint">{{ t('previewHint') }}</p>
    </template>
    <p v-if="errorKey" class="issue" role="alert">{{ t(errorKey) }}</p>
    <p v-if="notice" class="hint notice" role="status">{{ t(notice) }}</p>
    <audio
      v-if="state.url"
      ref="audio"
      :src="state.url"
      preload="metadata"
      hidden
      @timeupdate="onPlaybackTime"
      @play="onPlaybackPlay"
      @pause="playing = false"
      @ended="onPlaybackEnded"
      @error="playbackError"
    />
    <a-modal
      :open="confirmOpen"
      :title="t('discardTitle')"
      width="calc(100% - 24px)" :style="{ maxWidth: '360px' }"
      :get-container="getContainer"
      :footer="null"
      :closable="false"
      :mask-closable="false"
      :destroy-on-close="true"
      wrap-class-name="voice-reply-discard-modal"
      centered
      @cancel="settleDiscard(false)"
    >
      <p class="discard-hint">{{ t('discardHint') }}</p>
      <div class="discard-actions">
        <a-button @click="settleDiscard(false)">{{ t('stay') }}</a-button>
        <a-button class="discard-confirm" @click="acceptDiscard">{{
          t('discardAndContinue')
        }}</a-button>
      </div>
    </a-modal>
  </section>
</template>

<script>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { Button, Modal } from 'ant-design-vue';
import {
  BorderOutlined,
  CaretRightOutlined,
  CloseOutlined,
  DeleteOutlined,
  PauseOutlined,
  RedoOutlined,
} from '@ant-design/icons-vue';
import { createVoiceReply } from './utils/voiceReply.mjs';
import { openVoiceReplyRecorder } from './utils/voiceReplyRecorder.js';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';

const t = (key) => i18n.global.t(`workbench.voiceReply.${key}`);

export default {
  name: 'IframeVoiceReplyComposer',
  components: {
    AButton: Button,
    AModal: Modal,
    WorkbenchLoading,
    BorderOutlined,
    CaretRightOutlined,
    CloseOutlined,
    DeleteOutlined,
    PauseOutlined,
    RedoOutlined,
  },
  props: {
    scope: { type: String, required: true },
    disabled: { type: Boolean, default: false },
    upload: { type: Function, required: true },
    send: { type: Function, required: true },
    openRecorder: { type: Function, default: openVoiceReplyRecorder },
  },
  emits: ['active-change', 'submit-start', 'send-invalidate'],
  setup(props, { emit, expose }) {
    const container = ref(null);
    const getContainer = () => container.value?.closest('.workbench') || document.body;
    const audio = ref(null);
    const playing = ref(false);
    const playbackSeconds = ref(0);
    const playbackIssue = ref('');
    const notice = ref('');
    const confirmOpen = ref(false);
    const state = reactive({
      stage: 'idle',
      seconds: 0,
      levels: [],
      url: '',
      progress: 0,
      error: '',
    });
    const active = computed(() => state.stage !== 'idle');
    const transferring = computed(() => ['uploading', 'sending'].includes(state.stage));
    const busy = computed(() => state.stage === 'encoding' || transferring.value);
    const hasPreview = computed(() => !!state.url);
    const levels = computed(() => {
      const recorded = state.levels.slice(-32);
      return [...Array(32 - recorded.length).fill(3), ...recorded];
    });
    const playbackProgress = computed(() =>
      state.seconds ? playbackSeconds.value / state.seconds : 0
    );
    const uploadProgress = computed(() =>
      Math.max(0, Math.min(100, Math.round(Number(state.progress) || 0)))
    );
    const errorKey = computed(() => playbackIssue.value || state.error);
    const stageLabel = computed(() =>
      ['recording', 'requesting', 'encoding', 'uploading', 'sending'].includes(state.stage)
        ? state.stage
        : 'preview'
    );
    const sendLabel = computed(
      () =>
        ({
          uploading: 'uploading',
          sending: 'sending',
          uploadError: 'retryUpload',
          sendError: 'retrySend',
        }[state.stage] || 'send')
    );
    let disposed = false;
    let playbackGeneration = 0;
    let discardPromise = null;
    let finishDiscard = null;

    function pausePlayback(rewind = false) {
      playbackGeneration++;
      audio.value?.pause();
      playing.value = false;
      if (rewind) {
        if (audio.value) audio.value.currentTime = 0;
        playbackSeconds.value = 0;
      }
    }
    function releasePlayback() {
      pausePlayback(true);
      if (audio.value) {
        audio.value.removeAttribute('src');
        audio.value.load();
      }
      playbackIssue.value = '';
    }
    const controller = createVoiceReply({
      openRecorder: (...args) => props.openRecorder(...args),
      upload: (...args) => props.upload(...args),
      send: (...args) => props.send(...args),
      getScope: () => props.scope,
      isAllowed: () => !disposed && !props.disabled && !confirmOpen.value,
      onChange: (next) => Object.assign(state, next),
    });
    function settleDiscard(confirmed) {
      confirmOpen.value = false;
      const resolve = finishDiscard;
      finishDiscard = null;
      discardPromise = null;
      resolve?.(confirmed);
    }
    function reset() {
      settleDiscard(false);
      releasePlayback();
      notice.value = '';
      controller.reset();
    }
    function start() {
      if (
        disposed ||
        props.disabled ||
        confirmOpen.value ||
        !['idle', 'preview', 'uploadError', 'sendError'].includes(state.stage)
      )
        return;
      releasePlayback();
      notice.value = '';
      return controller.start();
    }
    function stop() {
      if (!disposed && !confirmOpen.value && state.stage === 'recording') controller.stop();
    }
    function discard() {
      if (!disposed && !transferring.value && !confirmOpen.value) reset();
    }
    function submit() {
      if (
        disposed ||
        props.disabled ||
        confirmOpen.value ||
        !['preview', 'uploadError', 'sendError'].includes(state.stage)
      )
        return;
      pausePlayback(true);
      playbackIssue.value = '';
      emit('submit-start');
      return controller.submit();
    }
    function confirmDiscard() {
      if (disposed) return Promise.resolve(false);
      if (discardPromise) return discardPromise;
      if (!active.value) return Promise.resolve(true);
      emit('send-invalidate');
      pausePlayback(true);
      if (state.stage === 'requesting') {
        // Permission has not produced a draft; abort it before allowing navigation.
        reset();
        return Promise.resolve(true);
      }
      if (state.stage === 'recording') controller.stop();
      if (!active.value) return Promise.resolve(true);
      discardPromise = new Promise((resolve) => {
        finishDiscard = resolve;
      });
      confirmOpen.value = true;
      return discardPromise;
    }
    function acceptDiscard() {
      if (!confirmOpen.value || disposed) return;
      releasePlayback();
      controller.reset();
      settleDiscard(true);
    }
    async function togglePlayback() {
      if (
        disposed ||
        props.disabled ||
        busy.value ||
        confirmOpen.value ||
        !hasPreview.value ||
        !audio.value
      )
        return;
      if (playing.value) {
        pausePlayback();
        return;
      }
      const element = audio.value;
      const generation = ++playbackGeneration;
      playbackIssue.value = '';
      try {
        await element.play();
        if (
          disposed ||
          generation !== playbackGeneration ||
          props.disabled ||
          busy.value ||
          confirmOpen.value ||
          audio.value !== element
        )
          element.pause();
      } catch (_) {
        if (!disposed && generation === playbackGeneration) playbackIssue.value = 'playFailed';
      }
    }
    function onPlaybackPlay() {
      if (disposed || props.disabled || busy.value || confirmOpen.value || !hasPreview.value) {
        pausePlayback();
        return;
      }
      playing.value = true;
    }
    function onPlaybackTime() {
      playbackSeconds.value = audio.value?.currentTime || 0;
    }
    function onPlaybackEnded() {
      pausePlayback(true);
    }
    function playbackError() {
      if (!disposed && hasPreview.value) {
        playing.value = false;
        playbackIssue.value = 'playFailed';
      }
    }
    function formatTime(seconds) {
      return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
        Math.floor(seconds % 60)
      ).padStart(2, '0')}`;
    }
    watch(
      active,
      (value) => {
        emit('active-change', value);
        if (!value && discardPromise) settleDiscard(true);
      },
      { flush: 'sync' }
    );
    watch(
      () => state.url,
      () => {
        pausePlayback(true);
        playbackIssue.value = '';
      },
      { flush: 'sync' }
    );
    watch(
      () => props.scope,
      () => {
        const hadDraft = active.value;
        reset();
        if (hadDraft) notice.value = 'contextChanged';
      },
      { flush: 'sync' }
    );
    watch(
      () => props.disabled,
      (disabled) => {
        if (!disabled) return;
        pausePlayback();
        if (state.stage === 'recording') controller.stop();
        else if (state.stage === 'requesting') reset();
      },
      { flush: 'sync' }
    );
    const beforeUnload = (event) => {
      if (active.value) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    onBeforeUnmount(() => {
      disposed = true;
      window.removeEventListener('beforeunload', beforeUnload);
      settleDiscard(false);
      releasePlayback();
      controller.destroy();
    });
    expose({ start, confirmDiscard, reset });
    return {
      t,
      container,
      getContainer,
      state,
      active,
      busy,
      transferring,
      hasPreview,
      levels,
      playbackProgress,
      uploadProgress,
      stageLabel,
      sendLabel,
      errorKey,
      notice,
      audio,
      playing,
      playbackSeconds,
      confirmOpen,
      start,
      stop,
      discard,
      submit,
      togglePlayback,
      onPlaybackTime,
      onPlaybackPlay,
      onPlaybackEnded,
      playbackError,
      formatTime,
      settleDiscard,
      acceptDiscard,
    };
  },
};
</script>

<style lang="less" scoped>
.voice-reply {
  --voice-reply-primary: var(--workbench-primary-color, #00a062);
  min-width: 0;
  color: #31594a;
  font-size: 12px;
  line-height: 1.5;
  &.active {
    padding: 8px 12px max(12px, env(safe-area-inset-bottom));
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .draft-hint {
    margin-bottom: 6px;
    color: #668076;
    font-size: 11px;
  }
  .recording-panel {
    padding: 10px;
    border: 1px solid #dce8e2;
    border-radius: 12px;
    background: #f2faf6;
  }
  .recording-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }
  .recording-heading > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  time {
    flex: none;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .recording {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    i {
      width: 6px;
      height: 6px;
      flex: none;
      border-radius: 50%;
      background: #d75555;
    }
  }
  .recording-bar {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .wave {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
    height: 32px;
    gap: 1px;
    overflow: hidden;
    i {
      flex: 1;
      min-width: 1px;
      border-radius: 2px;
      background: #89caaa;
    }
    i.played {
      background: var(--voice-reply-primary);
    }
  }
  .processing {
    display: flex;
    flex: 1;
    justify-content: center;
    color: var(--voice-reply-primary);
  }
  .preview-actions {
    display: flex;
    align-items: stretch;
    gap: 8px;
    margin-top: 10px;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-width: 0;
    height: auto;
    min-height: 36px;
    padding: 7px 10px;
    border: 1px solid #cce0d4;
    border-radius: 9px;
    background: #fff;
    color: #087e54;
    font-size: 12px;
    line-height: 1.5;
    white-space: normal;
    overflow-wrap: anywhere;
    box-shadow: none;
    outline: none;
    &:hover:not(:disabled),
    &:focus:not(:disabled) {
      border-color: var(--voice-reply-primary);
      background: #e0f2e8;
    }
    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
  .icon-button {
    flex: none;
    width: 36px;
    min-height: 36px;
    padding: 0;
    font-size: 16px;
  }
  .stop-button {
    color: #c4443f;
    border-color: #edccc9;
    background: #fff8f7;
  }
  .send-button {
    flex: 1;
    border-color: var(--voice-reply-primary);
    background: var(--voice-reply-primary);
    color: #fff;
    &:hover:not(:disabled),
    &:focus:not(:disabled) {
      background: #087e54;
      border-color: #087e54;
    }
  }
  .hint {
    margin-top: 7px;
    color: #668076;
    font-size: 11px;
  }
  .issue {
    margin-top: 7px;
    color: #b54343;
  }
  &:not(.active) .issue,
  &:not(.active) .notice {
    margin: 8px 12px;
  }
  .discard-hint {
    color: #42665a;
  }
  .discard-actions {
    display: flex;
    gap: 8px;
    margin-top: 16px;
    button {
      flex: 1;
    }
  }
  .discard-confirm {
    border-color: #edccc9;
    color: #c4443f;
    background: #fff8f7;
  }
  :deep(.voice-reply-discard-modal) {
    .ant-modal {
      outline: none;
    }
    .ant-modal-content {
      overflow: hidden;
      border-radius: 14px;
    }
    .ant-modal-header {
      padding: 16px;
      border-color: #e5eee9;
    }
    .ant-modal-title {
      color: #27463b;
      font-size: 14px;
    }
    .ant-modal-body {
      max-height: ~'calc(100vh - 120px)';
      overflow-y: auto;
      padding: 16px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .wave i {
      height: 6px !important;
    }
  }
}
</style>
