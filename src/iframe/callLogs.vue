<template>
  <div class="mobie-record">
    <!-- <h3 class="record-title">{{ i18nText.callLogs }}</h3> -->
    <a-tabs
      v-model:activeKey="activeKey"
      :centered="true"
      :tabBarGutter="46"
      class="record-tabs"
      @change="changeRecordTab"
    >
      <a-tab-pane :key="1" :tab="i18nText.callLogs">
        <a-spin :spinning="loadings">
          <div class="record-list" v-if="recordList && recordList.length > 0">
            <ul class="record-ul">
              <li v-for="(item, index) in recordList" :key="index">
                <div class="record-left">
                  <div class="record-top">
                    <p class="record-number">
                      <span class="record-number-name">
                        {{
                          item.direction == 0 || item.direction == 2
                            ? item.displayCaller
                            : item.displayCallee
                        }}</span
                      >
                      <span class="record-remark">{{
                        item.remark ? item.remark : ""
                      }}</span>
                    </p>
                  </div>
                  <div class="accessStatus">
                    {{ item.accessStatus }}
                  </div>
                  <div class="record-bottom">
                    <span class="record-date">{{ item.endTime }}</span>
                    <span class="record-time">
                      {{ common.format(item.callDuration) }}
                    </span>
                  </div>
                </div>
                <div class="record-right">
                  <img
                    :src="require(`./img/${item.callIcon}.svg`)"
                    alt=""
                    class="nx-record-ing-call"
                    @click="backCalling(item)"
                    v-if="item.canCallback == true"
                  />
                  <img
                    :src="require(`./img/noCall.svg`)"
                    alt=""
                    class="nx-record-ing-call"
                    v-else
                  />
                </div>
              </li>
            </ul>
          </div>
          <div class="empty" v-else>
            <a-empty :image="simpleImage" :description="i18nText.empty" />
          </div>
        </a-spin>
      </a-tab-pane>
      <a-tab-pane :key="2" :tab="i18nText.messageList">
        <a-spin :spinning="messageLoding">
          <a-empty :image="simpleImage" v-if="voicemailList.length <= 0" />
          <div class="record-list voicemail">
            <ul class="record-ul">
              <li v-for="(item) in voicemailList" :key="item.id">
                <div class="record-left">
                  <div class="record-top">
                    <p class="record-number">
                      <span
                        class="record-number-name"
                        style="margin-right: 6px"
                      >
                        {{
                          item.direction == 0 || item.direction == 2
                            ? item.displayCaller
                            : item.displayCallee
                        }}</span
                      >
                      <img
                        :src="
                          require(`./img/${
                            item.callback == true ? 'msg1' : 'msg2'
                          }.svg`)
                        "
                        alt=""
                        class="msg-icon"
                      />
                      <span
                        :class="
                          item.callback == true ? 'msg-status' : 'msg-nots'
                        "
                        >{{
                          item.callback == true
                            ? i18nText.calledBack
                            : i18nText.noCallBack
                        }}</span
                      >
                    </p>
                    
                  </div>
                  <div class="message-bottom">
                    <span class="record-date">{{ item.endTime }}</span>
                  </div>
                  <div class="message-voice">
                    <audio
                      :ref="
                        (el) => {
                          audiosRef[item.id] = el;
                        }
                      "
                      controlslist="nodownload noplaybackrate"
                      @play="onPlay(item.id)"
                      controls
                      class="audio"
                      id="player"
                    >
                      <source
                        :src="`${item.leavemsgUrl}?t=${new Date(
                          new Date().toLocaleDateString()
                        ).getTime()}`"
                      />
                      {{ i18nText.notSupportAudio }}
                    </audio>
                  </div>
                </div>
                <div class="record-right">
                  <img
                    :src="require(`./img/recall.svg`)"
                    alt=""
                    class="nx-message-ing-call"
                    @click="backCalling(item)"
                    v-if="item.canCallback == true"
                  />
                  <img
                    :src="require(`./img/noCall.svg`)"
                    alt=""
                    class="nx-message-ing-call"
                    v-else
                  />
                </div>
              </li>
            </ul>
          </div>
        </a-spin>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>
<script>
import {
  defineComponent,
  onMounted,
  reactive,
  toRefs,
  toRaw,
  ref,
  getCurrentInstance
} from "vue";
import { workbenchRecord, messageList } from "./api";
import common from "./utils/common";
import dayjs from "dayjs";
import { state } from "./utils/state";
import { message, Empty } from "ant-design-vue";
import i18n2 from "./utils/i18n_config.js";
import { getIframeUtc } from "./utils/timeZone.js";
const simpleImage = Empty.PRESENTED_IMAGE_SIMPLE;

export default defineComponent({
  setup() {
    const audiosRef = ref([]);
    const states = reactive({
      i18nText: {
        callLogs: i18n2.global.t("record.callLogs"),
        empty: i18n2.global.t("iframe.empty"),
        messageList: i18n2.global.t("record.messageList"),
        notSupportAudio: i18n2.global.t("record.notSupportAudio"),
        calledBack: i18n2.global.t("record.calledBack"),
        noCallBack: i18n2.global.t("record.noCallBack")
      },
      tabId: 2,
      recordList: [],
      loadings: true,
      voicemailList: [],
      messageLoding: true
    });

    const changeRecordTab = (value) => {
      console.log(value);
      if (value == 1) {
        initRecord();
      } else {
        initMessage();
      }
    };

    const initRecord = () => {
      let postForm = {
        direction: null,
        answered: null,
        timeZone: getIframeUtc()
      };
      states.loadings = true;
      workbenchRecord(postForm).then((response) => {
        if (response.data.code === 0) {
          // answered:true接通,false未接通
          response.data.data.map((item) => {
            switch (item.answered) {
              case true:
                item.callIcon =
                  item.direction == 0 || item.direction == 2 ? "in" : "out";
                break;
              case false:
                item.callIcon =
                  item.direction == 0 || item.direction == 2 ? "noAns" : "out";
                break;
              default:
                break;
            }
          });
          states.recordList = response.data.data;
          states.loadings = false;
        } else {
          message.error(response.data.msg);
        }
      });
    };

    const initMessage = () => {
      // 留言列表
      const messageListForm = {
        current: 1,
        size: 30,
        timeZone: getIframeUtc(),
        startDate: dayjs()
          .subtract(2, "day")
          .startOf("day")
          .format("YYYY-MM-DD HH:mm:ss"),
        endDate: dayjs().endOf("day").format("YYYY-MM-DD HH:mm:ss")
      };
      states.messageLoding = true;
      messageList(messageListForm).then((response) => {
        if (response.data.code === 0) {
          states.voicemailList = response.data.data.records;
          states.messageLoding = false;
        } else {
          message.error(response.data.msg);
          states.messageLoding = false;
        }
      });
    };

    const backCalling = (item) => {
      let number = "";
      if (item.direction == 0) {
        number = item.caller;
      } else if (item.direction == 2) {
        number = item.clientSipFrom;
      } else {
        number = item.callee;
      }
      if (number) {
        if (state.isMic == false) {
          message.warning(
            "If you fail to obtain a microphone, please enable the microphone permission first"
          );
          return;
        }
        if (state.callStatus == -2) {
          message.warning("No agent information");
          return;
        }
        if (state.callStatus == null) {
          message.warning("The dialer is in the initialization.");
          return;
        }
        if (state.callStatus == -1) {
          message.warning("The dialer failed to register.");
          return;
        }
        if (
          state.callStatus === 0 ||
          state.callStatus === 1 ||
          state.callStatus === 2
        ) {
          message.warning("In a call");
          return;
        }
        state.callNumber = number;
        state.callIngNumber = number;
        state.callStatus = 0;
        if (state.nxwcall) {
          state.openCalling = true;
          const backCall = toRaw(state.nxwcall);
          // localStorage.setItem("lasterCallNumber",  state.numberText);
          // localStorage.setItem("lasterCallCountry", callCountrys);
          if (item.didNumberId == null || item.didNumberId == 0) {
            let hdrs;
            if (item.routerId) {
              hdrs = new Array(
                `X-CallBack-Call-ID: ${item.callId}`,
                `X-NXCC-Router-ID:  ${item.routerId}`
              );
            } else {
              hdrs = new Array(`X-CallBack-Call-ID: ${item.callId}`);
            }
            backCall.placeCall(number, hdrs);
          } else {
            let hdrs = new Array(
              `X-NXCC-Out-Caller-Number:  ${
                item.direction == 0 ? item.callee : item.clientSipFrom
              }`,
              `X-CallBack-Call-ID: ${item.callId}`
            );
            backCall.placeCall(number, hdrs);
          }
        }
      } else {
        message.warning("The record has no number");
      }
    };

    const onPlay = (curIndex) => {
      pauseOtherAudios(curIndex);
    };

    const pauseOtherAudios = (excludeId) => {
      states.voicemailList.forEach((item) => {
        if (item.id !== excludeId) {
          audiosRef.value[item.id].pause();
        }
      });
    };

    return {
      audiosRef,
      ...toRefs(states),
      ...toRefs(state),
      common,
      dayjs,
      simpleImage,
      onPlay,
      backCalling,
      initRecord,
      initMessage,
      changeRecordTab
    };
  }
});
</script>
<style lang="less">
// 通话记录
.mobie-record {
  width: 100%;
  height: 100%;
  background-color: #ffffff;
  overflow-x: hidden;
  .record-title {
    // width: 100%;
    font-size: 16px;
    color: #000000;
    line-height: 30px;
    margin: 20px 0;
    // padding: 15px 15px 0 15px;
  }
  .ant-spin .ant-spin-dot-item {
    background-color: #00a062 !important;
  }
  .record-list {
    width: 100%;
    height: 100%;
    overflow-y: scroll;
  }
  .record-ul {
    width: 100%;
    padding: 0 15px;
    padding-bottom: 50px;
    box-sizing: border-box;
    height: calc(100vh - 65px);
    li {
      width: 100%;
      padding: 11.5px 0;
      display: flex;
      border-bottom: 1px solid #eeeeee;
      .record-left {
        width: 100%;
        text-align: left;
        .record-top {
          width: 100%;
          p {
            display: inline-block;
            vertical-align: middle;
          }
          .record-number {
            line-height: 18px;
            margin: 0;
            span {
              vertical-align: middle;
            }
            .record-number-name {
              font-size: 14px;
              color: #000000;
            }
            .record-remark {
              font-size: 12px;
              color: #999999;
              margin-left: 15px;
            }
          }
        }
        .accessStatus {
          font-size: 12px;
          color: #999999;
          margin-top: 4px;
          margin-bottom: 4px;
        }
        .record-bottom {
          width: 100%;
          display: flex;
          justify-content: space-between;
          span {
            display: inline-block;
            font-size: 12px;
            color: #999999;
            line-height: 14px;
          }
          .record-date {
            // margin-right: 25px;
            // margin-top: 4px;
            width: 60%;
            // text-align: right;
          }
          .record-time {
            text-align: right;
            width: 40%;
          }
        }
        .message-bottom {
          width: 100%;
          display: flex;
          justify-content: space-between;
          span {
            width: 60%;
            text-align: left;
            display: inline-block;
            font-size: 12px;
            color: #999999;
            line-height: 14px;
          }
        }
      }
      .record-right {
        width: 20%;
        display: flex;
        justify-content: flex-end;
        // align-items: center;
        align-items: flex-start;
        margin-top: 2px;
        img {
          width: 20px;
          display: block;
        }
      }
    }
    li:last-child {
      border-bottom: none;
    }
  }
  .voicemail{
    .record-top{
      margin-bottom: 8px;
    }
    .message-bottom{
      margin-bottom: 6px;
    }
    .record-right{
      img{
        width: 25px !important;
        height: 25px;
      }
    }
  }
  .empty {
    margin-top: 30%;
  }
  .ant-spin-nested-loading {
    height: calc(100% - 70px);
    overflow: hidden;
    .ant-spin-container {
      height: 100%;
    }
  }
  .message-voice {
    width: 100%;
    height: 26px;
    margin-top: 10px;
    audio {
      width: 100%;
      height: 100%;
    }
  }
  .msg-icon {
    width: 10px;
    height: 10px;
    margin-right: 3px;
    vertical-align: middle;
  }
  .msg-status {
    font-size: 10px;
    color: #0fd057;
  }
  .msg-nots {
    font-size: 10px;
    color: #bfbfbf;
  }
}
// 媒体查询
@media screen and (min-width: 501px) {
  /* 在屏幕宽度大于 500px 时应用的样式 */
  .mobie-record {
    height: 100%;
  }
  .mobie-record {
    .record-ul {
      padding-bottom: 60px;
    }
  }
}
audio::-webkit-media-controls-panel{
  background-color: #00a062;
}
audio::-webkit-media-controls-mute-button{
  filter: invert(100%) brightness(100%) contrast(100%);
}
audio::-webkit-media-controls-play-button{
  filter: invert(100%) brightness(100%) contrast(100%);
}
audio::-webkit-media-controls-current-time-display{
  color: #fff;
  font-size: 12px;
}
audio::-webkit-media-controls-time-remaining-display{
  color: #fff;
  font-size: 12px;
}

audio::-webkit-media-controls-timeline{
  filter: invert(100%) brightness(100%) contrast(100%);
}
audio::-webkit-media-controls-volume-slider{
  filter: invert(100%) brightness(100%) contrast(100%);
}
audio::-webkit-media-controls-seek-back-button{
  filter: invert(100%) brightness(100%) contrast(100%);
}



</style>
