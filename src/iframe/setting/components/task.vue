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
            {{
              !statusVisible
                ? i18n2.global.t("v5.taskSet")
                : i18n2.global.t("v5.statusNft")
            }}
          </div>
        </a-col>
        <a-col :span="5"></a-col>
      </a-row>
    </div>
    <ul v-if="!statusVisible">
      <li @click="openTask">
        <div class="general_title">{{ i18n2.global.t("v5.statusNft") }}</div>
        <div class="general_content">
          <img src="../img/grey_arrow.svg" alt="" />
        </div>
      </li>
    </ul>
    <ul v-if="statusVisible">
      <a-spin :spinning="taskLoading" style="width: 100%">
        <a-empty :image="simpleImage" v-if="listData.length <= 0" />
        <li v-for="item in listData" :key="item.taskID">
          <div class="general_title">{{ item.taskName }}</div>
          <div class="general_content">
            <a-switch :checked="item.subscribed" @change="changeSwitch(item)" :loading="switchLoding" />
          </div>
        </li>
      </a-spin>
    </ul>
  </div>
</template>
<script>
import { defineComponent, onMounted, reactive, toRefs, watch } from "vue";
import i18n2 from "../../utils/i18n_config.js";
import { state } from "../../utils/state";
import { tasklist, taskStatusSwitch } from "../../api";
import { getIframeUtc } from "../../utils/timeZone.js";
import "../index.less";
import { message, Modal, Empty } from "ant-design-vue";

export default defineComponent({
  name: "taskStatus",
  setup() {
    const taskState = reactive({
      statusVisible: false,
      listData: [],
      checked: false,
      taskLoading: false,
      switchLoding: false
    });

    watch(
      () => state.tabId,
      (val) => {
        if (val != 4) {
          taskState.statusVisible = false;
        }
      }
    );

    onMounted(() => {});

    const toBack = () => {
      if (taskState.statusVisible) {
        taskState.statusVisible = false;
      } else {
        state.taskVisible = false;
      }
    };

    const openTask = () => {
      taskState.statusVisible = true;
      taskState.taskLoading = true;
      const TaskForm = {
        taskStatus: 2,
        timeZone: getIframeUtc(),
        needShowSub: true
      };
      tasklist(TaskForm).then((res) => {
        const data = res.data.data;
        if (res.data.code === 0) {
          taskState.listData = data.taskDataList;
          taskState.taskLoading = false;
        } else {
          message.error(data.retMsg || res.data.msg);
          taskState.taskLoading = false;
        }
      });
    };
    const changeSwitch = (item) => {
      taskState.switchLoding = true;
      const postForm = {
        taskIds: [item.taskID],
        subscribed: !item.subscribed
      };
      taskStatusSwitch(postForm).then((response) => {
        if (response.data.code === 0) {
          item.subscribed = !item.subscribed;
          taskState.switchLoding = false
          message.success(item.subscribed  ? i18n2.global.t("v5.openStatus") : i18n2.global.t("v5.closeStatus"));
        } else {
          message.error(response.data.msg);
          taskState.switchLoding = false
        }
      });
    };

    return {
      ...toRefs(taskState),
      ...toRefs(state),
      simpleImage: Empty.PRESENTED_IMAGE_SIMPLE,
      i18n2,
      toBack,
      openTask,
      changeSwitch
    };
  }
});
</script>

<style lang="less"></style>
