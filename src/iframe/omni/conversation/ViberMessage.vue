<template>
  <div class="viber-message">
    <template v-if="kind === 'template'">
      <small>{{ t('workbench.viberTemplate') }}</small>
      <div v-if="template.text">{{ template.text }}</div>
      <template v-else>
        <div>{{ template.id || '—' }}<span v-if="template.language"> · {{ template.language }}</span></div>
        <dl v-if="template.fields.length">
          <div v-for="(field, index) in template.fields" :key="index">
            <dt>{{ field.name }}</dt><dd>{{ field.value }}</dd>
          </div>
        </dl>
      </template>
    </template>
    <template v-else>
      <div v-if="caption && textFirst" class="viber-body">{{ caption }}</div>
      <DigitalAttachment v-if="attachment" :key="mediaKey" :item="attachment" :api="attachmentApi" />
      <div v-if="caption && !textFirst" class="viber-body">{{ caption }}</div>
      <a v-if="rich?.buttonText && actionUrl" class="viber-action" :href="actionUrl" target="_blank" rel="noopener noreferrer">
        {{ rich.buttonText }}
      </a>
      <div v-else-if="rich?.buttonText" class="viber-action">{{ rich.buttonText }}</div>
      <div v-if="!attachment && !caption && !rich?.buttonText">{{ t('workbench.unsupported') }}</div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import DigitalAttachment from './DigitalAttachment.vue';
import i18n from '../i18n_config.js';
import { getRichMessage } from './utils/display.js';
import { getViberTemplateDetails } from './utils/viberMessage.js';
import { omniMessageFilename, omniMessageUrl } from '../shared/utils/chat/omniMessageMedia.mjs';

const props = defineProps({
  row: { type: Object, required: true }, kind: { type: String, required: true },
  mediaApi: { type: Object, required: true },
  account: { type: [String, Number], default: '' }, incoming: Boolean,
});
const { t } = i18n.global;
const rich = computed(() => getRichMessage(props.row));
const template = computed(() => getViberTemplateDetails(props.row));
const caption = computed(() => rich.value?.text || props.row.message?.text || props.row.message?.caption || props.row.content || '');
const textFirst = computed(() => props.kind === 'rich' && rich.value?.mediaType !== 'video');
function httpUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch (_) { return ''; }
}
const actionUrl = computed(() => httpUrl(rich.value?.buttonUrl));
const attachment = computed(() => {
  const row = props.row;
  const type = props.kind === 'image' ? 'image' : rich.value?.mediaType;
  const url = httpUrl(omniMessageUrl(row));
  const mediaId = row.message?.media_id ?? row.media_id;
  if (!type || (!url && !mediaId)) return null;
  return { type, url, mediaId, filename: omniMessageFilename(row), channel: 'viber',
    sourceType: props.kind === 'image' ? row.message_type : type,
    userId: row.user_id ?? row.from_id, incoming: props.incoming,
    waPhone: props.account || row.user_channel_id || row.service_account || '' };
});
const mediaKey = computed(() => JSON.stringify([props.row.conversation_id, props.row.tenant_id, attachment.value]));
const attachmentApi = { resolve: item => props.mediaApi.resolve({ ...item, type: item.sourceType }) };
</script>

<style scoped>
.viber-message { display: grid; gap: 6px; max-width: 220px; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.viber-message small, dt { color: #63776a; }
.viber-body { padding: 3px 0; }
.viber-action { display: block; padding: 6px 4px 2px; border-top: 1px solid #dce9e2; color: #008957; text-align: center; }
dl { display: grid; gap: 4px; margin: 0; }
dl div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 6px; }
dd { margin: 0; }
</style>
