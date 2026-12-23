<template>
  <SurveyMessage v-if="isSurveyMessage(row)" :row="row" />
  <EmailMessage v-else-if="isEmail" :row="row" :tenant-id="tenantId" :fetch-email="api.emailDetail" />
  <ViberMessage v-else-if="viberKind" :kind="viberKind" :row="row" :media-api="mediaApi"
    :account="waPhone" :incoming="incoming" />
  <template v-else-if="rich">
    <MessageText v-if="rich.textFirst && rich.text" :row="row" :fallback="rich.text" />
    <DigitalAttachment v-if="attachment" :item="attachment" :api="mediaApi" />
    <MessageText v-if="!rich.textFirst && rich.text" :row="row" :fallback="rich.text" />
    <a v-if="rich.buttonUrl" :href="rich.buttonUrl" target="_blank" rel="noopener noreferrer">{{ rich.buttonText }}</a>
    <span v-else-if="rich.buttonText">{{ rich.buttonText }}</span>
  </template>
  <TemplateMessage v-else-if="isTemplate && channel !== 'viber'" :row="row" :media-api="mediaApi" :wa-phone="waPhone" />
  <MessageText v-else-if="isTemplate" :row="row" :fallback="viberTemplateFallback" />
  <span v-else-if="callPermission">{{ t('iframeCustomers.callPermission.' + callPermission) }}</span>
  <StructuredMessage v-else-if="structuredKind" :kind="structuredKind" :row="row" :media-api="mediaApi"
    :wa-phone="waPhone" :incoming="incoming" />
  <span v-else-if="row.message_type === 'call-summary'">
    {{ t('workbench.callDuration') }} {{ formatDuration(row.message?.duration) }}
  </span>
  <template v-else-if="attachment">
    <DigitalAttachment :item="attachment" :api="mediaApi" :audio-active="audioActive" />
    <MessageText v-if="row.message?.text || row.message?.caption" :row="row" :fallback="row.message?.caption" />
  </template>
  <MessageText v-else :row="row" :fallback="t('iframeCustomers.unsupportedMessage')" />
</template>

<script setup>
import { computed } from 'vue';
import DigitalAttachment from '../../conversation/DigitalAttachment.vue';
import EmailMessage from '../../conversation/EmailMessage.vue';
import MessageText from '../../conversation/MessageText.vue';
import StructuredMessage from '../../conversation/StructuredMessage.vue';
import SurveyMessage from '../../conversation/SurveyMessage.vue';
import TemplateMessage from '../../conversation/TemplateMessage.vue';
import ViberMessage from '../../conversation/ViberMessage.vue';
import {
  formatDuration, getChannel, getCallPermissionResponse, getStructuredMessageType,
  getRichMessage, getTemplateComponents, isSurveyMessage,
  toCarouselDisplayCards,
} from '../../conversation/utils/display.js';
import { isViberImageFile, omniMessageFilename, omniMessageUrl } from '../../shared/utils/chat/omniMessageMedia.mjs';
import { getViberMessageType } from '../../conversation/utils/viberMessage.js';
import i18n from '../i18n.js';

const props = defineProps({
  row: { type: Object, required: true }, api: { type: Object, required: true },
  tenantId: [String, Number], incoming: Boolean, audioActive: Boolean,
});
const { t } = i18n.global;
const channel = computed(() => getChannel(props.row));
const viberKind = computed(() => getViberMessageType(props.row));
const isEmail = computed(() => props.row.message_type === 'email' ||
  ((!props.row.message_type || props.row.message_type === 'text') && channel.value === 'email'));
const rich = computed(() => getRichMessage(props.row));
const isTemplate = computed(() => props.row.message_type === 'template' ||
  getTemplateComponents(props.row).length > 0 || toCarouselDisplayCards(props.row).length > 0);
const viberTemplateFallback = computed(() => {
  const template = props.row.message?.template || props.row.message || {};
  return [template.template_id, template.language, ...Object.values(template.variables || {})].filter(Boolean).join(' · ');
});
const structuredKind = computed(() => getStructuredMessageType(props.row));
const callPermission = computed(() => getCallPermissionResponse(props.row));
const waPhone = computed(() => channel.value === 'zoa' ? 'zalo_oa' :
  props.row.user_channel_id || props.row.service_account || '');
const mediaApi = { resolve: item => props.api.resolveMedia({ ...item, type: item.sourceType || item.type }) };
const attachment = computed(() => {
  const row = props.row;
  const type = rich.value ? rich.value.mediaType : row.message_type;
  const url = omniMessageUrl(row);
  const mediaId = row.message?.media_id || row.media_id || '';
  if (!['image', 'sticker', 'audio', 'voice', 'video', 'file', 'document'].includes(type) || (!url && !mediaId)) return null;
  return {
    type: type === 'voice' ? 'audio' : isViberImageFile(row) ? 'image' : type,
    sourceType: type === 'voice' ? 'audio' : type, url, mediaId,
    channel: channel.value === '2' && ['image', 'sticker', 'audio', 'voice', 'file', 'document'].includes(type)
      ? 'whatsapp' : channel.value,
    userId: row.user_id ?? row.from_id, mimeType: row.message?.mime_type || row.mime_type,
    incoming: props.incoming, waPhone: waPhone.value, filename: omniMessageFilename(row),
    scope: JSON.stringify([props.tenantId, row.conversation_id, row.message_id || row.id]),
  };
});
</script>

<style scoped>
</style>
