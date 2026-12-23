<template>
  <footer class="active-call voice-controls">
    <ConsultationCard v-if="!['idle', 'preparing', 'conference'].includes(consult.phase)" class="consult-summary"
      :consult="consult" :can-control="controlsReady" @cancel="$emit('cancel-consult')"
      @transfer="$emit('transfer-consult')" @merge="$emit('merge-consult')" />
    <p v-if="transferPending" class="transfer-pending" role="status">{{ t('workbench.transferPending') }}</p>
    <div class="call-controls voice-tools">
      <a-button type="text" :disabled="!canHold"
        :aria-busy="holdBusy" @click="$emit('hold')">
        <img :src="call.held ? retrieveIcon : holdIcon" alt="" />{{ t(call.held ? 'workbench.resumeCall' : 'workbench.hold') }}
      </a-button>
      <a-button type="text" :disabled="!canTransfer" @click="$emit('transfer')">
        <img :src="transferIcon" alt="" />{{ t('workbench.transfer') }}
      </a-button>
      <a-tooltip v-if="consult.phase === 'conference'" :trigger="['hover', 'focus', 'click']">
        <template #title>
          <div v-for="person in consult.participants" :key="person.key">
            {{ person.name || participantRole(person) }}<template v-if="person.number"> · {{ person.number }}</template>
          </div>
        </template>
        <a-button type="text" class="conference-status" :aria-label="t('workbench.consultParticipants')">
          <img :src="mergeIcon" alt="" />{{ t('workbench.consultConference') }}
        </a-button>
      </a-tooltip>
      <a-button v-else type="text" :disabled="!canTransfer" @click="$emit('consult')">
        <img :src="consultIcon" alt="" />{{ t('workbench.consult') }}
      </a-button>
      <a-button v-if="canSwitchDigital" type="text" class="channel-switch" @click="$emit('switch-digital')">
        <RetweetOutlined />{{ t('workbench.switchDigital') }}
      </a-button>
    </div>
    <div class="call-actions">
      <a-tooltip :title="t(call.muted ? 'workbench.unmute' : 'workbench.mute')" :trigger="['hover', 'focus']">
        <a-button type="text" class="call-control mute-control" :disabled="!canMute" :aria-pressed="call.muted"
          :aria-label="t(call.muted ? 'workbench.unmute' : 'workbench.mute')" @click="$emit('mute')">
          <AudioMutedOutlined v-if="call.muted" /><AudioOutlined v-else />
        </a-button>
      </a-tooltip>
      <a-tooltip :title="t('workbench.hangupCall')" :trigger="['hover', 'focus']">
        <a-button type="text" class="call-control end-call" :aria-label="t('workbench.hangupCall')" @click="$emit('hangup')">
          <img :src="hangupIcon" alt="" />
        </a-button>
      </a-tooltip>
      <a-tooltip :title="t('workbench.keypad')" :trigger="['hover', 'focus']">
        <a-button type="text" class="call-control keypad-control" :disabled="!canUseKeypad" :aria-label="t('workbench.keypad')"
          aria-haspopup="dialog" @click="$emit('keypad')"><img :src="keypadIcon" alt="" /></a-button>
      </a-tooltip>
    </div>
  </footer>
</template>

<script setup>
import { AudioMutedOutlined, AudioOutlined, RetweetOutlined } from '@ant-design/icons-vue';
import i18n from '../../i18n_config';
import ConsultationCard from './ConsultationCard.vue';
import holdIcon from '../img/hold-stop.svg';
import retrieveIcon from '../img/hold-play.svg';
import consultIcon from '../img/consult-open.svg';
import transferIcon from '../img/transfer.svg';
import mergeIcon from '../img/merge.svg';
import keypadIcon from '../img/call-keypad.svg';
import hangupIcon from '../img/hangup-icon.svg';

defineProps({ call: { type: Object, required: true }, consult: { type: Object, required: true },
  controlsReady: Boolean, canHold: Boolean, canMute: Boolean, canUseKeypad: Boolean, holdBusy: Boolean, transferPending: Boolean, canTransfer: Boolean,
  canSwitchDigital: Boolean });
defineEmits(['hold', 'transfer', 'consult', 'switch-digital', 'mute', 'hangup', 'keypad',
  'cancel-consult', 'transfer-consult', 'merge-consult']);
const { t } = i18n.global;
const participantRole = person => t(person.role === 'customer' ? 'workbench.consultCustomer' :
  person.role === 'external' ? 'workbench.voiceTransferExternal' : 'workbench.consultAgent');
</script>

<style scoped>
.voice-controls { flex: none; min-width: 0; border-top: 1px solid #e5eee9; background: #fff; }
.voice-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 6px; padding: 6px 10px; border-bottom: 1px solid #e5eee9; }
.voice-tools :deep(.ant-btn) { display: inline-flex; align-items: center; gap: 4px; min-height: 30px; padding: 2px 6px;
  color: #4b685c; font-size: 12px; }
.voice-tools :deep(.ant-btn:disabled) { opacity: .45; }
.voice-tools img { width: 15px; height: 15px; }
.voice-tools .channel-switch { color: #087e54; }
.transfer-pending { margin: 8px 10px 0; padding: 6px 10px; border-radius: 6px; background: #fff4e5; color: #986100; font-size: 11px; }
.call-actions { display: grid; grid-template-columns: minmax(0, 1fr) 48px minmax(0, 1fr); align-items: center;
  justify-items: center; gap: 10px; padding: 12px 20px max(12px, env(safe-area-inset-bottom)); }
.call-actions .call-control { display: inline-grid; place-items: center; width: 44px; height: 44px; min-width: 44px; padding: 0;
  border: 1px solid #dce8e2; border-radius: 50%; background: #f7faf8; color: #61796d; font-size: 20px; }
.call-actions .call-control img { width: 20px; height: 20px; }
.call-actions .mute-control[aria-pressed='true'] { border-color: #75cda3; background: #e7f7ee; color: #087e54; }
.call-actions .end-call { width: 48px; height: 48px; border: 0; background: #ef454c; }
.call-actions .end-call:hover { background: #db3942; }
.call-actions .end-call img { width: 22px; height: 22px; filter: brightness(0) invert(1); }
</style>
