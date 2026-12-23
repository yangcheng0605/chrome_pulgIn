<template>
  <a-form
    :model="formState"
    layout="vertical"
    ref="formRef"
    style="width: 65%; margin-top: 32px; min-width: 700px; max-width: 1000px"
    class="callback"
  >
    <a-form-item name="enable">
      <a-list item-layout="horizontal" :data-source="data">
        <template #renderItem="{ item }">
          <a-list-item>
            <a-list-item-meta :description="item.description">
              <template #title>
                {{ item.title }}
              </template>
            </a-list-item-meta>
            <template #extra>
              <a-switch v-model:checked="formState.isNumberMatch" @change="handleCheckedChanged" />
            </template>
          </a-list-item>
        </template>
      </a-list>
    </a-form-item>
  </a-form>
</template>

<script>
import { onMounted, reactive, toRaw, ref, toRefs } from "vue";
import { message } from "ant-design-vue";
export default {
  name: "BaseComponet",
  // components: { Switch },
  setup() {
    const formRef = ref();
    const state = reactive({
      data: [
        {
          title: chrome.i18n.getMessage("callout_page_title"),
          description: chrome.i18n.getMessage("callout_page_description"),
        },
      ],
      formState: {
        isNumberMatch: true,
      },
    });
    const handleCheckedChanged = () => {
      chrome.storage.local.get(["extendedOption"], (result) => {
        const extendedOption = result.extendedOption || {};
        // 更新extendedOption中的callConfig属性
        extendedOption.callConfig = toRaw(state.formState);
          chrome.storage.local.set({ extendedOption }, () => {
            message.success("Success");
        });
      });
    };
    onMounted(() => {
      chrome.storage.local.get(["extendedOption"], (result) => {
        if (result.extendedOption&&result.extendedOption.callConfig) {
          state.formState = {
            ...state.formState,
            ...result.extendedOption.callConfig,
          };
        }
      });
    });
    return {
      ...toRefs(state),
      handleCheckedChanged
    };
  },
};
</script>

<style lang="less" scoped>
</style>
