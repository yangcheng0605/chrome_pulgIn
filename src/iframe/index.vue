<template>
  <div class="mobile-box" :inert="switchingTeam" :aria-busy="switchingTeam">
    <div
      class="offline"
      v-if="isOffline && tabId == 1"
      @click.stop="reRegistration"
    >
      <div class="off_tent">
        <div>
          <span>{{ i18nText.offline_hint }}</span>
          <span>{{ i18nText.offline_hint2 }}</span>
          <span class="toDevice" @click.stop="toDevice">{{
            i18nText.equementManager
          }}</span>
          <span>{{ i18nText.offline_hint3 }}</span>
          <img src="./setting/img/online.svg" class="equipment_online" alt="" />
          <span>{{ i18nText.offline_hint4 }}</span>
        </div>
        <RedoOutlined />
      </div>
    </div>
    <div class="mobile-box-row">
      <div class="mobile-box-dial" v-show="tabId == 1">
        <div class="mobile-head">
          <div class="system_change_mobile">
            <div
              class="mobile-status"
              style="margin-right: 12px"
              :class="
                callStatus == -1 ? 'mobile-status-fail' : 'mobile-status-sus'
              "
            >
              <img src="./img/int.svg" alt="" v-show="callStatus == null" />
              <img src="./img/sus.svg" alt="" v-show="callStatus == 4" />
              <img src="./img/warn.svg" alt="" v-show="callStatus == -1" />
            </div>
            <div class="mobile-change-status" v-if="!isOffline">
              <a-dropdown
                :overlayStyle="{
                  backgroundColor: '#ffffff',
                  borderRadius: '4px',
                  textAlign: 'left',
                }"
                placement="bottom"
                :getPopupContainer="(triggerNode) => triggerNode.parentNode"
                :disabled="isMic ? false : true"
              >
                <div class="diar_change diar_change_rel">
                  <a-badge
                    v-if="nowSeatStatus == 67 && inacw == false"
                    status="success"
                    :text="statusName"
                  />
                  <a-badge
                    v-else-if="nowSeatStatus == 66 && inacw == false"
                    status="error"
                    :text="statusName"
                  />
                  <a-badge
                    v-else-if="inacw == true"
                    status="processing"
                    :text="statusName"
                  />
                  <a-badge v-else status="warning" :text="statusName" />
                  <!-- <i
                    class="iconfont icon-xiajiantou cloud-icon"
                    style="padding-right: 0; color: #333; margin-left: 4px"
                  ></i> -->
                  <DownOutlined />
                  <img src="./img/frame.png" alt="" class="frame_img" />
                </div>
                <template #overlay>
                  <a-menu class="diar_change">
                    <a-menu-item v-for="item of dliarStatus" :key="item.id">
                      <a @click="() => changeSipStatu(item.id, 1)">
                        <a-badge :status="item.color" />
                        {{ item.value }}
                      </a>
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </div>
          </div>
          <div class="system_change_mobile">
            <div class="volumeSet" @click="volumeVisible = true">
              <img src="./img/volume.svg" width="22" height="23" />
            </div>
            <a-dropdown
              :overlayStyle="{
                width: '120px',
                backgroundColor: '#fff',
                borderRadius: '4px',
              }"
              placement="bottom"
              :getPopupContainer="(triggerNode) => triggerNode.parentNode"
            >
              <img src="./img/lang.svg" width="20" height="20" />
              <template #overlay>
                <a-menu>
                  <a-menu-item
                    v-for="item of langOptions"
                    :key="item.value"
                    :style="
                      item.value === lang ? { background: '#ebf8f3' } : {}
                    "
                  >
                    <a
                      :style="item.value === lang ? { color: '#33a05c' } : {}"
                      @click="langSwitch(item.value)"
                      >{{ item.label }}</a
                    >
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </div>
        <!-- 进行中且订阅的任务 -->
        <div class="mobile-iframe-task" v-if="aiTaskList.length > 0">
          <a-select
            v-model:value="taskValue"
            mode="multiple"
            style="width: 100%"
            placeholder="Select Item..."
            max-tag-count="responsive"
          >
            <template #removeIcon></template>
            <a-select-option
              v-for="item in aiTaskList"
              :key="item.taskID"
              :value="item.taskID"
              style="font-size: 12px"
              disabled
            >
              {{ item.taskName }}
            </a-select-option>
          </a-select>
        </div>
        <div :class="['mobile-iframe-option', isOffline ? 'filterBlur' : '']">
          <div class="mobile-external">
            <a-input-group compact>
              <!-- 路由呼出 -->
              <a-select
                v-model:value="routerNumberId"
                showSearch
                :placeholder="i18nText.pleaseSlecectRouter"
                @change="changeRouters"
                :dropdownMatchSelectWidth="false"
                style="width: 45%; font-size: 12px"
              >
                <a-select-option
                  v-for="item in externalList"
                  :key="item.routerId"
                  :value="item.routerId"
                  style="font-size: 12px"
                >
                  {{
                    item.routerName == null
                      ? i18nText.defaultRouter
                      : item.routerName
                  }}
                </a-select-option>
              </a-select>
              <!-- did号码 -->
              <a-select
                v-model:value="external.number"
                showSearch
                :placeholder="placeHolderTxt"
                :filter-option="false"
                @change="changeExternal"
                @focus="getExternalNumber"
                :disabled="isMic && routerNumberId == '0' ? false : true"
                :dropdownMatchSelectWidth="false"
                style="width: 55%; font-size: 12px"
              >
                <a-select-option
                  v-for="item in defaultRouterList"
                  :key="item.id"
                  :label="`${item.number}`"
                  :value="item.id"
                  style="font-size: 12px"
                >
                  {{ item.number
                  }}{{
                    item.remark != null && item.remark != ""
                      ? "-" + item.remark
                      : ""
                  }}
                </a-select-option>
              </a-select>
            </a-input-group>
          </div>
        </div>
        <div :class="['mobile-dial-number', isOffline ? 'filterBlur' : '']">
          <a-input-group compact class="mobile-dial-compact">
            <a-select
              v-model:value="callCountry"
              :placeholder="i18nText.countryCode"
              showSearch
              allowClear
              class="number-country"
              style="width: 45%; height: 32px; font-size: 12px"
              @change="changeCallCountry"
              @focus="getCountry"
              :disabled="isMic ? false : true"
            >
              <a-select-option
                v-for="item in openCountryList"
                :key="item.code"
                :value="item.code"
              >
                {{ `+${item.code} - ${item.iso2}` }}
              </a-select-option>
            </a-select>
            <a-input
              ref="numberRef"
              v-model:value="numberText"
              @input="phoneInputChange"
              :disabled="isMic ? false : true"
              id="callPhoneId"
              style="width: 55%; height: 32px"
              :maxlength="20"
            />
            <!-- @keydown.enter="callPhone" -->
          </a-input-group>
          <div class="number-pad">
            <a-row :gutter="15" class="numberRow">
              <div class="isMic" v-show="!isMic" @click="openMic"></div>
              <a-col :span="8" v-for="(item, index) in numberJson" :key="index">
                <div
                  class="mobile-number-circle"
                  @click="clickKeyBoardNumberKey(item.number)"
                >
                  <div class="number-content">
                    <h3>{{ item.number }}</h3>
                  </div>
                </div>
              </a-col>
              <a-col :span="8"></a-col>
              <a-col :span="8">
                <div class="mobile-call-button" @click="callPhone">
                  <img src="./img/call_out.svg" alt="" />
                </div>
              </a-col>
              <a-col :span="8">
                <div class="mobile-delete-button">
                  <a-button class="delete-number" @click="deleteNumber">
                  </a-button>
                </div>
              </a-col>
            </a-row>
          </div>
        </div>
      </div>
      <div class="mobile-tab" v-if="!isSeaEnvTab">
        <div
          class="mobile-list"
          v-for="item in tabList"
          :key="item.id"
          @click="handleTab(item.id, item.path)"
        >
          <img :src="item.icon" alt="" v-show="tabId != item.id" />
          <img :src="item.iconAct" alt="" v-show="tabId == item.id" />
        </div>
        <!-- <div class="mobile-list" @click="openOut">
          <img src="./img/icon_log.svg" alt="" />
        </div> -->
      </div>
      <div class="mobile-tab" v-if="isSeaEnvTab">
        <div
          class="mobile-list"
          v-for="item in tabListIdn"
          :key="item.id"
          @click="handleTab(item.id, item.path)"
        >
          <img :src="item.icon" alt="" v-show="tabId != item.id" />
          <img :src="item.iconAct" alt="" v-show="tabId == item.id" />
        </div>
        <div class="mobile-list" @click="openOut">
          <img src="./img/icon_log.svg" alt="" />
        </div>
      </div>
      <div class="mobileCalling" v-show="openCalling">
        <MobileCalling />
      </div>
      <!-- 通话记录 -->
      <div class="callLogs" v-show="tabId == 2">
        <CallLog ref="callRecordRef" />
      </div>
    </div>
    <!-- 坐席监控 -->
    <div class="monitor" v-show="tabId == 3">
      <Monitor ref="monitorRef" />
    </div>
    <!-- 设置 -->
    <div class="setting" v-show="tabId == 4">
      <Setting :team-api="session.teamApi" :switch-team="session.switchTeam"
        :user-info="session.userInfo" :team-call-blocked="teamCallBlocked" />
    </div>
    <!-- <div @click="sendInfo">长连接发送消息</div> -->
  </div>
  <a-modal
    v-model:visible="dialogVisible"
    :title="i18nText.hint"
    width="400px"
    class="loginout"
    :maskClosable="true"
  >
    <span>{{ i18nText.logoutTip }}</span>
    <template #footer>
      <a-button @click="dialogVisible = false">{{ i18nText.cancel }}</a-button>
      <a-button type="primary" @click="loginOut">
        {{ i18nText.confirm }}
      </a-button>
    </template>
  </a-modal>
  <a-modal
    v-model:visible="volumeVisible"
    :maskClosable="false"
    :footer="null"
    class="volumeWidth"
  >
    <div class="volumeTitle">{{ i18nText.hintVolume }}</div>
    <div class="sliderContent">
      <a-slider
        class="playSlider"
        v-model:value="playVolume"
        :tip-formatter="formatter"
        :step="10"
        @change="(e) => setVolumes(e, 1)"
      />
      <span>{{ playVolume }}%</span>
    </div>
    <div class="volumeTitle volumeTitleTop">{{ i18nText.callVolume }}</div>
    <div class="sliderContent">
      <a-slider
        class="callSlider"
        v-model:value="callVolume"
        :tip-formatter="formatter"
        :step="10"
        @change="(e) => setVolumes(e, 2)"
      />
      <span>{{ callVolume }}%</span>
    </div>
  </a-modal>
  <!-- 订阅成功全局提示 -->
  <a-alert
    class="successTips"
    v-if="globalTips"
    :message="globalTxt"
    type="success"
    show-icon
    closable
    @close="onCloseGlobal"
  />
  <!-- 响铃需要的标签 -->
  <audio
    style="display: none"
    preload="auto"
    autoplay
    id="remoteAudio"
    controls
  ></audio>
  <audio
    style="display: none"
    preload="auto"
    autoplay
    id="playAudio"
    controls
  ></audio>
