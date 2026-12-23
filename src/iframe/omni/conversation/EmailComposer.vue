<template>
  <a-modal :open="true" :footer="null" :closable="false" :mask-closable="!submitting"
    :keyboard="!submitting" :focus-trigger-after-close="false" class="omni-email-modal"
    :get-container="container" :title="t('workbench.emailDraft.replyTitle')"
    :aria-label="t(reply.quoted ? 'workbench.emailDraft.replyTitle' : 'workbench.channels.email')"
    width="calc(100% - 24px)" :style="{ maxWidth: '440px' }" centered @cancel="close">
    <form class="email-composer" @submit.prevent="submit">
      <div class="email-composer-header">
        <strong>{{ t(reply.quoted ? 'workbench.emailDraft.replyTitle' : 'workbench.channels.email') }}</strong>
        <a-button type="text" html-type="button" :aria-label="t('workbench.close')" :disabled="submitting" @click="close">
          <CloseOutlined />
        </a-button>
      </div>
      <div class="email-composer-body">
        <WorkbenchLoading v-if="loading" />
        <p v-if="loadFailed" class="issue" role="alert">
          {{ t('workbench.channels.loadFailed') }}
          <a-button type="link" html-type="button" @click="loadAccounts">{{ t('workbench.retry') }}</a-button>
        </p>
        <label>{{ t('workbench.channels.to') }}<a-input class="email-recipient" :value="reply.to" readonly /></label>
        <label>{{ t('workbench.channels.from') }}
          <a-select v-model:value="from" class="email-sender" :options="accounts" :get-popup-container="popupContainer"
            :disabled="locked || loading || !!reply.senderLocked" show-search option-filter-prop="label"
            :placeholder="t('workbench.channels.from')" />
        </label>
        <label>{{ t('workbench.channels.cc') }}
          <a-select v-model:value="cc" class="email-cc" mode="tags" :token-separators="[',', ';']"
            :get-popup-container="popupContainer" :disabled="locked" />
        </label>
        <label>{{ t('workbench.channels.subject') }}
          <a-input v-model:value="subject" class="email-subject" :maxlength="100" :disabled="locked" />
        </label>
        <div class="email-body-field">
          <span>{{ t('workbench.channels.body') }}</span>
          <EmailBodyEditor ref="editor" :initial="reply.body" :disabled="locked"
            :upload-image="api.uploadEmailInlineImage" @image-busy="imageBusy = $event" />
        </div>
        <div class="email-attachments">
          <input ref="fileInput" class="email-attachment-input" type="file" multiple hidden @change="attachFiles" />
          <a-button class="add-email-attachment" html-type="button" :loading="attachments.busy"
            :disabled="attachmentDisabled" @click="fileInput.click()">
            <PaperClipOutlined />{{ t('workbench.channels.attachments') }}
          </a-button>
          <div v-for="file in attachments.files" :key="file.uid" class="email-attachment">
            <span>{{ file.name }}</span>
            <a-button type="text" html-type="button" :disabled="attachmentDisabled"
              :aria-label="t('workbench.channels.removeAttachment', { name: file.name })" @click="uploads.remove(file)">
              <CloseOutlined />
            </a-button>
          </div>
          <p v-if="attachments.issue" class="issue" role="alert">{{ t('workbench.channels.' + attachments.issue) }}</p>
        </div>
        <p v-if="issue" class="issue" role="alert">{{ t(issue) }}</p>
      </div>
      <div class="email-composer-actions">
        <a-button html-type="button" :disabled="submitting" @click="close">{{ t('workbench.cancel') }}</a-button>
        <a-button type="primary" html-type="submit" :loading="submitting"
          :disabled="disabled || loading || loadFailed || attachments.busy || imageBusy || !accounts.length">
          {{ t('workbench.send') }}
        </a-button>
      </div>
    </form>
  </a-modal>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { CloseOutlined, PaperClipOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import EmailBodyEditor from './EmailBodyEditor.vue';
import { createEmailAttachments } from './utils/emailAttachments';
import { emailRecord, isEmailAddress } from './utils/channels';

const props = defineProps({
  reply: { type: Object, required: true },
  owner: { type: String, required: true },
  tenantId: [String, Number],
  api: { type: Object, required: true },
  disabled: Boolean,
  dispatch: { type: Function, required: true },
  container: { type: Function, required: true },
});
const emit = defineEmits(['close']);
const { t } = i18n.global;
const editor = ref(null), fileInput = ref(null);
const from = ref(props.reply.sender), cc = ref([]), subject = ref(props.reply.subject);
const accounts = shallowRef([]);
const attachmentState = { files: [], busy: false, locked: false, issue: '' };
const attachments = shallowRef(attachmentState);
const loading = ref(false), loadFailed = ref(false), imageBusy = ref(false);
const submitting = ref(false), issue = ref('');
const prepared = shallowRef(null);
const locked = computed(() => props.disabled || submitting.value || !!prepared.value);
const attachmentDisabled = computed(() => locked.value || attachments.value.busy || attachments.value.locked);
const popupContainer = node => node.closest('.ant-modal') || props.container();
let active = true;
const uploads = createEmailAttachments({
  api: props.api,
  getOwner: () => props.owner,
  onChange: state => { attachments.value = state; },
});

async function loadAccounts() {
  if (loading.value) return;
  loading.value = true;
  loadFailed.value = false;
  try {
    const { data } = await props.api.accounts();
    if (!active) return;
    const rows = data?.data?.list ?? data?.list;
    if (data?.code !== 0 || !Array.isArray(rows)) throw Error('Invalid email account list');
    accounts.value = rows.filter(row => row && (row.status == null || [1, '1', 'active'].includes(row.status)))
      .map(row => ({
        value: row.email || row.address || row.service_account,
        label: row.sender_name || row.name || row.email || row.address || row.service_account,
      })).filter(row => isEmailAddress(row.value));
    const allowed = accounts.value.find(account => account.value.toLowerCase() === String(from.value || '').toLowerCase());
    if (allowed) from.value = allowed.value;
    else if (props.reply.senderLocked || !accounts.value.length) loadFailed.value = true;
    else from.value = '';
  } catch (_) {
    if (active) loadFailed.value = true;
  } finally {
    if (active) loading.value = false;
  }
}

function attachFiles(event) {
  const files = [...event.target.files];
  event.target.value = '';
  if (!attachmentDisabled.value) files.forEach(file => { void uploads.upload(file); });
}

function close() {
  if (!submitting.value) emit('close');
}

async function createRecord() {
  const content = editor.value.readContent();
  const copies = [...new Set(cc.value.map(value => value.trim()))];
  const title = subject.value.trim();
  if (!accounts.value.some(account => account.value === from.value) || !isEmailAddress(props.reply.to) ||
      copies.some(value => !isEmailAddress(value)) || !title || title.length > 100 ||
      (!content.text && !content.hasImages)) {
    issue.value = isEmailAddress(props.reply.to) ? 'workbench.channels.invalid' : 'workbench.emailDraft.invalidRecipient';
    return;
  }
  const record = emailRecord(props.tenantId, { from: from.value, to: props.reply.to, cc: copies, subject: title,
    htmlBody: content.html, textBody: content.text, attachments: attachments.value.files });
  uploads.beginCommit();
  let response;
  try {
    response = await props.api.create(record);
  } catch (error) {
    uploads.finishCommit(null);
    throw error;
  }
  const code = response?.data?.code;
  const id = response?.data?.data?.message_id;
  const accepted = code === 0 && !!id;
  uploads.finishCommit(accepted || (typeof code === 'number' && code !== 0 ? false : null));
  if (!accepted) throw Error('Email record failed');
  if (active) prepared.value = {
    message: { id, subject: record.subject, from: record.from, to: record.to, cc: record.cc, type: 'email' },
    text: record.text_body,
  };
}

async function submit() {
  if (props.disabled || submitting.value || loading.value || loadFailed.value || attachments.value.busy || imageBusy.value) return;
  issue.value = '';
  submitting.value = true;
  try {
    if (!prepared.value) await createRecord();
    if (!active || !prepared.value) return;
    if (props.disabled || !props.dispatch(prepared.value, props.reply.key)) throw Error('Email socket failed');
    if (active) emit('close');
  } catch (_) {
    if (active) issue.value = 'workbench.channels.sendFailed';
  } finally {
    if (active) submitting.value = false;
  }
}

onMounted(loadAccounts);
onBeforeUnmount(() => { active = false; uploads.dispose(); });
</script>

<style scoped>
:global(.omni-email-modal.ant-modal .ant-modal-content) { padding: 0; border-radius: 16px; overflow: hidden; background: #fff; }
:global(.omni-email-modal.ant-modal .ant-modal-header) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.email-composer { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); overflow: hidden; }
.email-composer-header { display: flex; align-items: center; justify-content: space-between; flex: none;
  min-height: 54px; padding: 10px 14px; color: #18372e; font-size: 14px; }
.email-composer-header :deep(button) { width: 32px; height: 32px; padding: 0; flex: none;
  border: 1px solid #e3ebe6; border-radius: 8px; color: #71867c; }
.email-composer-body { min-height: 0; padding: 4px 16px 0; overflow: auto; }
.email-composer-body label, .email-body-field { display: grid; gap: 6px; margin-bottom: 12px;
  font-size: 12px; color: #345d4b; }
.email-composer-body :deep(.ant-select) { width: 100%; }
.email-composer-body :deep(.ant-input), .email-composer-body :deep(.ant-select-selector) {
  border-radius: 8px; border-color: #dce8e2; }
.email-composer-body :deep(.ant-input:focus), .email-composer-body :deep(.ant-select-focused .ant-select-selector) {
  border-color: #10a970; }
.email-attachments { margin-bottom: 12px; font-size: 12px; }
.email-attachment { display: flex; align-items: center; gap: 8px; margin-top: 6px; color: #365549; }
.email-attachment span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.email-attachment :deep(button) { flex: none; }
.issue { color: #a23324; font-size: 12px; }
.email-composer-actions { display: flex; justify-content: flex-end; flex: none; gap: 8px; padding: 12px 16px; border-top: 1px solid #edf1ef; }
</style>
