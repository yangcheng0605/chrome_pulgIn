<template>
  <div class="settings">
    <div class="setting_head">
      <span v-if="displayName" class="setting_avatar" aria-hidden="true">{{ avatarInitial }}</span>
      <img v-else class="setting_avatar" src="./img/head.png" alt="" />
      <div class="setting_info">
        <h3>{{ displayName || "-" }}</h3>
        <div v-if="email && email !== displayName" class="setting_email">{{ email }}</div>
        <div class="setting_profile_bottom">
          <div v-if="userInfo.tenantName || displayRole" class="setting_membership">
            <span v-if="userInfo.tenantName" class="setting_tenant">{{ userInfo.tenantName }}</span>
            <span v-if="displayRole" class="setting_role">{{ displayRole }}</span>
          </div>
          <button v-if="switchTeam" type="button" class="setting_team_button" @click="teamOpen = true">
            {{ teamLabel }}
          </button>
        </div>
      </div>
    </div>
    <div class="setting_content">
      <div class="setting_box">
        <h3>{{ i18nText.commonlyUsed }}</h3>
        <ul>
          <li
            v-for="(item, index) in abilityList"
            :key="index"
            @click="openSet(item.id)"
          >
            <div>
              <img :src="item.icon" alt="" />
              <span>{{ item.label }}</span>
            </div>
            <RightOutlined />
          </li>
        </ul>
      </div>
      <div class="logoutBtn" @click="logout">{{ i18nText.lLgOut }}</div>
    </div>
    <div class="device_data" v-if="devicesVisible">
      <Devices />
    </div>
    <div class="device_data" v-if="generalVisible">
      <GeneralSetup />
    </div>
    <div class="device_data" v-if="taskVisible">
      <Task />
    </div>
    <TeamSettings v-if="teamOpen && switchTeam" class="legacy-team-drawer"
      :api="teamApi" :switch-team="switchTeam" :current-team-id="userInfo.defaultTenantId"
      :connected-call="teamCallBlocked" :locale="i18n2.global.locale.value" @back="teamOpen = false" />
  </div>
</template>
<script>
import { computed, defineComponent, reactive, ref, toRefs, watch } from "vue";
import { state } from "../utils/state";
import i18n2 from "../utils/i18n_config.js";
import "./index.less";
import Devices from "./components/devices.vue";
import GeneralSetup from "./components/general.vue";
import Task from "./components/task.vue";
import TeamSettings from "../omni/settings/components/TeamSettings.vue";
import { t as settingsText } from "../omni/settings/i18n";
import { RightOutlined } from "@ant-design/icons-vue";
export default defineComponent({
  name: 'iframeSetting',
  components: { Devices, RightOutlined, GeneralSetup, Task, TeamSettings },
  props: {
    userInfo: { type: Object, required: true },
    teamApi: Object,
    switchTeam: Function,
    teamCallBlocked: Boolean,
  },
  setup(props) {
    const teamOpen = ref(false);
    const email = computed(() => props.userInfo.email || localStorage.getItem("emailAccount") || "");
    const displayName = computed(() => props.userInfo.tenantNickName || props.userInfo.nickname ||
      email.value || props.userInfo.phone || "");
    const avatarInitial = computed(() => Array.from(displayName.value.trim())[0]?.toUpperCase());
    const displayRole = computed(() => {
      const { systemRoles, roleName } = props.userInfo;
      return (Array.isArray(systemRoles) && systemRoles.find(role =>
        Number(role?.system_id) === 5 && role.role_name)?.role_name) || roleName;
    });
    const teamLabel = computed(() => settingsText("settings.switchTeam", undefined, i18n2.global.locale.value));
    const setState = reactive({
      i18nText:{
        commonlyUsed: i18n2.global.t("iframe.commonlyUsed"),
        lLgOut: i18n2.global.t("iframe.lLgOut"),
      },
      abilityList: [
        {
          id: 1,
          icon: require("./img/general.svg"),
          label: i18n2.global.t("v5.generalSetup")
        },
        {
          id: 2,
          icon: require("./img/voice.svg"),
          label: i18n2.global.t("iframe.volumesControl")
        },
        {
          id: 3,
          icon: require("./img/extention.svg"),
          label: i18n2.global.t("iframe.extensionSetting"),
        },
        {
          id: 4,
          icon: require("./img/device.svg"),
          label: i18n2.global.t("iframe.equementManager")
        },
        {
          id: 5,
          icon: require("./img/setting.svg"),
          label: i18n2.global.t("v5.taskSet")
        }
      ],
    });
    watch(
      () => state.tabId,
      (val) => {
        if (val != 4) {
          state.generalVisible = false;
          state.volumeVisible = false;
          state.devicesVisible = false;
          state.taskVisible = false;
          teamOpen.value = false;
        }
      }
    );
    const logout = () => {
      state.dialogVisible = true;
    };
    const openSet = (id) => {
      switch (id) {
        case 1:
          state.generalVisible = true;
          break;
        case 2:
          state.volumeVisible = true;
          break;
        case 3: // 打开配置页
          chrome.runtime.sendMessage({ active: 'openConfig'})
          break;
        case 4:
          state.devicesVisible = true;
          break;
          case 5:
          state.taskVisible = true;
          break;
        default:
          break;
      }
    };

    const { devicesVisible, generalVisible, taskVisible } = toRefs(state);
    return {
      ...toRefs(setState),
      devicesVisible,
      generalVisible,
      taskVisible,
      teamOpen,
      email,
      displayName,
      avatarInitial,
      displayRole,
      teamLabel,
      i18n2,
      logout,
      openSet
    };
  }
});
</script>
