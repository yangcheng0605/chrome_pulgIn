<!-- 组件：查询登录设备并按原协议移除选中设备及通知登出。 -->
<template>
  <section class="devices">
    <header>
      <WorkbenchBackButton :disabled="busy" :label="t('settings.back')" @click="$emit('back')" /><strong>{{
        t('settings.devices')
      }}</strong>
      <a-button html-type="button" class="refresh-devices" :disabled="loading || busy || confirming" :aria-label="t('settings.refreshDevices')" :title="t('settings.refreshDevices')" @click="refreshDevices"><ReloadOutlined :spin="loading" /></a-button>
    </header>
    <div class="device-content">
      <div v-if="loading" role="status"><WorkbenchLoading /></div>
      <div v-else-if="failed" role="alert">
        {{ t('settings.loadFailed') }}
        <a-button html-type="button" @click="load">{{ t('settings.retry') }}</a-button>
      </div>
      <template v-else>
        <div v-if="current" class="device-card current-device">
          <img :src="deviceIcon(current.device_type)" class="device-icon" alt="" />
          <div class="device-info">
            <div class="device-heading">
              <strong>{{ current.device_name }}</strong
              ><small class="current-tag">{{ t('settings.currentDevice') }}</small>
            </div>
            <small>{{ current.device_type }} {{ current.device_version }}</small>
          </div>
          <small class="registration-status" :class="{ 'is-online': isPhoneOnline(current) }" :title="t('settings.registrationStatus')">{{ status(current) }}</small>
        </div>
        <p v-if="!others.length">{{ t('settings.noDevices') }}</p>
        <a-checkbox-group v-model:value="selected" class="device-options">
        <a-checkbox
          v-for="device in others"
          :key="device.device_unique_identification"
          class="device-card device-option"
          :value="device.device_unique_identification"
          :disabled="busy"
        >
          <img :src="deviceIcon(device.device_type)" class="device-icon" alt="" />
          <span class="device-info"
            ><strong>{{ device.device_name }}</strong
            ><small>{{ device.device_type }} {{ device.device_version }}</small
            ></span>
          <small class="registration-status" :class="{ 'is-online': isPhoneOnline(device) }" :title="t('settings.registrationStatus')">{{ status(device) }}</small>
        </a-checkbox>
        </a-checkbox-group>
      </template>
    </div>
    <p v-if="notice" class="notice" role="alert">
      {{ t(notice) }}
      <a-button v-if="pendingNotice.length" :disabled="busy" @click="retryNotice">{{ t('settings.retry') }}</a-button>
    </p>
    <p v-if="removed" role="status">{{ t('settings.removeSuccess') }}</p>
    <footer v-if="!loading && !failed && others.length" class="device-actions">
      <a-checkbox class="select-all" :checked="allSelected" :indeterminate="partSelected" :disabled="busy" @change="toggleAll($event.target.checked)">
        <span class="selection-label"><span>{{ t('settings.selectAll') }}</span><small>{{ t('settings.selectedDevices', { count: selectedCount }) }}</small></span>
      </a-checkbox>
      <a-button
        v-if="others.length"
        html-type="button"
        class="remove"
        :disabled="!selected.length || busy"
        @click="confirming = true"
      >
        {{ t('settings.remove') }}
      </a-button>
    </footer>
    <a-modal
      wrap-class-name="iframe-device-remove-modal"
      centered
      :open="confirming"
      :get-container="false"
      :title="t('settings.remove')"
      :width="320"
      :confirm-loading="busy"
      :closable="!busy"
      :mask-closable="!busy"
      :keyboard="!busy"
      :ok-text="t('settings.confirm')"
      :cancel-text="t('settings.cancel')"
      :cancel-button-props="{ disabled: busy }"
      @ok="remove"
      @cancel="confirming = false"
    >
      <p>{{ t('settings.confirmRemoveCount', { count: selectedCount }) }}</p>
    </a-modal>
  </section>
