<template>
  <a-form
    :model="formState"
    :rules="rules"
    layout="vertical"
    ref="formRef"
    style="width: 65%; margin-top: 32px; min-width: 700px; max-width: 1000px"
    class="callback"
  >
    <a-form-item
      :label="enable_label"
      name="enable"
      :help="enable_help"
    >
      <a-list
        item-layout="horizontal"
        :data-source="data"
      >
        <template #renderItem="{ item }">
          <a-list-item>
            <a-list-item-meta :description="item.description">
              <template #title>
                {{ item.title }}
              </template>
            </a-list-item-meta>
            <template #extra>
              <a-switch v-model:checked="formState.enable" />
            </template>
          </a-list-item>
        </template>
      </a-list>
    </a-form-item>
    <a-form-item name="drUrl" >
      <template #label>
        {{callbackURL}}
        <a-tooltip placement="top" effect="dark" overlayClassName="callbackTooltip">
          <template #title >
              <p style="font-size: 16px;">{{supportedVariables}}:</p> 
              <p><span v-pre>{{callerNumber}}</span>　 {{callerNumber}}</p>
              <p><span v-pre>{{calleeNumber}}</span>　 {{calleeNumber}}</p>
              <p><span v-pre>{{sipNumber}}</span>　 {{sipNumber}}</p>
              <p><span v-pre>{{agentAccount}}</span>　 {{agentAccount}}</p>
              <!-- <p><span v-pre>{{groupNames}}</span>　 {{groupNames}}</p> -->
              <p><span v-pre>{{CampaignID}}</span>　 {{campaignId}}</p>
              <p><span v-pre>{{callId}}</span>　 {{callId}}</p>
          </template>
          <QuestionCircleOutlined/>
        </a-tooltip>
      </template>
      <a-input v-model:value="formState.drUrl" />
    </a-form-item>
    <a-form-item >
      <a-button type="primary" html-type="submit" @click="onSubmit">{{i18_save}}</a-button>
    </a-form-item>
  </a-form>
</template>

<script>
import { reactive, toRefs, toRaw, ref, onMounted } from "vue";
import { message } from "ant-design-vue";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";
export default {
  name: "CallbackComponet",
  components: { QuestionCircleOutlined },
  setup() {
    const formRef = ref();
    const state = reactive({
      formState: {
        enable: true,
        drUrl: null,
      },
      data: [
        {
          title: chrome.i18n.getMessage("callback_page_title"),
          description: chrome.i18n.getMessage("callback_page_description"),
        },
      ],
      i18_save: chrome.i18n.getMessage("save"),
      i18_select: chrome.i18n.getMessage("select"),
      callbackURL: chrome.i18n.getMessage("callbackURL"),
      supportedVariables: chrome.i18n.getMessage("supportedVariables"),
      callerNumber: chrome.i18n.getMessage("callerNumber"),
      calleeNumber: chrome.i18n.getMessage("calleeNumber"),
      sipNumber: chrome.i18n.getMessage("sipNumber"),
      agentAccount: chrome.i18n.getMessage("agentAccount"),
      groupNames: chrome.i18n.getMessage("groupNames"),
      campaignId: chrome.i18n.getMessage("campaignId"),
      callId: chrome.i18n.getMessage("callId"),
      rules: [],
    });

    const onSubmit = () => {
      formRef.value
        .validate()
        .then(() => {
          chrome.storage.local.get(["extendedOption"], (result) => {
                const extendedOption = result.extendedOption || {};
                // 更新extendedOption中的callbackConfig属性
                extendedOption.callbackConfig = toRaw(state.formState);
                chrome.storage.local.set({ extendedOption }, () => {
                    message.success("Success");
                });
            });
        })
        .catch((error) => {
          console.log("error", error);
        });
    };

    onMounted(() => {
      chrome.storage.local.get(["extendedOption"], (result) => {
        if (result.extendedOption&&result.extendedOption.callbackConfig) {
          state.formState = {
            ...state.formState,
            ...result.extendedOption.callbackConfig,
          };
        }
      });
    });

    return {
      ...toRefs(state),
      formRef,
      onSubmit,
    };
  },
};
</script>

<style scoped>
</style>
