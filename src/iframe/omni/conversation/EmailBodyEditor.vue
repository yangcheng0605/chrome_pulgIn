<template>
  <div class="email-body-editor">
    <div class="email-format-toolbar" role="group" :aria-label="t('workbench.emailDraft.formatting')">
      <a-button v-for="item in tools" :key="item.command" type="text" html-type="button" size="small"
        :aria-label="t('workbench.emailDraft.' + item.label)" :title="t('workbench.emailDraft.' + item.label)"
        :disabled="disabled || imageBusy" @mousedown.prevent @click="format(item.command)">
        <component :is="item.icon" />
      </a-button>
      <a-button type="text" html-type="button" size="small" :aria-label="t('workbench.emailDraft.insertLink')"
        :title="t('workbench.emailDraft.insertLink')" :disabled="disabled || imageBusy" @mousedown.prevent @click="openLink">
        <LinkOutlined />
      </a-button>
      <input ref="imageInput" type="file" accept="image/jpeg,image/png,image/gif,image/bmp,image/webp" hidden
        class="email-inline-file" @change="chooseImage" />
      <a-button type="text" html-type="button" size="small" :aria-label="t('workbench.emailImage.insert')"
        :title="t('workbench.emailImage.insert')" :disabled="disabled || imageBusy" @mousedown.prevent @click="imageInput.click()">
        <PictureOutlined />
      </a-button>
      <a-button type="text" html-type="button" size="small" :aria-label="t('workbench.emailDraft.clearFormatting')"
        :title="t('workbench.emailDraft.clearFormatting')" :disabled="disabled || imageBusy" @mousedown.prevent @click="format('removeFormat')">
        <ClearOutlined />
      </a-button>
    </div>
    <div ref="editable" class="email-contenteditable notranslate" translate="no"
      :contenteditable="!disabled && !imageBusy" :tabindex="disabled ? -1 : 0" role="textbox"
      :aria-label="t('workbench.channels.body')" aria-multiline="true" :aria-readonly="disabled || imageBusy"
      @input="rememberSelection" @mouseup="rememberSelection" @keyup="rememberSelection"
      @paste.prevent="paste" @dragover.prevent @drop.prevent @click="preventLinkNavigation" />
    <p v-if="imageBusy" role="status">{{ t('workbench.emailImage.uploading') }}</p>
    <p v-else-if="imageIssue" class="email-image-error" role="alert">{{ t('workbench.emailImage.' + imageIssue) }}</p>

    <a-modal :open="linkOpen" :title="t('workbench.emailDraft.insertLink')" :footer="null"
      :focus-trigger-after-close="false" :z-index="1050" :get-container="modalContainer"
      width="calc(100% - 24px)" :style="{ maxWidth: '400px' }" centered @cancel="linkOpen = false">
      <form class="email-link-form" @submit.prevent="insertLink">
        <label>{{ t('workbench.emailDraft.linkAddress') }}
          <a-input v-model:value="linkAddress" placeholder="https://example.com" :status="badLink ? 'error' : undefined" />
        </label>
        <label>{{ t('workbench.emailDraft.linkText') }}<a-input v-model:value="linkText" /></label>
        <p v-if="badLink" class="email-image-error" role="alert">{{ t('workbench.emailDraft.invalidLink') }}</p>
        <footer>
          <a-button html-type="button" @click="linkOpen = false">{{ t('workbench.cancel') }}</a-button>
          <a-button type="primary" html-type="submit">{{ t('workbench.save') }}</a-button>
        </footer>
      </form>
    </a-modal>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { BoldOutlined, ItalicOutlined, UnderlineOutlined, UnorderedListOutlined, OrderedListOutlined,
  ClearOutlined, LinkOutlined, PictureOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import { normalizeEmailLink } from './utils/emailLink.mjs';
import { inlineEmailImageUrl, readEmailBody } from './utils/emailQuote';

const props = defineProps({ initial: String, disabled: Boolean, uploadImage: { type: Function, required: true } });
const emit = defineEmits(['image-busy']);
const { t } = i18n.global;
const editable = ref(null), imageInput = ref(null);
const imageBusy = ref(false), imageIssue = ref('');
const linkOpen = ref(false), linkAddress = ref(''), linkText = ref(''), badLink = ref(false);
const tools = [
  { command: 'bold', icon: BoldOutlined, label: 'bold' },
  { command: 'italic', icon: ItalicOutlined, label: 'italic' },
  { command: 'underline', icon: UnderlineOutlined, label: 'underline' },
  { command: 'insertUnorderedList', icon: UnorderedListOutlined, label: 'bulletList' },
  { command: 'insertOrderedList', icon: OrderedListOutlined, label: 'numberedList' },
];
const imageType = /^image\/(?:jpe?g|png|gif|bmp|webp)$/i;
const modalContainer = () => editable.value?.closest('.workbench') || document.body;
let selectionRange;
let active = true;

function rememberSelection() {
  const selection = document.getSelection();
  const range = selection?.rangeCount && selection.getRangeAt(0);
  if (range && editable.value?.contains(range.commonAncestorContainer)) selectionRange = range.cloneRange();
}

function restoreSelection() {
  const element = editable.value;
  element.focus({ preventScroll: true });
  const selection = document.getSelection();
  if (!selectionRange || !element.contains(selectionRange.commonAncestorContainer)) {
    selectionRange = document.createRange();
    selectionRange.selectNodeContents(element);
    selectionRange.collapse(true);
  }
  selection.removeAllRanges();
  selection.addRange(selectionRange);
}

function format(command, value) {
  if (!active || props.disabled || imageBusy.value) return;
  restoreSelection();
  document.execCommand(command, false, value);
  rememberSelection();
}

function openLink() {
  rememberSelection();
  linkAddress.value = '';
  linkText.value = selectionRange?.toString() || '';
  badLink.value = false;
  linkOpen.value = true;
}

async function insertLink() {
  const href = normalizeEmailLink(linkAddress.value);
  if (!href) { badLink.value = true; return; }
  const link = document.createElement('a');
  link.href = href;
  link.textContent = linkText.value || href;
  link.rel = 'noopener noreferrer';
  linkOpen.value = false;
  await nextTick();
  format('insertHTML', link.outerHTML);
}

function preventLinkNavigation(event) {
  if (event.target.closest('a')) event.preventDefault();
}

function paste(event) {
  if (props.disabled || imageBusy.value || !event.clipboardData) return;
  rememberSelection();
  const html = event.clipboardData.getData('text/html');
  const image = [...event.clipboardData.files].find(file => imageType.test(file.type));
  if (image && !event.clipboardData.getData('text/plain').trim()) void uploadInline(image);
  else if (html) format('insertHTML', readEmailBody(html).html);
  else format('insertText', event.clipboardData.getData('text/plain'));
}

function chooseImage(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (file) void uploadInline(file);
}

async function uploadInline(file) {
  if (props.disabled || imageBusy.value) return;
  if (!file.size || !imageType.test(file.type)) { imageIssue.value = 'unsupported'; return; }
  let url;
  imageIssue.value = '';
  imageBusy.value = true;
  emit('image-busy', true);
  try {
    const { data } = await props.uploadImage(file);
    if (!active) return;
    if (data?.code !== 0) throw Error('Inline image upload failed');
    url = inlineEmailImageUrl(data.data?.url);
    if (!url) imageIssue.value = 'invalidUrl';
  } catch (_) {
    if (active) imageIssue.value = 'failed';
  } finally {
    if (active) {
      imageBusy.value = false;
      emit('image-busy', false);
    }
  }
  if (!url || !active || props.disabled) return;
  await nextTick();
  const image = document.createElement('img');
  image.src = url;
  image.alt = file.name;
  image.referrerPolicy = 'no-referrer';
  format('insertHTML', image.outerHTML);
}

onMounted(() => { editable.value.innerHTML = readEmailBody(props.initial).html; });
onBeforeUnmount(() => { active = false; });
defineExpose({ readContent: () => readEmailBody(editable.value?.innerHTML) });
</script>

<style scoped>
.email-body-editor { border: 1px solid #dce8e2; border-radius: 8px; overflow: hidden; }
.email-body-editor:focus-within { border-color: #10a970; }
.email-format-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 5px 6px;
  background: #f7faf8; border-bottom: 1px solid #e6eeea; }
.email-format-toolbar :deep(button) { display: inline-grid; place-items: center; padding: 0; width: 26px; color: #365549; }
@media (max-width: 280px) {
  .email-format-toolbar { gap: 1px; padding-inline: 4px; }
  .email-format-toolbar :deep(button) { width: 22px; min-width: 0; }
}
.email-contenteditable { min-height: 145px; max-height: 220px; overflow: auto; padding: 8px 10px; outline: none;
  font: 13px/1.5 Arial, sans-serif; color: #233d33; overflow-wrap: anywhere; }
.email-contenteditable :deep(img), .email-contenteditable :deep(table) { max-width: 100%; }
.email-contenteditable :deep(img) { height: auto; }
.email-contenteditable :deep(p) { margin: 0 0 4px; }
.email-body-editor > p, .email-image-error { margin: 4px 8px; }
.email-image-error { color: #a23324; }
.email-link-form { display: grid; gap: 10px; }
.email-link-form label { display: grid; gap: 4px; }
.email-link-form footer { display: flex; justify-content: flex-end; gap: 8px; }
</style>
