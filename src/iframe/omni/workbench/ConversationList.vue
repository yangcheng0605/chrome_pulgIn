<!-- 组件：展示活跃／历史会话及预约任务列表，处理渠道摘要、未读、标记和 ACW 提示。 -->
<template>
  <template v-if="tab === 'active'">
    <div v-if="activeSnapshotFailed" class="notice">
      {{ t('workbench.activeLoadFailed') }}
      <a-button type="text" class="link" @click="$emit('refresh-active')">
        {{ t('workbench.retry') }}
      </a-button>
    </div>
    <div v-if="voiceStatus === 'failed'" class="notice">
      {{ t('workbench.phoneFailed') }} <span v-if="voiceErrorCode">({{ voiceErrorCode }})</span>
      <a-button type="text" class="link" @click="$emit('start-voice')">
        {{ t('workbench.retry') }}
      </a-button>
    </div>
    <div v-else-if="!activeSnapshotLoaded && !activeSnapshotFailed && !hasVoiceAcw" class="notice">
      {{
        ['connecting', 'registered', 'no-phone', 'other-device'].includes(voiceStatus)
          ? t('workbench.activeLoading')
          : t('workbench.activePending')
      }}
    </div>
    <div v-else-if="activeSnapshotLoaded && !visibleActiveItems.length" class="notice">
      {{ t('workbench.activeEmpty') }}
    </div>
    <div v-if="visibleActiveItems.length && (hasVoiceAcw || (voiceStatus !== 'failed' && (activeSnapshotLoaded || activeSnapshotFailed)))" class="list">
      <a-button
        type="text"
        v-for="(item, index) in visibleActiveItems"
        :key="item.task_id || item.conversation_id || index"
        class="conversation"
        :class="{ 'callback-task': item.__itemType === 'task' }"
        @click="$emit('open-active', item)"
      >
        <div class="conversation-avatar" aria-hidden="true">
          <svg
            v-if="item.__itemType === 'task'"
            class="callback-task-avatar-icon"
            aria-hidden="true"
            viewBox="0 0 24 24"
          >
            <path
              d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1.5A2.5 2.5 0 0 1 22 6.5v12A2.5 2.5 0 0 1 19.5 21h-15A2.5 2.5 0 0 1 2 18.5v-12A2.5 2.5 0 0 1 4.5 4H6V3a1 1 0 0 1 1-1Zm12.5 8h-15a.5.5 0 0 0-.5.5v8a.5.5 0 0 0 .5.5h15a.5.5 0 0 0 .5-.5v-8a.5.5 0 0 0-.5-.5ZM8 13h3v3H8v-3Z"
            />
          </svg>
          <img
            v-else-if="channelIcons[getChannel(item)]"
            :src="channelIcons[getChannel(item)]"
            alt=""
          />
          <MessageOutlined v-else />
        </div>
        <div class="conversation-body">
          <strong>{{
            item.__itemType === 'task'
              ? t('workbench.callbackTask')
              : item.customer_name || t('workbench.unknownCustomer')
          }}</strong
          ><span v-if="item.__voiceAcw" class="voice-acw-countdown">{{ t('workbench.acwLabel') }}</span><span v-else>{{
            item.__itemType === 'task'
              ? item.phone || item.phone_number || ''
              : getMessagePreview(item)
          }}</span>
          <span v-if="item.__itemType === 'task'" class="callback-time">
            {{ formatCallbackTime(item) || '—' }}
          </span>
        </div>
        <div class="conversation-meta">
          <time class="conversation-time" :class="{ 'voice-acw-countdown': item.__voiceAcw }" :aria-label="item.__voiceAcw ? t('workbench.acwLabel') : undefined">{{
            item.__voiceAcw ? item.__voiceAcwRemainingText : formatListTime(
              item.__itemType === 'task'
                ? { chat_created_at: item.created_at || item.create_time || item.assigned_at }
                : item
            )
          }}</time>
          <div class="conversation-flags">
            <StarOutlined
              v-if="isConversationMarked(item)"
              class="mark-icon"
              :aria-label="t('workbench.marked')"
            />
            <span
              v-if="Number(item.unread_message_count ?? item.unread_count) > 0"
              class="unread-count"
            >
              {{
                Number(item.unread_message_count ?? item.unread_count) > 99
                  ? '99+'
                  : Number(item.unread_message_count ?? item.unread_count)
              }}
            </span>
          </div>
        </div>
      </a-button>
    </div>
  </template>
  <template v-else>
    <div v-if="history.items.length" class="list">
      <a-button
        type="text"
        v-for="(item, index) in history.items"
        :key="item.conversation_id || index"
        class="conversation"
        :disabled="!item.conversation_id"
        @click="$emit('open-history', item)"
      >
        <div class="conversation-avatar" aria-hidden="true">
          <img v-if="channelIcons[getChannel(item)]" :src="channelIcons[getChannel(item)]" alt="" />
          <MessageOutlined v-else />
        </div>
        <div class="conversation-body">
          <strong>{{ item.customer_name || t('workbench.unknownCustomer') }}</strong>
          <span
            v-if="getChannel(item) === 'voice'"
            :class="{
              missed: String(item.call_status || '').toLowerCase() === 'not_answered',
            }"
            >{{ getCallDetails(item, t) }}</span
          >
          <span v-else>{{ getMessagePreview(item) }}</span>
        </div>
        <div class="conversation-meta">
          <time class="conversation-time">{{ formatListTime(item) }}</time>
          <StarOutlined
            v-if="isConversationMarked(item)"
            class="mark-icon"
            :aria-label="t('workbench.marked')"
          />
        </div>
      </a-button>
    </div>
    <div v-if="history.loading" class="notice"><WorkbenchLoading /></div>
    <div v-else-if="failed" class="notice">
      {{ t('workbench.failed') }}
      <a-button type="text" class="link" @click="$emit('load-history')">
        {{ t('workbench.retry') }}
      </a-button>
    </div>
    <div v-else-if="!history.items.length" class="notice">{{ t('workbench.empty') }}</div>
    <a-button
      type="text"
      v-else-if="history.hasMore"
      class="load-more"
      @click="$emit('load-history')"
    >
      {{ t('workbench.more') }}
    </a-button>
  </template>
