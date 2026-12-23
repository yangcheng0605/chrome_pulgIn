<!-- 组件：呼入／呼出及未定位通话提示，提供接听、拒接、挂断和保持等控制。 -->
<template>
  <div v-if="['ringing', 'answering'].includes(call.phase)" class="call-backdrop">
    <section class="call-sheet" role="dialog" aria-modal="true" :aria-label="title">
      <div class="handle" aria-hidden="true"></div>
      <h2>{{ title }}</h2>
      <div class="caller">{{ call.caller || t('workbench.unknownCaller') }}</div>
      <div class="call-status">
        {{
          call.phase === 'answering'
            ? t('workbench.answeringCall')
            : call.direction === 'outbound'
            ? t('workbench.outboundCalling')
            : t('workbench.incomingCall')
        }}
      </div>
      <div class="actions">
        <div class="action">
          <a-button
            type="text"
            class="call-button hangup"
            :disabled="busy"
            :aria-label="t('workbench.hangupCall')"
            @click="$emit('hangup')"
          >
            <img src="../img/hangup-icon.svg" alt="" />
          </a-button>
          <!-- <span>{{ t('workbench.hangupCall') }}</span> -->
        </div>
        <div v-if="call.direction === 'inbound' && call.phase !== 'active'" class="action">
          <a-button
            type="text"
            class="call-button answer"
            :disabled="busy || answerDisabled || call.phase === 'answering'"
            :aria-label="t('workbench.answerCall')"
            @click="$emit('answer')"
          >
            <img src="../img/answer.svg" alt="" />
          </a-button>
          <!-- <span>{{ t('workbench.answerCall') }}</span> -->
        </div>
      </div>
    </section>
  </div>
</template>
<script>
import { Button } from 'ant-design-vue';
import i18n from '../../i18n_config.js';
import { computed } from 'vue';
const { t } = i18n.global;

export default {
  name: 'IframeVoiceCallDialog',
  props: {
    call: { type: Object, required: true },

    busy: { type: Boolean, default: false },
    answerDisabled: Boolean,
  },
  emits: ['answer', 'hangup'],
  setup(props) {
    const title = computed(() =>
      props.call.direction === 'outbound'
        ? t('workbench.outboundCall')
        : t('workbench.incomingCall')
    );
    return { t, title };
  },
};
</script>
<style lang="less" scoped>
@import '../../styles/controls.less';
.workbench-button-layout();

.call-backdrop {
  position: absolute;
  z-index: 40;
  inset: 0;
  display: flex;
  align-items: flex-end;
  background: rgba(16, 41, 32, 0.38);
}
.call-sheet {
  width: 100%;
  max-height: 100%;
  overflow: auto;
  padding: 12px 16px max(20px, env(safe-area-inset-bottom));
  border-radius: 24px 24px 0 0;
  background: #fff;
  color: #18372e;
  text-align: center;
}
.handle {
  width: 42px;
  height: 5px;
  margin: 2px auto 14px;
  border-radius: 5px;
  background: #d5e0da;
}
h2 {
  margin: 0 0 16px;
  text-align: left;
  font-size: 14px;
  font-weight: 700;
}
.caller {
  overflow-wrap: anywhere;
  font-size: 18px;
  font-weight: 800;
}
.call-status {
  margin-top: 8px;
  color: #657e70;
  font-size: 13px;
}
.actions {
  display: flex;
  justify-content: space-around;
  // gap: clamp(20px, 8vw, 48px);
  // flex-wrap: wrap;
  margin: 24px 0 2px;
}
.action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  color: #657e70;
  font-size: 11px;
}
.call-button {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  & img {
    width: 24px;
    height: 24px;
    object-fit: contain;
    filter: brightness(0) invert(1);
  }
}
.hangup {
  background: #e53f48;
}
.answer {
  background: #0caf74;
}
.call-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
