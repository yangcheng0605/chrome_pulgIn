<!-- 公共组件：按 PC 样式展示 WhatsApp 通话邀请消息。 -->
<template>
  <div class="call-invitation">
    <PhoneOutlined aria-hidden="true" />
    <span>{{ t('workbench.whatsappCall.invitationMessage') }}</span>
  </div>
</template>

<script>
import i18n from '../i18n_config.js';
import { PhoneOutlined } from '@ant-design/icons-vue';

export default {
  name: 'IframeCallInvitationMessage',
  components: { PhoneOutlined },
  setup: () => ({ t: i18n.global.t }),
};
</script>

<style lang="less" scoped>
.call-invitation {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  white-space: normal;

  .anticon {
    flex: none;
    color: #008957;
  }

  span {
    min-width: 0;
  }
}
</style>
