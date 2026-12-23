<!-- 组件：以只读方式展示 WhatsApp 引用的消息摘要。 -->
<template>
  <div class="reply-preview" :class="{ missing: row.__replyMissing }">
    <div class="reply-thumbnail" aria-hidden="true">
      <img v-if="source" :src="source" alt="" loading="lazy" referrerpolicy="no-referrer" @error="source = ''" />
      <component :is="kindIcon" v-else />
    </div>
    <div class="reply-copy">
      <div class="reply-meta">
        <strong>{{ summary.sender }}</strong
        ><span v-if="summary.label">{{ summary.label }}</span>
      </div>
      <div class="reply-excerpt" :title="summary.content">{{ summary.content }}</div>
    </div>
  </div>
</template>

<script>
import { computed, ref, watch } from 'vue';
import {
  PictureOutlined,
  FileOutlined,
  VideoCameraOutlined,
  SoundOutlined,
  ContactsOutlined,
  EnvironmentOutlined,
  MessageOutlined,
  AppstoreOutlined,
} from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';
import { replySummary } from './utils/reply.js';
const { t } = i18n.global;
function safeUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch (_) { return ''; }
}
export default {
  name: 'IframeReplyPreview',
  props: {
    row: { type: Object, required: true },
    customerName: { type: String, default: '' },
    agentId: { type: [String, Number], default: '' },
    scope: { type: String, default: '' },
    waPhone: { type: [String, Number], default: '' },
    mediaApi: { type: Object, required: true },
  },
  setup(props) {
    const source = ref('');
    const summary = computed(() => replySummary(props.row, t, props.customerName, props.agentId));
    const kindIcon = computed(
      () =>
        ({
          image: PictureOutlined,
          sticker: PictureOutlined,
          video: VideoCameraOutlined,
          audio: SoundOutlined,
          contacts: ContactsOutlined,
          location: EnvironmentOutlined,
          template: AppstoreOutlined,
          text: MessageOutlined,
          button: MessageOutlined,
          interactive: MessageOutlined,
        }[summary.value.kind] || FileOutlined)
    );
    watch(
      [
        () => summary.value.thumbnail?.url,
        () => summary.value.thumbnail?.mediaId,
        () => summary.value.thumbnail?.templateMedia,
        () => props.row.message_id,
        () => props.row.user_id,
        () => props.row.from_id,
        () => props.waPhone,
        () => props.mediaApi,
        () => props.scope,
      ],
      async (_, __, onCleanup) => {
        let stale = false;
        onCleanup(() => {
          stale = true;
        });
        source.value = '';
        const thumbnail = summary.value.thumbnail;
        if (!thumbnail) return;
        const direct = safeUrl(thumbnail.url);
        if (direct) {
          source.value = direct;
          return;
        }
        if (!thumbnail.mediaId) return;
        try {
          const url = await props.mediaApi.resolve({
            type: 'image', channel: 'whatsapp', mediaId: thumbnail.mediaId,
            userId: thumbnail.templateMedia ? 1 : props.row.user_id ?? props.row.from_id,
            waPhone: props.waPhone,
          });
          if (!stale) source.value = safeUrl(url);
        } catch (_) {
          /* Keep the type icon and readable caption when a thumbnail is unavailable. */
        }
      },
      { immediate: true }
    );
    return { summary, source, kindIcon };
  },
};
</script>

<style lang="less" scoped>
.reply-preview {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  padding: 8px;
  border-left: 3px solid #7bb895;
  border-radius: 7px;
  background: #edf4ef;
  color: #426352;
}
.reply-thumbnail {
  display: grid;
  flex: none;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 5px;
  background: #e0ebe3;
  color: #638572;
  font-size: 18px;
  overflow: hidden;
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.reply-copy {
  flex: 1;
  min-width: 0;
}
.reply-meta {
  display: flex;
  gap: 6px;
  align-items: baseline;
  min-width: 0;
  line-height: 16px;
  strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    font-weight: 600;
  }
  span {
    flex: none;
    color: #758a7c;
    font-size: 10px;
  }
}
.reply-excerpt {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 11px;
  line-height: 16px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.missing {
  color: #7c8b82;
  border-left-color: #a7b5ab;
}
</style>