</template>
<script>
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import { Modal, Checkbox, Button } from 'ant-design-vue';
import { ReloadOutlined } from '@ant-design/icons-vue';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { t } from '../i18n';
import { createDeviceNotices } from '../deviceNotices.mjs';
import webIcon from '../../../setting/img/equipment_web.svg';
import extensionIcon from '../../../setting/img/equipment_extention.svg';
import iframeIcon from '../../../setting/img/equipment_iframe.svg';
import phoneIcon from '../../../setting/img/equipment_phone.svg';
export default {
  components: { AButton: Button, WorkbenchBackButton, WorkbenchLoading, AModal: Modal, ACheckbox: Checkbox, ACheckboxGroup: Checkbox.Group, ReloadOutlined },
  name: 'IframeDeviceSettings',
  props: {
    api: { type: Object, required: true },
    currentDeviceId: { type: String, default: '' },
    sipNum: { type: String, default: '' },
    noticeKey: { type: String, default: '' },
  },
  emits: ['back'],
  setup(props) {
    const removed = ref(false);
    const devices = ref([]),
      onlineIds = ref(null),
      loading = ref(false),
      failed = ref(false),
      busy = ref(false),
      confirming = ref(false),
      selected = ref([]),
      notice = ref(''),
      pendingNotice = ref([]);
    const deviceIcon = (type) =>
      ({
        'Browser Extension': extensionIcon,
        'Browser Iframe': iframeIcon,
        Android: phoneIcon,
        iOS: phoneIcon,
        Browser: webIcon,
        'Browser SDK': webIcon,
      }[type] || webIcon);
    let generation = 0;
    let disposed = false;
    const notices = createDeviceNotices(window.sessionStorage, props.noticeKey);
    pendingNotice.value = notices.read();
    if (pendingNotice.value.length) notice.value = 'settings.removed';
    const current = computed(() =>
      devices.value.find(
        (item) =>
          props.currentDeviceId && item.device_unique_identification === props.currentDeviceId
      )
    );
    const others = computed(() =>
      devices.value.filter((item) => item.device_unique_identification !== props.currentDeviceId)
    );
    const selectableIds = computed(() =>
      others.value.map((item) => item.device_unique_identification).filter(Boolean)
    );
    const selectedCount = computed(() => selectableIds.value.filter((id) => selected.value.includes(id)).length);
    const allSelected = computed(
      () =>
        selectableIds.value.length > 0 &&
        selectableIds.value.every((id) => selected.value.includes(id))
    );
    const partSelected = computed(
      () => !allSelected.value && selectableIds.value.some((id) => selected.value.includes(id))
    );
    const toggleAll = (checked) => {
      if (!busy.value) selected.value = checked ? [...selectableIds.value] : [];
    };
    const isPhoneOnline = (item) => onlineIds.value !== null && onlineIds.value.includes(item.device_unique_identification);
    const status = (item) =>
      t(
        onlineIds.value === null
          ? 'settings.unknown'
          : onlineIds.value.includes(item.device_unique_identification)
          ? 'settings.online'
          : 'settings.offline'
      );
    const load = async () => {
      if (disposed) return;
      const id = ++generation;
      loading.value = true;
      failed.value = false;
      onlineIds.value = null;
      try {
        const response = await props.api.getDevices();
        if (response?.data?.code !== 0 || !Array.isArray(response.data.data))
          throw new Error('Device request failed');
        if (id !== generation) return;
        devices.value = response.data.data.filter(item => typeof item?.device_unique_identification === 'string' && item.device_unique_identification);
        selected.value = selected.value.filter((id) => selectableIds.value.includes(id));
        if (!devices.value.length) return;
        try {
          const result = await props.api.getOnlineDevices(
            devices.value.map((item) => item.device_unique_identification)
          );
          if (
            id === generation &&
            result?.data?.code === 0 &&
            Array.isArray(result.data.data?.bind_device_ids)
          )
            onlineIds.value = result.data.data.bind_device_ids;
        } catch (_) {
          /* Device status is unknown when the online query fails. */
        }
      } catch (_) {
        if (id === generation) failed.value = true;
      } finally {
        if (id === generation) loading.value = false;
      }
    };
    const refreshDevices = () => { if (!loading.value && !busy.value && !confirming.value) return load(); };
    const remove = async () => {
      if (busy.value || !selected.value.length) return;
      busy.value = true;
      removed.value = false;
      notice.value = '';
      const ids = selected.value.filter((id) => selectableIds.value.includes(id));
      if (!ids.length) {
        busy.value = false;
        return;
      }
      try {
        const result = await props.api.removeDevices(ids);
        if (result?.data?.code !== 0) throw new Error('Device removal failed');
        pendingNotice.value = notices.add(ids);
        confirming.value = false;
        selected.value = [];
        removed.value = true;
        try {
          await sendNotice();
        } catch (_) {
          notice.value = 'settings.removed';
        }
        await load();
      } catch (_) {
        confirming.value = false;
        notice.value = 'settings.removeFailed';
      } finally {
        busy.value = false;
      }
    };
    async function sendNotice() {
      const ids = notices.read();
      pendingNotice.value = ids;
      if (ids.length) {
        const response = await props.api.notifyRemovedDevices(ids, props.sipNum);
        if (response?.data?.code !== 0) throw new Error('Notification failed');
        pendingNotice.value = notices.acknowledge(ids);
      }
      notice.value = pendingNotice.value.length ? 'settings.removed' : '';
    }
    const retryNotice = async () => {
      if (busy.value) return;
      busy.value = true;
      try {
        await sendNotice();
      } catch (_) {
        notice.value = 'settings.removed';
      } finally {
        busy.value = false;
      }
    };
    onMounted(load);
    onBeforeUnmount(() => {
      disposed = true;
      generation += 1;
    });
    return {
      t,
      removed,
      deviceIcon,
      current,
      others,
      status,
      isPhoneOnline,
      allSelected,
      selectedCount,
      refreshDevices,
      partSelected,
      toggleAll,
      loading,
      failed,
      busy,
      confirming,
      selected,
      notice,
      pendingNotice,
      load,
      remove,
      retryNotice,
    };
  },
};
</script>
<style lang="less" scoped>
.notice { margin: 8px 0; color: #a23332; }
.devices {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: #2d493e;
  font-size: 12px;
}
header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 16px;
}

