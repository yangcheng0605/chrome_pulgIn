<template>
  <main class="omni-options" data-options="omni">
    <header>
      <img src="../assets/head.png" alt="NXLink" />
      <h1>{{ t('omniNavigation.extensionSettings') }}</h1>
    </header>
    <nav :aria-label="t('omniNavigation.extensionSettings')">
      <button v-for="item in tabs" :key="item.id" type="button" :aria-pressed="current === item.id"
        @click="current = item.id">{{ item.title }}</button>
    </nav>
    <section class="options-card">
      <Extended v-if="current === 'general'" />
      <Callout v-else />
    </section>
  </main>
</template>

<script setup>
import { ref } from 'vue';
import i18n from '../iframe/omni/i18n_config';
import Callout from './Callout.vue';
import Extended from './Extended.vue';

const { t, locale } = i18n.global;
locale.value = { zh: 'zh-CN', es: 'es-MX' }[chrome.i18n.getUILanguage().split('-')[0]] || 'en-US';
const current = ref('general');
const tabs = [
  { id: 'general', title: chrome.i18n.getMessage('extendedTitle') },
  { id: 'callout', title: chrome.i18n.getMessage('calloutTitle') },
];
</script>

<style scoped>
.omni-options {
  max-width: 760px; margin: 0 auto; padding: 18px clamp(14px, 4vw, 28px);
  color: #18372e; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif;
}
.omni-options header { display: grid; gap: 14px; }
.omni-options img { width: 90px; height: auto; }
.omni-options h1 { margin: 0; font-size: 20px; }
.omni-options nav { display: flex; gap: 14px; margin: 10px 0 16px; border-bottom: 1px solid #dce8e2; }
.omni-options nav button {
  min-width: 0; min-height: 42px; padding: 0 4px; border: 0; background: transparent; color: #536d60; cursor: pointer;
}
.omni-options nav button[aria-pressed="true"] { box-shadow: inset 0 -2px #00a062; color: #087b52; font-weight: 700; }
.options-card { min-width: 0; padding: 16px; border: 1px solid #dce8e2; border-radius: 12px; }
.options-card :deep(form.callback) { width: 100% !important; min-width: 0 !important; margin-top: 0 !important; }
.options-card :deep(.ant-list-item-meta) { min-width: 0; overflow-wrap: anywhere; }
.options-card :deep(.ant-form-item:last-child) { margin-bottom: 0; }
</style>
