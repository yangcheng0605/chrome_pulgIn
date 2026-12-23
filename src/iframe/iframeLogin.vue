<template>
  <div class="mobile-box-login">
    <MfaLogin ref="mfaLogin" />
    <div class="mobile-box-row">
      <div class="mobile-box-dial-login">
        <div class="box-linear">
          <img src="./img/logo.png" alt="">
          <p>Welcome to NXLink! 👋</p>
        </div>
        <div class="box-right">
          <div class="box-right-main box-right-login">
            <div class="box-right-tab">
              <div
                :class="activeKey ? 'active border-right' : ''"
                >
                <!-- @click="mainLogin" -->
              {{ i18nText.emaiAccount }}
              </div>
              <!-- <span class="box-right-devider"></span>
              <div
                :class="!activeKey ? 'active border-left' : ''"
                @click="childLogin"
              >
              {{i18nText.loginPhone}}
              </div> -->
            </div>
            <div class="login-info">
              <a-form ref="formRef" :model="formState" :rules="rule">
                <a-form-item
                  v-if="activeKey"
                  ref="email"
                  name="email"
                  class="account-addon"
                >
                  <a-input
                    v-model:value="formState.email"
                    :placeholder="i18nText.inputTip + i18nText.email"
                    autoComplete="off"
                    @pressEnter="submitLogin"
                  >
                    <template #addonBefore>
                      <img src="./img/loginAccount.svg" />
                    </template>
                  </a-input>
                </a-form-item>
                <!-- <a-form-item v-if="!activeKey" ref="phone" name="phone">
                  <a-space direction="vertical" style="width: 100%">
                    <a-input
                      v-model:value="formState.phone"
                      :placeholder="i18nText.inputTip + i18nText.phone"
                      class="phoneInput"
                    >
                      <template #addonBefore>
                        <a-select
                          style="width: 68px"
                          v-model:value="regionCode"
                          show-search
                          @change="changeRegion"
                          :options="regionOptions"
                          :filter-option="filterOption"
                          optionLabelProp="labelProp"
                          :fieldNames="{
                            label: 'extendLabel',
                            value: 'extendValue'
                          }"
                          :virtual="false"
                          :showArrow="true"
                          listHeight="200"
                          :dropdownMatchSelectWidth="false"
                          :suffixIcon="getSuffixIcon()"
                        >
                        </a-select>
                      </template>
                    </a-input>
                  </a-space>
                </a-form-item> -->
                <a-form-item
                  ref="password"
                  name="password"
                  class="login-password account-addon"
                >
                  <a-input-password
                    v-if="activeKey"
                    v-model:value="formState.password"
                    :placeholder="i18nText.inputTip + i18nText.password"
                    @pressEnter="submitLogin"
                  >
                    <template #addonBefore>
                      <img src="./img/loginPw.svg" />
                    </template>
                  </a-input-password>
                  <a-input-password
                    v-else
                    v-model:value="formState.password"
                    :placeholder="i18nText.inputTip + i18nText.password"
                    @pressEnter="submitLogin"
                    class="phonePwd"
                  >
                  </a-input-password>
                </a-form-item>
                <a-form-item
                  v-if="showImage"
                  ref="verifyCode"
                  name="verifyCode"
                >
                  <a-row :gutter="24" style="margin-right: 0">
                    <a-col :span="16">
                      <a-input
                        v-model:value="formState.verifyCode"
                        :placeholder="i18nText.inputTip + i18nText.verification"
                        autoComplete="off"
                        style="height: 38px"
                        @pressEnter="submitLogin"
                    /></a-col>
                    <a-col
                      :span="8"
                      style="border: 1px solid #e8eae9; border-radius: 8px"
                    >
                      <a-image
                        :height="44"
                        src=""
                        :fallback="imageData"
                        @click="getImageVerify"
                        class="verify-img"
                      />
                    </a-col>
                  </a-row>
                  <div
                    class="ant-form-item-explain ant-form-item-explain-error"
                    v-show="yzmErro"
                  >
                    {{ yzmErro }}
                  </div>
                </a-form-item>
              </a-form>
            </div>
            <a-button
              type="primary"
              class="submitLogin"
              @click="submitLogin"
              :loading="loginLoad"
              >{{i18nText.signin}}</a-button
            >
            <div class="chooseServiceAddress">
              <!--  -->
              <img
                src="./img/earth.png"
              />
              <a-select
                v-model:value="serviceAddress"
                :disabled="loginLoad"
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
                :title="item.title"
              >
              <!-- <a-tooltip placement="rightBottom"> -->
                <!-- <template #title>
                  <span>{{item.tilte}}</span>
                </template> -->
                {{ item.label }}
              <!-- </a-tooltip> -->
                
              </a-select-option>
              </a-select>
            </div>
            <a-divider class="google_divider" >OR</a-divider>
            <a-button
              class="google_btn"
              :disabled="loginLoad"
              @click="toGoogleLogin"
            >
              <img
                src="./img/google.svg"
                alt=""
                class="display_inblock"
                style="margin-right: 8px"
              />
              <span class="display_inblock">{{ i18nText.goolgeSsoLogin }}</span>
            </a-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<script>
