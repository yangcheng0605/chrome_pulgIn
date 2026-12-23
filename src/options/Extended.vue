<template>
   <a-form
    :model="formState"
    :rules="rules"
    layout="vertical"
    ref="formRef"
    style="width: 65%; margin-top: 32px; min-width: 700px; max-width: 1000px"
    class="callback"
  >
    <a-form-item name="isFloatingBtn">
      <a-list item-layout="horizontal" :data-source="data">
        <template #renderItem="{ item }">
          <a-list-item>
            <a-list-item-meta :description="item.description">
              <template #title>
                {{ item.title }}
              </template>
            </a-list-item-meta>
            <template #extra>
              <a-switch v-model:checked="formState.isFloatingBtn" />
            </template>
          </a-list-item>
        </template>
      </a-list>
    </a-form-item>
    <a-form-item name="domainFlagUrl">
      <template #label>
        {{domainFlag}}
        <a-tooltip placement="top" effect="dark" overlayClassName="callbackTooltip">
          <template #title >
            <p style="font-size: 16px;">{{domainFlag_description}}</p> 
          </template>
          <QuestionCircleOutlined/>
        </a-tooltip>
      </template>
      <a-input v-model:value="formState.domainFlagUrl" />
    </a-form-item>
    <!-- <a-form-item name="serviceAddress">
      <template #label>
        {{serviceAddress}}
        <a-tooltip placement="top" effect="dark" overlayClassName="callbackTooltip">
          <template #title >
            <p style="font-size: 16px;">{{serviceAddress_description}}</p> 
          </template>
          <QuestionCircleOutlined/>
        </a-tooltip>
      </template>
      <a-input v-model:value="formState.serviceAddress" />
    </a-form-item> -->
    <a-form-item >
      <a-button type="primary" html-type="submit" @click="onSubmit">{{i18_save}}</a-button>
    </a-form-item>
  </a-form>
</template>

<script>
import { onMounted, reactive, toRaw, ref, toRefs } from "vue";
import { QuestionCircleOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
export default {
  name: "BaseComponet",
  components: { QuestionCircleOutlined },
  setup() {
    const formRef = ref();
    const state = reactive({
      data: [
        {
          title: chrome.i18n.getMessage("extended_page_title"),
          description: chrome.i18n.getMessage("extended_page_description"),
        },
      ],
      i18_save: chrome.i18n.getMessage("save"),
      domainFlag: chrome.i18n.getMessage("domainFlag"),
      domainFlag_description:  chrome.i18n.getMessage("domainFlag_description"),
      serviceAddress: chrome.i18n.getMessage("serviceAddress"),
      serviceAddress_description:  chrome.i18n.getMessage("serviceAddress_description"),
      formState: {
        isFloatingBtn: true,
        domainFlagUrl: null,
        // serviceAddress: null,
      },
    });
    const onSubmit = () => {
      formRef.value
        .validate()
        .then(() => {
          chrome.storage.local.get(["extendedOption"], (result) => {
            const extendedOption = result.extendedOption || {};
            // 更新extendedOption中的extendedConfig属性
            extendedOption.extendedConfig = toRaw(state.formState);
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
        if (result.extendedOption&&result.extendedOption.extendedConfig) {
          state.formState = {
            ...state.formState,
            ...result.extendedOption.extendedConfig,
          };
        }
      });
    });
    return {
      ...toRefs(state),
      formRef,
      onSubmit
    };
  },
};
</script>

<style lang="less" scoped>
</style>