</template>

<script>
import { Button } from 'ant-design-vue';
import { computed } from 'vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
import { MessageOutlined, StarOutlined } from '@ant-design/icons-vue';
import activeModule from '../conversation/utils/active.js';
import {
  getChannel,
  getCallDetails,
  getMessagePreview,
  formatListTime,
  formatCallbackTime,
} from '../conversation/utils/display.js';
import channelIcons from '../conversation/utils/channelIcons.js';

const { t } = i18n.global;

export default {
  name: 'IframeConversationList',
  components: { AButton: Button, WorkbenchLoading, MessageOutlined, StarOutlined },
  props: {
    tab: { type: String, required: true },
    voiceStatus: { type: String, required: true },
    voiceErrorCode: { type: String, default: '' },
    activeSnapshotFailed: { type: Boolean, required: true },
    activeSnapshotLoaded: { type: Boolean, required: true },
    visibleActiveItems: { type: Array, required: true },
    history: { type: Object, required: true },
    failed: { type: Boolean, required: true },
  },
  emits: ['refresh-active', 'start-voice', 'load-history', 'open-active', 'open-history'],
  setup(props) {
    return {
      t,
      channelIcons,
      getChannel,
      getCallDetails,
      getMessagePreview,
      formatListTime,
      formatCallbackTime,
      isConversationMarked: activeModule.isConversationMarked,
      hasVoiceAcw: computed(() => props.visibleActiveItems.some(item => item.__voiceAcw)),
    };
  },
};
</script>

<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.voice-acw-countdown {
  color: var(--green);
  font-variant-numeric: tabular-nums;
}

.conversation-avatar {
  .callback-task-avatar-icon {
    width: 20px;
    height: 20px;
    fill: currentColor;
    color: #fff;
  }

  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: #ddf6e9;
  color: #09895a;
  font-size: 12px;
  font-weight: 700;
}

.conversation-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.conversation-body strong {
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #333;
}

.conversation-body span {
  overflow: hidden;
  color: #71867c;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notice {
  padding: 28px 8px;
  color: #61796d;
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
}

button.ant-btn.conversation {
  display: flex;
  width: 100%;
  height: auto;
  min-height: 67px;
  align-items: center;
  gap: 10px;
  padding: 12px 2px;
  border: 0;
  border-bottom: 1px solid #edf3ef;
  background: transparent;
  text-align: left;
  line-height: 1.35;
  cursor: pointer;

  &:disabled {
    cursor: default;
  }
}

.conversation.callback-task {
  // background: #f3f6fa;
  .conversation-avatar {
    background: #087b50;
  }

  .conversation-body .callback-time {
    white-space: normal;
    color: #71867c;
    font-size: 11px;
  }
}

.conversation-avatar {
  background: #e7f6ee;

  & img {
    width: 28px;
    height: 28px;
    object-fit: contain;
  }
}

.conversation-body span.missed {
  color: #d94747;
}

.conversation-time {
  align-self: flex-start;
  flex: none;
  padding-top: 3px;
  color: #71867c;
  font-size: 10px;
}

.conversation-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}

.conversation-flags {
  display: flex;
  align-items: center;
  gap: 5px;
}

.mark-icon {
  color: #d99d14;
  font-size: 14px;
}

.unread-count {
  display: grid;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  place-items: center;
  border-radius: 8px;
  background: #ef4e53;
  color: #fff;
  font-size: 10px;
}

.link,
.load-more {
  border: 0;
  background: transparent;
  color: #078b59;
  cursor: pointer;
}

.load-more {
  display: block;
  width: 100%;
  min-height: 44px;
}
</style>
