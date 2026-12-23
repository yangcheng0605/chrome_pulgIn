<template>
  <div class="attachment" :aria-busy="loading">
    <AudioAttachment v-if="isAudio" :item="item" :api="api" :active="audioActive" />
    <FileAttachment v-else-if="isFile" :filename="item.filename" :url="item.url" :resolve-url="resolveFileUrl"
      :scope="attachmentScope" card />
    <div v-else-if="loading" class="media-notice" role="status"><WorkbenchLoading /></div>
    <div v-else-if="failed" class="media-notice" role="status">
      <span>{{ t('workbench.mediaFailed') }}</span>
      <a-button size="small" type="link" @click="load">{{ t('workbench.retry') }}</a-button>
    </div>
    <button v-else-if="isImage && url" ref="thumbnail" type="button" class="attachment-image" aria-haspopup="dialog"
      :aria-label="t('workbench.previewImage')" @click.stop="showPreview(true)">
      <AImage :src="url" :alt="item.filename || t('workbench.previewImage')" :preview="imagePreview" @error="playbackFailed" />
    </button>
    <video v-else-if="isVideo && url" controls preload="none" playsinline :src="url" @error="playbackFailed" />
    <span v-else class="media-notice">{{ t('workbench.unsupported') }}</span>
  </div>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import { Image as AImage } from 'ant-design-vue';
import AudioAttachment from './AudioAttachment.vue';
import FileAttachment from './FileAttachment.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { attachmentViewActiveKey } from './utils/attachmentView';
import { fileDownloadUrl } from './utils/fileDownload.mjs';
import i18n from '../i18n_config';
const { t } = i18n.global;
const props = defineProps({ item: { type: Object, required: true }, api: { type: Object, required: true },
  audioActive: { type: Boolean, default: true } });
const isAudio = computed(() => ['audio', 'voice'].includes(props.item.type));
const isFile = computed(() => ['file', 'document'].includes(props.item.type));
const isImage = computed(() => ['image', 'sticker'].includes(props.item.type));
const isVideo = computed(() => props.item.type === 'video');
const attachmentScope = computed(() => {
  const { mediaId, type, sourceType, channel, userId, incoming, waPhone, scope } = props.item;
  return JSON.stringify([mediaId, type, sourceType, channel, userId, incoming, waPhone, scope]);
});
const resolveFileUrl = () => props.api.resolve({ ...props.item, url: '' });
const url = ref(''), loading = ref(false), failed = ref(false);
const thumbnail = ref(null), previewOpen = ref(false);
const viewActive = inject(attachmentViewActiveKey, null);
const imagePreview = computed(() => ({
  visible: previewOpen.value,
  onVisibleChange: showPreview,
  focusTriggerAfterClose: false,
  wrapProps: { 'aria-label': t('workbench.previewImage') },
  onAfterClose() {
    if (restoreFocus && !previewOpen.value && viewActive?.value !== false) thumbnail.value?.focus({ preventScroll: true });
    restoreFocus = false;
  },
}));
let revision = 0;
let restoreFocus = false;
function showPreview(visible) {
  restoreFocus = !visible && previewOpen.value;
  previewOpen.value = visible && viewActive?.value !== false;
}
function playbackFailed(event) {
  if (event.target.getAttribute('src') !== url.value) return;
  previewOpen.value = false;
  url.value = '';
  failed.value = true;
}
async function load() {
  const run = ++revision;
  const item = props.item;
  const refreshMedia = failed.value && Boolean(item.mediaId);
  failed.value = false;
  loading.value = true;
  try {
    const source = await props.api.resolve({ ...item, url: refreshMedia || !fileDownloadUrl(item.url) ? '' : item.url });
    const result = fileDownloadUrl(source);
    if (run === revision) {
      url.value = result;
      failed.value = !result;
    }
  } catch (_) {
    if (run === revision) failed.value = true;
  } finally {
    if (run === revision) loading.value = false;
  }
}
watch([() => props.item.url, attachmentScope], () => {
  revision++;
  restoreFocus = false;
  previewOpen.value = false;
  url.value = fileDownloadUrl(props.item.url);
  failed.value = false;
  loading.value = false;
  if (!url.value && props.item.mediaId && (isImage.value || isVideo.value)) void load();
}, { immediate: true });
if (viewActive) watch(viewActive, visible => {
  if (!visible) {
    restoreFocus = false;
    previewOpen.value = false;
  }
});
onBeforeUnmount(() => { revision++; });
</script>

<style scoped>
.attachment { min-width: 0; overflow-wrap: anywhere; }
.attachment-image { display: block; max-width: 100%; padding: 0; border: 0; border-radius: 8px;
  overflow: hidden; background: transparent; cursor: zoom-in; }
.attachment-image:focus-visible { outline: 2px solid var(--omni-accent, #137955); outline-offset: 2px; }
.attachment-image :deep(.ant-image) { display: block; max-width: 100%; }
.attachment-image :deep(.ant-image-img) { display: block; max-width: 100%; max-height: 220px;
  width: auto; height: auto; object-fit: contain; }
video { display: block; max-width: 100%; max-height: 220px; border-radius: 8px; }
.media-notice { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; color: #718079; font-size: 12px; }
.media-notice :deep(button) { margin-left: 2px; padding-inline: 6px; }
</style>
