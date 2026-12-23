<template>
  <div class="template-message">
    <template v-for="(part, index) in components" :key="index">
      <div v-if="part.type === 'HEADER'" class="template-header">
        <DigitalAttachment v-if="mediaPart(part.format, part.url, part.media_id)" :api="mediaApi"
          :item="media(part.format, part.url, part.media_id, omniMessageFilename(part))" />
        <strong v-else-if="part.text"><TemplateText :text="part.text" /></strong>
        <span v-else-if="part.media_id">{{ omniMessageFilename(part) || t('workbench.unsupported') }}</span>
      </div>
      <div v-else-if="part.type === 'BODY'"><TemplateText :text="part.text" /></div>
      <small v-else-if="part.type === 'FOOTER'"><TemplateText :text="part.text" /></small>
      <div v-else-if="part.type === 'BUTTONS'" class="template-actions">
        <template v-for="(button, buttonIndex) in part.buttons || []" :key="buttonIndex">
          <FlowPreviewButton v-if="isFlowButton(button)" :flow-id="button.flow_id"
            :label="button.text" :source-key="flowMessageScope(row)" />
          <div v-else-if="buttonText(button)" class="template-action"><TemplateText :text="buttonText(button)" /></div>
        </template>
      </div>
      <CallInvitationMessage v-else-if="part.type === 'CALL_PERMISSION_REQUEST'" />
      <div v-else-if="part.type === 'REQUEST_CONTACT_INFO'" class="template-action">{{ t('workbench.templateContactRequest') }}</div>
    </template>
    <TemplateText v-if="!hasBody && (fallback || (!components.length && !cards.length))"
      :text="fallback || t('workbench.unsupported')" />
    <MessageCarousel v-if="cards.length" :cards="cards" :message-key="flowMessageScope(row)">
      <template #default="{ card }">
        <DigitalAttachment v-if="mediaPart(card.format, card.url, card.mediaId)" :key="carouselMediaKey(card)" :api="mediaApi"
          :item="media(card.format, card.url, card.mediaId, card.filename, true)" />
        <TemplateText v-if="card.body" :text="card.body" />
        <template v-for="(button, buttonIndex) in card.buttons" :key="buttonIndex">
          <FlowPreviewButton v-if="isFlowButton(button)" :flow-id="button.flow_id"
            :label="button.text" :source-key="flowMessageScope(row)" carousel-card />
          <div v-else-if="buttonText(button)" class="template-action"><TemplateText :text="buttonText(button)" /></div>
        </template>
      </template>
    </MessageCarousel>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import i18n from '../i18n_config';
import DigitalAttachment from './DigitalAttachment.vue';
import CallInvitationMessage from './CallInvitationMessage.vue';
import FlowPreviewButton from './FlowPreviewButton.vue';
import MessageCarousel from './MessageCarousel.vue';
import TemplateText from './TemplateText.vue';
import { getTemplateComponents, isSelfMessage, toCarouselDisplayCards } from './utils/display';
import { flowMessageScope, isFlowButton } from './utils/flowPreview';
import { omniMessageFilename } from '../shared/utils/chat/omniMessageMedia.mjs';

const props = defineProps({ row: { type: Object, required: true },
  mediaApi: { type: Object, required: true }, waPhone: { type: [String, Number], default: '' },
  carouselAccount: { type: [String, Number], default: '' } });
const { t } = i18n.global;
const components = computed(() => getTemplateComponents(props.row));
const cards = computed(() => toCarouselDisplayCards(props.row));
const hasBody = computed(() => components.value.some(part => part.type === 'BODY'));
const fallback = computed(() => props.row.message?.text || props.row.content || '');
const mediaPart = (format, url, id) => (url || id) && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(String(format).toUpperCase());
const buttonText = button => button?.text || (String(button?.type).toUpperCase() === 'COPY_CODE' ? t('workbench.templateCopyCode') : '');
const serviceAccount = computed(() => props.row.context?.service_account || props.row.service_account || props.waPhone);
const cardAccount = computed(() => props.carouselAccount || props.row.user_channel_id || serviceAccount.value);
const carouselMediaKey = card => JSON.stringify([flowMessageScope(props.row), props.row.tenant_id,
  cardAccount.value, card.format, card.mediaId, card.url]);

function media(format, url, mediaId, filename = '', card = false) {
  const row = props.row;
  return { type: String(format).toLowerCase(), url: mediaId ? '' : url, mediaId, filename,
    channel: 'whatsapp', incoming: !isSelfMessage(row), userId: 1,
    waPhone: card ? cardAccount.value : serviceAccount.value, scope: flowMessageScope(row) };
}
</script>

<style scoped>
.template-message { display: grid; gap: 6px; min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.template-header:empty { display: none; }
small { color: #718079; font-size: 11px; }
.template-actions { display: grid; gap: 6px; margin-top: 2px; }
.template-action { min-height: 34px; border: 1px solid #dce8e0; border-radius: 8px; padding: 7px 10px;
  text-align: center; color: #008957; background: #f5f9f6; }
</style>