import {
  defineComponent,
  onMounted,
  reactive,
  ref,
  toRefs,
  getCurrentInstance,
  onBeforeUnmount,
  nextTick
} from "vue";
import MfaLogin from "./mfa/MfaLogin.vue";
import { login, imageVerify, contactVerification } from "./api";
import { patterns, validePassword } from "./utils/pattern.js";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import i18n2 from "./utils/i18n_config.js";
import { CaretDownOutlined } from "@ant-design/icons-vue";
import { getBrowserInfo } from "./utils/test.js";
import { getServiceOrigin, notifyBackground, setExtensionSession } from "./session";
import { v4 as uuidv4 } from 'uuid';

export default defineComponent({
  components:{ MfaLogin, CaretDownOutlined },
  setup() {
    const router = useRouter();
    let disposed = false;
    const formRef = ref();
    const mfaLogin = ref(null);
    const validePhone = async (rule, value) => {
      if (!value) {
        return Promise.reject(
          `${i18n2.global.t("iframe.inputTip")}${i18n2.global.t(
            "iframe.phone"
          )}`
        );
      } else {
        const reg = patterns.number;
        if (!reg.test(value)) {
          return Promise.reject(i18n2.global.t("iframe.verifyPhone"));
        }
        const phoneForm = {
          type: 1,
          contact: state.regionCode + value,
          check_nx_cloud_account: true
        };
        await contactVerification(phoneForm).then((res) => {
          if (res.data.code === 0 && !res.data.data.is_exist) {
            return Promise.reject(i18n2.global.t("iframe.verifyaccount"));
          }
        });
      }
      return Promise.resolve();
    };
    const valideEmail = async (rule, value) => {
      if (!value) {
        return Promise.reject(`${i18n2.global.t("iframe.emailValid")}`);
      } else {
        const params = {
          contact: value,
          type: 2,
          check_account: true
        };
        await contactVerification(params).then((res) => {
          if (res.data.code === 0 && !res.data.data.is_exist) {
            return Promise.reject(i18n2.global.t("iframe.verifyaccount"));
          }
        });
      }
      state.sendBtn = false;
      return Promise.resolve();
    };
    const state = reactive({
      i18nText:{
        emaiAccount: i18n2.global.t("iframe.emaiAccount"),
        loginPhone: i18n2.global.t("iframe.loginPhone"),
        inputTip: i18n2.global.t("iframe.inputTip"),
        email: i18n2.global.t("iframe.email"),
        phone: i18n2.global.t("iframe.phone"),
        password: i18n2.global.t("iframe.password"),
        verification: i18n2.global.t("iframe.verification"),
        signin: i18n2.global.t("iframe.signin"),
        verifyPhone: i18n2.global.t("iframe.verifyPhone"),
        verifyaccount: i18n2.global.t("iframe.verifyaccount"),
        emailValid: i18n2.global.t("iframe.emailValid"),
        goolgeSsoLogin: i18n2.global.t("v2.goolgeSsoLogin")
      },
      activeKey: true,
      imageKey: "",
      imageData:
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMIAAADDCAYAAADQvc6UAAABRWlDQ1BJQ0MgUHJvZmlsZQAAKJFjYGASSSwoyGFhYGDIzSspCnJ3UoiIjFJgf8LAwSDCIMogwMCcmFxc4BgQ4ANUwgCjUcG3awyMIPqyLsis7PPOq3QdDFcvjV3jOD1boQVTPQrgSkktTgbSf4A4LbmgqISBgTEFyFYuLykAsTuAbJEioKOA7DkgdjqEvQHEToKwj4DVhAQ5A9k3gGyB5IxEoBmML4BsnSQk8XQkNtReEOBxcfXxUQg1Mjc0dyHgXNJBSWpFCYh2zi+oLMpMzyhRcASGUqqCZ16yno6CkYGRAQMDKMwhqj/fAIcloxgHQqxAjIHBEugw5sUIsSQpBobtQPdLciLEVJYzMPBHMDBsayhILEqEO4DxG0txmrERhM29nYGBddr//5/DGRjYNRkY/l7////39v///y4Dmn+LgeHANwDrkl1AuO+pmgAAADhlWElmTU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAAqACAAQAAAABAAAAwqADAAQAAAABAAAAwwAAAAD9b/HnAAAHlklEQVR4Ae3dP3PTWBSGcbGzM6GCKqlIBRV0dHRJFarQ0eUT8LH4BnRU0NHR0UEFVdIlFRV7TzRksomPY8uykTk/zewQfKw/9znv4yvJynLv4uLiV2dBoDiBf4qP3/ARuCRABEFAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghggQAQZQKAnYEaQBAQaASKIAQJEkAEEegJmBElAoBEgghgg0Aj8i0JO4OzsrPv69Wv+hi2qPHr0qNvf39+iI97soRIh4f3z58/u7du3SXX7Xt7Z2enevHmzfQe+oSN2apSAPj09TSrb+XKI/f379+08+A0cNRE2ANkupk+ACNPvkSPcAAEibACyXUyfABGm3yNHuAECRNgAZLuYPgEirKlHu7u7XdyytGwHAd8jjNyng4OD7vnz51dbPT8/7z58+NB9+/bt6jU/TI+AGWHEnrx48eJ/EsSmHzx40L18+fLyzxF3ZVMjEyDCiEDjMYZZS5wiPXnyZFbJaxMhQIQRGzHvWR7XCyOCXsOmiDAi1HmPMMQjDpbpEiDCiL358eNHurW/5SnWdIBbXiDCiA38/Pnzrce2YyZ4//59F3ePLNMl4PbpiL2J0L979+7yDtHDhw8vtzzvdGnEXdvUigSIsCLAWavHp/+qM0BcXMd/q25n1vF57TYBp0a3mUzilePj4+7k5KSLb6gt6ydAhPUzXnoPR0dHl79WGTNCfBnn1uvSCJdegQhLI1vvCk+fPu2ePXt2tZOYEV6/fn31dz+shwAR1sP1cqvLntbEN9MxA9xcYjsxS1jWR4AIa2Ibzx0tc44fYX/16lV6NDFLXH+YL32jwiACRBiEbf5KcXoTIsQSpzXx4N28Ja4BQoK7rgXiydbHjx/P25TaQAJEGAguWy0+2Q8PD6/Ki4R8EVl+bzBOnZY95fq9rj9zAkTI2SxdidBHqG9+skdw43borCXO/ZcJdraPWdv22uIEiLA4q7nvvCug8WTqzQveOH26fodo7g6uFe/a17W3+nFBAkRYENRdb1vkkz1CH9cPsVy/jrhr27PqMYvENYNlHAIesRiBYwRy0V+8iXP8+/fvX11Mr7L7ECueb/r48eMqm7FuI2BGWDEG8cm+7G3NEOfmdcTQw4h9/55lhm7DekRYKQPZF2ArbXTAyu4kDYB2YxUzwg0gi/41ztHnfQG26HbGel/crVrm7tNY+/1btkOEAZ2M05r4FB7r9GbAIdxaZYrHdOsgJ/wCEQY0J74TmOKnbxxT9n3FgGGWWsVdowHtjt9Nnvf7yQM2aZU/TIAIAxrw6dOnAWtZZcoEnBpNuTuObWMEiLAx1HY0ZQJEmHJ3HNvGCBBhY6jtaMoEiJB0Z29vL6ls58vxPcO8/zfrdo5qvKO+d3Fx8Wu8zf1dW4p/cPzLly/dtv9Ts/EbcvGAHhHyfBIhZ6NSiIBTo0LNNtScABFyNiqFCBChULMNNSdAhJyNSiECRCjUbEPNCRAhZ6NSiAARCjXbUHMCRMjZqBQiQIRCzTbUnAARcjYqhQgQoVCzDTUnQIScjUohAkQo1GxDzQkQIWejUogAEQo121BzAkTI2agUIkCEQs021JwAEXI2KoUIEKFQsw01J0CEnI1KIQJEKNRsQ80JECFno1KIABEKNdtQcwJEyNmoFCJAhELNNtScABFyNiqFCBChULMNNSdAhJyNSiECRCjUbEPNCRAhZ6NSiAARCjXbUHMCRMjZqBQiQIRCzTbUnAARcjYqhQgQoVCzDTUnQIScjUohAkQo1GxDzQkQIWejUogAEQo121BzAkTI2agUIkCEQs021JwAEXI2KoUIEKFQsw01J0CEnI1KIQJEKNRsQ80JECFno1KIABEKNdtQcwJEyNmoFCJAhELNNtScABFyNiqFCBChULMNNSdAhJyNSiECRCjUbEPNCRAhZ6NSiAARCjXbUHMCRMjZqBQiQIRCzTbUnAARcjYqhQgQoVCzDTUnQIScjUohAkQo1GxDzQkQIWejUogAEQo121BzAkTI2agUIkCEQs021JwAEXI2KoUIEKFQsw01J0CEnI1KIQJEKNRsQ80JECFno1KIABEKNdtQcwJEyNmoFCJAhELNNtScABFyNiqFCBChULMNNSdAhJyNSiEC/wGgKKC4YMA4TAAAAABJRU5ErkJggg==",
      formState: {
        email: "",
        phone: "",
        subName: "",
        password: "",
        verifyCode: ""
      },
      serviceAddressList: [
        { id: 1, value: 'all', label: 'APAC', title: 'Asia Pacific' },
        { id: 2, value: 'https://chl-nxlink.nxcloud.com', label: 'AMER', title: 'North, Central and South America' },
        { id: 3, value: 'https://idn.nxlink.ai', label: 'APAC(IDN)', title: 'public-idn' },
        { id: 4, value: 'https://sit2025.nxlink.ai', label: 'SZTest', title: 'SZTest' },
        { id: 5, value: 'https://dev2025.nxlink.ai', label: 'SZDev', title: 'SZDev' },
        // { id: 6, value: 'https://nxlink-pre.nxcloud.com', label: 'SZPre', title: 'SZPre' },
        // { id: 8, value: 'https://chl-test.nxcloud.com', label: 'CHLTest', title: 'CHLTest' },
      ],
      serviceAddressArr: {
        1: 'all',
        2: 'https://chl-nxlink.nxcloud.com',
        3: 'https://idn.nxlink.ai',
        8: 'https://idn.nxlink.ai',
      },
      loginLoad: false,
      showImage: false,
      yzmErro: "",
      regionCode: 86,
      serviceAddress: 'all',
      rule: {
        phone: [{ validator: validePhone, trigger: "blur" }],
        email: [{ validator: valideEmail, trigger: "blur" }],
        password: [{ validator: validePassword, trigger: "blur" }],
        verifyCode: [
          {
            required: true,
            message: `${i18n2.global.t("iframe.inputTip")}${i18n2.global.t(
              "iframe.verification"
            )}`,
            trigger: "blur"
          }
        ]
      }
    });
    async function handleInit(info) {
      const content = info?.type === 'init' && info.content;
      if (!content || disposed || state.loginLoad || router.currentRoute.value.path === '/nxcc') return;
      if (localStorage.getItem("iframe_token")) return router.replace("/nxcc");
      const requestedService = content.service ?? 1;
      const service = requestedService === 8 || requestedService === '8' ? 3 : requestedService;
      if (!Object.prototype.hasOwnProperty.call(state.serviceAddressArr, service)) return;
      handleServiceAddress(state.serviceAddressArr[service]);
      if (content.loginMethod === 1) return toGoogleLogin();
      if (typeof content.email !== 'string' || !content.email ||
          typeof content.password !== 'string' || !content.password) return;
      state.activeKey = true;
      state.formState.email = content.email;
      state.formState.password = content.password;
      await nextTick();
      await submitLogin(true);
      state.formState.password = "";
    }

    function handleMessage(data, sender, sendResponse) {
      if (sender.id !== chrome.runtime.id || sender.tab) return;
      if (data.active === 'BackToPop_Login') {
        if (localStorage.getItem('iframe_token') || state.loginLoad) return;
        void handleInit(data.info);
        sendResponse({ received: true });
      } else if (data.active === 'getActiveTab') {
        localStorage.setItem("pageInfo", JSON.stringify(data.info));
      }
    }

    onMounted(async () => {
      chrome.runtime.onMessage.addListener(handleMessage);
      state.serviceAddress = localStorage.getItem('serviceAddress') || 'all';
      state.formState.email = localStorage.getItem('emailAccount') || '';
      if (localStorage.getItem("iframe_token")) {
        void router.replace("/nxcc");
        return;
      }
      const reply = await notifyBackground({ active: 'loginPopupLoaded' });
      if (!disposed) {
        if (reply?.pageInfo) localStorage.setItem("pageInfo", JSON.stringify(reply.pageInfo));
        if (reply?.init) void handleInit(reply.init);
        getImageVerify();
      }
    });
    onBeforeUnmount(() => {
      disposed = true;
      chrome.runtime.onMessage.removeListener(handleMessage);
    });

    function mainLogin() {
      state.activeKey = true;
      formRef.value.resetFields();
    }
    function childLogin() {
      state.activeKey = false;
      formRef.value.resetFields();
    }
    async function submitLogin(fromWeb = false) {
      if (disposed || state.loginLoad || localStorage.getItem('iframe_token')) return;
      state.loginLoad = true;
      const origin = getServiceOrigin();
      try {
        await formRef.value.validate();
        if (disposed || getServiceOrigin() !== origin) return;
        const userAgent = await getBrowserInfo();
        if (disposed || getServiceOrigin() !== origin || localStorage.getItem("iframe_token")) return;
        const deviceId = localStorage.getItem("devicesUuid") || uuidv4();
        localStorage.setItem("devicesUuid", deviceId);
        const account = state.activeKey ? { loginMethod: 0, email: state.formState.email } :
          { loginMethod: 1, phone: state.regionCode + state.formState.phone };
        const response = await mfaLogin.value.authenticate(() => login({
          ...account,
          password: state.formState.password,
          graphVerificationCode: state.formState.verifyCode,
          key: state.imageKey,
          deviceType: userAgent.deviceType,
          deviceUniqueIdentification: deviceId,
          deviceName: userAgent.name,
          deviceVersion: userAgent.version,
        }));
        if (!response) return;
        const result = response.data;
        if (disposed || getServiceOrigin() !== origin || localStorage.getItem('iframe_token')) return;
        const code = result?.code;
        if (code !== 0 || !result?.data?.token) {
          message.error(result?.msg || result?.message || 'System error');
          if ([12036, 12037].includes(code)) state.showImage = true;
          if ([12038, 12043].includes(code)) getImageVerify();
          return;
        }
        state.yzmErro = "";
        localStorage.setItem("emailAccount", account.email || "");
        setExtensionSession(result.data.token, 'password', fromWeb === true);
        await router.replace("/nxcc");
      } catch (error) {
        if (!disposed && !error?.errorFields) message.error('System error');
      } finally {
        if (!disposed) state.loginLoad = false;
      }
    }
    const toGoogleLogin = () => {
      router.push({
        path: "/iframe_google"
      });
    };
    // // 获取图形验证码
    const getImageVerify = () => {
      imageVerify().then((res) => {
        if (res.data.code === 0) {
          state.imageData = res.data.data.image;
          state.imageKey = res.data.data.key;
        } else {
          message.error(res.data.msg || res.data.message || 'system err');
        }
      });
    };
    const handleServiceAddress = (value) => {
      state.serviceAddress = value
      localStorage.setItem('serviceAddress', value)
      chrome.storage.local.set({ ['serviceAddress']: value });
    };
    const changeRegion = (value) => {
      formRef.value.clearValidate("phone");
      formRef.value.validateFields("phone");
    };
    return {
      ...toRefs(state),
      i18n2,
      formRef,
      mfaLogin,
      mainLogin,
      childLogin,
      submitLogin,
      changeRegion,
      toGoogleLogin,
      getImageVerify,
      handleServiceAddress
    };
  }
});
</script>