</template>
<script>
import {
  computed,
  defineComponent,
  nextTick,
  onMounted,
  getCurrentInstance,
  reactive,
  ref,
  toRefs,
  toRaw,
  watch,
  onBeforeUnmount,
} from "vue";
import {
  changeSeatStatus,
  getDidExternal,
  getOpenCountry,
  getLogInfo,
  exitLogin,
  switchLanguage,
  getSpeechTime,
  getActivityInfo,
  queryActivityInfo,
  checkToken,
  putAftCallTims,
  loginNotice,
  logoutNotice,
  getDesensitize,
  getDesensitizeNumber,
  postCallMonitor,
  tasklist,
  getAgentDidNumber,
  getContextInfo
} from "./api";
import MobileCalling from "./mobileCalling.vue";
import CallLog from "./callLogs.vue";
import NxwCall from "./utils/nxwebrtc";
import Setting from "./setting/index.vue";
import Monitor from "./monitor/index.vue";
import { resetLegacyState, state } from "./utils/state";
import { useRouter } from "vue-router";
import { clearExtensionSession, currentIdentity, isCurrentIdentity, isInvalidSession, notifyBackground } from "./session";
import { disconnectPhone } from "./omni/voice/utils/transportShutdown.mjs";
import md5 from "js-md5";
import common from "./utils/common";
import dayjs, { locale } from "dayjs";
import utc from "dayjs/plugin/utc";
dayjs.extend(utc);
import "./index.less";
import { message } from "ant-design-vue";
import { DownOutlined, RedoOutlined } from "@ant-design/icons-vue";
import i18n2 from "./utils/i18n_config.js";
import _ from "lodash";
import { getIframeUtc } from "./utils/timeZone.js";
import {
  connectWebSocket,
  sendWebSocketMessage,
  closeSocket,
} from "./utils/socket.js";

