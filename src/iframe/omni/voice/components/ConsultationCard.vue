<!-- 组件：显示咨询对象和客户，提供取消、结束、完成转接及合并操作。 -->
<template>
  <section class="consult-card" :aria-label="title">
    <div class="consult-heading">
      <img :src="consult.supervised ? supervisedIcon : consultIcon" alt="" />
      <strong>{{ title }}</strong>
    </div>
    <ul class="consult-participants" :aria-label="t('workbench.consultParticipants')">
      <li v-for="participant in consult.participants || []" :key="participant.key">
        <span class="participant-avatar" :class="participant.role">
          <UserOutlined v-if="participant.role === 'customer'" />
          <PhoneOutlined v-else-if="participant.role === 'external'" />
          <CustomerServiceOutlined v-else />
          <i :class="{ connected: participant.role !== 'customer' && consult.phase !== 'dialing' }"></i>
        </span>
        <div class="participant-info">
          <div>
            <span class="participant-role">{{ roleLabel(participant) }}</span>
            <strong v-if="participant.name">{{ participant.name }}</strong>
          </div>
          <small v-if="participant.number">{{ participant.number }}</small>
        </div>
      </li>
    </ul>
    <p role="status">
      {{ status }}<span v-if="consult.remaining !== null">
        · {{ t('workbench.consultRemaining', { seconds: consult.remaining }) }}</span>
    </p>
    <div class="consult-actions">
      <a-button v-if="consult.supervised" type="text"
        :loading="consult.phase === 'cancelling'" :disabled="!canControl || consult.phase !== 'dialing'"
        @click="$emit('cancel')">
        {{ t('workbench.cancelSupervisedTransfer') }}
      </a-button>
      <a-button v-else type="text" :disabled="!canControl || !['dialing', 'connected'].includes(consult.phase)"
        @click="$emit('cancel')">
        {{ t(consult.phase === 'dialing' ? 'workbench.consultCancel' : 'workbench.consultEnd') }}
      </a-button>
      <a-button v-if="!consult.supervised && consult.phase !== 'dialing' && consult.phase !== 'cancelling'"
        type="text" :disabled="!canControl || consult.phase !== 'connected'" @click="$emit('transfer')">
        {{ t('workbench.consultComplete') }}
      </a-button>
      <a-button v-if="!consult.supervised && ['connected', 'merging'].includes(consult.phase)"
        type="text" class="merge" :disabled="!canControl || consult.phase !== 'connected'"
        @click="$emit('merge')">
        <img src="../img/merge.svg" alt="" />{{ t('workbench.consultMerge') }}
      </a-button>
    </div>
  </section>
</template>

<script>
import { computed } from 'vue';
import { Button } from 'ant-design-vue';
import { UserOutlined, PhoneOutlined, CustomerServiceOutlined } from '@ant-design/icons-vue';
import i18n from '../../i18n_config.js';
import consultIcon from '../img/consult-open.svg';
import supervisedIcon from '../../assets/session-supervised-transfer.svg';

const { t } = i18n.global;

export default {
  name: 'IframeConsultationCard',
  components: { AButton: Button, UserOutlined, PhoneOutlined, CustomerServiceOutlined },
  props: { consult: { type: Object, required: true }, canControl: Boolean },
  emits: ['cancel', 'transfer', 'merge'],
  setup(props) {
    return {
      t,
      title: computed(() => t(props.consult.supervised ? 'workbench.supervisedTransfer' : 'workbench.consult')),
      consultIcon,
      supervisedIcon,
      roleLabel: participant => t(participant.role === 'customer' ? 'workbench.consultCustomer' :
        participant.role === 'external' ? 'workbench.voiceTransferExternal' : 'workbench.consultAgent'),
      status: computed(() => {
        const { phase, supervised } = props.consult;
        if (supervised) {
          return t(phase === 'cancelling'
            ? 'workbench.cancellingSupervisedTransfer'
            : 'workbench.supervisedTransferWaiting');
        }
        return t({
          dialing: 'workbench.consultDialing',
          connected: 'workbench.consultConnected',
          cancelling: 'workbench.consultCancelling',
          transferring: 'workbench.consultTransferring',
          merging: 'workbench.consultMerging',
        }[phase] || 'workbench.consult');
      }),
    };
  },
};
</script>

<style lang="less" scoped>
.consult-card {
  margin: 10px 12px 6px;
  padding: 10px;
  border: 1px solid #dceee4;
  border-radius: 12px;
  background: #f2faf6;
  color: #31594a;
  font-size: 12px;
}
.consult-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  img { width: 18px; height: 18px; }
}
.consult-participants {
  display: grid;
  gap: 9px;
  margin: 10px 0;
  padding: 0;
  list-style: none;
  li { display: flex; align-items: center; gap: 8px; min-width: 0; }
}
.participant-avatar {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  background: #e1eee7;
  color: #4c7763;
  i {
    position: absolute;
    right: -1px;
    bottom: -1px;
    width: 7px;
    height: 7px;
    border: 1px solid #f2faf6;
    border-radius: 50%;
    background: #9aaea3;
    &.connected { background: #18b778; }
  }
  &.customer i { background: #dba652; }
}
.participant-info {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 6px; }
  strong { font-weight: 500; }
  .participant-role, small { color: #688477; font-size: 11px; }
  small { display: block; font-variant-numeric: tabular-nums; }
}
p { margin: 8px 0; color: #607d6f; font-size: 11px; }
.consult-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  .ant-btn {
    display: inline-flex;
    flex: 1 1 64px;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: auto;
    min-height: 32px;
    min-width: 0;
    padding: 5px 6px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: #e5f2eb;
    color: #42665a;
    font-size: 11px;
    line-height: 16px;
    white-space: normal;
    box-shadow: none;
    &:disabled { opacity: .5; cursor: not-allowed; }
    &:focus-visible { border-color: #079566; background: #dbf0e4; }
    img { width: 14px; height: 14px; flex: none; }
  }
  .merge { background: #18b778; color: #fff; }
}
</style>
