import { reactive } from 'vue'
import i18n2 from "./i18n_config.js";
const initialState = () => ({
    numberText: "",
    callCountry: null,
    numberJson: [
        {
            number: 1,
            label: ""
        },
        {
            number: 2,
            label: "ABC"
        },
        {
            number: 3,
            label: "DEF"
        },
        {
            number: 4,
            label: "GHI"
        },
        {
            number: 5,
            label: "JKL"
        },
        {
            number: 6,
            label: "MNO"
        },
        {
            number: 7,
            label: "PQRS"
        },
        {
            number: 8,
            label: "TUV"
        },
        {
            number: 9,
            label: "WXYZ"
        },
        {
            number: "*",
            label: ""
        },
        {
            number: 0,
            label: "+"
        },
        {
            number: "#",
            label: ""
        },
    ],
    tabList: [
        {
            id: 1,
            name: 'dailPad',
            icon: require("../img/icon_dial.svg"),
            iconAct: require("../img/icon_dial_act.svg"),
            path: "/mobileDial"
        },
        {
            id: 2,
            name: 'callLogs',
            icon: require("../img/icon_record.svg"),
            iconAct: require("../img/icon_record_act.svg"),
            path: "/mobileLog"
        },
        {
            id: 3,
            name: "monitor",
            icon: require("../img/icon_monitor.svg"),
            iconAct: require("../img/icon_monitor_act.svg"),
            path: "/setting"
        },
        {
            id: 4,
            name: 'setting',
            icon: require("../img/icon_set.svg"),
            iconAct: require("../img/icon_set_act.svg"),
            path: "/setting"
        }
    ],
    dliarStatus: [
        {
          id: 67,
          command: "Available",
          state: "Waiting",
          value: i18n2.global.t("sip_i.workfree"),
          color: "success"
        },
        {
          id: 66,
          command: "On break",
          state: "Idle",
          value: i18n2.global.t("sip_i.workbusy"),
          color: "error"
        },
        {
          id: 61,
          command: "Rest",
          state: "Meeting",
          value: i18n2.global.t("sip_i.restMeeting"),
          color: "warning"
        },
        {
          id: 62,
          command: "Rest",
          state: "Eating",
          value: i18n2.global.t("sip_i.restEating"),
          color: "warning"
        },
        {
          id: 63,
          command: "Rest",
          state: "Wc",
          value: i18n2.global.t("sip_i.restWc"),
          color: "warning"
        },
        {
          id: 64,
          command: "Rest",
          state: "Sleep",
          value: i18n2.global.t("sip_i.restSleep"),
          color: "warning"
        },
        {
          id: 65,
          command: "Rest",
          state: "Other",
          value: i18n2.global.t("sip_i.restOther"),
          color: "warning"
        }
      ],
    // tabListIdn: [
    //     {
    //         id: 1,
    //         name: i18n2.global.t("sip.dailPad"),
    //         icon: require("../img/icon_dial.svg"),
    //         iconAct: require("../img/icon_dial_act.svg"),
    //         path: "/mobileDial"
    //     }
    // ],
    callNumber: '',
    callStatus: null, // 0 发起通话
    nxwcall: null,
    currentUser: null,
    isLoginSuccess: null,
    isTimer: null,
    talkCallTime: '00:00:00',
    statusTxt: 'dialerInitialization',
    openCalling: false,
    openRecord: false,
    tabId: 1,
    isMic: false,
    sipDialInfo: {},
    ccToken: '',
    mStatus: '',
    displayNumber: '',
    routerNumberId: '',
    callType: null,
    speechTimeStatus: false,
    nowSeatStatus: null,
    isMuted: false,
    isOrNoAnwser: null,
    msgDirection: null,
    params: "",
    msgOrderId: "",
    msgCallId: "",
    msgCaller: "",
    msgCallee: "",
    callStartTimestampState: null,
    callConnectedTimestampState: null,
    otherParames: "",
    callDidNumber: null,
    afterStartTime: null,
    refuseCall: null,
    callIngNumber: '',
    desenType: null,
    // 配置中心设置信息 all
    callCenterConfig: null,
    // 自动挂断  自动取回
    autoHugupTime: null,
    autoBackTime: null, 
    activelyHangUp: null, 
    hangupTimer: null,
    keepTimer: null,
    remainingAutoHugupTime: null,
    remainingAutoBackTime: null,
    isHoldCall: null,
    // 转交
    displayTransferButton: false,
    // 满意度
    satisfactionSurveyModel: 0,
    // 音量
    playVolume: 100,
    callVolume: 100,
    // 个人中心
    dialogVisible: false,
    volumeVisible: false,
    devicesVisible: false,
     // 回铃音情况
    inprogress: false,
    progressHasVoice: false,
    progressNoVoice: false,
    // 重构相关参数
    socket: null,
    socketInterval: null,
    arrangementMsg: null,
    asminfo: {},
    getSipMessage: null,
    routeLeave: false,
    saveAsmIp:'',
    isOut: null,
    isAfterTimer: null,
    statusParameter: null,
    isHangup: false,
    // 转交、保持参数
    i_cmsIp: '',
    i_fsUuid: '',
    reloadConnectStatus: false,
    generalVisible: false,
    taskVisible: false,
    // 订阅全局提示
    globalTips: false,
    globalTxt: "",
    aiTaskList: [],
    taskValue: [],
    // 客户传参callid
    customerHangupType: "",
    placeHolderTxt: "",
    activeKey: 1,
    encryptIsType: null,

    meetingStatus: 0,//三方会议状态 0普通状态 1三方坐席建立中 2三方坐席通话中 3对话合并中 4被咨询的坐席通话中
})

export const state = reactive(initialState());

export function resetLegacyState() {
    Object.assign(state, initialState());
}
