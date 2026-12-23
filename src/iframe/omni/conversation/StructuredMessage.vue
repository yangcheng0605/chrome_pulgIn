<template>
  <div v-if="kind === 'contacts'" class="structured-message contact-message">
    <details v-for="(contact, index) in contacts" :key="index">
      <summary class="card-heading">
        <ContactsOutlined aria-hidden="true" />{{ contact.name || t('workbench.contact') }}
      </summary>
      <dl v-if="contact.fields.length">
        <div v-for="field in contact.fields" :key="field.key">
          <dt>{{ field.key === 'url' ? 'URL' : t('workbench.' + field.key) }}</dt>
          <dd>{{ field.value }}</dd>
        </div>
      </dl>
    </details>
    <span v-if="!contacts.length">{{ t('workbench.unsupported') }}</span>
  </div>
  <div v-else-if="kind === 'location'" class="structured-message location-message">
    <strong class="card-heading"><EnvironmentOutlined aria-hidden="true" />
      {{ location?.name || t('workbench.location') }}
    </strong>
    <div v-if="location?.address">{{ location.address }}</div>
    <small v-if="location?.coordinates">{{ location.coordinates }}</small>
    <a v-if="location?.mapUrl" :href="location.mapUrl" target="_blank" rel="noopener noreferrer">
      {{ t('workbench.viewMap') }}
    </a>
    <span v-if="!location || (!location.name && !location.address && !location.coordinates)">
      {{ t('workbench.unsupported') }}
    </span>
  </div>
  <FlowMessage v-else-if="flow" :row="row" :flow="flow" :media-api="mediaApi" :wa-phone="String(serviceAccount || waPhone)" />
  <CallInvitationMessage v-else-if="interactive?.type === 'call_permission_request'" />
  <div v-else class="structured-message interactive-message">
    <template v-if="interactive?.type === 'nfm_reply'">
      <template v-if="formFields.length">
        <strong>{{ t('workbench.formReply.submitted') }}</strong>
        <details class="interactive-form">
          <summary>{{ t('workbench.formReply.viewResponse') }}</summary>
          <dl>
            <div v-for="field in formFields" :key="field.name">
              <dt>{{ field.name }}</dt><dd>{{ formatFormValue(field.value) }}</dd>
            </div>
          </dl>
        </details>
      </template>
      <small v-else>{{ t('workbench.formReply.empty') }}</small>
    </template>
    <template v-else-if="reply !== null">{{ reply || t('workbench.noMessage') }}</template>
    <template v-else-if="interactive">
      <div v-if="interactive.header" class="interactive-header">
        <DigitalAttachment v-if="header" :item="header" :api="mediaApi" />
        <strong v-else-if="interactive.header.text">{{ interactive.header.text }}</strong>
        <span v-else>{{ t('workbench.unsupported') }}</span>
      </div>
      <div v-if="interactive.body?.text">{{ interactive.body.text }}</div>
      <small v-if="interactive.footer?.text" class="interactive-footer">{{ interactive.footer.text }}</small>
      <details v-if="sections.length" class="interactive-list">
        <summary class="interactive-options">
          <span>{{ interactive.action.button || t('workbench.viewOptions') }}</span>
          <DownOutlined aria-hidden="true" />
        </summary>
        <section v-for="(section, index) in sections" :key="index">
          <strong v-if="section.title">{{ section.title }}</strong>
          <div v-for="(option, optionIndex) in section.rows" :key="optionIndex" class="list-option">
            {{ option.title }}<small v-if="option.description">{{ option.description }}</small>
          </div>
        </section>
      </details>
      <div v-for="(button, index) in buttons" :key="index" class="interactive-action">{{ button.reply.title }}</div>
      <div v-if="actionLabel" class="interactive-action">{{ actionLabel }}</div>
      <span v-if="!interactive.header && !interactive.body?.text && !interactive.footer?.text &&
        !sections.length && !buttons.length && !actionLabel">{{ t('workbench.unsupported') }}</span>
    </template>
    <template v-else>{{ row.message?.text || row.content || t('workbench.unsupported') }}</template>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { ContactsOutlined, DownOutlined, EnvironmentOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';
import DigitalAttachment from './DigitalAttachment.vue';
import FlowMessage from './FlowMessage.vue';
import CallInvitationMessage from './CallInvitationMessage.vue';
import { getReplyButtons } from '../shared/utils/whatsappInteractive.js';
import { getFormResponseFields, getInteractiveReply, getMessageContacts, getMessageInteractive, getMessageLocation } from './utils/display.js';
import { flowMessageScope, getFlowMessage } from './utils/flowPreview.js';

const props = defineProps({
  kind: { type: String, required: true }, row: { type: Object, required: true },
  mediaApi: { type: Object, required: true }, waPhone: { type: [String, Number], default: '' },
  serviceAccount: { type: [String, Number], default: '' },
  incoming: Boolean,
});
const { t } = i18n.global;
const asText = value => typeof value === 'string' ? value.trim() : '';
const list = value => Array.isArray(value) ? value : [];
const values = (value, field) => list(value).map(item => asText(item?.[field])).filter(Boolean).join('\n');
const contacts = computed(() => getMessageContacts(props.row).map(contact => {
  const firstName = asText(contact.name?.first_name);
  const lastName = asText(contact.name?.last_name);
  const phone = list(contact.phones).map(item => asText(item?.phone) || asText(item?.wa_id)).filter(Boolean).join('\n');
  const company = asText(contact.org?.company);
  const fields = { firstName, lastName, phone, address: values(contact.addresses, 'street'), postcode: values(contact.addresses, 'zip'),
    email: values(contact.emails, 'email'), company, url: values(contact.urls, 'url') };
  return { name: asText(contact.name?.formatted_name) || [firstName, lastName].filter(Boolean).join(' ') || company || phone.split('\n')[0],
    fields: Object.entries(fields).filter(([, value]) => value).map(([key, value]) => ({ key, value })) };
}));
const location = computed(() => getMessageLocation(props.row));
const interactive = computed(() => {
  const content = getMessageInteractive(props.row);
  return asText(content?.type) ? content : null;
});
const flow = computed(() => getFlowMessage(props.row));
const reply = computed(() => getInteractiveReply(props.row));
const formFields = computed(() => getFormResponseFields(props.row));
const buttons = computed(() => getReplyButtons(interactive.value));
const sections = computed(() => interactive.value?.type === 'list' ? list(interactive.value.action?.sections)
  .filter(Boolean).map(section => ({ title: asText(section.title),
    rows: list(section.rows).filter(option => asText(option?.title)) })).filter(section => section.title || section.rows.length) : []);
const actionLabel = computed(() => {
  const type = interactive.value?.type;
  const label = asText(interactive.value?.action?.parameters?.display_text);
  if (type === 'voice_call') return label || t('workbench.voiceCall');
  return type === 'cta_url' ? label : '';
});
const header = computed(() => {
  const type = interactive.value?.header?.type;
  if (!['image', 'video', 'document'].includes(type)) return null;
  const media = interactive.value.header[type];
  if (!media?.id && !media?.link) return null;
  return { type, url: media.id ? '' : media.link, mediaId: media.id, filename: media.filename || media.file_name || media.fileName,
    channel: 'whatsapp', userId: props.row.user_id ?? props.row.from_id, incoming: props.incoming,
    waPhone: props.waPhone || props.row.user_channel_id || props.row.context?.service_account || props.row.service_account || '',
    scope: flowMessageScope(props.row) };
});
function formatFormValue(value) {
  if (typeof value === 'boolean') return t(value ? 'workbench.formReply.yes' : 'workbench.formReply.no');
  if (Array.isArray(value)) return value.map(formatFormValue).join(', ');
  if (value && typeof value === 'object')
    return Object.entries(value).map(([name, item]) => `${name}: ${formatFormValue(item)}`).join('; ');
  return String(value);
}
</script>

<style scoped>
.structured-message { display: grid; gap: 6px; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.card-heading { color: #008957; font-weight: 600; }
.card-heading :deep(.anticon) { margin-right: 6px; vertical-align: middle; }
summary { cursor: pointer; color: #008957; }
small { display: block; color: #63776a; }
.location-message a { color: #008957; }
details + details, .interactive-action, .interactive-list { border-top: 1px solid #dce9e2; padding-top: 6px; }
dl { margin: 6px 0 0; padding: 4px 6px; border-radius: 6px; background: rgba(0, 137, 87, .05); font-size: 12px; }
dl div { display: grid; grid-template-columns: minmax(50px, 1fr) minmax(0, 2fr); gap: 6px; padding: 3px 0; }
dt { color: #63776a; }
dd { margin: 0; }
.interactive-list section, .list-option { margin-top: 6px; }
.interactive-action { color: #008957; }
.interactive-options { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 24px; }
.interactive-options::-webkit-details-marker { display: none; }
.interactive-options :deep(.anticon) { flex: none; font-size: 11px; }
.interactive-list[open] .interactive-options :deep(.anticon) { transform: rotate(180deg); }
.interactive-footer { color: #718079; font-size: 11px; }
</style>
