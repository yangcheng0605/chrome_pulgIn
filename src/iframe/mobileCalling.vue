<template>
  <div class="mobile-calling">
    <div class="mobile-calling-box">
      <div class="mobile-calling-number">
        {{ `${callIngNumber}` }}
      </div>
      <div class="call-status">
        <span v-if="callStatus == 0 || callStatus == 1">
          {{
            callStatus == 0
              ? inprogress
                ? i18nText.ringings
                : i18nText.calling
              : i18nText.newCall
          }}
        </span>
        <span v-if="callStatus == 2">
          {{ talkCallTime }}
        </span>
      </div>
      <img
        :src="!inprogress ? callGif : progressHasVoice ? callGif : muteGif"
        alt=""
        class="callGIf"
        v-show="
          callStatus == 2 && !showDial && autoHugupTime == null && !keepTimer
        "
      />
      <!-- 自动挂断 -->
      <div
        :class="['autoBox', remainingAutoHugupTime < 60 ? 'auto_warnig' : '']"
        v-if="callStatus == 2 && !showDial && autoHugupTime > 0"
      >
        <span>{{ i18nText.autoHangup }}</span
        >：{{ formattedAutoHugupTime }}<span></span>
      </div>
      <!-- 自动取回 -->
      <div
        :class="['autoBox', remainingAutoBackTime < 60 ? 'auto_warnig' : '']"
        v-if="callStatus == 2 && !showDial && isHoldCall && autoBackTime > 0"
      >
        <span>{{ i18nText.autoBack }}</span
        >：{{ formattedAutoBackTime }}<span></span>
      </div>
      <div class="show-dial" v-show="showDial">
        <a-row :gutter="15">
          <a-col :span="8" v-for="(item, index) in numberJson" :key="index">
            <div
              class="mobile-number-circle"
              @click="clickKeyBoardNumberKeys(item.number)"
            >
              <div class="number-content">
                <h3>{{ item.number }}</h3>
              </div>
            </div>
          </a-col>
          <a-col :span="24">
            <div class="packUp" v-show="showDial && callStatus == 2">
              <span @click="closeDial">{{ i18nText.packUp }}</span>
            </div>
          </a-col>
        </a-row>
      </div>
      <div class="dial_btns" v-if="!showDial">
        <a-row :gutter="[30, 20]">
          <!-- 转交 -->
          <a-col :span="8" v-if="callStatus == 2 && displayTransferButton">
            <div class="dial-act-btn-row">
              <div
                :class="['btn_block', isHoldCall || meetingStatus == 4 ? 'btn_block_ban' : '']"
                @click="changeOver"
              >
                <img
                  src="./img/changeOver.svg"
                  alt=""
                  class="callingLeftRight"
                />
                <p class="btn_text">{{ i18nText.transfer }}</p>
              </div>
            </div>
          </a-col>
          <!-- 拨号盘 -->
          <a-col :span="8" v-show="!showDial && callStatus == 2">
            <div class="dial-act-btn-row">
              <div class="btn_block" @click="openDial">
                <img src="./img/showdial.svg" alt="" class="callingLeftRight" />
                <p class="btn_text">{{ i18nText.figureDisc }}</p>
              </div>
            </div>
          </a-col>
          <!-- 静音 -->
          <a-col :span="8" v-if="callStatus == 2">
            <div class="dial-act-btn-row">
              <div class="btn_block" @click="changeMuted(isMuted ? 1 : 0)">
                <img
                  src="./img/no_mute.svg"
                  alt=""
                  class="callingLeftRight"
                  v-if="!isMuted"
                />
                <img
                  src="./img/mute.svg"
                  alt=""
                  class="callingLeftRight"
                  v-if="isMuted"
                />
                <p class="btn_text">{{ i18nText.mute }}</p>
              </div>
            </div>
          </a-col>
          <!-- 保持 -->
          <a-col :span="8" v-if="callStatus == 2">
            <div class="dial-act-btn-row">
              <div
                :class="['btn_block', holdCalllodaing ? 'holdCalllodaing' : '']"
                @click="handleHoldCall(isHoldCall)"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  v-if="!isHoldCall"
                >
                  <g>
                    <path
                      id="Vector"
                      d="M4.79997 12.1551C5.65197 13.282 6.75815 14.5256 8.11633 15.8838C9.47451 17.242 10.7181 18.3482 11.8451 19.2002C12.9707 20.0521 14.3666 20.4681 15.775 20.3712C17.1834 20.2744 18.5092 19.6713 19.5076 18.6733L19.9658 18.2151C20.0988 18.0821 20.2043 17.9242 20.2763 17.7504C20.3483 17.5766 20.3854 17.3903 20.3854 17.2022C20.3854 17.0141 20.3483 16.8278 20.2763 16.654C20.2043 16.4802 20.0988 16.3223 19.9658 16.1893L18.4461 14.6696C18.3118 14.5356 18.1298 14.4603 17.94 14.4603C17.7502 14.4603 17.5681 14.5356 17.4338 14.6696L16.0701 16.0333C14.6116 17.4929 12.5825 16.594 9.99379 14.0053C7.37888 11.3893 6.4876 9.41036 7.96797 7.93109L9.3316 6.56745C9.46564 6.43309 9.54091 6.25105 9.54091 6.06127C9.54091 5.87149 9.46564 5.68945 9.3316 5.55509L7.81088 4.03436C7.67787 3.90133 7.51995 3.79581 7.34616 3.72381C7.17236 3.65181 6.98609 3.61476 6.79797 3.61476C6.60985 3.61476 6.42357 3.65181 6.24978 3.72381C6.07598 3.79581 5.91807 3.90133 5.78506 4.03436L5.32688 4.49254C4.3287 5.49085 3.72539 6.81658 3.62834 8.22497C3.53129 9.63336 3.94706 11.0293 4.79888 12.1551H4.79997ZM7.10288 16.8973C5.70106 15.4955 4.55233 14.2027 3.65669 13.0191C2.5958 11.6177 2.07788 9.87966 2.19859 8.12611C2.3193 6.37256 3.0705 4.72193 4.31342 3.47909L4.7716 3.02091C5.03764 2.75468 5.35354 2.54349 5.70123 2.3994C6.04892 2.25532 6.4216 2.18115 6.79797 2.18115C7.17433 2.18115 7.54701 2.25532 7.89471 2.3994C8.2424 2.54349 8.55829 2.75468 8.82433 3.02091L10.3418 4.54054C11.1818 5.38054 11.1818 6.73982 10.3418 7.57982L8.97815 8.94345C8.3956 9.526 8.72833 10.7151 11.0072 12.9929C13.284 15.2707 14.5014 15.5762 15.0556 15.0209L16.4192 13.6573C16.8223 13.2542 17.3689 13.0278 17.9389 13.0278C18.5088 13.0278 19.0555 13.2542 19.4585 13.6573L20.9781 15.1758C21.2442 15.4418 21.4553 15.7577 21.5993 16.1053C21.7432 16.4528 21.8174 16.8254 21.8174 17.2016C21.8174 17.5779 21.7432 17.9504 21.5993 18.298C21.4553 18.6456 21.2442 18.9614 20.9781 19.2275L20.52 19.6856C19.2772 20.929 17.6264 21.6806 15.8726 21.8015C14.1188 21.9224 12.3805 21.4045 10.9789 20.3435C9.79633 19.4478 8.5036 18.2991 7.10178 16.8962L7.10288 16.8973ZM14.1872 3.48018H14.5287C14.6734 3.48018 14.8121 3.53765 14.9144 3.63994C15.0167 3.74223 15.0741 3.88097 15.0741 4.02563V10.054C15.0741 10.1987 15.0167 10.3374 14.9144 10.4397C14.8121 10.542 14.6734 10.5995 14.5287 10.5995H14.1872C14.0426 10.5995 13.9038 10.542 13.8015 10.4397C13.6993 10.3374 13.6418 10.1987 13.6418 10.054V4.02563C13.6418 3.954 13.6559 3.88308 13.6833 3.8169C13.7107 3.75072 13.7509 3.69059 13.8015 3.63994C13.8522 3.58929 13.9123 3.54911 13.9785 3.5217C14.0447 3.49429 14.1156 3.48018 14.1872 3.48018ZM18.4854 3.48018H18.8258C18.9704 3.48018 19.1092 3.53765 19.2115 3.63994C19.3138 3.74223 19.3712 3.88097 19.3712 4.02563V10.054C19.3712 10.1987 19.3138 10.3374 19.2115 10.4397C19.1092 10.542 18.9704 10.5995 18.8258 10.5995H18.4843C18.3397 10.5995 18.2009 10.542 18.0986 10.4397C17.9963 10.3374 17.9389 10.1987 17.9389 10.054V4.02563C17.9389 3.88097 17.9963 3.74223 18.0986 3.63994C18.2009 3.53765 18.3397 3.48018 18.4843 3.48018H18.4854Z"
                      :fill="holdCalllodaing ? 'rgba(255,255,255,.4)' : 'white'"
                    />
                  </g>
                </svg>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  v-else
                >
                  <g>
                    <g id="Group 427319485">
                      <path
                        id="Vector"
                        d="M12.5863 12.427C12.24 12.7709 11.6808 12.7699 11.3357 12.4248L6.93982 8.02894L11.3316 3.62945C11.6785 3.2819 12.2416 3.28166 12.5888 3.62889V3.62889C12.9358 3.97592 12.9358 4.53855 12.5888 4.88557L9.44543 8.02894L12.5885 11.172C12.9353 11.5188 12.9343 12.0814 12.5863 12.427V12.427Z"
                        :fill="
                          holdCalllodaing ? 'rgba(255,255,255,.4)' : 'white'
                        "
                      />
                      <path
                        id="Vector_2"
                        d="M15.9176 20.9997H8.08201C4.85924 20.9997 2.23853 18.379 2.23853 15.1562V14.6161C2.23853 14.1272 2.63492 13.7308 3.1239 13.7308V13.7308C3.61288 13.7308 4.00928 14.1272 4.00928 14.6161V15.1562C4.00928 15.691 4.11462 16.2207 4.3193 16.7148C4.52397 17.2089 4.82396 17.6579 5.20215 18.0361C5.96594 18.7999 7.00185 19.2289 8.08201 19.2289H15.9176C16.4524 19.2289 16.982 19.1236 17.4762 18.9189C17.9703 18.7142 18.4193 18.4143 18.7974 18.0361C19.1756 17.6579 19.4756 17.2089 19.6803 16.7148C19.885 16.2207 19.9903 15.691 19.9903 15.1562V12.987C19.9903 12.4522 19.885 11.9226 19.6803 11.4285C19.4756 10.9343 19.1756 10.4854 18.7974 10.1072C18.4193 9.72899 17.9703 9.429 17.4762 9.22433C16.982 9.01965 16.4524 8.91431 15.9176 8.91431H9.07363V7.14355H15.9176C19.1404 7.14355 21.7611 9.76427 21.7611 12.987V15.1651C21.7611 18.379 19.1404 20.9997 15.9176 20.9997Z"
                        :fill="
                          holdCalllodaing ? 'rgba(255,255,255,.4)' : 'white'
                        "
                      />
                      <rect
                        id="Rectangle 12719"
                        x="2.48596"
                        y="10.7896"
                        width="2.79715"
                        height="1.75326"
                        rx="0.876629"
                        transform="rotate(-54.4406 2.48596 10.7896)"
                        :fill="
                          holdCalllodaing ? 'rgba(255,255,255,.4)' : 'white'
                        "
                      />
                    </g>
                  </g>
                </svg>
                <!-- <img
                  src="./img/hold.svg"
                  alt=""
                  class="callingLeftRight"
                  v-if="!isHoldCall"
                /> -->
                <!-- <img
                  src="./img/changeBack.svg"
                  alt=""
                  class="callingLeftRight"
                  v-else
                /> -->
                <p class="btn_text">
                  <LoadingOutlined v-if="holdCalllodaing" />
                  {{ isHoldCall ? i18nText.resume : i18nText.hold }}
                </p>
              </div>
            </div>
          </a-col>
        </a-row>
      </div>
      <a-drawer
        height="85%"
        class="agentDrawer"
        :get-container="false"
        :style="{ position: 'absolute' }"
        placement="bottom"
        :visible="agentVisible"
        @close="onClose"
      >
        <template #title>
          <div class="drawerTitle">
            <p>{{ i18nText.transfer }}</p>
            <p class="drawerConfirm" @click="handleTransfer">
              {{ i18nText.confirm }}
            </p>
          </div>
        </template>
        <a-form
            class="transfer-form"
            ref="transmitRef"
            layout="vertical"
            :rules="transmitRules"
            :model="transmitSearch"
          >
            <a-row>
              <a-col :span="24">
                <a-form-item
                  name="groupId"
                  :label="i18n2.global.t('sip_i.transmitAgentGroup')"
                >
                  <a-select
                    v-model:value="transmitSearch.groupId"
                    allowClear
                    showSearch
                    :filter-option="filterGroupOption"
                    :placeholder="i18n2.global.t('sip_i.selectTransmitAgentGroup')"
                    class="transfer-select"
                    @change="handleChangeGroup"
                  >
                    <a-select-option
                      v-for="item in agentGroupList"
                      :key="item.groupNo"
                      :value="item.groupNo"
                      :label="item.groupName"
                    >
                      {{ item.groupName }}
                    </a-select-option>
                  </a-select>
                </a-form-item>
                <a-form-item
                  name="agentId"
                  :label="i18n2.global.t('sip_i.transmitAgent')"
                >
                  <a-select
                    v-model:value="transmitSearch.agentId"
                    allowClear
                    showSearch
                    :filter-option="filterGroupOption"
                    :placeholder="i18n2.global.t('sip_i.selectTransmitAgent')"
                    class="transfer-select"
                  >
                    <a-select-option
                      v-for="item in agentList"
                      :key="item.sipNum"
                      :value="item.sipNum"
                      :label="item.agentName"
                    >
                      {{ item.agentName }}
                    </a-select-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>
      </a-drawer>
      <div class="dial-act-btn">
        <!-- <div class="dial-act-btn-row" v-show="showDial && callStatus == 2">
        </div> -->
        <div
          :class="
            callStatus == 1 ? 'dial-act-btn-row-half' : 'dial-act-btn-row'
          "
          v-if="callStatus == 1"
        >
          <img
            src="./img/call_out.svg"
            alt=""
            class="hangupBtn"
            @click="anwserCall"
          />
        </div>
        <div
          :class="
            callStatus == 1 ? 'dial-act-btn-row-half' : 'dial-act-btn-row'
          "
          v-if="activelyHangUp"
        >
          <img
            src="./img/hangup.svg"
            alt=""
            class="hangupBtn"
            @click="hangUpCall"
          />
          <p
            class="hangup_title"
            v-if="callStatus == 2 && satisfactionSurveyModel == 1"
          >
            {{ i18nText.hangUp }}
          </p>
        </div>
        <div
          :class="'dial-act-btn-row'"
          v-if="callStatus == 2 && satisfactionSurveyModel == 1"
        >
          <img
            src="./img/DTMFhangup.svg"
            alt=""
            class="hangupBtn"
            :style="[meetingStatus === 4 ? {
            'pointer-events': 'none',
            'opacity': '0.5'
          } : {}]"
            @click="DTMFHangUpCall"
          />
          <p class="hangup_title">{{ i18nText.satisfactionSurvey }}</p>
        </div>
        <!-- <div class="dial-act-btn-row" v-show="showDial && callStatus == 2">
        </div> -->
      </div>
    </div>
  </div>
