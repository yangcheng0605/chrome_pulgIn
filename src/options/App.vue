<template>
  <OmniOptions v-if="omni" />
  <div v-else class="page-header-index-wide">
    <div class="header">
      <img src="../assets/head.png">
    </div>
    <a-card
      :bordered="false"
      :bodyStyle="{ padding: '16px 0', height: '100%' }"
      :style="{ height: '100%' }"
    >
      <div class="account-settings-info-main" :class="{ mobile: isMobile }">
        <div class="account-settings-info-left">
          <a-menu
            mode="inline"
            :style="{ border: '0', width: 'auto' }"
            type="inner"
            :selectedKeys="selectedKeys"
            @select="onSelect"
          >
            <a-menu-item v-for="item in menus" :key="item.key">
              {{ item.title }}
            </a-menu-item>
          </a-menu>
        </div>
        <div class="account-settings-info-right">
          <div class="account-settings-info-title">
            <span>{{ title }}</span>
          </div>
            <Extended :formRef="formRef" v-if="selectedKeys.includes('Extended')" />
            <Callout :formRef="formRef" v-if="selectedKeys.includes('Callout')" />
            <Callback :formRef="formRef" v-if="selectedKeys.includes('Callback')" />
        </div>
      </div>
    </a-card>
  </div>
</template>

<script>
import { onBeforeUnmount, onMounted, toRefs, reactive, ref } from "vue";
import Extended from "./Extended.vue";
import Callout from "./Callout.vue";
import Callback from "./Callback.vue";
import OmniOptions from "./OmniOptions.vue";
import { currentIdentity, isCurrentIdentity, readExtensionSession } from "../iframe/session";
export default {
  name: "App",
  components: { Extended, Callout, Callback, OmniOptions },
  setup() {
    const omni = ref(false);
    let request;
    async function refreshArchitecture() {
      request?.abort();
      omni.value = false;
      const identity = currentIdentity();
      if (!identity.token) return;
      const attempt = new AbortController();
      request = attempt;
      try {
        const response = await readExtensionSession(identity, attempt.signal);
        if (!attempt.signal.aborted && isCurrentIdentity(identity)) {
          omni.value = response?.code === 0 && response.data?.userInfo?.useNewSystem === 1;
        }
      } catch (_) { /* Fall back to the existing options page. */ }
    }
    function handleSessionChange(event) {
      if ([null, "iframe_token", "serviceAddress", "devicesUuid"].includes(event.key)) {
        void refreshArchitecture();
      }
    }
    onMounted(() => {
      void refreshArchitecture();
      window.addEventListener("storage", handleSessionChange);
    });
    onBeforeUnmount(() => {
      request?.abort();
      window.removeEventListener("storage", handleSessionChange);
    });
    const state = reactive({
      selectedKeys: ["Extended"],
      title: chrome.i18n.getMessage("extendedTitle"),
      menus: [
        {
          key: 'Extended',
          title: chrome.i18n.getMessage("extendedTitle"),
        },
        {
          key: 'Callout',
          title: chrome.i18n.getMessage("calloutTitle"),
        },
        {
          key: 'Callback',
          title: chrome.i18n.getMessage("callbackTitle"),
        },
      ],
    });

    const onSelect = ({ item, key, selectedKeys }) => {
      state.selectedKeys = selectedKeys;
      const menu = state.menus.find((item) => item.key === key);
      state.title = menu.title;
    };
    
    return {
      ...toRefs(state),
      omni,
      onSelect,
    };
  },
};
</script>

<style lang="less">
body,p,h4{
  padding: 0;
  margin: 0;
}
.ant-switch.ant-switch-checked,
.ant-btn-primary{
  background-color: #00a062 !important;
}
.ant-menu-light .ant-menu-item-selected{
  color: #00a062;
  background: #ebf8f3;
}
.page-header-index-wide {
  height: 100vh;
}
.page-header-index-wide .header{
  padding: 10px 24px;
  font-size: 16px;
  color: #000;
}
.ant-card-body{
  padding: 0;
  border-top: 1px dashed #e8e8e8;
}
.account-settings-info-main .account-settings-info-left,
.account-settings-info-main .account-settings-info-right{
  padding-top: 8px;
}
.page-header-index-wide .header img{
  width: 130px;
}
.account-settings-info-main {
  width: 100%;
  display: flex;
  height: 100%;
  overflow: auto;
}

.account-settings-info-main.mobile {
  display: block;
}

.account-settings-info-main.mobile .account-settings-info-left {
  border-right: unset;
  border-bottom: 1px solid #e8e8e8;
  width: 100%;
  height: 50px;
  overflow-x: auto;
  overflow-y: scroll;
}

.account-settings-info-main.mobile .account-settings-info-right {
  padding: 20px 40px;
}

.account-settings-info-main .account-settings-info-left {
  border-right: 1px solid #e8e8e8;
  width: 224px;
}

.account-settings-info-main .account-settings-info-right {
  flex: 1 1;
  padding: 8px 40px;
}

.account-settings-info-main
  .account-settings-info-right
  .account-settings-info-title {
  color: rgba(0, 0, 0, 0.85);
  font-size: 20px;
  font-weight: 500;
  line-height: 28px;
  margin-bottom: 12px;
}
.account-settings-info-main
  .account-settings-info-right
  .account-settings-info-view {
  padding-top: 12px;
}
.callbackTooltip{
  max-width: 500px !important;
}
.callbackTooltip .ant-tooltip-inner p>span{
  width: 140px !important;
}
.callback .ant-form-item .anticon {
  color: #00a062;
  margin-left: 5px;
}
.ant-list .ant-list-item{
  padding: 12px 0 !important;
  .ant-list-item-meta{
    max-width: 80% !important;
  }
}
</style>
