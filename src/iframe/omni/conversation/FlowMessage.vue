<template>
  <div class="flow-message">
    <DigitalAttachment v-if="attachment" :api="mediaApi" :item="attachment" />
    <strong v-else-if="flow.header?.text">{{ flow.header.text }}</strong>
    <div v-if="flow.body?.text">{{ flow.body.text }}</div>
    <small v-if="flow.footer?.text">{{ flow.footer.text }}</small>
    <FlowPreviewButton :flow-id="flow.action?.parameters?.flow_id"
      :label="flow.action?.parameters?.flow_cta" :source-key="flowMessageScope(row)" />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import DigitalAttachment from './DigitalAttachment.vue';
import FlowPreviewButton from './FlowPreviewButton.vue';
import { flowMessageScope } from './utils/flowPreview';

const props = defineProps({
  flow: { type: Object, required: true },
  row: { type: Object, required: true },
  mediaApi: { type: Object, required: true },
  waPhone: { type: String, default: '' },
});

const attachment = computed(() => {
  const type = props.flow.header?.type;
  if (!['image', 'video', 'document'].includes(type)) return null;
  const media = props.flow.header[type];
  if (!media?.id && !media?.link) return null;
  return { type, url: media.id ? '' : media.link, mediaId: media.id, filename: media.filename,
    channel: 'whatsapp', userId: props.row.from_id, incoming: props.row.role === 'visitor',
    waPhone: props.row.context?.service_account || props.row.service_account || props.waPhone };
});
</script>

<style scoped>
.flow-message { display: grid; gap: 6px; min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
small { color: #63776a; }
</style>
