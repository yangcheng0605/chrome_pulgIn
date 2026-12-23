<template>
  <div class="monitor-time">
    <img src="./img/time.svg" alt="" class="status-icon-time" />
    <a-date-picker
      :bordered="false"
      :allowClear="false"
      dropdownClassName="minitor-date"
      v-model:value="value1"
      @change="changeDate"
      style="width: 30%; padding: 4px 6px 4px"
    >
      <template #suffixIcon>
        <img src="./img/down.svg" alt="" class="time-down" />
      </template>
    </a-date-picker>
  </div>
  <div class="monitor-content">
    <a-spin :spinning="monitorLoading" style="width: 100%">
      <div class="monitor-call">
        <ul>
          <li>
            <div class="general_title">
              <img src="./img/callin.svg" alt="" />
              <span>{{ i18n2.global.t("v5.inboundCount") }}</span>
            </div>
            <div class="general_content">{{ monitorList.inCount }}</div>
          </li>
          <li>
            <div class="general_title">
              <img src="./img/callout.svg" alt="" />
              <span>{{ i18n2.global.t("v5.outboundCount") }}</span>
            </div>
            <div class="general_content">{{ monitorList.outCount }}</div>
          </li>
        </ul>
      </div>
      <div class="monitor-status">
        <a-row :gutter="10">
          <a-col :span="12">
            <div class="status-col">
              <img src="./img/work.svg" alt="" />
              <h3>{{ i18n2.global.t("v5.workTimes") }}</h3>
              <p>{{ monitorList.workDurationStr }}</p>
            </div>
          </a-col>
          <a-col :span="12">
            <div class="status-col">
              <img src="./img/rest.svg" alt="" />
              <h3>{{ i18n2.global.t("v5.restTime") }}</h3>
              <p>{{ monitorList.restDurationStr }}</p>
            </div>
          </a-col>
          <a-col :span="12">
            <div class="status-col">
              <img src="./img/busy.svg" alt="" />
              <h3>{{ i18n2.global.t("v5.busyStatusDuration") }}</h3>
              <p>{{ monitorList.busyDurationStr }}</p>
            </div>
          </a-col>
          <a-col :span="12">
            <div class="status-col">
              <img src="./img/idle.svg" alt="" />
              <h3>{{ i18n2.global.t("v5.idleStatusDuration") }}</h3>
              <p>{{ monitorList.freeDurationStr }}</p>
            </div>
          </a-col>
          <a-col :span="12">
            <div class="status-col">
              <img src="./img/duration.svg" alt="" />
              <h3>{{ i18n2.global.t("v5.dialedStatusDuration") }}</h3>
              <p>{{ monitorList.callDurationStr }}</p>
            </div>
          </a-col>
          <a-col :span="12">
            <div class="status-col">
              <img src="./img/acw.svg" alt="" />
              <h3>{{ i18n2.global.t("v5.tidyStatusDuration") }}</h3>
              <p>{{ monitorList.wrapUpDurationStr }}</p>
            </div>
          </a-col>
        </a-row>
      </div>
    </a-spin>
  </div>
</template>
<script>
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import { getMonitorList } from "../api";
import i18n2 from "../utils/i18n_config.js";
import dayjs from "dayjs";
import { getIframeUtc } from "../utils/timeZone";
import { state } from "../utils/state";
import "./index.less";
import { message } from "ant-design-vue";

export default defineComponent({
  name: "iframeMonitor",
  setup() {
    const monitorState = reactive({
      value1: dayjs(),
      monitorList: {},
      monitorLoading: true
    });

    const getMonitordata = () => {
      monitorState.monitorLoading = true;
      const year = monitorState.value1.year();
      const month = monitorState.value1.month() + 1; // 月份是从0开始的，所以需要加1
      const lastDay = monitorState.value1.date();
      const day = lastDay < 10 ? `0${lastDay}` : lastDay;
      const postDate = `${year}-${month}-${day}`;
      const monitorForm = {
        startDate: postDate,
        timeZone: getIframeUtc()
      };
      getMonitorList(monitorForm).then((res) => {
        if (res.data.code === 0) {
          monitorState.monitorList = res.data.data[0];
          monitorState.monitorLoading = false;
        } else {
          message.error(response.data.msg);
          monitorState.monitorLoading = false;
        }
      });
    };
    const changeDate = (date, dateString) => {
      getMonitordata();
    };
    return {
      ...toRefs(monitorState),
      ...toRefs(state),
      i18n2,
      getMonitordata,
      changeDate
    };
  }
});
</script>
