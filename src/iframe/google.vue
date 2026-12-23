<template>
  <div class="mobile-box">
    <div class="mobile-box-row">
      <div class="mobile-box-dial">
        <div class="iframe_google_content">
          <div class="toBack" @click="goBack" v-if="hasHistory"><img src="./img/toback.svg" alt="" /></div>
          <div class="iframe_google_content_flex">
            <div class="google_welcome">
              {{ i18nText.welconme }}
            </div>
            <div class="google_title">
              <img
                src="./img/google.svg"
                alt=""
                class="display_inblock"
              />
              <span class="display_inblock">{{ i18nText.goolgeSsoLogin }}</span>
            </div>
            <div class="iframe-login-info">
              <a-form ref="formRef" :model="googleForm" :rules="rules">
                <a-form-item name="company_domain" class="account-addon-gg">
                  <a-input
                    v-model:value="googleForm.company_domain"
                    :placeholder="i18nText.selectDomain"
                    autoComplete="off"
                    @pressEnter="submitGoogleLogin"
                    :maxlength="255"
                  >
                    <template #addonBefore>
                      <img src="./img/google_domain.svg" />
                    </template>
                  </a-input>
                </a-form-item>
              </a-form>
            </div>
            <a-button
              type="primary"
              class="submitLogin"
              @click="submitGoogleLogin"
              :loading="loginLoad"
              >{{ i18nText.signin }}</a-button
            >
            <div class="chooseServiceAddress">
              <!--  -->
              <img
                src="./img/earth.png"
              />
              <a-select
                v-model:value="serviceAddress"
                @change="handleServiceAddress"
                :dropdownMatchSelectWidth="false"
                :bordered='false'
              >
              <template #suffixIcon>
                <CaretDownOutlined />
              </template>
              <a-select-option
                v-for="item in serviceAddressList"
                :key="item.id"
                :value="item.value"
              >
                {{ item.label }}
              </a-select-option>
              </a-select>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<script>
import {
  defineComponent,
  reactive,
  toRefs,
  getCurrentInstance,
  ref,
  onMounted,
  onBeforeUnmount
} from "vue";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { getCompanyDomain } from "./api";
import { getPopupWindowId, getServiceOrigin, notifyBackground, setExtensionSession } from "./session";
import i18n2 from "./utils/i18n_config.js";
import { getBrowserInfo } from "./utils/test.js";
import { CaretDownOutlined } from "@ant-design/icons-vue";
import { v4 as uuidv4 } from 'uuid';
import "./index.less";

