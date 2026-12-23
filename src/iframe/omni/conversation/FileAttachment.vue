<template>
  <div class="file-download" :aria-busy="downloading">
    <button type="button" class="file-download-link" :class="{ 'file-card': card }"
      :title="filename || label" :aria-disabled="downloading" @click="download">
      <template v-if="card">
        <component :is="typeIcon" class="file-type-icon" aria-hidden="true" />
        <span class="file-info">
          <span class="file-name">{{ filename || label || t('workbench.openAttachment') }}</span>
          <small v-if="extension" class="file-extension" aria-hidden="true">{{ extension }}</small>
        </span>
        <LoadingOutlined v-if="downloading" spin class="file-action" aria-hidden="true" />
        <DownloadOutlined v-else class="file-action" aria-hidden="true" />
      </template>
      <template v-else>
        <DownloadOutlined aria-hidden="true" /><span class="file-name">{{ filename || label || t('workbench.openAttachment') }}</span>
      </template>
    </button>
    <p v-if="downloading" class="file-download-status" role="status">
      <LoadingOutlined v-if="!card" spin aria-hidden="true" />{{ t('workbench.fileDownload.downloading') }}
    </p>
    <div v-else-if="failed" class="file-download-error" role="alert">
      {{ t('workbench.fileDownload.failed') }}
      <button type="button" class="file-download-retry" @click="download">{{ t('workbench.retry') }}</button>
      <a v-if="original" class="file-download-original" :href="original" target="_blank" rel="noopener noreferrer">
        {{ t('workbench.fileDownload.openOriginal') }}
      </a>
    </div>
  </div>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import { DownloadOutlined, FileExcelOutlined, FileOutlined, FilePdfOutlined, FilePptOutlined, FileWordOutlined,
  LoadingOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import { attachmentViewActiveKey } from './utils/attachmentView';
import { fileDownloadUrl, saveFileAttachment } from './utils/fileDownload.mjs';

const props = defineProps({
  url: String, filename: String, label: String, resolveUrl: Function, scope: String, card: Boolean,
  active: { type: Boolean, default: true },
});
const { t } = i18n.global;
const downloading = ref(false), failed = ref(false), original = ref('');
const viewActive = inject(attachmentViewActiveKey, null);
const active = computed(() => props.active && viewActive?.value !== false);
const typeIcons = { PDF: FilePdfOutlined, XLS: FileExcelOutlined, XLSX: FileExcelOutlined,
  PPT: FilePptOutlined, PPTX: FilePptOutlined, DOC: FileWordOutlined, DOCX: FileWordOutlined };
const extension = computed(() => props.filename?.match(/\.([a-z0-9]{1,10})$/i)?.[1].toUpperCase() || '');
const typeIcon = computed(() => typeIcons[extension.value] || FileOutlined);
let current;

function reset() {
  current?.abort();
  current = null;
  downloading.value = failed.value = false;
  original.value = '';
}

async function download() {
  if (downloading.value || !active.value) return;
  const operation = new AbortController();
  current = operation;
  downloading.value = true;
  failed.value = false;
  original.value = '';
  try {
    const url = fileDownloadUrl(props.url) || fileDownloadUrl(await props.resolveUrl?.());
    if (current !== operation) return;
    if (!url) throw Error('Attachment URL unavailable');
    original.value = url;
    await saveFileAttachment(url, props.filename, operation.signal);
  } catch (_) {
    if (current === operation) failed.value = true;
  } finally {
    if (current === operation) {
      downloading.value = false;
      current = null;
    }
  }
}

watch([() => props.url, () => props.filename, () => props.scope, active], reset, { flush: 'sync' });
onBeforeUnmount(reset);
</script>

<style scoped>
.file-download { min-width: 0; max-width: 100%; }
.file-download-link, .file-download-retry { display: inline-flex; align-items: center; gap: 6px; max-width: 100%;
  border: 0; padding: 0; background: transparent; color: #008957; font: inherit; text-align: left; cursor: pointer; }
.file-download-link[aria-disabled='true'] { cursor: progress; }
.file-name { display: -webkit-box; min-width: 0; overflow: hidden; overflow-wrap: anywhere;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.file-card { display: flex; gap: 8px; width: 220px; max-width: 100%; min-height: 46px; padding: 7px;
  border: 1px solid #dce8e0; border-radius: 8px; background: #f7faf8; }
.file-type-icon { flex: none; font-size: 25px; }
.file-info { flex: 1; min-width: 0; color: #23453a; line-height: 1.45; }
.file-extension { display: block; margin-top: 2px; color: #718079; font-size: 10px; }
.file-action { flex: none; font-size: 14px; }
.file-card:not([aria-disabled='true']):is(:hover, :focus-visible) { border-color: #55a781; }
.file-download-status, .file-download-error { margin: 4px 0 0; font-size: 11px; line-height: 1.5; }
.file-download-status { display: flex; align-items: center; gap: 6px; color: #65796e; }
.file-download-error { display: flex; flex-wrap: wrap; column-gap: 8px; color: #a43535; }
.file-download-original { color: #008957; overflow-wrap: anywhere; }
</style>
