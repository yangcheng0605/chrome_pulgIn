<template>
  <section class="assistant-suggestion" :aria-label="t('workbench.assistant.title')" :aria-busy="busy">
    <header>
      <RobotOutlined aria-hidden="true" />
      <strong>{{ t('workbench.assistant.title') }}</strong>
      <div v-if="!readonly" class="assistant-card-actions">
        <template v-if="editing">
          <a-button type="text" size="small" :aria-label="t('workbench.cancel')" :disabled="disabled" @click="editing = false">
            <CloseOutlined />
          </a-button>
          <a-button type="text" size="small" :aria-label="t('workbench.save')" :disabled="disabled || !edit.trim()" @click="save">
            <CheckOutlined />
          </a-button>
        </template>
        <template v-else>
          <a-button type="text" size="small" :aria-label="t('workbench.assistant.edit')" :disabled="disabled" @click="start">
            <EditOutlined />
          </a-button>
          <a-button type="text" size="small" :aria-label="t('workbench.assistant.regenerate')"
            :disabled="disabled || generating" @click="$emit('regenerate')">
            <ReloadOutlined />
          </a-button>
        </template>
        <a-button type="text" size="small" class="use-suggestion" :disabled="disabled || !text.trim()"
          @click="$emit('use', text)">{{ t('workbench.assistant.use') }}</a-button>
        <a-button type="primary" size="small" class="send-suggestion" :disabled="disabled || !text.trim()"
          :loading="busy" :aria-label="t('workbench.send')" :title="t('workbench.send')" @click="$emit('send', text)">
          <SendOutlined v-if="!busy" aria-hidden="true" />
        </a-button>
      </div>
    </header>
    <a-textarea v-if="editing && !readonly" ref="editor" v-model:value="edit" :rows="3" :disabled="disabled"
      :aria-label="t('workbench.assistant.edit')" />
    <p v-else>{{ contentDraft }}</p>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { CheckOutlined, CloseOutlined, EditOutlined, ReloadOutlined, RobotOutlined, SendOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config';

const props = defineProps({ content: { type: String, required: true }, readonly: Boolean, disabled: Boolean,
  generating: Boolean, busy: Boolean });
defineEmits(['use', 'regenerate', 'send']);
const { t } = i18n.global;
const contentDraft = ref(props.content), editing = ref(false), edit = ref(''), editor = ref(null);
const text = computed(() => editing.value ? edit.value : contentDraft.value);

async function start() {
  edit.value = contentDraft.value;
  editing.value = true;
  await nextTick();
  editor.value?.focus();
}

function save() {
  contentDraft.value = edit.value;
  editing.value = false;
}

watch(() => props.content, value => { contentDraft.value = value; editing.value = false; });
watch(() => props.readonly, value => { if (value) editing.value = false; });
</script>

<style scoped>
.assistant-suggestion { align-self: stretch; border: 1px solid #dcefe4; border-radius: 10px; padding: 8px;
  background: #f2faf6; color: #254b3e; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 12px; color: #087e54; }
.assistant-card-actions { display: flex; align-items: center; gap: 2px; margin-inline-start: auto; }
.assistant-card-actions :deep(button:not(.use-suggestion, .send-suggestion)) { width: 24px; padding-inline: 0; color: inherit; }
.assistant-card-actions .send-suggestion { flex: none; width: 28px; padding: 0; }
.assistant-card-actions .use-suggestion { white-space: normal; height: auto; padding: 2px 6px; }
.assistant-suggestion p { margin: 8px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.assistant-suggestion :deep(textarea) { margin-top: 8px; }
</style>