export default defineComponent({
  name: 'plugGoogle',
  components:{ CaretDownOutlined },
  setup() {
    const router = useRouter();
    let windowId;
    let ssoAttempt;
    let disposed = false;
    let openingAuthorization = false;
    const formRef = ref();
    const validePhone = async (rule, value) => {
      if (!value) {
        return Promise.reject(`${i18n2.global.t("v2.selectDomain")}`);
      } else {
        const phoneForm = {
          company_domain: value
        };
        await getCompanyDomain(phoneForm).then((res) => {
          if (res.data.code === 0 && !res.data.data) {
            return Promise.reject(i18n2.global.t("v2.cpmpanyNotFound"));
          }
        });
      }
      return Promise.resolve();
    };
    const state = reactive({
      i18nText:{
        welconme: i18n2.global.t("iframe.welconme"),
        goolgeSsoLogin: i18n2.global.t("v2.goolgeSsoLogin"),
        selectDomain: i18n2.global.t("v2.selectDomain"),
        signin: i18n2.global.t("iframe.signin"),
        back: i18n2.global.t("iframe.back"),
      },
      googleForm: {
        company_domain: ""
      },
      loginLoad: false,
      hasHistory: false,
      rules: {
        company_domain: [
          {
            validator: validePhone,
            trigger: "blur"
          }
        ]
      },
      serviceAddress: '',
      serviceAddressList: [
        { id: 1, value: 'all', label: 'APAC', title: 'Asia Pacific' },
        { id: 2, value: 'https://chl-nxlink.nxcloud.com', label: 'AMER', title: 'North, Central and South America' },
        // { id: 3, value: 'https://chl-test.nxcloud.com', label: 'CHLTest', title: 'CHLTest' },
        // { id: 4, value: 'https://dev2025.nxlink.ai', label: 'SZTest', title: 'SZTest' },
        // { id: 5, value: 'https://szcc.nxcloud.com', label: 'SZDev', title: 'SZDev' },
        // { id: 6, value: 'https://nxlink-pre.nxcloud.com', label: 'SZPre', title: 'SZPre' },
        // { id: 7, value: 'https://test-nxlink.nxcloud.com', label: 'test', title: 'test' },
      ],

    });
    
    onMounted(async () => {
      chrome.runtime.onMessage.addListener(handleMessage);
      state.googleForm.company_domain = localStorage.getItem("company_domain") || "";
      state.hasHistory = window.history.length > 0;
      state.serviceAddress = localStorage.getItem('serviceAddress');
      windowId = await getPopupWindowId();
    });
    function handleMessage(data, sender, sendResponse) {
      if (sender.id !== chrome.runtime.id || sender.tab || data.windowId !== windowId) return;
      if (data.active === 'BackToPop_Login') {
        if (data.info?.content?.loginMethod === 1) sendResponse({ received: true });
        else void router.replace("/iframe_login");
      } else if (data.active === 'BackToPop_SSOToken') {
        if (!ssoAttempt || ssoAttempt.id !== data.attemptId || getServiceOrigin() !== ssoAttempt.origin) return;
        ssoAttempt = null;
        if (data.info?.token && !localStorage.getItem('iframe_token')) {
          setExtensionSession(data.info.token, 'sso');
          void router.replace("/nxcc");
        } else if (data.info?.error) {
          message.error(i18n2.global.t("v2.accountNotFounnd"));
        }
        sendResponse({ received: true });
      }
    }
    async function submitGoogleLogin() {
      if (disposed || openingAuthorization) return;
      openingAuthorization = true;
      const origin = getServiceOrigin();
      try {
        await formRef.value.validate();
        if (disposed || origin !== getServiceOrigin()) return;
        const userAgent = await getBrowserInfo();
        if (disposed || origin !== getServiceOrigin()) return;
        const deviceId = localStorage.getItem("devicesUuid") || uuidv4();
        localStorage.setItem("devicesUuid", deviceId);
        const companyDomain = state.googleForm.company_domain;
        localStorage.setItem("company_domain", companyDomain);
        const url = new URL(process.env.VUE_APP_BASE_PLAT_PREFIX + '/sso/login', origin);
        url.search = new URLSearchParams({
          company_domain: companyDomain,
          isFrame: "1",
          redirect_url: chrome.runtime.getURL('popup.html') + '#/iframe_redirect',
          device_type: userAgent.deviceType,
          device_unique_identification: deviceId,
          device_name: userAgent.name,
          device_version: userAgent.version,
        });
        const attempt = { id: crypto.randomUUID(), origin };
        ssoAttempt = attempt;
        const opened = await notifyBackground({ active: 'startSso', url: url.href, attemptId: attempt.id });
        if (!opened && !disposed && ssoAttempt === attempt) {
          ssoAttempt = null;
          message.error(i18n2.global.t("extensionEntry.sessionError"));
        }
      } catch (error) {
        if (!disposed && !error?.errorFields) message.error(i18n2.global.t("extensionEntry.sessionError"));
      } finally {
        openingAuthorization = false;
      }
    }

    function cancelAttempt() {
      if (!ssoAttempt) return;
      void notifyBackground({ active: 'cancelSso', attemptId: ssoAttempt.id });
      ssoAttempt = null;
    }

    const handleServiceAddress = (value) => {
      state.serviceAddress = value
      localStorage.setItem('serviceAddress', value)
      chrome.storage.local.set({ ['serviceAddress']: value });
      cancelAttempt();
    };

    const goBack = () => {
      router.go(-1)
    }
   
    onBeforeUnmount(() => {
      disposed = true;
      chrome.runtime.onMessage.removeListener(handleMessage);
      cancelAttempt();
    });

    return {
      ...toRefs(state),
      formRef,
      i18n2,
      submitGoogleLogin,
      handleServiceAddress,
      goBack
    };
  }
});
</script>
<style lang="less">
.account-addon-gg {
  .ant-form-item-explain-error {
    font-size: 12px;
  }
  .ant-input-group-addon {
    img {
      width: 18px;
    }
  }
}
.toBack{
  position: absolute;
  top: 15px;
  left: 15px;
  filter: grayscale(1);
  img{
    width: 20px;
  }
}
.iframe_google_content{
  .chooseServiceAddress{
    margin: 0 0 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #222;
    img{
      width: 15px;
    }
    .ant-select-selector{
      padding: 0 15px 0 5px !important;
    }
  }
}
</style>
