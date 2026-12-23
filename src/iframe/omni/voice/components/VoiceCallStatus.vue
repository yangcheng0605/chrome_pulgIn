<template>
  <section class="voice-status">
    <div class="voice-duration" :aria-label="t('workbench.callDuration')">
      <time>{{ formatDuration(call.durationSeconds) }}</time>
      <RemoteAudioWaveform :active="!call.held" />
      <span>{{ t(call.held ? 'workbench.callHeld' : 'workbench.ongoingCall') }}</span>
    </div>
    <div v-if="call.autoHangupRemaining > 0" class="call-limit" :class="{ warning: call.autoHangupRemaining <= 60 }"
      role="timer" aria-live="off">
      <span>{{ t('workbench.autoHangup') }}</span><time>{{ formatDuration(call.autoHangupRemaining) }}</time>
    </div>
  </section>
</template>

<script setup>
import i18n from '../../i18n_config';
import { formatDuration } from '../../conversation/utils/display';
import RemoteAudioWaveform from './RemoteAudioWaveform.vue';

defineProps({ call: { type: Object, required: true } });
const { t } = i18n.global;
</script>

<style scoped>
.voice-status {
  position: sticky;
  top: 0;
  z-index: 2;
  display: grid;
  justify-items: center;
  gap: 6px;
  background: #f6f6f6;
  margin-bottom: 8px;
}

.voice-duration {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px minmax(0, 1fr);
  width: 100%;
  max-width: 286px;
  min-height: 40px;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border: 1px solid #2d5b48;
  border-radius: 24px;
  background: #153e30;
  box-shadow: 0 3px 9px #173c2420;
}

.voice-duration time {
  color: white;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.voice-duration span {
  color: #8feac0;
  font-size: 10px;
  text-align: right;
  overflow-wrap: anywhere;
}

.call-limit {
  display: flex;
  gap: 6px;
  color: #688477;
  font-size: 11px;
  line-height: 18px;
}

.call-limit time {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.call-limit.warning {
  color: #b85a35;
}
</style>
