<template>
  <div ref="root" class="audio-player" :aria-busy="waiting" @keydown.esc.stop="moreOpen = false">
    <a-button type="text" class="audio-play" :aria-label="t(playing || waiting ? 'pause' : 'play')"
      :title="t(playing || waiting ? 'pause' : 'play')" @click="toggle">
      <LoadingOutlined v-if="waiting" spin />
      <PauseOutlined v-else-if="playing" />
      <CaretRightOutlined v-else />
    </a-button>
    <div class="audio-timeline">
      <input type="range" class="audio-progress" min="0" :max="duration || 1" step="0.1" :disabled="!duration"
        :value="position" :aria-label="t('progress')" :aria-valuetext="`${formatTime(position)} / ${totalTime}`"
        :style="{ '--progress': (duration ? position / duration * 100 : 0) + '%' }" @input="seek" />
      <div class="audio-time"><span>{{ formatTime(position) }}</span><span>{{ totalTime }}</span></div>
    </div>
    <Popover v-model:open="moreOpen" trigger="click" placement="topRight" :get-popup-container="container">
      <template #content>
        <div class="audio-options" @keydown.esc.stop="moreOpen = false">
          <a-button type="text" class="audio-download" :loading="downloading" @click="download">
            <DownloadOutlined aria-hidden="true" />{{ t(downloading ? 'downloading' : 'download') }}
          </a-button>
          <p v-if="downloadFailed" role="alert" class="audio-error">{{ t('downloadFailed') }}
            <a :href="src" target="_blank" rel="noopener noreferrer">{{ t('openAudio') }}</a>
          </p>
        </div>
      </template>
      <a-button type="text" class="audio-more" :aria-label="t('more')" :title="t('more')" :aria-expanded="moreOpen">
        <MoreOutlined />
      </a-button>
    </Popover>
    <audio ref="audio" :src="src" :preload="preload" hidden @loadedmetadata="syncTime" @durationchange="syncTime"
      @timeupdate="syncTime" @seeking="syncTime" @playing="onPlaying" @waiting="onWaiting"
      @pause="onPause" @ended="onPause" @error="onError" />
    <p v-if="playFailed" class="audio-error" role="alert">{{ t('playFailed') }}</p>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { Popover } from 'ant-design-vue';
import { CaretRightOutlined, DownloadOutlined, LoadingOutlined, MoreOutlined, PauseOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';

const props = defineProps({ src: { type: String, required: true }, filename: { type: String, required: true },
  preload: { type: String, default: 'none' } });
const emit = defineEmits(['error']);
const t = key => i18n.global.t('workbench.audioPlayer.' + key);
const root = ref(null), audio = ref(null), moreOpen = ref(false);
const playing = ref(false), waiting = ref(false), playFailed = ref(false);
const duration = ref(0), position = ref(0);
const downloading = ref(false), downloadFailed = ref(false);
const totalTime = computed(() => duration.value ? formatTime(duration.value) : '--:--');
const container = () => root.value?.closest('.workbench') || document.body;
const downloadUrls = new Map();
let version = 0, wantsPlayback = false, disposed = false;
let downloadController;

function syncTime() {
  if (disposed || !audio.value) return;
  const element = audio.value;
  duration.value = Number.isFinite(element.duration) ? element.duration : 0;
  position.value = Math.min(element.currentTime || 0, duration.value || Infinity);
}

function formatTime(value) {
  const seconds = Math.floor(value || 0);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function seek(event) {
  if (!duration.value || !audio.value) return;
  audio.value.currentTime = Number(event.target.value);
  syncTime();
}

function onPlaying() {
  if (disposed || !wantsPlayback) { audio.value?.pause(); return; }
  playing.value = true;
  waiting.value = false;
}

function onWaiting() { if (wantsPlayback) waiting.value = true; }
function onPause() {
  if (!audio.value?.paused && !audio.value?.ended) return;
  wantsPlayback = playing.value = waiting.value = false;
  syncTime();
}

function onError() {
  if (!disposed) emit('error');
}

async function toggle() {
  const element = audio.value;
  if (!element || disposed) return;
  const attempt = ++version;
  if (wantsPlayback) {
    wantsPlayback = playing.value = waiting.value = false;
    element.pause();
    return;
  }
  wantsPlayback = waiting.value = true;
  playFailed.value = false;
  try {
    if (element.ended) element.currentTime = 0;
    await element.play();
    if (disposed || !wantsPlayback) element.pause();
  } catch (error) {
    if (!disposed && attempt === version) {
      wantsPlayback = playing.value = waiting.value = false;
      playFailed.value = error?.name !== 'AbortError';
    }
  }
}

async function download() {
  if (disposed || downloading.value) return;
  downloading.value = true;
  downloadFailed.value = false;
  downloadController = new AbortController();
  try {
    const response = await fetch(props.src, { signal: downloadController.signal });
    if (!response.ok) throw Error('Audio download failed');
    const blob = await response.blob();
    if (disposed) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = props.filename;
    link.click();
    downloadUrls.set(url, setTimeout(() => {
      URL.revokeObjectURL(url);
      downloadUrls.delete(url);
    }, 1000));
  } catch (error) {
    if (!disposed && error?.name !== 'AbortError') downloadFailed.value = true;
  } finally { downloading.value = false; }
}

onBeforeUnmount(() => {
  disposed = true;
  downloadController?.abort();
  for (const [url, timer] of downloadUrls) { clearTimeout(timer); URL.revokeObjectURL(url); }
  if (audio.value) {
    audio.value.pause();
    audio.value.removeAttribute('src');
    audio.value.load();
  }
});
</script>

<style scoped>
.audio-player { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; width: 204px; max-width: 100%; min-width: 0; color: #31594a; }
.audio-play, .audio-more { display: inline-grid; place-items: center; padding: 0; width: 28px; height: 28px; flex: none; color: #087e54; }
.audio-play { background: #e5f4ec; border-radius: 50%; }
.audio-more { color: #65776e; }
.audio-timeline { min-width: 40px; flex: 1; }
.audio-progress { display: block; appearance: none; box-sizing: border-box; margin: 4px 0; width: 100%; height: 14px; cursor: pointer; background: transparent; }
.audio-progress::-webkit-slider-runnable-track { height: 4px; border-radius: 8px;
  background: linear-gradient(to right, #10b879 var(--progress), #dce9e1 var(--progress)); }
.audio-progress::-webkit-slider-thumb { appearance: none; width: 10px; height: 10px; margin-top: -3px; border-radius: 50%; background: #087e54; }
.audio-progress:disabled { cursor: default; opacity: .65; }
.audio-progress:focus-visible { outline: none; box-shadow: 0 0 0 2px #10b879; border-radius: 8px; }
.audio-time { display: flex; justify-content: space-between; gap: 4px; color: #65776e; font-size: 11px; line-height: 1.4; font-variant-numeric: tabular-nums; }
.audio-options { max-width: 176px; min-width: 110px; }
.audio-download { color: #087e54; }
.audio-error { flex-basis: 100%; margin: 4px 0 0; color: #b54343; font-size: 12px; overflow-wrap: anywhere; }
.audio-error a { display: block; }
</style>
