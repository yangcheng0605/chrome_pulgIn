<!-- 组件：从客户资料发起当前可用的数字联系渠道，遵循字段权限与脱敏规则。 -->
<template>
  <div ref="root">
    <a-modal
      :open="true"
      :title="t('iframeCustomers.contact')"
      :footer="null"
      width="calc(100% - 24px)"
      :style="{ maxWidth: '420px' }"
      :get-container="container"
      centered
      @cancel="close"
    >
      <form class="contact-form" @submit.prevent="submit">
        <div v-if="loading" class="notice"><WorkbenchLoading /></div>
        <p v-if="failed" class="error" role="alert">
          {{ t('iframeCustomers.contactLoadFailed') }}
          <a-button type="text" html-type="button" @click="load">{{
            t('workbench.retry')
          }}</a-button>
        </p>
        <label>{{ t('iframeCustomers.contactChannel') }}</label>
        <a-select
          v-model:value="channelKey"
          :options="channelOptions"
          :placeholder="t('iframeCustomers.contactChannel')"
          :disabled="busy || loading"
          :get-popup-container="container"
          allow-clear
        />
        <template v-if="channelKey !== 'voice'">
          <label>{{ t('workbench.skillset') }}</label>
          <a-select
            v-model:value="skillsetId"
            :options="skillsets.map((item) => ({ value: item.id, label: item.name }))"
            :placeholder="t('workbench.skillset')"
            :disabled="busy || loading"
            :get-popup-container="container"
            allow-clear
          />
        </template>
        <p v-if="!connected" class="hint">{{ t('iframeCustomers.contactOffline') }}</p>
        <p v-if="phone && !canDial" class="hint">{{ t('iframeCustomers.contactVoiceHint') }}</p>
        <p v-if="!loading && !failed && !channelOptions.length" class="hint">
          {{ t('iframeCustomers.contactEmpty') }}
        </p>
        <p v-if="issue" class="error" role="alert">{{ t(`iframeCustomers.${issue}`) }}</p>
        <a-button
          type="primary"
          :loading="busy"
          class="submit"
          html-type="submit"
          :disabled="
            busy ||
            loading ||
            !connected ||
            !channelKey ||
            (channelKey !== 'voice' && skillsetId == null) ||
            (channelKey === 'voice' && !canDial)
          "
        >
          <span>{{ t('iframeCustomers.contact') }}</span>
        </a-button>
      </form>
    </a-modal>
  </div>
</template>
<script>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Button, Modal, Select } from 'ant-design-vue';
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import i18n from '../i18n.js';
import { contactChannels, digitalContactSkillsets, readableContact } from '../utils/contact.js';
import { prepareContactCustomer } from '../utils/contactEncryption.js';

