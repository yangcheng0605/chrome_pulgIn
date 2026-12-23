<template>
  <div class="device_general">
    <div class="device_head">
      <a-row>
        <a-col :span="5">
          <div class="device_arrow" @click="toBack">
            <img src="../img/arrow.svg" alt="" />
          </div>
        </a-col>
        <a-col :span="14">
          <div class="device_col">
            {{ i18n2.global.t("v5.generalSetup") }}
          </div>
        </a-col>
        <a-col :span="5"></a-col>
      </a-row>
    </div>
    <ul>
      <li @click="openModal(1)">
        <div class="general_title">{{ i18n2.global.t("v5.language") }}</div>
        <div class="general_content">
          <span>{{ languageTxt }}</span>
          <img src="../img/grey_arrow.svg" alt="" />
        </div>
      </li>
      <li @click="openModal(2)">
        <div class="general_title">{{ i18n2.global.t("v5.zone") }}</div>
        <div class="general_content">
          <span>{{ timeZoneTxt }}</span>
          <img src="../img/grey_arrow.svg" alt="" />
        </div>
      </li>
    </ul>
  </div>
  <a-drawer
    height="85%"
    class="agentDrawer"
    :get-container="false"
    :style="{ position: 'absolute' }"
    placement="bottom"
    :visible="langVisible"
    @close="langVisible = false"
  >
    <template #title>
      <div class="drawerTitle">
        <p>{{ i18n2.global.t("v5.language") }}</p>
        <p class="drawerConfirm" @click="handleSave(1)">
          {{ i18n2.global.t("head.confirm") }}
        </p>
      </div>
    </template>
    <a-radio-group v-model:value="language" size="small">
      <a-radio v-for="item in langOptions" :value="item.value" :key="item.value"
        ><span>{{ item.label }}</span></a-radio
      >
    </a-radio-group>
  </a-drawer>
  <a-drawer
    height="85%"
    class="agentDrawer"
    :get-container="false"
    :style="{ position: 'absolute' }"
    placement="bottom"
    :visible="zoneVisible"
    @close="zoneVisible = false"
  >
    <template #title>
      <div class="drawerTitle">
        <p>{{ i18n2.global.t("v5.zone") }}</p>
        <p class="drawerConfirm" @click="handleSave(2)">
          {{ i18n2.global.t("head.confirm") }}
        </p>
      </div>
    </template>
    <a-radio-group v-model:value="timeZoneId" size="small">
      <a-radio
        v-for="item in timeZoneList"
        :value="item.value"
        :key="item.value"
        ><span>{{ item.label }}</span></a-radio
      >
    </a-radio-group>
  </a-drawer>
</template>
<script>
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import i18n2 from "../../utils/i18n_config.js";
import { state } from "../../utils/state";
import { switchLanguage, getTimeZone } from "../../api";
import { setIframeUtc, getIframeUtc } from "../../utils/timeZone.js";
import "../index.less";
import { message } from "ant-design-vue";

export default defineComponent({
  name: "generalSetup",
  setup() {
    const generalState = reactive({
      langVisible: false,
      zoneVisible: false,
      langOptions: [
        {
          label: i18n2.global.t("iframe.chinese"),
          value: "zh-CN"
        },
        {
          label: "English",
          value: "en-US"
        },
        {
          label: "Español",
          value: "es-MX"
        }
      ],
      language: "",
      languageTxt: "",
      timeZoneList: [],
      timeZoneId: null,
      timeZoneTxt: ""
    });

    onMounted(() => {
      generalState.language = localStorage.getItem("locale");
      generalState.langOptions.map((item) => {
        if (item.value == generalState.language) {
          generalState.languageTxt = item.label;
        }
      });
      generalState.timeZoneTxt = getIframeUtc();
    });

    const toBack = () => {
      state.generalVisible = false;
    };

    const openModal = (id) => {
      if (id == 1) {
        generalState.langVisible = true;
      } else {
        // 获取时区
        generalState.zoneVisible = true;
        generalState.timeZoneList = [];
        getTimeZone().then((res) => {
          if (res.data.code === 0) {
            const data = res.data.data || [];
            data.forEach((item) => {
              generalState.timeZoneList.push({
                value: item.id,
                offset: item.offset,
                label: `(${item.time_zone}) ${item.area}`,
                timeZone: item.time_zone
              });
            });
            const getZone = localStorage.getItem("timeZoneId")
              ? parseInt(localStorage.getItem("timeZoneId"))
              : 105;
            generalState.timeZoneId = getZone;
          }
        });
      }
    };

    const handleSave = (id) => {
      if (id == 1) {
        const langs = generalState.language;
        switchLanguage({ lang: langs.replace("-", "_") }).then((res) => {
          if (res.data.code === 0) {
            localStorage.setItem("locale", langs);
            window.location.reload();
          } else {
            message.error(response.data.msg);
          }
        });
      } else {
        generalState.timeZoneList.map((item) => {
          if (item.value == generalState.timeZoneId) {
            localStorage.setItem("timeZoneId", item.value);
            setIframeUtc(item.timeZone);
            window.location.reload();
          }
        });
      }
    };

    return {
      ...toRefs(generalState),
      ...toRefs(state),
      i18n2,
      toBack,
      handleSave,
      openModal
    };
  }
});
</script>

<style lang="less"></style>
