<template>
  <AudioMessagePlayer v-if="source" :key="source" :src="source" :filename="downloadName"
    :preload="ownedUrl || item.preloadAudio ? 'metadata' : 'none'" @error="playbackFailed" />
  <div v-else-if="loading" class="audio-attachment-status" role="status"><WorkbenchLoading />{{ t('loading') }}</div>
  <div v-else-if="active && failed" class="audio-attachment-status" role="alert">
    <span>{{ t('playFailed') }}</span>
    <a-button size="small" type="link" @click="load">{{ i18n.global.t('workbench.retry') }}</a-button>
    <a v-if="original" :href="original" target="_blank" rel="noopener noreferrer">{{ t('openAudio') }}</a>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import i18n from '../i18n_config';
import AudioMessagePlayer from './AudioMessagePlayer.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { decodeAmrAudio, isAmrAudio } from './utils/amrAudio.js';

const props = defineProps({ item: { type: Object, required: true }, api: { type: Object, required: true },
  active: { type: Boolean, default: true } });
const t = key => i18n.global.t('workbench.audioPlayer.' + key);
const source = ref(''), original = ref(''), ownedUrl = ref('');
const failed = ref(false), loading = ref(false);
let operation;
const downloadName = computed(() => {
  const filename = props.item.filename || '';
  if (ownedUrl.value) return (filename.replace(/\.(amr|awb|wav)$/i, '') || 'audio') + '.wav';
  return filename;
});

function audioUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const parsed = new URL(value);
    // Validate the protocol without rebuilding a potentially signed media URL.
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? value : '';
  } catch (_) { return ''; }
}

function cancel() {
  operation?.abort();
  operation = null;
  source.value = '';
  loading.value = false;
  if (ownedUrl.value) URL.revokeObjectURL(ownedUrl.value);
  ownedUrl.value = '';
}

function playbackFailed() {
  cancel();
  failed.value = true;
}

async function load() {
  cancel();
  original.value = '';
  failed.value = false;
  if (!props.active) return;
  const item = { ...props.item };
  const controller = new AbortController();
  operation = controller;
  loading.value = true;
  try {
    const direct = audioUrl(item.url);
    const resolved = direct || audioUrl(await props.api.resolve({ ...item, url: '' }));
    if (operation !== controller) return;
    if (!resolved) throw Error('Audio unavailable');
    original.value = resolved;
    if (isAmrAudio(item.mimeType, item.filename, resolved)) {
      const wave = await decodeAmrAudio(resolved, controller.signal);
      if (operation !== controller) return;
      ownedUrl.value = URL.createObjectURL(wave);
    }
    source.value = ownedUrl.value || resolved;
  } catch (_) {
    if (operation === controller) failed.value = true;
  } finally {
    if (operation === controller) {
      loading.value = false;
      operation = null;
    }
  }
}

const mediaFields = ['url', 'mediaId', 'filename', 'mimeType', 'channel', 'userId', 'waPhone', 'incoming', 'scope'];
watch([() => props.active, () => props.api, ...mediaFields.map(field => () => props.item[field])], load, { immediate: true });
onBeforeUnmount(cancel);
</script>

<style scoped>
.audio-attachment-status { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; color: #65776e; font-size: 12px; }
.audio-attachment-status a { color: #087e54; }
</style>
