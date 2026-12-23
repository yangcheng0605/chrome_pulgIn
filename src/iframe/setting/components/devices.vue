<template>
  <div class="devices_iframe">
    <div class="device_head">
      <a-row>
        <a-col :span="5">
          <div class="device_arrow" @click="toBack">
            <img src="../img/arrow.svg" alt="" />
          </div>
        </a-col>
        <a-col :span="14">
          <div class="device_col">
            {{ i18n2.global.t("iframe.equementManager") }}
          </div>
        </a-col>
        <a-col :span="5" class="manager_col" @click="openCheckBox">
          {{ i18n2.global.t("v6.manage") }}
        </a-col>
      </a-row>
    </div>
    <div class="device_iframe_content">
      <div
        class="current_device"
        v-if="equipmentOnlineList && equipmentOnlineList.length > 0"
      >
        <div
          class="nowEquipmentContent"
          v-for="item in equipmentOnlineList"
          :key="item.id"
        >
          <img
            :src="
              require(`../img/equipment_${
                item.device_type ? equipmentTypes[item.device_type].icon : 'web'
              }.svg`)
            "
            class="equipment_icon"
            alt=""
          />
          <img
            src="../img/online.svg"
            class="equipment_online"
            alt=""
            v-if="item.online_device == 0"
          />
          <div class="nowEquipmentContentTxt device_iframe_info">
            <p>{{ item.device_name }}</p>
            <p>{{ item.device_type }} {{ item.device_version }}</p>
            <!--  •  -->
            <p>
              {{
                item.device_online_status == true
                  ? "Online"
                  : item.last_login_time
              }}
            </p>
          </div>
        </div>
      </div>
      <a-checkbox-group v-model:value="deviceCheckList" style="width: 100%">
        <ul>
          <li
            v-for="item in equipmentHistoryList"
            :key="item.device_unique_identification"
            :class="checkVisiable ? 'openCheck' : ''"
          >
            <a-checkbox :value="item.device_unique_identification">
              <img
                :src="require(`../img/equipment_${item.icon}.svg`)"
                class="equipment_icon"
                alt=""
              />
              <div class="equipment_icon_div">
                <img
                  src="../img/online.svg"
                  alt=""
                  v-if="item.online_device == 0"
                />
                <!-- <img
              src="../img/equipment_delete.svg"
              class="equipment_delete"
              @click="deleteEquipment(item)"
              alt=""
            /> -->
              </div>
              <div class="device_iframe_info">
                <p>{{ item.device_name }}</p>
                <p>{{ item.device_type }} {{ item.device_version }}</p>
                <p>
                  {{
                    item.device_online_status == true
                      ? "Online"
                      : item.last_login_time
                  }}
                </p>
              </div>
            </a-checkbox>
          </li>
        </ul>
      </a-checkbox-group>
    </div>
    <div class="deviceManage" v-if="checkVisiable">
      <div class="deviceMange_container">
        <div class="deviceMange_checkbox">
          <a-checkbox
            v-model:checked="checkAll"
            :indeterminate="indeterminate"
            @change="onCheckAllChange"
          >
          </a-checkbox>
        </div>
        <div class="deviceMange_action">
          <span @click="closeManage">{{ i18n2.global.t("head.cancel") }}</span>
          <span @click="deleteEquipment" style="color: #e53f48">{{
            i18n2.global.t("head.delete")
          }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
<script>
import {
  defineComponent,
  getCurrentInstance,
  onMounted,
  reactive,
  toRefs,
  watch
} from "vue";
import { message, Modal } from "ant-design-vue";
import "../index.less";
import { state } from "../../utils/state";
import i18n2 from "../../utils/i18n_config.js";
import {
  logoutNotice,
  getEquipment,
  removeEquipment,
  getOnlineEquipment,
  batchNotice,
  batchRemoveEquipment
} from "../../api";
import Cookies from "js-cookie";
export default defineComponent({
  name: "iframeDevices",
  setup() {
    const { proxy } = getCurrentInstance();
    const setState = reactive({
      i18nText: {
        equementManager: i18n2.global.t("iframe.equementManager")
      },
      equipmentTypes: {
        Browser: { icon: "web" },
        "Browser Extension": { icon: "extention" },
        "Browser Iframe": { icon: "iframe" },
        Android: { icon: "phone" }
      },
      equipmentList: [],
      equipmentOnlineList: null,
      equipmentHistoryList: [],
      deviceCheckList: [],
      checkVisiable: false,
      indeterminate: true,
      checkAll: false
    });

    onMounted(() => {
      getEquipmentArr();
    });
    const getEquipmentArr = () => {
      getEquipment().then((res) => {
        if (res.data.code === 0) {
          setState.equipmentList = res.data.data;
          const uuid = localStorage.getItem("devicesUuid");
          setState.equipmentOnlineList = setState.equipmentList.filter(
            (item) => item.device_unique_identification == uuid
          );
          setState.equipmentHistoryList = setState.equipmentList.filter(
            (item) => item.device_unique_identification != uuid
          );
          setState.equipmentHistoryList.map((item) => {
            switch (item.device_type) {
              case "Browser":
                item.icon = "web";
                break;
              case "Browser Extension":
                item.icon = "extention";
                break;
              case "Browser Iframe":
                item.icon = "iframe";
                break;
              case "Android":
                item.icon = "phone";
                break;
              case "Browser SDK":
                item.icon = "web";
                break;
              case "iOS":
                item.icon = "phone";
                break;
            }
          });
          const devicesAllId = [];
          setState.equipmentList.map((item) => {
            devicesAllId.push(item.device_unique_identification);
          });
          getOnlineEquipment({ deviceList: devicesAllId }).then((response) => {
            if (response.data.code === 0) {
              const onlineIds = response.data.data.bindDeviceIds;
              onlineIds.map((data) => {
                setState.equipmentHistoryList.map((item) => {
                  if (item.device_unique_identification == data) {
                    item.online_device = 0;
                  }
                });
                setState.equipmentOnlineList.map((item) => {
                  if (item.device_unique_identification == data) {
                    item.online_device = 0;
                  }
                });
              });
            } else {
              proxy.$errorMeaasgeManage(response, true);
            }
          });
        } else {
          proxy.$errorMeaasgeManage(res, true);
        }
      });
    };
    const deleteEquipment = (item) => {
      if (setState.deviceCheckList.length <= 0) {
        return;
      }
      Modal.confirm({
        title: i18n2.global.t("iframe.moves"),
        content: i18n2.global.t("iframe.moveEquement"),
        okText: i18n2.global.t("head.confirm"),
        cancelText: i18n2.global.t("head.cancel"),
        class: "loginout",
        onOk() {
          const logoutDevice = JSON.parse(
            JSON.stringify(setState.deviceCheckList)
          );
          batchRemoveEquipment({
            deviceUniqueIdentifications: setState.deviceCheckList
          }).then((res) => {
            if (res.data.code === 0) {
              message.success(i18n2.global.t("v6.deleteSuccess"));
              closeManage();
              try {
                logoutnotice(logoutDevice);
                getEquipmentArr();
              } catch (error) {
                console.log(error);
              }
            } else {
              proxy.$errorMeaasgeManage(res, true);
            }
          });
        },
        onCancel() {}
      });
    };
    const closeManage = () => {
      setState.checkVisiable = false;
      setState.deviceCheckList = [];
    };
    const logoutnotice = (deviceUniqueIdentification) => {
      const sipInfo =
        Cookies.get("sipInfo") && JSON.parse(Cookies.get("sipInfo"));
      // if (sipInfo && sipInfo.sipNum) {
      batchNotice({
        status: "logout-web",
        sipNum: (sipInfo && sipInfo.sipNum) || "",
        deviceUniqueIdentifications: deviceUniqueIdentification || ""
      }).then((res) => {
        console.log(res);
      });
      // }
    };
    const toBack = () => {
      state.devicesVisible = false;
    };
    const openCheckBox = () => {
      setState.checkVisiable = true;
    };

    const onCheckAllChange = (e) => {
      const deviceIds = [];
      setState.equipmentHistoryList.map((item) => {
        deviceIds.push(item.device_unique_identification);
      });
      Object.assign(setState, {
        deviceCheckList: e.target.checked ? deviceIds : [],
        indeterminate: false
      });
    };
    watch(
      () => setState.deviceCheckList,
      (val) => {
        setState.indeterminate =
          !!val.length && val.length < setState.equipmentHistoryList.length;
        setState.checkAll = val.length === setState.equipmentHistoryList.length;
      }
    );

    return {
      ...toRefs(setState),
      ...toRefs(state),
      i18n2,
      toBack,
      deleteEquipment,
      openCheckBox,
      onCheckAllChange,
      closeManage
    };
  }
});
</script>
