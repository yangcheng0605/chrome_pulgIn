<!-- 组件：展示 NXLink 产品、版本信息及相关链接。 -->
<template>
  <section class="about-settings">
    <header class="about-header">
      <WorkbenchBackButton :label="t('settings.back')" @click="$emit('back')" />
      <strong>{{ t('settings.about') }}</strong>
    </header>
    <div class="about-card">
      <img class="brand-logo" src="../../../../assets/logo_128.png" alt="" width="100" height="100" />
      <strong class="brand">NXLink</strong>
      <div class="version-row">
        <span>{{ translate('omniNavigation.extensionVersion') }}</span>
        <span>{{ extensionVersion }}</span>
      </div>
      <!-- <a-button class="extension-options" html-type="button" :disabled="transitioning" @click="$emit('open-options')">
        {{ translate('omniNavigation.extensionSettings') }}
      </a-button> -->
      <p v-if="optionsOpeningFailed" class="error" role="alert">{{ t('settings.loadFailed') }}</p>
    </div>
  </section>
</template>

<script setup>
import { Button as AButton } from 'ant-design-vue';
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import i18n from '../../i18n_config';
import { t } from '../i18n';

defineProps({ optionsOpeningFailed: Boolean, transitioning: Boolean });
defineEmits(['back', 'open-options']);

const { t: translate } = i18n.global;
const extensionVersion = chrome.runtime.getManifest().version;
</script>

<style lang="less" scoped>
.about-settings {
  min-height: 100%;
  color: #2d493e;
}
.about-header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 16px;
}

.about-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 56px 14px 32px;
  text-align: center;
}
.brand-logo {
  display: block;
  flex: none;
  object-fit: contain;
}
.brand {
  display: block;
  margin-top: 18px;
  color: #252525;
  font-size: 24px;
  line-height: 32px;
  font-weight: 500;
}
.version-row {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  color: #8c8c8c;
  font-size: 14px;
  line-height: 22px;
}
.extension-options {
  min-height: 36px;
  height: auto;
  margin-top: 20px;
  padding-block: 5px;
  border-color: #dce8e2;
  border-radius: 9px;
  color: #087b52;
  white-space: normal;
}
.error {
  margin-top: 12px;
  color: #b44848;
  font-size: 12px;
}
</style>