export default {
  name: 'IframeCustomerContact',
  components: { AButton: Button, AModal: Modal, ASelect: Select, WorkbenchLoading },
  props: {
    api: { type: Object, required: true },
    customer: { type: Object, required: true },
    fields: { type: Array, required: true },
    connected: Boolean,
    canDial: Boolean,
    sendContact: { type: Function, required: true },
    dialContact: { type: Function, required: true },
  },
  emits: ['close'],
  setup(props, { emit }) {
    const { t } = i18n.global;
    const root = ref(null);
    const loading = ref(false);
    const failed = ref(false);
    const busy = ref(false);
    const issue = ref('');
    const contactProfile = ref(props.customer);
    const channels = ref([]);
    const skillsets = ref([]);
    const channelKey = ref();
    const skillsetId = ref();
    const requestController = new AbortController();
    let active = true;
    let version = 0;
    const phone = computed(() => readableContact(contactProfile.value, 'sms_phone', props.fields));
    const channelOptions = computed(() => [
      ...channels.value.map((item) => ({ value: item.key, label: item.label })),
      ...(phone.value
        ? [{ value: 'voice', label: t('iframeCustomers.contactPhone'), disabled: !props.canDial }]
        : []),
    ]);
    const container = () => root.value?.closest('.workbench') || document.body;
    function close() {
      requestController.abort();
      active = false;
      version++;
      emit('close');
    }
    async function load() {
      const current = ++version;
      loading.value = true;
      failed.value = false;
      channels.value = [];
      skillsets.value = [];
      contactProfile.value = props.customer;
      try {
        const [config, agent, profile] = await Promise.all([
          props.api.contactChannels(),
          props.api.contactAgent(),
          prepareContactCustomer(props.customer, props.fields, () => props.api.contactSettings()),
        ]);
        if (!active || current !== version) return;
        if (config.data?.code !== 0 || agent.data?.code !== 0)
          throw new Error('Contact options unavailable');
        contactProfile.value = profile;
        channels.value = contactChannels(config.data.data || {}, profile, props.fields);
        skillsets.value = digitalContactSkillsets(agent.data.data);
        if (
          !channels.value.some((item) => item.key === channelKey.value) &&
          channelKey.value !== 'voice'
        )
          channelKey.value = undefined;
        if (!skillsets.value.some((item) => item.id === skillsetId.value))
          skillsetId.value = undefined;
      } catch (e) {
        if (active && current === version) failed.value = true;
      } finally {
        if (active && current === version) loading.value = false;
      }
    }
    async function submit() {
      if (!active || busy.value || loading.value || !props.connected) return;
      issue.value = '';
      const id = props.customer.customer_id || props.customer.id;
      if (!id) return;
      if (channelKey.value === 'voice') {
        if (!props.canDial || !phone.value) return;
        if (!/^\+?\d{6,32}$/.test(phone.value)) {
          issue.value = 'contactFailed';
          return;
        }
        busy.value = true;
        try {
          if (await props.dialContact(phone.value, { signal: requestController.signal })) {
            if (active) close();
          } else if (active) issue.value = 'contactFailed';
        } catch (e) {
          if (active) issue.value = 'contactFailed';
        } finally {
          if (active) busy.value = false;
        }
        return;
      }
      const channel = channels.value.find((item) => item.key === channelKey.value);
      const skillset = skillsets.value.find((item) => item.id === skillsetId.value);
      if (!channel || !skillset) return;
      busy.value = true;
      try {
        // PC treats verification failures as non-blocking; positive blacklist hits block contact.
        let verification;
        try {
          verification = await props.api.verifyContact({
            channel: channel.verifyChannel,
            contact: channel.contact,
          });
        } catch (e) {
          verification = null;
        }
        if (
          !active ||
          !props.connected ||
          channelKey.value !== channel.key ||
          skillsetId.value !== skillset.id
        )
          return;
        if (
          verification?.data?.code === 0 &&
          verification.data.data?.enabled &&
          verification.data.data?.blacklisted
        ) {
          issue.value = 'contactBlacklisted';
          return;
        }
        const sent = await props.sendContact(
          {
            channel: channel.wireChannel,
            customer_id: id,
            service_account: channel.value,
            customer_channel_id: channel.contact,
            skillset_id: skillset.id,
            skillset_name: skillset.name,
          },
          { signal: requestController.signal }
        );
        if (sent) {
          if (active) close();
        } else if (active) issue.value = 'contactFailed';
      } catch (e) {
        if (active) issue.value = 'contactFailed';
      } finally {
        if (active) busy.value = false;
      }
    }
    onMounted(load);
    onBeforeUnmount(() => {
      requestController.abort();
      active = false;
      version++;
    });
    return {
      t,
      root,
      loading,
      failed,
      busy,
      issue,
      phone,
      channels,
      skillsets,
      channelKey,
      skillsetId,
      channelOptions,
      container,
      load,
      submit,
      close,
    };
  },
};
</script>
<style lang="less" scoped>
@import '../styles/controls.less';
.customer-button-layout();
.contact-form {
  color: #365549;
  font-size: 12px;
}
.contact-form label {
  display: block;
  margin: 14px 0 6px;
}
.contact-form .ant-select {
  width: 100%;
}
.notice {
  padding: 12px;
  text-align: center;
}
.error {
  color: #b53b3b;
}
.hint {
  margin: 12px 0;
  color: #61796d;
  line-height: 1.6;
}
.error button {
  min-height: 36px;
  border: 0;
  background: transparent;
  color: #078b59;
}
.submit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  margin-top: 18px;
  border: 0;
  border-radius: 10px;
  color: #fff;
  background: #10b879;
}
.submit:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
