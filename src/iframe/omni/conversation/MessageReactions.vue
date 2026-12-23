<!-- 公共组件：从 WhatsApp 原消息读取并展示客户／坐席的表情回应，仅做只读展示。 -->
<template>
  <div v-if="reactions.length" class="message-reactions" :class="{ self }">
    <span v-for="reaction in reactions" :key="reaction.role" class="reaction"
      :title="t(reaction.role === 'customer' ? 'workbench.customer' : 'workbench.consultAgent')">
      {{ reaction.emoji }}
    </span>
  </div>
</template>

<script>
import { computed } from 'vue';
import i18n from '../i18n_config.js';
import { isWhatsappMessage } from './utils/whatsappFormat.js';

/** PC stores one customer and one agent reaction on the original transcript row. */
function getMessageReactions(row, conversation = {}) {
  if (!row || (row.method && row.method !== 'send') || !isWhatsappMessage(row, conversation)) return [];
  return [
    { role: 'customer', value: row.cus_emoji },
    { role: 'agent', value: row.user_emoji },
  ].flatMap(({ role, value }) => {
    const emoji = typeof value === 'string' ? value.trim() : '';
    return emoji ? [{ role, emoji }] : [];
  });
}

export default {
  name: 'IframeMessageReactions',
  props: {
    row: { type: Object, required: true },
    conversation: { type: Object, default: () => ({}) },
    self: Boolean,
  },
  setup(props) {
    return {
      t: i18n.global.t,
      reactions: computed(() => getMessageReactions(props.row, props.conversation)),
    };
  },
};
</script>

<style lang="less" scoped>
.message-reactions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  width: fit-content;
  max-width: 100%;
  margin-top: 4px;
  &.self { margin-left: auto; }
}
.reaction {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  min-height: 22px;
  max-width: 100%;
  padding: 1px 5px;
  border: 1px solid #e0e9e4;
  border-radius: 12px;
  background: #f5f9f7;
  color: #31594a;
  font-size: 14px;
  line-height: 18px;
  overflow-wrap: anywhere;
  cursor: default;
}
</style>