<style lang="less">
.mobile-box-login {
  width: 100%;
  height: 100%;
  // margin-top: -50px;
  .box-linear {
    width: 100%;
    // height: 100px;
    background: linear-gradient(180deg, #d3ffee 0%, #ffffff 100%);
    font-weight: 600;
    font-size: 16px;
    color: #000;
    line-height: 19px;
    text-align: center;
    padding: 32px 0 25px;
    img{
      width: 32px;
      height: 32px;
      margin-bottom: 16px;
    }
    p{
      margin: 0;
    }
  }

  .submitLogin {
    width: 100%;
    height: 36px;
    font-size: 12px;
    margin-top: 2px;
    border-radius: 8px;
    background: #00a062;
  }

  .submitLogin.ant-btn-primary[disabled] {
    background: #00a062;
    border: none;
    color: #ffffff;
    opacity: 0.5;
  }
  .box-right {
    flex: 1;
    justify-content: center;
    align-items: center;
    display: flex;
    width: 100%;
    padding: 15px;
    background-color: #ffffff;
    box-sizing: border-box;
    .box-right-main {
      width: 100%;
      .cc-logo {
        width: 130px;
        display: block;
        margin-bottom: 60px;
      }
      .box-right-tab {
        text-align: left;
        cursor: pointer;
        width: 100%;
        // height: 48px;
        color: #bfbfbf;
        font-size: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 16px;
        .box-right-devider {
          width: 1px;
          height: 12px;
          display: inline;
          background-color: #d9d9d9;
          margin: 0 16px;
        }
        .active {
          font-weight: 500;
          color: #000000;
        }
      }
    }
  }
  .login-info {
    .ant-form-item{
      margin-bottom: 14px;
    }
    .ant-input-group {
      height: 38px;
      border: 1px solid #e4e7e9;
      border-radius: 12px;
      overflow: hidden;
      .ant-input {
        height: 100%;
        border: none;
      }
      .ant-input-affix-wrapper {
        height: 100%;
        border: none;
      }
      .ant-input-group-addon {
        border: none;
      }
    }
    .phonePwd {
      height: 38px;
      border: 1px solid #e4e7e9;
      border-radius: 12px;
    }
  }
  .verify-img {
    // margin-top: 5px;
  }
}
.account-addon {
  .ant-input {
    font-size: 12px;
  }
  .ant-input-group-addon {
    img {
      width: 18px;
    }
  }
}
.google_btn {
  width: 100%;
  height: 36px;
  color: #666666;
  font-size: 12px;
  background-color: #e7f7f1;
  border-radius: 8px;
  border: none;
  img{
    vertical-align: sub;
  }
}
.google_btn:hover {
  background-color: #e7f7f1;
  color: #666666;
}
.chooseServiceAddress{
  margin: 15px 0 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #222;
  img{
    width: 15px;
  }
  .ant-select-selector{
    padding: 0 20px 0 15px !important;
  }
}
.google_divider {
  .ant-divider-inner-text {
    color: #999999;
    font-size: 12px;
  }
}
// 媒体查询
@media screen and (min-width: 501px) {
  /* 在屏幕宽度大于 500px 时应用的样式 */
  .mobile-box-login {
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    background-color: #ffffff;
  }
  .mobile-box-row {
    width: 256px;
    height: 460px;
    margin: 0 auto;
    position: relative;
  }
  .mobile-box-dial-login {
    border-radius: 8px 8px 0 0;
    width: 100%;
    height: 100%;
  }
}
.ant-btn-primary:not(:disabled):active,
.ant-btn-primary:not(:disabled):hover{
  background: #00a062;
}
</style>
