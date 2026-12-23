<template>
  <a-button v-if="summary.id" type="link" class="email-summary" @click="open">
    <MailOutlined /> {{ summary.subject || t('iframeCustomers.emailNoSubject') }}
  </a-button>
  <strong v-else>{{ summary.subject }}</strong>
  <small v-if="emailSentTime(summary.original_time)">{{ emailSentTime(summary.original_time) }}</small>
  <p v-if="summary.text_body" class="email-text">{{ summary.text_body }}</p>
  <a-modal v-model:open="visible" :title="detail.subject || t('iframeCustomers.emailNoSubject')"
    :footer="replyable ? undefined : null" :get-container="modalContainer" :focus-trigger-after-close="!replyRequested"
    width="calc(100% - 24px)" :style="{ maxWidth: '640px' }" centered>
    <template v-if="replyable" #footer>
      <a-button class="email-detail-reply" type="primary" :disabled="!record || loading || failed || !canReply"
        @click="composeReply"><RollbackOutlined />{{ t('workbench.emailDraft.reply') }}</a-button>
    </template>
    <WorkbenchLoading v-if="loading" />
    <p v-else-if="failed" role="alert">
      {{ t('iframeCustomers.emailFailed') }}
      <a-button type="link" @click="load">{{ t('workbench.retry') }}</a-button>
    </p>
    <template v-else>
      <dl v-if="addresses.length" class="email-addresses">
        <template v-for="address in addresses" :key="address.field">
          <dt>{{ t('iframeCustomers.email' + address.field) }}</dt><dd>{{ address.text }}</dd>
        </template>
      </dl>
      <iframe v-if="detail.html_body || detail.body" :title="t('iframeCustomers.emailBody')"
        :srcdoc="emailDocument(detail.html_body || detail.body)" sandbox="" referrerpolicy="no-referrer" />
      <p v-else class="email-text">{{ detail.text_body || t('workbench.transcriptEmpty') }}</p>
      <ul v-if="detail.attachments?.length" class="email-downloads">
        <li v-for="(file, index) in detail.attachments.filter(Boolean)" :key="index">
          <FileAttachment v-if="emailAttachmentUrl(file)" :url="emailAttachmentUrl(file)"
            :filename="omniMessageFilename(file)" :label="file.storage_key" :active="visible" />
          <span v-else>{{ omniMessageFilename(file) || file.storage_key }}</span>
        </li>
      </ul>
    </template>
  </a-modal>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { MailOutlined, RollbackOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import FileAttachment from './FileAttachment.vue';
import { omniMessageFilename } from '../shared/utils/chat/omniMessageMedia.mjs';
import { emailAddress, emailAttachmentUrl, emailDocument, emailSentTime, emailSummary } from '../customers/utils/emailMessage';

const props = defineProps({
  row: Object, tenantId: [String, Number], fetchEmail: Function, replyable: Boolean,
  canReply: Boolean, modalContainer: Function,
});
const emit = defineEmits(['reply']);
const { t } = i18n.global;
const summary = computed(() => emailSummary(props.row));
const visible = ref(false), loading = ref(false), failed = ref(false), record = ref(null);
const replyRequested = ref(false);
const detail = computed(() => ({ ...summary.value, ...record.value }));
const addresses = computed(() => ['from', 'to', 'cc']
  .map(field => ({ field, text: emailAddress(detail.value[field]) })).filter(address => address.text));
let revision = 0;

async function load() {
  const run = ++revision;
  loading.value = true;
  failed.value = false;
  try {
    const { data } = await props.fetchEmail(summary.value.id, props.tenantId);
    if (run !== revision) return;
    if (data?.code !== 0 || !data.data || typeof data.data !== 'object' || Array.isArray(data.data) ||
        !Object.keys(data.data).length) {
      throw new Error('Email detail unavailable');
    }
    record.value = data.data;
  } catch (_) {
    if (run === revision) failed.value = true;
  } finally {
    if (run === revision) loading.value = false;
  }
}

function open() {
  replyRequested.value = false;
  visible.value = true;
  if (!record.value && !loading.value) void load();
}

function composeReply() {
  if (!record.value || !visible.value || loading.value || failed.value || !props.canReply) return;
  replyRequested.value = true;
  visible.value = false;
  emit('reply', props.row, detail.value);
}

watch(() => [props.tenantId, summary.value.id], () => {
  revision++;
  visible.value = loading.value = failed.value = false;
  record.value = null;
}, { flush: 'sync' });
onBeforeUnmount(() => { revision++; });
</script>

<style scoped>
.email-summary { display: block; height: auto; max-width: 100%; padding: 0; text-align: left; white-space: normal; }
.email-text { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.email-addresses { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; }
.email-addresses dd { margin: 0; overflow-wrap: anywhere; }
iframe { width: 100%; height: min(52vh, 320px); border: 0; }
.email-downloads { display: grid; gap: 6px; margin: 8px 0 0; padding: 0; list-style: none; }
</style>