message.config({
  maxCount: 1,
});
export default defineComponent({
  name: "iframeTest",
  components: {
    MobileCalling,
    CallLog,
    Setting,
    RedoOutlined,
    DownOutlined,
    Monitor,
  },
  inheritAttrs: false,
  props: { session: { type: Object, required: true }, switchingTeam: Boolean },
  setup(props, { expose }) {
    const router = useRouter();
    const { proxy } = getCurrentInstance();
    const identity = currentIdentity();
    resetLegacyState();
    let stopped = false;
    let receivedPageInfo = false;
    let callTimer;
    const isActive = () => !stopped && isCurrentIdentity(identity);
    const pendingDialChecks = ref(0);
    const teamCallBlocked = computed(() => state.openCalling || pendingDialChecks.value > 0 ||
      [0, 1, 2].includes(state.callStatus) || [6, 7, 8, 10].includes(state.nxwcall?.state));
    const canSwitchTeam = () => isActive() && !state.dialogVisible && !teamCallBlocked.value;
    const numberRef = ref();
    const callRecordRef = ref();
    const monitorRef = ref();
    let currentUser = null;
    let backgroundPort = null;
    const dialstate = reactive({
      i18nText: {
        pleaseSlecectRouter: i18n2.global.t("v2.pleaseSlecectRouter"),
        selectDisplayNumber: i18n2.global.t("sip_i.selectDisplayNumber"),
        countryCode: i18n2.global.t("quote.countryCode"),
        hint: i18n2.global.t("agent.hint"),
        logoutTip: i18n2.global.t("sip_i.logoutTip"),
        cancel: i18n2.global.t("head.cancel"),
        confirm: i18n2.global.t("head.confirm"),
        offline_hint: i18n2.global.t("iframe.offline_hint"),
        offline_hint2: i18n2.global.t("iframe.offline_hint2"),
        offline_hint3: i18n2.global.t("iframe.offline_hint3"),
        offline_hint4: i18n2.global.t("iframe.offline_hint4"),
        equementManager: i18n2.global.t("iframe.equementManager"),
        hintVolume: i18n2.global.t("iframe.hintVolume"),
        callVolume: i18n2.global.t("iframe.callVolume"),
        defaultRouter: i18n2.global.t("v6.defaultRouter"),
      },
      tabId: 1,
      openCountryList: [],
      external: {
        number: null,
      },
      externalList: [],
      defaultRouterList: [],
      externalInfo: {},
      timers: null,
      lang: "",
      langOptions: [
        {
          label: i18n2.global.t("iframe.chinese"),
          value: "zh-CN",
        },
        {
          label: "English",
          value: "en-US",
        },
        {
          label: "Español",
          value: "es-MX",
        },
      ],
      statusName: "",
      dialDisabled: null,
      msgAiccInfo: {},
      isHasSip: false,
      isSeaEnvTab: false,
      msgSb: 0,
      msgReq: 0,
      switchVisible: -1,
      busyTimer: null,
      count: 0,
      speechNum: null,
      nowMethod: 0,
      switchs: 0,
      inacw: false,
      hasCallout: false,
      isOffline: false,
      pageInfo: null,
      ivrWebCallbackUrl: null,
    });

    watch(
      () => state.callStatus == 5,
      (val) => {
        setTimeout(() => {
          if (!isActive()) return;
          if (state.callStatus == -1) {
            state.statusTxt = i18n2.global.t("sip_i.reconnecting");
          } else {
            console.log("hangupms", state.callStatus);
            if (state.callStatus != 1) {
              state.statusTxt =
                i18n2.global.t("sip_i.dialer") +
                i18n2.global.t("sip_i.registerSuccessfully");
              state.callStatus = 4;
            }
          }
        }, 800);
      }
    );
    watch(
      () => state.arrangementMsg,
      (val) => {
        if (val != null) {
          if (state.msgDirection == 1) {
            // 呼出
            if (
              val == 1 &&
              state.speechTimeStatus === true &&
              state.nxwcall.confirmTs != null
            ) {
              localStorage.setItem("mStatus", 36);
              dialstate.statusName = i18n2.global.t("monitor.sortOutShow");
              state.afterStartTime = dayjs().unix();
              state.isAfterTimer = 0;
              dialstate.inacw = true;
              sendToWebMessage("agentStatus", {
                nxlinkType: "agentStatus",
                content: {
                  code: 2,
                },
              });
            } else {
              localStorage.setItem("mStatus", state.nowSeatStatus);
              state.callStatus = 4;
              changeSipStatu(state.nowSeatStatus, 1);
              dialstate.inacw = false;
            }
          } else if (state.msgDirection == 0 || state.msgDirection == 2) {
            // 呼入
            if (
              val == 1 &&
              state.speechTimeStatus === true &&
              state.nxwcall.confirmTs != null
            ) {
              localStorage.setItem("mStatus", 36);
              dialstate.statusName = i18n2.global.t("monitor.sortOutShow");
              state.afterStartTime = dayjs().unix();
              state.isAfterTimer = 0;
              dialstate.inacw = true;
              sendToWebMessage("agentStatus", {
                nxlinkType: "agentStatus",
                content: {
                  code: 2,
                },
              });
            } else if (
              val == 1 &&
              state.speechTimeStatus === true &&
              state.nxwcall.confirmTs == null &&
              state.isOrNoAnwser == 0
            ) {
              localStorage.setItem("mStatus", 36);
              dialstate.statusName = i18n2.global.t("monitor.sortOutShow");
              state.afterStartTime = dayjs().unix();
              state.isAfterTimer = 0;
              dialstate.inacw = true;
              sendToWebMessage("agentStatus", {
                nxlinkType: "agentStatus",
                content: {
                  code: 2,
                },
              });
            } else {
              localStorage.setItem("mStatus", state.nowSeatStatus);
              state.callStatus = 4;
              changeSipStatu(state.nowSeatStatus, 1);
              dialstate.inacw = false;
            }
          } else if (val == 1 && state.msgDirection == null) {
            localStorage.setItem("mStatus", 36);
            dialstate.statusName = i18n2.global.t("monitor.sortOutShow");
          }
          state.isOrNoAnwser = null;
        }
        state.arrangementMsg = null;
      }
    );
    watch(
      () => state.getSipMessage,
      (val) => {
        if (val) {
          const { statusNames } = findStatusById(val);
          if (state.statusParameter == 1) {
            state.nowSeatStatus = val;
          }
          dialstate.statusName = statusNames;
          // 是否在整理中，中止掉
          if (state.isAfterTimer == 0 && state.speechTimeStatus == true) {
            state.isAfterTimer = 1;
            dialstate.inacw = false;
            // pustAfterCall();
          }
          localStorage.setItem("mStatus", val);
          localStorage.setItem("isOffline", 2);
          dialstate.isOffline = false;
          // 存储手动切换的状态
          localStorage.setItem("handleStatus", val);
          // 通话中中止五分钟上报状态
          if (val == 3) {
            clearInterval(dialstate.timers);
            dialstate.timers = null;
          } else {
            timeVal();
          }
          dialstate.msgSb = 0;
          // 发送消息给用户
          sendToWebMessage("agentStatus", {
            nxlinkType: "agentStatus",
            content: {
              code: parseInt(val),
            },
          });
          state.getSipMessage = null;
        }
      }
    );
    watch(
      () => state.reloadConnectStatus,
      (val) => {
        if (val) {
          statusGets();
          state.reloadConnectStatus = false;
        }
      }
    );
    watch(
      () => state.tabId,
      (val) => {
        if (val == 1) {
          getSubsList();
        }
      }
    );
    watch(
      () => state.globalTips,
      (val) => {
        if (val == true) {
          getSubsList();
        }
      }
    );
    const handleStorageChange = function (event) {
      if (event.key === "mStatus") {
        if (
          event.newValue == "36" ||
          event.newValue == "2" ||
          event.newValue == "10" ||
          event.newValue == "3"
        ) {
          changeCallTab(event.newValue);
        }
      }
    };
    window.addEventListener("storage", handleStorageChange);
    onMounted(() => {
      dialstate.lang = localStorage.getItem("locale");
      dialstate.nowMethod = props.session.loginMethod === "sso" ? 2 : 1;
      state.userInfo = props.session.userInfo;
      state.textPermision = props.session.textSeat;
      state.voicePermision = props.session.voiceSeat;
      const savedPage = localStorage.getItem("pageInfo");
      if (savedPage) judgmentSeaEnv(JSON.parse(savedPage));
      state.numberText = localStorage.getItem("lasterCallNumber") || "";
      window.addEventListener("keydown", handleKeyDown);
      getregsterInfo();
      initCountry();
      getSpeechTimes();
      getMaskingConfig();
      if (props.session.notifyLegacyLogin) loginNotice({ status: "login-web" });
    });
    const handleKeyDown = (event) => {
      if (event.key === "Enter" && state.tabId === 1) {
        callPhone();
      }
    };
    const handleBackgroundMessage = (data) => {
      if (!isActive()) return;
      switch (data.active) {
        case "BackToPop_Call":
          if (props.switchingTeam) return;
          if (state.callStatus == 4) {
            getNumToCall(data.info.content);
          } else {
            state.hasCallout = true;
            state.calloutInfo = data.info;
          }
          break;
        case "BackToPop_hangup":
          handleCustomerHangup(data.info.content);
          break;
        case "getActiveTab":
          state.pageInfo = data.info;
          localStorage.setItem("pageInfo", JSON.stringify(data.info));
          if (!receivedPageInfo) {
            judgmentSeaEnv(data.info);
            receivedPageInfo = true;
          }
          break;
        case "extension_active":
          extension_activeFun();
          break;
      }
    };
    expose({ handleBackgroundMessage, canSwitchTeam, quiesce });
    // 判断是否为sea环境
    const judgmentSeaEnv = (pageInfo) => {
      console.log("judgmentSeaEnv", pageInfo);
      const fullDomain = (pageInfo && pageInfo.url) || "";
      state.isSeaEnv = fullDomain.includes("sea") ? true : false;
      state.isSeaEnvTab = fullDomain.includes("sea-idn-nxlink") ? true : false;
    };

    const sendToWebMessage = (messageType, message) => {
      void notifyBackground({
        active: "toWebMessage",
        messageType,
        message,
      });
    };
    // 设置音量
    const formatter = (value) => {
      return `${value}%`;
    };
    const setVolumes = (value, type) => {
      const volumes = value / 100;
      if (type == 1) {
        state.nxwcall.setVolumeGainCue(volumes);
        localStorage.setItem("playVolume", value);
      } else {
        state.nxwcall.setVolume(volumes * 2);
        localStorage.setItem("callVolume", value);
      }
    };
    const handleCustomerHangup = (data) => {
      const nowStatus = [0, 1, 2];
      if (data.callId) {
        if (!nowStatus.includes(state.callStatus)) {
          message.warning(i18n2.global.t("v5.hangNowCalling"));
          postHangup(1);
          return;
        }
        if (data.callId != state.msgCallId) {
          message.warning(i18n2.global.t("v5.callidNot"));
          postHangup(2);
          return;
        }
        state.customerHangupType = data.hangupType;
      } else {
        if (nowStatus.includes(state.callStatus)) {
          message.warning(i18n2.global.t("v5.callidNot"));
          postHangup(2);
        } else {
          message.warning(i18n2.global.t("v5.hangNowCalling"));
          postHangup(1);
        }
      }
    };

    const postHangup = (code) => {
      sendToWebMessage("customizedHangupCode", {
        nxlinkType: "customizedHangupCode",
        content: {
          code: code,
        },
      });
    };

    // 获取订阅列表
    const getSubsList = () => {
      const TaskForm = {
        taskStatus: 2,
        timeZone: getIframeUtc(),
        needShowSub: true,
      };
      tasklist(TaskForm).then((res) => {
        if (!isActive()) return;
        const data = res.data.data;
        if (res.data.code === 0) {
          state.aiTaskList = data.taskDataList.filter(
            (user) => user.subscribed === true
          );
          state.taskValue = [];
          state.aiTaskList.forEach((item) => {
            state.taskValue.push(item.taskID);
          });
        } else {
          message.error(data.retMsg || res.data.msg);
        }
      });
    };
    const getregsterInfo = async () => {
      // 检查登录设备
      // await loginDevices().then(async (response) => {
      //   console.log(response)
      // })
      if (dialstate.msgSb == 0) {
        getLogInfoFun();
      }
      if (dialstate.msgSb == 1 && dialstate.msgReq == 0) {
        dialstate.msgReq = 1;
        getLogInfoFun();
      }
    };
    const getLogInfoFun = async () => {
      if (!isActive()) return;
      const postForm = {
        agentName: "",
        deviceUniqueIdentification: localStorage.getItem("devicesUuid") || "",
      };
      await getLogInfo(postForm).then(async (response) => {
        if (!isActive()) return;
        console.log("📢getLogInfo:", response);
        if (response.data.code == 0) {
          // 话机信息
          console.log("📢Get Phone Information~~~~~~~~~~");
          dialstate.isHasSip = true;
          dialstate.isOffline = false;
          localStorage.setItem("isOffline", 2);
          const sips = {
            domain: response.data.data.domain,
            wssurl: response.data.data.url,
            ccAgent: response.data.data.email,
            ccToken: localStorage.getItem("iframe_token"),
            ccQueue: response.data.data.groupNo,
            sipNum: response.data.data.sipNum,
            email: response.data.data.email,
            utcDate: response.data.data.utcDate,
            agentType: response.data.data.agentType,
          };
          localStorage.setItem("sipsInfo", JSON.stringify(sips));
          state.sipDialInfo = sips;
          state.speechTimeStatus = response.data.data.enableWrapUp;
          state.setCallMonitorInterval = response.data.data.callMonitorInterval;
          getSubsList();
          void connectWebSocket(
            { identity, sipNumber: sips.sipNum },
            async (code) => {
              console.log("Code received:", code);
              if (!isActive()) return;
              if (code == 1) {
                await initExternal();
                if (!isActive()) return;
                let numberInfo = "";
                let numberArr = [];
                if (dialstate.externalList.length > 0) {
                  dialstate.externalList.map((item) => {
                    numberArr.push(item.number);
                  });
                  numberInfo =
                    numberArr.length > 0 ? numberArr.join(",") : "";
                } else {
                  numberInfo = "";
                }
                sendToWebMessage("login", {
                  nxlinkType: "login",
                  content: {
                    email: response.data.data.email,
                    sipNum: response.data.data.sipNum,
                    groupNo: response.data.data.groupNo,
                    numbers: numberInfo,
                  },
                });
                sendToWebMessage("agentExists", {
                  nxlinkType: "agentExists",
                  content: {
                    code: 1,
                  },
                });
                regsterPhone(sips, response.data.data.autoAnswerEnable);
              } else {
                if (state.isOut != 0) {
                  state.isOut = null;
                  message.error(i18n2.global.t("sip_i.dialerFailedRegister"));
                }
              }
            },
            isActive
          );
        } else if (
          response.data.code == 407 ||
          response.data.code == 408 ||
          response.data.code == 409
        ) {
          // 没有坐席信息，也能正常登录
          dialstate.isHasSip = false;
          dialstate.isOffline = false;
          localStorage.setItem("isOffline", 2);
          message.warning("No dialer information");
          state.callStatus = -2;
          sendToWebMessage("agentExists", {
            nxlinkType: "agentExists",
            content: {
              code: 2,
            },
          });
          sendToWebMessage("loginstatus", {
            nxlinkType: "loginstatus",
          });
        } else if (response.data.code == 411) {
          message.warning(
            response.data.msg || response.data.message || "system error",
            3
          );
          if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            navigator.mediaDevices
              .getUserMedia({ audio: true })
              .then(function (stream) {
                state.isMic = true;
                dialstate.dialDisabled = null;
              })
              .catch(function (error) {
                // 获取权限失败
                state.isMic = false;
                dialstate.dialDisabled = 1;
                message.warning(
                  i18n2.global.t("equipment.checkWhetherMicrophone")
                );
              });
          } else {
            message.warning("Not support WebRTC API");
          }
          dialstate.isHasSip = true;
          dialstate.isOffline = true;
          localStorage.setItem("isOffline", 1);
        } else {
          message.error(
            response.data.msg || response.data.message || "system error"
          );
          if (
            isInvalidSession(response.data.code, response.data.msg)
          ) {
            removeItem();
          }
        }
      });
    };
    const reRegistration = () => {
      location.reload();
    };
    const openMic = () => {
      if (dialstate.dialDisabled == 1) {
        message.warning("Please turn on microphone permissions first");
      }
    };
    const regsterPhone = (sips, autoAnswerEnable) => {
      if (sips) {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          navigator.mediaDevices
            .getUserMedia({ audio: true })
            .then(function () {
              if (!isActive()) return;
              state.isMic = true;
              dialstate.dialDisabled = null;
            })
            .catch(function (error) {
              // 获取权限失败
              state.isMic = false;
              dialstate.dialDisabled = 1;
              message.warning(
                i18n2.global.t("equipment.checkWhetherMicrophone")
              );
            });
        } else {
          message.warning("Not support WebRTC API");
        }
        if (
          localStorage.getItem("isOffline") &&
          localStorage.getItem("isOffline") == 1
        ) {
          dialstate.isOffline = true;
        } else {
          // dialstate.isOffline = false;autoplay
          nextTick(() => {
            if (!isActive()) return;
            let passWord = md5(
              sips.email + ":" + sips.domain + ":" + sips.utcDate
            );
            const audioUrl = "../assets/media";
            // state.isSeaEnv == true
            //   ? "https://nxcc-sgp-1259196162.cos.ap-singapore.myqcloud.com/static/resource/audio-sea"
            //   : "https://nxcc-sgp-1259196162.cos.ap-singapore.myqcloud.com/static/resource/audio";
            state.options = {
              nxuser: sips.sipNum,
              nxpass: passWord,
              nxtype: 7,
              logLevel: "debug",
              retries: 0,
              playTone: 0x1ff,
              audioElementId: "remoteAudio",
              playElementId: "playAudio",
              audioSrcPath: audioUrl,
              domain: sips.domain,
              wssurl: sips.wssurl,
              ccAgent: sips.email,
              ccToken: localStorage.getItem("iframe_token"),
              ccQueue: sips.ccQueue,
              xpires: 7200,
              multiTab: 1,
              tabTsWaitMsg: 300000,
              gain: 2,
              mosInfo: 1,
              agentType: sips.agentType,
            };
            initApp();
            state.nxwcall.setAutoAnswer(autoAnswerEnable);
            state.nxwcall.setAutoAnswerDelay(0);
            if (localStorage.getItem("playVolume")) {
              const volume1 = parseInt(localStorage.getItem("playVolume"));
              state.playVolume = volume1;
              state.nxwcall.setVolumeGainCue(volume1 / 100);
            } else {
              state.playVolume = 100;
              state.nxwcall.setVolumeGainCue(1);
            }
            if (localStorage.getItem("callVolume")) {
              const volume1 = parseInt(localStorage.getItem("callVolume"));
              state.callVolume = volume1;
              const divide = volume1 / 100;
              state.nxwcall.setVolume(divide * 2);
            } else {
              state.callVolume = 100;
              state.nxwcall.setVolume(2);
            }
          });
        }
      } else {
        state.options = {};
      }
    };
    const initApp = () => {
      if (!isActive()) return;
      if (currentUser !== state.options.nxuser) {
        if (state.nxwcall) {
          state.nxwcall.disconnect();
          // delete nxwcall
          state.nxwcall = null;
        }
        currentUser = state.options.nxuser;
      }
      // 创建对象
      if (state.nxwcall == null) {
        state.nxwcall = new NxwCall(state.options);
        const initNxw = toRaw(state.nxwcall);
        setupEvents(initNxw);
      }
    };
    // base64解码
    const Base64 = (str) => {
      return decodeURIComponent(
        atob(str)
          .split("")
          .map(function (c) {
            return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
          })
          .join("")
      );
    };
    // 可选：处理events
    const setupEvents = (nxwcall) => {
      if (nxwcall == null) {
        return;
      }
      const sdkActive = () => isActive() && toRaw(state.nxwcall) === nxwcall;
      const on = (event, handler) => nxwcall.myEvents.on(event, (...args) => {
        if (sdkActive()) handler(...args);
      });
      // 发起通话
      on("placeCall", function (param1) {
        console.log("================", "placeCall", param1);
        localStorage.setItem("mStatus", 2);
        state.msgDirection = 1;
        changeCallSipStatu(2);
        state.statusTxt = "Ringing";
        // 初始化mos数组的值
        state.webRtcReports = [];
        if (dialstate.busyTimer) {
          clearInterval(dialstate.busyTimer); //删除定时器
          dialstate.busyTimer = null;
          // pustAfterCall();
        }
        state.inprogress = false;
      });
      // 回铃音静音
      on("progressSilience", function (param1) {
        console.log("================", "progressSilience", param1);
        state.inprogress = true;
        state.progressHasVoice = false;
        state.progressNoVoice = true;
      });
      // 回铃音有放音
      on("progressVoice", function (param1) {
        console.log("================", "progressVoice", param1);
        state.inprogress = true;
        state.progressHasVoice = true;
        state.progressNoVoice = false;
      });
      on("placeCallOK", function () {
        state.msgCallId = nxwcall.lastCallId;
        // 内部使用postMessage向父级发送数据
        state.msgCaller = state.callDidNumber;
        state.msgCallee = state.callNumber;
        state.callStartTimestampState = new Date().getTime();
        sendToWebMessage("dialStatus", {
          nxlinkType: "dialStatus",
          content: {
            code: 0,
            callId: nxwcall.lastCallId,
            orderId: state.msgOrderId,
            direction: 1,
            caller: state.callDidNumber,
            callee: state.callNumber,
            params: state.params,
            callStartTimestamp: state.callStartTimestampState,
            other: "",
          },
        });
      });
      // 呼出时获取callid
      on("onAccept", function (param1) {
        state.i_cmsIp = nxwcall.lastResponse.getHeader("X-call-cms-ip");
        state.i_fsUuid = nxwcall.lastFsUUID;
      });
      // 电话呼入
      on("onCallReceived", async function (param1) {
        if (props.switchingTeam) {
          nxwcall.hangupCall([
            "Hangup-Reason: 3",
            `Hangup-Reason-number: ${String(param1 ?? "").split("@")[0]}`,
            `Hangup-Reason-callid: ${nxwcall.lastCallId}`,
          ]);
          return;
        }
        let openUserCMRObj,aiccParms = {}, contextParms = {};
        console.log("================", "onCallReceived", param1);
        if (
          localStorage.getItem("mStatus") == "2" ||
          localStorage.getItem("mStatus") == "10" ||
          localStorage.getItem("mStatus") == "3"
        ) {
          const disCall = toRaw(state.nxwcall);
          disCall.hangupCall();
          return;
        }
        const xCallType = nxwcall.lastRequest.getHeader("X-Call-Type");
        if(xCallType === "conference") {
          state.meetingStatus = 4;
        }
        state.openCalling = true;
        localStorage.setItem("mStatus", 10);
        state.msgDirection = nxwcall.nxDirectionType;
        changeCallSipStatu(2);
        let notification = new Notification("", {
          body: i18n2.global.t("sip_i.newlineCall"),
          icon: "https://nxcc-sgp-1259196162.cos.ap-singapore.myqcloud.com/static/static/resource/img/logo.png", // "图标路径，若不指定默认为favicon"
        });
        notification.onclick = function () {
          window.focus(); // 打开该通知所在的页面
        };
        // 初始化mos数组的值
        state.webRtcReports = [];
        state.callStatus = 1;
        state.statusTxt = i18n2.global.t("record.inboundCall");
        const paramNum = param1.split("@")[0];
        state.callNumber = paramNum;
        // state.recordCallId = nxwcall.lastCcCallId;
        // 内部使用postMessage向父级发送数据
        state.msgCallId = nxwcall.lastCallId;
        state.msgCaller = state.callNumber;
        state.msgCallee = nxwcall.lastRequest.getHeader("X-NXCC-Caller-DID");
        // 号码脱敏 callIngNumber
        state.callIngNumber = nxwcall.lastRequest.getHeader(
          "X-AICC-DisplayCaller"
        );
        // 获取aicc的变量
        dialstate.msgAiccInfo = {};
        if (nxwcall.lastRequest.getHeader("X-NX-Params")) {
          let decoded = Base64(nxwcall.lastRequest.getHeader("X-NX-Params"));
          // 转换为对象
          dialstate.msgAiccInfo = JSON.parse(decoded);
          if (dialstate.msgAiccInfo && dialstate.msgAiccInfo.params) {
            dialstate.msgAiccInfo.params.forEach((item) => {
              aiccParms[item.k] = item.v;
            });
          }
        }
        // 转人工 context 变量
        if (nxwcall.lastRequest.getHeader("X-NX-CONTEXT-ID")) {
          const contextId = nxwcall.lastRequest.getHeader("X-NX-CONTEXT-ID");
          await getContextInfo({context_id: contextId}).then(res => {
            console.log("================", "getContextInfo", res);
            if (res.data.code === 0 && res.data.data) {
              const dataItem = res.data.data?.data;
              const { flow = {}, inner = {}, sys = {} } = dataItem;
              contextParms = { ...flow, ...inner, ...sys };
            } else {
              message.error(res.data.msg || res.data.message || "system error");
            }
          }).catch(err => {
            console.log("================", "getContextInfo", err);
          });
        }
        if (!sdkActive()) return;
        // 呼入获取国码
        let countryZhEnCode = nxwcall.lastRequest.getHeader("X-NXCC-Caller-Country-Code");
        // 缓存呼入号码+国码
        localStorage.setItem(
          "lasterCallNumber",
          state.callNumber && state.callNumber.replace(countryZhEnCode, "")
        );
        localStorage.setItem("lasterCallCountry", countryZhEnCode || "");

        // 获取other和orderid变量
        state.callStartTimestampState = new Date().getTime();
        state.msgOrderId = nxwcall.lastRequest.getHeader("X-ORDER-ID")
          ? nxwcall.lastRequest.getHeader("X-ORDER-ID")
          : "";

        state.otherParames = nxwcall.lastRequest.getHeader("X-CALL-OTHERS")
          ? nxwcall.lastRequest.getHeader("X-CALL-OTHERS")
          : "";
        state.otherParames = window.atob(state.otherParames);
        // 回调客户CRM系统
        let sipsInfo = localStorage.getItem("sipsInfo")
          ? JSON.parse(localStorage.getItem("sipsInfo"))
          : "";
        // 请求后端接口获取活动管理数据
        openUserCMRObj = {
          callerNumber: paramNum,
          calleeNumber: nxwcall.lastRequest.getHeader("X-NXCC-Caller-DID"),
          sipNumber: sipsInfo.sipNum || "",
          agentAccount: sipsInfo.email || "",
          callId: state.msgCallId,
          ivrWebCallbackUrl: dialstate.ivrWebCallbackUrl || "",
        };
        // 转接和保持
        state.i_cmsIp = nxwcall.lastRequest.getHeader("X-call-cms-ip");
        state.i_fsUuid = nxwcall.lastFsUUID;
        /**
         * 1：组装默认的参数
         * 2：使用callId从cc查询变量信息  组装回1
         * 3：从Sip头获取变量信息 （覆盖上面的变量）
         * 4：不存在Url且存在CampaignID  请求后端接口获取活动管理信息 组装回url
         * 5：4条件不符  直接返回已经组装好的参数
         */
        try {
          // 转人工呼入 合并context变量
          if (contextParms && Object.keys(contextParms).length != 0) {
            openUserCMRObj = { ...contextParms, ...openUserCMRObj };
          }
          // 使用callId从cc查询变量信息
          getActivityData((res) => {
            if (!sdkActive()) return;
            if (res.data.code === 0 && res.data.data) {
              openUserCMRObj = Object.assign(openUserCMRObj, res.data.data);
            }
            console.log("📢aiccParms:", aiccParms);
            // 从Sip头获取变量信息 （覆盖上面的变量）
            openUserCMRObj = Object.assign(
              openUserCMRObj,
              aiccParms && Object.keys(aiccParms).length != 0
                ? { ...aiccParms }
                : {},
            );
            // 判断Url是否存在
            if (!openUserCMRObj["url"] && openUserCMRObj["CampaignID"]) {
              queryActivity(openUserCMRObj["CampaignID"] || "", (res) => {
                if (!sdkActive()) return;
                if (res.data.code === 0 && res.data.data) {
                  openUserCMRObj["url"] = res.data.data.url || "";
                }
                chrome.runtime.sendMessage({
                  active: "openUserCMR",
                  info: openUserCMRObj,
                });
              });
            } else {
              chrome.runtime.sendMessage({
                active: "openUserCMR",
                info: openUserCMRObj,
              });
            }
          });
        } catch (error) {
          chrome.runtime.sendMessage({
            active: "openUserCMR",
            info: openUserCMRObj,
          });
        }
        sendToWebMessage("dialStatus", {
          nxlinkType: "dialStatus",
          content: {
            code: 1,
            callId: nxwcall.lastCcCallId,
            orderId: state.msgOrderId,
            direction: nxwcall.nxDirectionType,
            caller: state.callNumber,
            callee: nxwcall.lastRequest.getHeader("X-NXCC-Caller-DID"),
            params: "",
            callStartTimestamp: state.callStartTimestampState,
            other: state.otherParames,
            desensitization:
              nxwcall.lastRequest.getHeader("X-AICC-HasEncrypt") == "true"
                ? 1
                : 0,
          },
        });
      });
      // 获取mos值
      on("report", function (param1) {
        let mosFnfo = param1;
        state.webRtcReports.push({
          candidateCRTT: mosFnfo.candidatePair.currentRoundTripTime
            ? mosFnfo.candidatePair.currentRoundTripTime
            : null,
          candidatePackRec: mosFnfo.candidatePair.packetsReceived,
          candidatePackSent: mosFnfo.candidatePair.packetsSent,
          localInMosInterval: mosFnfo.localInboundRtp2.mosInterval,
          localInPackLost: mosFnfo.localInboundRtp2.packetsLost,
          remoteInMosInterval: mosFnfo.remoteInboundRtp2.mosInterval,
          remoteInPackLost: mosFnfo.remoteInboundRtp2.packetsLost,
          timestamp: mosFnfo.candidatePair.timestamp,
        });
      });
      // 接听
      on("onCallAnswered", function (param1) {
        console.log("================", "onCallAnswered", param1);
        // 给后端传递通话中状态
        localStorage.setItem("mStatus", 3);
        changeCallSipStatu(3);
        state.statusTxt = i18n2.global.t("sip_i.inCall");
        // 获取CallID
        callTimer = setInterval(() => {
          const t = nxwcall.talkingTime / 1000;
          const time = Math.floor(t);
          state.isTimer = parseInt(time);
          state.talkCallTime = common.format(parseInt(time));
        }, 1000);
        state.callStatus = 2;
        // 自动挂断倒计时
        if (state.autoHugupTime != null) {
          hangupInterval();
        }
        // 内部使用postMessage向父级发送数据
        state.callConnectedTimestampState = new Date().getTime();
        sendToWebMessage("dialStatus", {
          nxlinkType: "dialStatus",
          content: {
            code: 2,
            callId: state.msgCallId,
            orderId: state.msgOrderId,
            direction: state.msgDirection,
            caller: state.msgCaller,
            callee: state.msgCallee,
            params: state.params,
            callStartTimestamp: state.callStartTimestampState,
            callConnectedTimestamp: state.callConnectedTimestampState,
            other: state.msgDirection == 1 ? "" : state.otherParames,
          },
        });
      });
      // 挂断
      on("onCallHangup", function (param1) {
        if (props.switchingTeam) return;
        console.log("=====挂断======", "onCallHangup", param1);
        state.isHangup = true;
        state.openCalling = false;
        state.inprogress = false;
        changeCallSipStatu(4);
        // 停止通话时间
        clearInterval(callTimer);
        state.callStatus = 5;
        state.statusTxt = i18n2.global.t("dashboard.hangUp");
        // 初始化数据
        state.talkCallTime = "00:00:00";
        if (
          !localStorage.getItem("lasterCallNumber") &&
          !localStorage.getItem("lasterCallCountry")
        ) {
          state.numberText = "";
        } else {
          state.numberText = localStorage.getItem("lasterCallNumber") || "";
          state.callCountry = localStorage.getItem("lasterCallCountry");
        }
        // callRecordRef.value.initRecord();
        state.isMuted = false;
        if (state.hangupTimer) {
          clearInterval(state.hangupTimer);
          state.hangupTimer = null;
          state.remainingAutoHugupTime = parseInt(state.autoHugupTime);
        }
        if (state.keepTimer) {
          clearInterval(state.keepTimer);
          state.keepTimer = null;
          state.remainingAutoBackTime = 0;
        }

        state.isHoldCall = false;
        // 内部使用postMessage向父级发送数据
        sendToWebMessage("dialStatus", {
          nxlinkType: "dialStatus",
          content: {
            code: 5,
            callId: state.msgCallId,
            orderId: state.msgOrderId,
            direction: state.msgDirection,
            caller: state.msgCaller,
            callee: state.msgCallee,
            params: state.params,
            callStartTimestamp: state.callStartTimestampState,
            callConnectedTimestamp: state.callConnectedTimestampState,
            callHangUpTimestamp: new Date().getTime(),
            other: state.msgDirection == 1 ? "" : state.otherParames,
          },
        });
        // 获取mos值等
        if (state.isTimer > 5) {
          let reportInfo = nxwcall.report;
          let mosForm = {
            callId: state.msgCallId,
            interval: state.setCallMonitorInterval,
            localIPSet: reportInfo.localIP,
            mos: reportInfo.mos,
            remoteIPSet: reportInfo.remoteIP,
            webRtcReports: state.webRtcReports,
          };
          postCallMonitor(mosForm).then((response) => {
            state.webRtcReports = [];
            state.isTimer = 0;
          });
        } else {
          state.isTimer = 0;
        }
        // 清空时间戳
        state.callConnectedTimestampState = "";
        state.callStartTimestampState = "";
        state.meetingStatus = 0;
      });
      // 挂断后获取挂断原因
      on("onReject", function (param1) {
        // 挂断后异常提示,sip的协议栈，不同的异步回调函数
        switch (nxwcall.lastCcCode) {
          case "810":
            message.error(i18n2.global.t("sip_i.dialerOverdue"));
            break;
          case "811":
            message.error(i18n2.global.t("sip_i.notCountry"));
            break;
          case "812":
            message.error(i18n2.global.t("sip_i.errNumber"));
            break;
          case "813":
            message.error(i18n2.global.t("head.tokenExpired"));
            break;
          case "814":
            message.error(i18n2.global.t("seeting.blacklistedNumberTip"));
            break;
          case "815":
            message.error(i18n2.global.t("seeting.callFailureLimit"));
            break;
          case "816":
            message.error(i18n2.global.t("seeting.cannotNumber"));
            break;
          case "800":
            message.error(i18n2.global.t("sip_i.networkError"));
            break;
          case "801":
            message.error(i18n2.global.t("sip_i.networkError"));
            break;
          case "817":
            message.error(i18n2.global.t("sip_i.limitOutFiveNums"));
            break;
          case "819":
            message.error(i18n2.global.t("sip_i.didBindErr"));
            break;

          default:
            break;
        }
      });
      // 注册成功
      on("onRegistered", function (param1) {
        console.log("================", "onRegistered", param1);
        const validStatuses = [0, 1, 2];
        if (!validStatuses.includes(state.callStatus)) {
          dialstate.isOffline = false;
          localStorage.setItem("isOffline", 2);
          state.callStatus = 4;
          state.statusTxt =
            i18n2.global.t("sip_i.dialer") +
            i18n2.global.t("sip_i.registerSuccessfully");
          state.isLoginSuccess = 1;
          state.isFalse = false;
          statusGets();
          // 内部使用postMessage向父级发送数据
          sendToWebMessage("dialStatus", {
            nxlinkType: "dialStatus",
            content: {
              code: 4,
            },
          });
          if (state.hasCallout) {
            state.hasCallout = false;
            getNumToCall(state.calloutInfo.content);
          }
          nxwcall.reportInterval = state.setCallMonitorInterval * 1000;
        }
      });
      // wss链接成功
      on("onServerConnect", function (param1) {
        console.log("================", "onServerConnect", param1);
        state.statusTxt = i18n2.global.t("sip_i.dialerInitialization");
      });
      // wss断开连接
      on("onServerDisconnect", function (param1) {
        state.statusTxt = i18n2.global.t("sip_i.reconnecting");
        // 内部使用postMessage向父级发送数据
        sendToWebMessage("dialStatus", {
          nxlinkType: "dialStatus",
          content: {
            code: 3,
          },
        });
      });
      on("onConnectOK", function (param1) {
        console.log("================", "onConnectOK", param1);
        state.statusTxt = i18n2.global.t("sip_i.dialerInitialization");
      });
      on("onRegisterOK", function (param1) {
        console.log("================", "onRegisterOK", param1);
      });
      // 注册失败
      on("onUnregistered", function (statusCode) {
        // 根据star建议判断是否登陆成功过一次 isLoginSuccess 为1
        state.statusTxt =
          i18n2.global.t("sip_i.dialer") +
          i18n2.global.t("sip_i.registrationFailed");
        const validStatuses = [0, 1, 2];
        if (!validStatuses.includes(state.callStatus)) {
          // 当 callStatus 不等于 0、1、2 其中任何一个时，执行以下操作
          state.callStatus = -1;
        }
        if (state.isLoginSuccess != 1 || statusCode == "403") {
          const disCall = toRaw(state.nxwcall);
          const DISCONNECT_STATES = [6, 7, 8, 10];
          if (DISCONNECT_STATES.includes(disCall.state)) {
            disCall.hangupCall();
          }
          disCall.disconnect();
          // 内部使用postMessage向父级发送数据
          sendToWebMessage("dialStatus", {
            nxlinkType: "dialStatus",
            content: {
              code: -1,
            },
          });
          if (statusCode == "403" && localStorage.getItem("iframe_token")) {
            setTimeout(() => {
              if (!sdkActive()) return;
              state.nxwcall = null;
              getLogInfoFun();
            }, 500);
          }
        } else {
          if (dialstate.msgSb != 1 && !dialstate.isOffline) {
            initApp();
          }
        }
      });
      on("onCallHold", function (param1) {
        state.isHoldCall = param1;
      });
      // 错误集合
      on("error", function (param1) {
        console.log("================", "error", param1);
        initApp();
      });
    };
    // 重连机制
    const statusGets = () => {
      if (
        localStorage.getItem("mStatus") &&
        localStorage.getItem("mStatus") != "undefined"
      ) {
        let oldStatus = localStorage.getItem("mStatus");
        if (
          oldStatus == "2" ||
          oldStatus == "10" ||
          oldStatus == "3" ||
          oldStatus == "36"
        ) {
          // 主动查询当前状态
          let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
          let unixTime = dayjs(dateTime).unix();
          const statusForm = {
            eventType: 1,
            sipNumber: state.sipDialInfo.sipNum,
            timeStamp: unixTime,
          };
          state.statusParameter = 1;
          sendWebSocketMessage(statusForm);
        } else {
          changeSipStatu(parseInt(oldStatus), 1);
        }
      } else {
        if (state.nowSeatStatus != null) {
          changeSipStatu(state.nowSeatStatus, 1);
        } else {
          // 主动查询当前状态
          let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
          let unixTime = dayjs(dateTime).unix();
          const statusForm = {
            eventType: 1,
            sipNumber: state.sipDialInfo.sipNum,
            timeStamp: unixTime,
          };
          state.statusParameter = 1;
          sendWebSocketMessage(statusForm);
        }
      }
    };
    /* 自动挂断倒计时 */
    const hangupInterval = () => {
      const upCount = parseInt(state.autoHugupTime);
      if (!state.hangupTimer) {
        state.remainingAutoHugupTime = upCount;
        state.hangupTimer = setInterval(() => {
          if (state.remainingAutoHugupTime > 0) {
            state.remainingAutoHugupTime--;
          } else {
            clearInterval(state.hangupTimer);
            state.hangupTimer = null;
            const nxwcallhang = toRaw(state.nxwcall);
            nxwcallhang.hangupCall();
            message.warn(i18n2.global.t("iframe.calling_hugup_hint"));
            if (state.keepTimer) {
              clearInterval(state.keepTimer);
              state.keepTimer = null;
              state.remainingAutoBackTime = 0;
              state.isHoldCall = false;
            }
          }
        }, 1000);
      }
    };
    const phoneInputChange = (val) => {
      if (val.target.value) {
        let value = val.target.value;
        state.numberText = value.replace(/[^\d]/g, "");
      }
    };

    // 异步传递通话信息
    const sendMessageToParent = (message) => {
      return new Promise((resolve, reject) => {
        // 发送消息给父页面
        // window.parent.postMessage(message, "*");
      });
    };

    // 输入号码
    const clickKeyBoardNumberKey = (num) => {
      const nxwcallDtmf = toRaw(state.nxwcall);
      let nums = "";
      if (num == "*") {
        nums = "star";
      } else if (num == "#") {
        nums = "hash";
      } else {
        nums = num;
      }
      nxwcallDtmf.play("start", `${nums}.wav`);
      state.numberText += num;
      numberRef.value.focus();
    };

    // 删除号码
    const deleteNumber = () => {
      state.numberText = state.numberText.slice(0, -1);
    };

    const changeCallCountry = (value) => {
      localStorage.setItem("mobileCallCountry", value);
    };
    // 获取已开通国家
    const getCountry = () => {
      initCountry();
    };
    const initCountry = () => {
      const hasLasterCall = localStorage.getItem("lasterCallNumber");
      getOpenCountry().then((response) => {
        if (!isActive()) return;
        if (response.data.code == 0) {
          dialstate.openCountryList = response.data.data;
          if (dialstate.openCountryList.length > 0) {
            if (localStorage.getItem("mobileCallCountry")) {
              for (let i = 0; i < dialstate.openCountryList.length; i++) {
                if (
                  dialstate.openCountryList[i].code ==
                  localStorage.getItem("mobileCallCountry")
                ) {
                  state.callCountry = hasLasterCall
                    ? localStorage.getItem("lasterCallCountry")
                    : dialstate.openCountryList[i].code;
                  break;
                } else {
                  state.callCountry = hasLasterCall
                    ? localStorage.getItem("lasterCallCountry")
                    : dialstate.openCountryList[0].code;
                }
              }
            } else {
              state.callCountry = hasLasterCall
                ? localStorage.getItem("lasterCallCountry")
                : dialstate.openCountryList[0].code;
            }
          } else {
            state.callCountry = null;
          }
        } else {
          message.error(
            response.data.msg || response.data.message || "system error"
          );
          if (
            isInvalidSession(response.data.code, response.data.msg)
          ) {
            removeItem();
          }
        }
      });
    };
    const changeCallTab = (oldStatus) => {
      switch (oldStatus) {
        case "36":
          state.callStatus = 5;
          localStorage.setItem("mStatus", 36);
          dialstate.statusName = i18n2.global.t("monitor.sortOutShow");
          break;
        case "2":
          state.callStatus = 0;
          localStorage.setItem("mStatus", 2);
          callIngResult();
          dialstate.statusName = i18n2.global.t("sip_i.ringings");
          state.statusTxt = i18n2.global.t("sip_i.ringings");
          break;
        case "10":
          state.callStatus = 1;
          localStorage.setItem("mStatus", 10);
          callIngResult();
          dialstate.statusName = i18n2.global.t("sip_i.newCall");
          state.statusTxt = i18n2.global.t("sip_i.newCall");
          break;
        case "3":
          state.callStatus = 2;
          localStorage.setItem("mStatus", 3);
          callIngResult();
          state.statusTxt = i18n2.global.t("sip_i.inCall");
          dialstate.statusName = i18n2.global.t("sip_i.inCall");
          break;
        default:
          break;
      }
    };
    // 获取外呼显号
    const changeExternal = (val) => {
      localStorage.setItem("mobileExternalNumber", JSON.stringify(val));
      if (val != 0) {
        dialstate.externalList.forEach((item) => {
          if (val == item.id) {
            state.callDidNumber = item.number;
            dialstate.externalInfo = item;
          }
        });
      } else {
        dialstate.externalInfo = {};
        state.callDidNumber = "";
      }
    };
    const getExternalNumber = () => {
      initExternal();
    };
    const initExternal = async () => {
      await getDidExternal().then((response) => {
        if (!isActive()) return;
        if (response.data.code == 0) {
          dialstate.externalList = response.data.data;

          getAgentDidNumber().then((data) => {
            if (!isActive()) return;
            if (data.data.code == 0 && data.data.data.length > 0) {
              dialstate.externalList.push({
                routerId: "0",
                routerName: i18n2.global.t("v5.defaultLines"),
              });
            }
            if (dialstate.externalList.length > 0) {
              const filteredArr = dialstate.externalList.filter(
                (item) => item.routerName !== null
              );
              dialstate.externalList = filteredArr;
              state.callType = null;
              state.callType = dialstate.externalList[0].type;
              let getRouterId = JSON.parse(
                localStorage.getItem("routerNumberId")
              );
              if (state.callType == 1 && getRouterId !== "0") {
                // 路由
                state.placeHolderTxt = i18n2.global.t("sip_i.randomNumber");
                let routers = getRouterId
                  ? getRouterId.replace(/^"(.*)"$/, "$1")
                  : null;
                if (routers) {
                  for (let i = 0; i < dialstate.externalList.length; i++) {
                    if (dialstate.externalList[i].routerId === routers) {
                      state.routerNumberId = routers;
                      return;
                    } else {
                      state.routerNumberId = dialstate.externalList[0].routerId;
                    }
                  }
                } else {
                  state.routerNumberId = dialstate.externalList[0].routerId;
                }
              } else {
                state.routerNumberId = "0";
                state.placeHolderTxt = i18n2.global.t(
                  "sip_i.selectDisplayNumbers"
                );
                setExternalProperties();
              }
            } else {
              dialstate.external.number = null;
              dialstate.externalInfo = {};
              state.routerNumberId = "";
            }
          });
        } else {
          message.error(response.data.msg);
          if (
            [12001, 11031, 401, 12109, 12142, 403].includes(response.data.code)
          ) {
            removeItem();
            return;
          }
        }
      });
    };
    const setExternalProperties = () => {
      getAgentDidNumber().then((res) => {
        if (!isActive()) return;
        if (res.data.code == 0) {
          dialstate.defaultRouterList = res.data.data;
          if (
            localStorage.getItem("mobileExternalNumber") &&
            parseInt(localStorage.getItem("mobileExternalNumber")) != 0
          ) {
            for (let i = 0; i < dialstate.defaultRouterList.length; i++) {
              if (
                dialstate.defaultRouterList[i].id ==
                parseInt(localStorage.getItem("mobileExternalNumber"))
              ) {
                dialstate.external.number = dialstate.defaultRouterList[i].id;
                state.callDidNumber = dialstate.defaultRouterList[i].number;
                dialstate.externalInfo = dialstate.defaultRouterList[i];
                break;
              } else {
                initList();
              }
            }
          } else {
            for (let i = 0; i < dialstate.defaultRouterList.length; i++) {
              if (dialstate.defaultRouterList[i].id == 0) {
                dialstate.external.number = 0;
                state.callDidNumber = "";
                dialstate.externalInfo = {};
                break;
              } else {
                initList();
              }
            }
          }
        } else {
          proxy.$errorMeaasgeManage(res);
        }
      });
    };
    const changeRouters = (val) => {
      localStorage.setItem("routerNumberId", JSON.stringify(val));
      if (val == "0") {
        state.placeHolderTxt = i18n2.global.t("sip_i.selectDisplayNumbers");
        setExternalProperties();
      } else {
        state.placeHolderTxt = i18n2.global.t("sip_i.randomNumber");
        dialstate.defaultRouterList = [];
        dialstate.external.number = null;
        dialstate.externalInfo = {};
      }
    };
    const initList = () => {
      dialstate.external.number = dialstate.externalList[0].id;
      state.callDidNumber = dialstate.externalList[0].number;
      dialstate.externalInfo = dialstate.externalList[0];
    };
    // 拨号盘发起通话
    const callPhone = () => {
      if (props.switchingTeam || !isActive()) return;
      // 选择随机号码
      if (dialstate.external.number == null && state.callType != 1) {
        message.warning(i18n2.global.t("sip_i.selectDisplayNumber"));
        return;
      }
      // 没有坐席信息
      if (state.callStatus == -2) {
        message.warning(i18n2.global.t("sip_i.noAgentInformation"));
        return;
      }
      // 话机初始化中
      if (state.callStatus == null) {
        message.warning(i18n2.global.t("sip_i.dialerInitialization"));
        return;
      }
      if (
        state.callStatus == 0 ||
        state.callStatus == 1 ||
        state.callStatus == 2
      ) {
        message.warning(i18n2.global.t("sip_i.inCall"));
        return;
      }
      if (state.numberText !== "") {
        if (state.numberText.indexOf("#") != -1) {
          message.warning(i18n2.global.t("sip_i.errSymCode"));
          return;
        }
        let callCountrys = state.callCountry ? state.callCountry : "";
        state.callNumber = callCountrys + state.numberText;
        state.callIngNumber = callCountrys + state.numberText;
        state.callStatus = 0;
        state.params = "";
        state.msgOrderId = "";
        const nxwcallDtmf = toRaw(state.nxwcall);
        nxwcallDtmf.play("start", `online.wav`);
        if (state.nxwcall) {
          // 缓存呼入号码+国码
          localStorage.setItem("lasterCallNumber", state.numberText);
          localStorage.setItem("lasterCallCountry", callCountrys || "");
          const nxwcallPlace = toRaw(state.nxwcall);
          if (state.callType == 1 && state.routerNumberId !== "0") {
            let hdrs = new Array(
              `X-NXCC-Router-ID:  ${state.routerNumberId}`,
              `X-Callee-Country-Code: ${callCountrys}`,
              `X-NXCC-Asm-Ip:  ${state.asminfo.asmIp}`,
              `X-NXCC-Asm-Port:  ${state.asminfo.asmPort}`
            );
            nxwcallPlace.placeCall(`${callCountrys + state.numberText}`, hdrs);
          } else {
            if (
              dialstate.externalInfo.type == 0 &&
              dialstate.external.number != 0
            ) {
              let hdrs = new Array(
                `X-NXCC-Out-Caller-Number:  ${state.callDidNumber}`,
                `X-Callee-Country-Code: ${callCountrys}`,
                `X-NXCC-Asm-Ip:  ${state.asminfo.asmIp}`,
                `X-NXCC-Asm-Port:  ${state.asminfo.asmPort}`
              );
              nxwcallPlace.placeCall(callCountrys + state.numberText, hdrs);
            } else {
              let hdrs = new Array(
                `X-NXCC-Asm-Ip:  ${state.asminfo.asmIp}`,
                `X-NXCC-Asm-Port:  ${state.asminfo.asmPort}`
              );
              nxwcallPlace.placeCall(callCountrys + state.numberText, hdrs);
            }
          }
          //   state.numberText = "";
          state.openCalling = true;
        }
      } else {
        message.warning(i18n2.global.t("sip_i.enterNumber"));
      }
    };
    // 根据号码发起通话
    const getNumToCall = async (numberOptions) => {
      if (props.switchingTeam || !isActive()) return;
      if (state.callStatus == null) {
        message.warning(i18n2.global.t("head.loginDiale"));
        sendToWebMessage("dialStatus", {
          nxlinkType: "dialStatus",
          content: {
            code: 6,
          },
        });
        return;
      }
      if (state.callStatus == -1) {
        message.warning(i18n2.global.t("sip_i.dialerInitialization"));
        return;
      }
      if (numberOptions.callee != null || numberOptions.callee != "") {
        if (
          state.callStatus == 0 ||
          state.callStatus == 1 ||
          state.callStatus == 2
        ) {
          message.warning(i18n2.global.t("sip_i.inCall"));
          return;
        }
        if (state.callType == 1) {
          state.callDidNumber = numberOptions.caller;
        } else {
          state.callDidNumber = numberOptions.caller || state.callDidNumber;
        }
        if (state.encryptIsType == 2) {
          const postForm = {
            originPhone: numberOptions.newcallee || numberOptions.callee,
            countryCode: numberOptions.countryCode,
          };
          pendingDialChecks.value++;
          try {
            const response = await getDesensitizeNumber(postForm);
            if (!isActive()) return;
            if (response.data.code === 0) {
              state.callNumber = response.data.data.realPhone;
              state.callIngNumber = response.data.data.displayPhone;
            } else {
              message.error(
                response.data.msg || response.data.message || "system error"
              );
            }
          } finally {
            pendingDialChecks.value--;
          }
        } else {
          state.callNumber = numberOptions.newcallee;
          state.callIngNumber = numberOptions.newcallee;
        }
        if (props.switchingTeam || !isActive()) return;
        state.callStatus = 0;
        let countryCoded = numberOptions.countryCode
          ? numberOptions.countryCode
          : null;
        state.params = numberOptions.params ? numberOptions.params : "";
        if (state.nxwcall) {
          let lasterCallNumber;
          // 缓存呼入号码+国码
          // 判断是否是扩展传入
          if (numberOptions.isExtended) {
            lasterCallNumber = numberOptions.origincallee || state.callNumber;
          } else {
            lasterCallNumber = state.callNumber;
          }
          localStorage.setItem("lasterCallNumber", lasterCallNumber);
          localStorage.setItem("lasterCallCountry", countryCoded || "");
          const nxwcallPlace = toRaw(state.nxwcall);
          if (numberOptions.orderId) {
            nxwcallPlace.myOrderId = numberOptions.orderId;
            state.msgOrderId = numberOptions.orderId;
          } else {
            nxwcallPlace.myOrderId = "";
            state.msgOrderId = "";
          }
          nxwcallPlace.myCallParams = numberOptions.params;
          if (state.callType == 1 && state.routerNumberId !== "0") {
            let hdrs = new Array(
              `X-NXCC-Router-ID:  ${state.routerNumberId}`,
              `X-Callee-Country-Code: ${countryCoded}`,
              `X-NXCC-Asm-Ip:  ${state.asminfo.asmIp}`,
              `X-NXCC-Asm-Port:  ${state.asminfo.asmPort}`
            );
            if (numberOptions.caller) {
              hdrs.unshift(`X-NXCC-Out-Caller-Number: ${numberOptions.caller}`);
            }
            nxwcallPlace.placeCall(state.callNumber, hdrs);
          } else {
            // DID号码 且无法提供caller  透传处理
            if (numberOptions.caller == "") {
              let hdrs = new Array(
                `X-NXCC-Out-Caller-Number: ${state.callDidNumber}`,
                `X-Callee-Country-Code: ${countryCoded}`,
                `X-NXCC-Asm-Ip:  ${state.asminfo.asmIp}`,
                `X-NXCC-Asm-Port:  ${state.asminfo.asmPort}`
              );
              nxwcallPlace.placeCall(state.callNumber, hdrs);
            } else {
              let hdrs = new Array(
                `X-NXCC-Out-Caller-Number:  ${numberOptions.caller}`,
                `X-Callee-Country-Code: ${countryCoded}`,
                `X-NXCC-Asm-Ip:  ${state.asminfo.asmIp}`,
                `X-NXCC-Asm-Port:  ${state.asminfo.asmPort}`
              );
              nxwcallPlace.placeCall(state.callNumber, hdrs);
            }
          }
          state.numberText = "";
          state.openCalling = true;
        }
      } else {
        message.warning(i18n2.global.t("sip_i.enterNumber"));
      }
    };
    // 状态倒计时，每3分钟上报一次后台
    const timeVal = () => {
      clearInterval(dialstate.timers);
      let statusId = localStorage.getItem("mStatus");
      if (statusId == "2" || statusId == "10" || statusId == "3") {
        switch (statusId) {
          case "2":
            state.callStatus = 0;
            state.statusTxt = i18n2.global.t("sip_i.ringings");
            dialstate.statusName = i18n2.global.t("sip_i.ringings");
            break;
          case "10":
            state.callStatus = 1;
            state.statusTxt = i18n2.global.t("sip_i.newCall");
            dialstate.statusName = i18n2.global.t("sip_i.newCall");
            break;
          case "3":
            state.callStatus = 2;
            state.statusTxt = i18n2.global.t("sip_i.inCall");
            dialstate.statusName = i18n2.global.t("sip_i.inCall");
            break;

          default:
            break;
        }
      }
      let timeNums = 0;
      dialstate.timers = setInterval(() => {
        timeNums++;
        if (timeNums > 0 && timeNums % 3 == 0) {
          changeSipStatu(statusId, -1, dialstate.switchVisible);
        }
      }, 60000);
    };
    const findStatusById = (id) => {
      if (id) {
        const item = state.dliarStatus.find((item) => item.id == id);
        if (item) {
          return {
            statusNames: item.value,
          };
        }
        return null;
      } else {
        return {
          statusNames: "",
        };
      }
    };

    const changeSipStatu = (id, num, type) => {
      if (id == 0) {
        state.nowSeatStatus = id;
        localStorage.removeItem("mStatus");
        localStorage.removeItem("handleStatus");
        localStorage.setItem("isOffline", 1);
        clearInterval(dialstate.busyTimer);
        dialstate.busyTimer = null;
        clearInterval(dialstate.timers);
        dialstate.timers = null;
        if (state.nxwcall) {
          const disCall = toRaw(state.nxwcall);
          disCall.disconnect();
          state.nxwcall = null;
        }
      } else {
        let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
        let unixTime = dayjs(dateTime).unix();
        let statusForm = {
          sipNumber: state.sipDialInfo.sipNum,
          status: id,
          timeStamp: unixTime,
          eventType: 2,
        };
        if (localStorage.getItem("iframe_token")) {
          if (state.callStatus == 4 || state.callStatus == 5) {
            checkToken().then(async (response) => {
              if (!isActive()) return;
              if (response.data.code == 0) {
                state.statusParameter = num;
                sendWebSocketMessage(statusForm);
                state.msgDirection = null;
              } else {
                message.error(
                  response.data.msg || response.data.message || "system error"
                );
                if (
                  isInvalidSession(response.data.code, response.data.msg)
                ) {
                  dialstate.msgSb = 1;
                  dialstate.msgReq = 0;
                  const disCall = toRaw(state.nxwcall);
                  if (disCall) {
                    await disCall.disconnect();
                  }
                  removeItem(type);
                }
              }
            });
          } else if (state.callStatus == -1) {
            message.warning(i18n2.global.t("sip_i.dialerFailedRegister"));
          } else if (
            state.callStatus == 0 ||
            state.callStatus == 1 ||
            state.callStatus == 2
          ) {
            // 是否呼叫中和通话中
            message.warning(i18n2.global.t("sip_i.inCall"));
          } else {
            // 话机初始化中
            message.warning(i18n2.global.t("sip_i.dialerInitialization"));
          }
        } else {
          dialstate.msgSb = 1;
          dialstate.msgReq = 0;
          const disCall = toRaw(state.nxwcall);
          if (disCall) {
            disCall.disconnect();
          }
          removeItem(type);
        }
      }
    };
    const callIngResult = () => {
      clearInterval(dialstate.timers);
      dialstate.timers = null;
      dialstate.inacw = state.isAfterTimer == 0 ? true : false;
      sendToWebMessage("agentStatus", {
        nxlinkType: "agentStatus",
        content: {
          code: 2,
        },
      });
    };
    const changeCallSipStatu = (id) => {
      let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
      let unixTime = dayjs(dateTime).unix();
      let statusForm = {
        direction: state.msgDirection,
        sipNumber: state.sipDialInfo.sipNum,
        status: id,
        timeStamp: unixTime,
        eventType: 8,
      };
      checkToken().then(async (response) => {
        if (!isActive()) return;
        if (response.data.code == 0) {
          sendWebSocketMessage(statusForm);
          callIngResult();
        } else {
          message.error(
            response.data.msg || response.data.message || "system error"
          );
          const errorCodes = [12001, 11031, 401, 12109, 12142, 403];
          const isErrorCodePresent = errorCodes.includes(response.data.code);
          if (isErrorCodePresent && ![0, 1, 2].includes(state.callStatus)) {
            dialstate.msgSb = 1;
            dialstate.msgReq = 0;

            const rawNxwcall = toRaw(state.nxwcall);
            if (rawNxwcall) {
              await rawNxwcall.disconnect();
            }

            removeItem();
          }
        }
      });
    };
    const handleTab = (id) => {
      state.tabId = id;
      if (id == 2) {
        if (state.activeKey == 1) {
          callRecordRef.value.initRecord();
        } else {
          callRecordRef.value.initMessage();
        }
      } else if (id == 3) {
        monitorRef.value.getMonitordata();
      }
    };
    const openOut = () => {
      state.dialogVisible = true;
    };
    // 话后整理
    const getSpeechTimes = () => {
      getSpeechTime().then((response) => {
        if (!isActive()) return;
        if (response.data.code === 0) {
          const { data } = response.data;
          // state.callCenterConfig = data;
          dialstate.speechNum = data.postTalkSortTimeSecond.value;
          dialstate.ivrWebCallbackUrl = data.ivrWebCallbackUrl
            ? data.ivrWebCallbackUrl.value
            : "";
          state.agentDefaultLoginStatus = data.AgentDefaultLoginStatus;

          // 自动挂断  自动取回
          state.displayTransferButton = data.displayTransferButton.value
            ? JSON.parse(data.displayTransferButton.value)
            : false;
          state.satisfactionSurveyModel = data.satisfactionSurveyModel.value
            ? JSON.parse(data.satisfactionSurveyModel.value)
            : false;
          state.autoHugupTime =
            data.maxDurationOfSingleCall.value == "" ||
            data.maxDurationOfSingleCall.value == "0"
              ? null
              : parseInt(data.maxDurationOfSingleCall.value);
          state.autoBackTime =
            data.maxCallHoldTime.value == ""
              ? null
              : parseInt(data.maxCallHoldTime.value);
          // 主动挂断
          state.activelyHangUp = data.activelyHangUp.value
            ? JSON.parse(data.activelyHangUp.value)
            : false;
        } else {
          message.error(response.data.msg || "system error");
        }
      });
    };
    const getActivityData = (callback) => {
      getActivityInfo({ callerId: state.msgCallId }).then((response) => {
        typeof callback == "function" && callback(response);
      });
    };
    const queryActivity = (id, callback) => {
      queryActivityInfo({ attrValue: id }).then((response) => {
        typeof callback == "function" && callback(response);
      });
    };
    // 获取脱敏配置
    const getMaskingConfig = () => {
      getDesensitize().then((response) => {
        if (!isActive()) return;
        if (response.data.code === 0) {
          const desenInfo = response.data.data;
          state.desenType = desenInfo.type;
          state.encryptIsType = desenInfo.encryptType;
        } else {
          message.error(response.data.msg || response.data.message);
        }
      });
    };
    const speechTimer = (ss) => {
      const TIME_COUNT = parseInt(ss);
      if (!dialstate.busyTimer) {
        dialstate.count = TIME_COUNT;
        dialstate.busyTimer = setInterval(() => {
          if (dialstate.count > 1 && dialstate.count <= TIME_COUNT) {
            //限制倒计时区间
            dialstate.count--;
          } else {
            clearInterval(dialstate.busyTimer); //删除定时器
            dialstate.busyTimer = null;
            // 需要进行的操作）
            let afterSpeechStatus = parseInt(
              localStorage.getItem("handleStatus")
            );
            changeSipStatu(afterSpeechStatus, -1);
            // changeSipStatu(state.nowSeatStatus, -1);
            // 传递整理参数给后台
            if (state.msgCallId != "") {
              // pustAfterCall();
            }
          }
        }, 1000);
      }
    };
    const pustAfterCall = async () => {
      const postForm = {
        callId: state.msgCallId,
        startTime: state.afterStartTime,
        endTime: dayjs().unix(),
      };
      await putAftCallTims(postForm).then((response) => {
        if (response.data.code === 0) {
        } else {
          message.error(
            response.data.msg || response.data.message || "system error"
          );
        }
      });
    };
    const loginOut = async () => {
      if (props.switchingTeam || !isActive()) return;
      if (localStorage.getItem("mStatus") == "36" && state.msgCallId != "") {
        const postForm = {
          callId: state.msgCallId,
          startTime: state.afterStartTime,
          endTime: dayjs().unix(),
        };
        await putAftCallTims(postForm).then((response) => {
          if (response.data.code === 0) {
          } else {
            message.error(
              response.data.msg || response.data.message || "system error"
            );
          }
        });
      }
      if (!isActive()) return;
      logoutnotices();
      await exitLogin().then((response) => {
        if (!isActive()) return;
        if (
          response.data.code == 0 ||
          response.data.code == 12109 ||
          response.data.code == 12001
        ) {
          if (state.nxwcall) {
            const phone = toRaw(state.nxwcall);
            phone.unregister();
            setTimeout(() => {
              if (stopped || toRaw(state.nxwcall) !== phone) return;
              phone.disconnect();
              state.isOut = 0;
              let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
              let unixTime = dayjs(dateTime).valueOf();
              let statusForm = {
                sipNumber: state.sipDialInfo.sipNum,
                status: 68,
                timeStamp: unixTime,
                eventType: 2,
              };
              sendWebSocketMessage(statusForm);
              closeSocket(true);
            }, 1000);
          }
          localStorage.removeItem("mStatus");
          localStorage.removeItem("handleStatus");
          localStorage.removeItem("isOffline");
          state.isMic = false;
          dialstate.dialDisabled = 2;
          state.callStatus = null;
          clearInterval(dialstate.timers);
          dialstate.timers = null;
          if (dialstate.busyTimer) {
            clearInterval(dialstate.busyTimer); //删除定时器
            dialstate.busyTimer = null;
          }
          if (state.socketInterval) {
            clearInterval(state.socketInterval);
          }
          state.dialogVisible = false;
          clearExtensionSession();
          state.hasCallout = false;
          void notifyBackground({ active: "resetWorkbench" });
          // localStorage.removeItem("lasterCallNumber");
          // localStorage.removeItem("lasterCallCountry");
          // document.removeEventListener(
          //   "visibilitychange",
          //   visibilitychangeListenner
          // );
          // window.removeEventListener("message", initForms);
          setTimeout(() => {
            if (stopped || currentIdentity().token) return;
            state.nxwcall = null;
            state.currentUser = null;
            sendToWebMessage("logout", { nxlinkType: "logout" });
            console.log("📢dialstate.nowMethod：", dialstate.nowMethod);
            if (!dialstate.nowMethod || dialstate.nowMethod == 1) {
              router.push({
                path: "/iframe_login",
              });
            }
            if (dialstate.nowMethod == 2) {
              router.push({
                path: "/iframe_google",
              });
            }
          }, 1000);
        } else {
          message.error(
            response.data.msg || response.data.message || "system error"
          );
        }
      });
    };
    const removeItem = (id) => {
      if (!isActive()) return;
      if (state.nxwcall) {
        state.nxwcall.disconnect();
        state.isOut = 0;
        let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
        let unixTime = dayjs(dateTime).valueOf();
        let statusForm = {
          sipNumber: state.sipDialInfo.sipNum,
          status: 68,
          timeStamp: unixTime,
          eventType: 2,
        };
        sendWebSocketMessage(statusForm);
        closeSocket(true);
      }
      logoutnotices();
      localStorage.removeItem("mStatus");
      localStorage.removeItem("handleStatus");
      localStorage.removeItem("isOffline");
      state.isMic = false;
      dialstate.dialDisabled = 2;
      state.nxwcall = null;
      state.currentUser = null;
      state.callStatus = null;
      clearInterval(dialstate.timers);
      dialstate.timers = null;
      if (dialstate.busyTimer) {
        clearInterval(dialstate.busyTimer); //删除定时器
        dialstate.busyTimer = null;
      }
      if (state.socketInterval) {
        clearInterval(state.socketInterval);
      }
      state.statusTxt =
        i18n2.global.t("sip_i.dialer") +
        i18n2.global.t("sip_i.registrationFailed");
      clearExtensionSession();
      state.hasCallout = false;
      void notifyBackground({ active: "resetWorkbench" });
      // localStorage.removeItem("lasterCallNumber");
      // localStorage.removeItem("lasterCallCountry");
      if (dialstate.msgSb == 1 && id != 0) {
        sendToWebMessage("tokenInvalid", { nxlinkType: "tokenInvalid" });
      }
      // document.removeEventListener(
      //   "visibilitychange",
      //   visibilitychangeListenner
      // );
      // window.removeEventListener("message", initForms);
      setTimeout(() => {
        if (stopped || currentIdentity().token) return;
        if (!dialstate.nowMethod || dialstate.nowMethod == 1) {
          router.push({
            path: "/iframe_login",
          });
        }
        if (dialstate.nowMethod == 2) {
          router.push({
            path: "/iframe_google",
          });
        }
      }, 1000);
    };
    const langSwitch = (val) => {
      switchLanguage({ lang: val.replace("-", "_") }).then((res) => {
        if (!isActive()) return;
        if (res.data.code === 0) {
          localStorage.setItem("locale", val);
          window.location.reload();
        } else {
          message.error(res.data.msg || res.data.message || "system error");
          if (isInvalidSession(res.data.code, res.data.msg)) {
            removeItem();
          }
        }
      });
    };
    // 提取号码国码
    // const getNumberCountryCode = (number, callback) => {
    //   getCountryCode({
    //     phoneNumber: number,
    //   }).then((res) => {
    //     console.log(res)
    //     if (res.code === 0) {
    //       return res.data
    //       typeof callback == 'function' && callback(res.data)
    //     } else {
    //       return ''
    //     }
    //   });
    // };
    // 上报登录登出
    const logoutnotices = () => {
      if (state.sipDialInfo && state.sipDialInfo.sipNum) {
        logoutNotice({
          status: "logout-web",
          sipNum: state.sipDialInfo.sipNum,
          deviceUniqueIdentification: localStorage.getItem("devicesUuid") || "",
        }).then((res) => {});
      }
    };
    // 监听页面是否激活
    const extension_activeFun = () => {
      if (state.sipDialInfo && state.isHangup == false) {
        dialstate.switchVisible = -1;
        const disCall = toRaw(state.nxwcall);
        if (disCall && disCall.state == 5) {
          disCall.register();
          state.callStatus = 4;
          if (localStorage.getItem("mStatus") != "36") {
            checkToken().then(async (response) => {
              if (!isActive()) return;
              if (response.data.code == 0) {
                // 主动查询当前状态
                let dateTime = dayjs().utc(8).format("YYYY-MM-DD HH:mm:ss");
                let unixTime = dayjs(dateTime).unix();
                const statusForm = {
                  eventType: 1,
                  sipNumber: state.sipDialInfo.sipNum,
                  timeStamp: unixTime,
                };
                sendWebSocketMessage(statusForm);
              } else {
                message.error(response.data.msg);
                if (
                  isInvalidSession(response.data.code, response.data.msg)
                ) {
                  dialstate.msgSb = 1;
                  dialstate.msgReq = 0;
                  const disCall = toRaw(state.nxwcall);
                  if (disCall) {
                    await disCall.disconnect();
                  }
                  removeItem(-1);
                }
              }
            });
          }
        }
      }
      dialstate.switchVisible = 0;
      state.isHangup = !state.isHangup;
    };

    const toDevice = () => {
      state.tabId = 4;
    };
    // 订阅全局提示
    const onCloseGlobal = (e) => {
      state.globalTips = false;
    };
    function stopLegacy() {
      if (stopped) return;
      stopped = true;
      state.hasCallout = false;
      state.calloutInfo = null;
      console.log("---------------------iframe onBeforeUnmount");
      clearInterval(callTimer);
      clearInterval(dialstate.timers);
      clearInterval(dialstate.busyTimer);
      clearInterval(state.socketInterval);
      clearInterval(state.hangupTimer);
      clearInterval(state.keepTimer);

      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("keydown", handleKeyDown);
      const phone = toRaw(state.nxwcall);
      state.nxwcall = null;
      closeSocket(true);
      return phone;
    }

    function quiesce() {
      const phone = stopLegacy();
      for (const key of ["mStatus", "handleStatus", "openCalling", "isOffline", "sipsInfo",
        "routerNumberId", "mobileExternalNumber"]) localStorage.removeItem(key);
      return disconnectPhone(phone);
    }

    onBeforeUnmount(() => stopLegacy()?.disconnect());
    return {
      ...toRefs(dialstate),
      ...toRefs(state),
      i18n2,
      numberRef,
      callRecordRef,
      monitorRef,
      teamCallBlocked,
      md5,
      common,
      formatter,
      setVolumes,
      phoneInputChange,
      callPhone,
      clickKeyBoardNumberKey,
      deleteNumber,
      changeCallCountry,
      reRegistration,
      getCountry,
      changeExternal,
      getExternalNumber,
      handleTab,
      loginOut,
      openOut,
      openMic,
      langSwitch,
      changeSipStatu,
      changeRouters,
      toDevice,
      onCloseGlobal,
    };
  },
});
</script>
<style lang="less"></style>