.refresh-devices {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  font-size: 14px;
  line-height: 1;
  border: 0;
  border-radius: 9px;
  background: #f0f7f3;
  color: #087e54;
  box-shadow: none;
  cursor: pointer;
}
.refresh-devices:hover, .refresh-devices:focus { background: #e6f4ed; color: #087e54; }
.refresh-devices:disabled { opacity: .5; cursor: not-allowed; }
.selection-label { display: grid; gap: 2px; }
.selection-label span { font-size: 12px; }
.selection-label small { color: #72857c; font-size: 10px; font-weight: 400; }
.device-card {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 65px;
  margin: 0;
  padding: 10px 2px;
  border: 0;
  border-bottom: 1px solid #edf2ef;
  background: transparent;
}
.device-info {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 3px;
  overflow-wrap: anywhere;
  line-height: 1.4;
}
.device-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.current-tag {
  color: #087e54;
  font-size: 10px;
}
.device-icon {
  width: 20px;
  height: 20px;
  object-fit: contain;
  flex: none;
  color: #079864;
  font-size: 19px;
}
.device-options { display: flex; flex-direction: column; width: 100%; font-size: inherit; }
.device-options :deep(.ant-checkbox-wrapper) { margin-left: 0; color: inherit; font-size: inherit; }
.device-option :deep(.ant-checkbox + span) { display: flex; flex: 1; align-items: center; min-width: 0; gap: 10px; padding: 0; }
.devices :deep(.ant-checkbox-inner) { border-radius: 3px; }
.select-all :deep(.ant-checkbox + span) { padding-right: 0; }

.device-info > small {
  color: #72857c;
  font-size: 10px;
}
.registration-status { flex: none; color: #72857c; font-size: 10px; }
.registration-status.is-online {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 6px;
  border-radius: 5px;
  background: #eaf8f0;
  color: #087e54;
  font-weight: 600;
}
.registration-status.is-online::before {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: #08a969;
  content: '';
}
.device-option {
  cursor: pointer;
}
.current-device {
  padding-left: 28px;
}
.device-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.device-actions {
  display: flex;
  flex-wrap: wrap;
  flex: none;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid #edf2ef;
  background: #fff;
}
.select-all {
  display: flex;
  align-items: center;
  flex: none;
  gap: 8px;
  min-height: 42px;
  cursor: pointer;
}
.remove {
  flex: 1;
  min-width: 0;
  margin-top: 0;
  min-height: 42px;
  width: auto;
  border: 1px solid #f3e5e5;
  border-radius: 12px;
  background: white;
  color: #c94444;
}
.remove:not(:disabled):is(:hover, :focus, :active) {
  border-color: var(--omni-focus, var(--settings-primary, #00a062));
  color: var(--omni-focus, var(--settings-primary, #00a062));
}
.remove:disabled {
  opacity: 0.5;
}
</style>

<style lang="less">
@import '../styles/confirmation-modal.less';
</style>