</template>
<script>
import {
  defineComponent,
  onMounted,
  reactive,
  toRefs,
  toRaw,
  computed,
  ref,
  watch,
  onBeforeUnmount
} from "vue";
import {
  queryAgentGroup,
  callHoldSet,
  transmitGroup,
  satisfiedHangup,
  getIdleAgent
} from "./api";
import { state } from "./utils/state";
import i18n2 from "./utils/i18n_config.js";
import "./index.less";
import { message } from "ant-design-vue";
import { LoadingOutlined } from "@ant-design/icons-vue";
export default defineComponent({
  components: { LoadingOutlined },
  setup() {
    const transmitRef = ref()
    const ingState = reactive({
      i18nText: {
        ringings: i18n2.global.t("sip_i.ringings"),
        calling: i18n2.global.t("sip_i.calling"),
        newCall: i18n2.global.t("sip_i.newCall"),
        packUp: i18n2.global.t("iframe.packUp"),
        transfer: i18n2.global.t("iframe.transfer"),
        figureDisc: i18n2.global.t("iframe.figureDisc"),
        mute: i18n2.global.t("iframe.mute"),
        resume: i18n2.global.t("iframe.resume"),
        hold: i18n2.global.t("iframe.hold"),
        confirm: i18n2.global.t("head.confirm"),
        autoHangup: i18n2.global.t("iframe.autoHangup"),
        autoBack: i18n2.global.t("iframe.autoBack"),
        hangUp: i18n2.global.t("iframe.hangUp"),
        satisfactionSurvey: i18n2.global.t("iframe.satisfactionSurvey")
      },
      agentVisible: false,
      groupNo: null,
      agentGroupList: null,
      showDial: false,
      holdCalllodaing: null,
      callGif: require("./img/call.gif"),
      muteGif: require("./img/mute.png"),
      transmitSearch: {
        groupId: null,
        agentId: null
      },
      transmitRules: {
        groupId: [
          {
            required: true,
            message: i18n2.global.t("sip_i.selectTransmitAgentGroup"),
            trigger: "blur"
          }
        ]
      },
      agentList: []
    });

    watch(
      () => state.customerHangupType,
      (val) => {
        if (val) {
          switch (val) {
            case 1:
              hangUpCall();
              break;
            case 2:
              handleValTwo();
              break;
            default:
              break;
          }
          state.customerHangupType = null;
        }
      }
    );
    watch(
      () => state.isHoldCall,
      (val) => {
        if (state.isHoldCall && state.autoBackTime != null) {
          keepInterval();
        } else if (!state.isHoldCall && state.keepTimer) {
          clearInterval(state.keepTimer); //删除定时器
          state.keepTimer = null;
          state.remainingAutoBackTime = 0;
        }
        ingState.holdCalllodaing = false;
      }
    );
    const handleValTwo = () => {
      if (state.satisfactionSurveyModel === 1) {
        DTMFHangUpCall();
      } else {
        message.warning(i18n2.global.t("v5.setSatisfiedBtn"));
        sendToWebMessage("customizedHangupCode", {
          nxlinkType: "customizedHangupCode",
          content: {
            code: 3
          }
        });
      }
    };
    const sendToWebMessage = (messageType, message) => {
      chrome.runtime.sendMessage({
        active: "toWebMessage",
        messageType,
        message
      });
    };

    onMounted(() => {
      getAgentGroup();
    });
    // 获取坐席组
    const getAgentGroup = () => {
      queryAgentGroup().then((res) => {
        const data = res.data.data;
        if (res.data.code === 0) {
          ingState.agentGroupList = data;
        } else {
          message.error(res.data.msg);
        }
      });
    };
    const openDial = () => {
      ingState.showDial = true;
    };
    const closeDial = () => {
      ingState.showDial = false;
    };
    const anwserCall = () => {
      if (state.nxwcall != null) {
        const nxwcallPlace = toRaw(state.nxwcall);
        nxwcallPlace.answerCall();
        state.callStatus = 2;
        localStorage.setItem("mStatus", 11);
      }
    };
    const hangUpCall = () => {
      if (state.nxwcall != null) {
        ingState.showDial = false;
        state.openCalling = false;
        ingState.holdCalllodaing = false;
        state.isOrNoAnwser = 0;
        state.isHoldCall = false;
        const nxwcallPlace = toRaw(state.nxwcall);
        if (state.satisfactionSurveyModel == 2) {
          const hangupForm = {
            satisfactionSurveyModel: state.satisfactionSurveyModel,
            sipNumber: state.sipDialInfo.sipNum,
            uuid: state.i_fsUuid,
            direction: state.msgDirection,
            cmsIp: state.i_cmsIp,
            callId: state.msgCallId
          };
          satisfiedHangup(hangupForm).then((response) => {
            if (response.data.code === 0) {
              nxwcallPlace.hangupCall();
            } else {
              message.error(
                response.data.msg || response.data.message || "system error"
              );
              nxwcallPlace.hangupCall();
            }
          });
        } else {
          nxwcallPlace.hangupCall();
        }
      }
    };
    const DTMFHangUpCall = () => {
      if (state.nxwcall != null) {
        ingState.showDial = false;
        state.openCalling = false;
        ingState.holdCalllodaing = false;
        state.isOrNoAnwser = 0;
        state.isHoldCall = false;
        const nxwcallPlace = toRaw(state.nxwcall);
        const hangupForm = {
          satisfactionSurveyModel: state.satisfactionSurveyModel,
          sipNumber: state.sipDialInfo.sipNum,
          uuid: state.i_fsUuid,
          direction: state.msgDirection,
          cmsIp: state.i_cmsIp,
          callId: state.msgCallId
        };
        satisfiedHangup(hangupForm).then((response) => {
          if (response.data.code === 0) {
            nxwcallPlace.hangupCall();
          } else {
            message.error(
              response.data.msg || response.data.message || "system error"
            );
            nxwcallPlace.hangupCall();
          }
        });
      }
    };
    const clickKeyBoardNumberKeys = (num) => {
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
      if (state.callStatus == 2) {
        nxwcallDtmf.sendDTMF(num.toString());
        state.callIngNumber += num;
      }
    };
    const changeOver = () => {
      if (state.isHoldCall) {
        message.warning(i18n2.global.t("iframe.calling_changeOver_hint"));
      } else {
        ingState.agentVisible = true;
      }
    };
    const changeMuted = (id) => {
      state.isMuted = id == 0 ? true : false;
      const nxCall = toRaw(state.nxwcall);
      nxCall.muteCall(state.isMuted);
    };
    // 呼叫保持
    const handleHoldCall = (status) => {
      ingState.holdCalllodaing = true;
      state.remainingAutoBackTime = state.autoBackTime;
      const nxCall = toRaw(state.nxwcall);
      nxCall.holdCall(!status);
    };
    // 自动取回倒计时
    const keepInterval = () => {
      const keepCount = parseInt(state.autoBackTime);
      if (!state.keepTimer) {
        state.remainingAutoBackTime = keepCount;
        state.keepTimer = setInterval(() => {
          if (state.remainingAutoBackTime > 0) {
            state.remainingAutoBackTime--;
          } else {
            handleHoldCall(true);
            message.warn(i18n2.global.t("iframe.calling_back_hint"));
          }
        }, 1000);
      }
    };
    // 转接
    const handleTransfer = () => {
      transmitRef.value.validate().then(() => {
        const actionForm = {
          groupCode: ingState.transmitSearch.groupId,
          transferTosipNumber: ingState.transmitSearch.agentId,
          satisfactionSurveyModel: state.satisfactionSurveyModel,
          sipNumber: state.sipDialInfo.sipNum,
          uuid: state.i_fsUuid,
          direction: state.msgDirection,
          cmsIp: state.i_cmsIp,
          callId: state.msgCallId
        };
        transmitGroup(actionForm).then((response) => {
          if (response.data.code === 0) {
            console.log("------transfer:--------", ingState.groupNo);
            ingState.transmitSearch = {
              groupId: null,
              agentId: null
            }
            ingState.agentVisible = false;
          } else {
            message.error(
              response.data.msg || response.data.message || "system error"
            );
          }
        });
        message.success(i18n2.global.t("iframe.transferSuccess"));
      })
    };
    const onClose = () => {
      ingState.transmitSearch = {
              groupId: null,
              agentId: null
            }
      ingState.agentVisible = false;
    };
    const formatTime = (time) => {
      const minutes = Math.floor(time / 60);
      const seconds = time % 60;
      return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
        2,
        "0"
      )}`;
    };
    const formattedAutoHugupTime = computed(() => {
      return formatTime(state.remainingAutoHugupTime);
    });
    const formattedAutoBackTime = computed(() => {
      return formatTime(state.remainingAutoBackTime);
    });
    const filterGroupOption = (input, option) => {
      return option.label.toLowerCase().indexOf(input.toLowerCase()) >= 0;
    };
    // 获取在线坐席
    const handleChangeGroup = (value) => {
      const postForm = {
        groupCode: value,
        appId: "1",
        sign: "1"
      }
      getIdleAgent(postForm).then((response) => {
        if (response.data.code === 0) {
          ingState.agentList = response.data.data.agentInfos
        } else {
          proxy.$errorMeaasgeManage(response);
        }
      });
    }

    onBeforeUnmount(() => {
      console.log('---------------------calling onBeforeUnmount')
      // 清理所有定时器
      if (state.keepTimer) {
        clearInterval(state.keepTimer);
        state.keepTimer = null;
      }
    });
    return {
      transmitRef,
      ...toRefs(state),
      ...toRefs(ingState),
      i18n2,
      formattedAutoHugupTime,
      formattedAutoBackTime,
      openDial,
      closeDial,
      hangUpCall,
      DTMFHangUpCall,
      clickKeyBoardNumberKeys,
      anwserCall,
      handleHoldCall,
      handleTransfer,
      onClose,
      changeOver,
      changeMuted,
      filterGroupOption,
      handleChangeGroup
    };
  }
});
</script>
<style lang="less">
.autoBox {
  border-radius: 100px;
  width: 177px;
  font-size: 14px;
  color: #fff;
  background: rgba(255, 255, 255, 0.15);
  line-height: 38px;
  text-align: center;
  margin: 30px auto 10px;
  transition: color 0.8s;
  &.auto_warnig {
    // color: #F04646 !important;
    background: #ff6565;
  }
}
.show-dial {
  width: 100%;
  margin-top: 25px;
  padding: 0 50px;
  margin-top: 55px;
  box-sizing: border-box;
  .mobile-number-circle {
    width: 50px;
    height: 50px;
    margin: 0 auto;
    border-radius: 50%;
    text-align: center;
    display: flex;
    justify-content: center;
    align-items: center;
    flex-flow: wrap;
    color: #ffffff;
    background: rgba(255, 255, 255, 0.1);
    margin-bottom: 10px;
    cursor: pointer;

    .number-content {
      width: 100%;

      h3 {
        font-weight: 500;
        font-size: 22px;
        width: 100%;
        color: #ffffff;
        // margin-bottom: 0;
        margin: 0;
      }

      p {
        width: 100%;
        font-size: 12px;
        color: #ffffff;
        margin-bottom: 0;
      }
    }
  }

  .mobile-call-button {
    width: 75px;
    height: 75px;
    margin: 0 auto;
    display: flex;
    justify-content: center;
    align-items: center;

    img {
      width: 100%;
      height: 100%;
    }
  }

  .mobile-delete-button {
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;

    .delete-number {
      width: 46px;
    }
  }
  .packUp {
    color: #fff;
    background: hsla(0, 0%, 100%, 0.1);
    border-radius: 50px;
    font-size: 15px;
    padding: 8px 0;
  }
  .hide-dial {
    text-align: center;
    line-height: 24px;
    font-size: 14px;
    color: #ffffff;
    display: flex;
    justify-content: center;
    align-items: center;
  }
}
.callGIf {
  width: 65%;
  height: 35px;
  display: block;
  margin: 0 auto;
  margin-top: 40px;
  // margin-bottom: 110px;
  margin-bottom: 30px;
}
.dial_btns {
  padding: 0 29px 0;
  position: absolute;
  bottom: 130px;
  width: 100%;
  box-sizing: border-box;
  .dial-act-btn-row {
    text-align: center;
    color: #fff;
    .btn_block {
      cursor: pointer;
      &.holdCalllodaing {
        pointer-events: none;
        cursor: not-allowed !important;
        p {
          color: rgba(255, 255, 255, 0.4);
        }
      }
    }
    .btn_block_ban {
      pointer-events: none;
      opacity: 0.5;
    }
    .btn_text {
      color: #fff;
      margin: 0;
      font-size: 12px;
      line-height: 16px;
    }
    .callingLeftRight {
      width: 20px;
      height: 20px;
      display: inline-block;
    }
    span {
      font-size: 14px;
      color: #ffffff;
    }
  }
}
.agentDrawer {
  border-radius: 20px 20px 0 0;
  .ant-drawer-header {
    padding: 12px 10px;
    .ant-drawer-close {
      margin-right: 5px;
      color: #222;
      font-size: 12px;
      padding: 2px;
    }
    .drawerTitle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #222;
      line-height: 13px;
      .drawerConfirm {
        color: #00a062;
        cursor: pointer;
      }
    }
  }
  .ant-drawer-body {
    padding: 0 10px;
  }
  .ant-radio-group {
    width: 100%;
    .ant-radio-wrapper {
      width: 100%;
      padding: 13px 0 !important;
      border-bottom: 1px solid #ebedf0;
      font-size: 12px;
      color: #222;
      line-height: 24px;
      & > span {
        padding: 0;
      }
      .ant-radio {
        display: none;
      }
    }
    .ant-radio-wrapper-checked {
      color: #00a062;
    }
    .ant-radio-wrapper-checked::after {
      content: "";
      display: inline-block;
      color: #000;
      width: 15px;
      height: 15px;
      position: absolute;
      right: 0;
      top: 50%;
      transform: translateY(-50%);
      color: #00a062;
      background: url(./img/check.svg) no-repeat;
    }
  }
}
.dial-act-btn {
  width: 100%;
  // margin: 0 auto;
  display: flex;
  align-items: center;
  // justify-content: center;
  justify-content: space-around;
  position: absolute;
  bottom: 40px;
  // left: 0;
  // padding: 0 20px;
  box-sizing: border-box;

  .dial-act-btn-row {
    width: 33.333%;
    text-align: center;
    cursor: pointer;
    color: #fff;
    //   .callingLeftRight {
    //     width: 22px;
    //     display: inline-block;
  }
  span {
    font-size: 14px;
    color: #ffffff;
  }
  .dial-act-btn-row-half {
    width: 50%;
  }
  .hangup_title {
    margin: 0;
    margin-top: 5px;
  }
}
.transfer-form{
  margin-top: 16px;
  .ant-form-item-label{
    label{
      font-size: 12px;
    }
  }
  .transfer-select{
    font-size: 12px;
    text-align: left;
  }
  .ant-form-item-explain-error{
    text-align: left;
    font-size: 12px;
  }
}
// 媒体查询
@media screen and (min-width: 501px) {
  .show-dial {
    .hide-dial {
      line-height: 50px;
    }
  }
}
</style>
<style lang="less" scoped>
.agentDrawer {
  .ant-drawer-header {
    padding: 12px 10px;
    .ant-drawer-close {
      margin-right: 5px;
      color: #222;
      font-size: 12px;
      padding: 2px;
    }
    .drawerTitle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #222;
      line-height: 13px;
      .drawerConfirm {
        color: #00a062;
        cursor: pointer;
      }
    }
  }
  .ant-drawer-body {
    padding: 0 10px;
  }
}
</style>
