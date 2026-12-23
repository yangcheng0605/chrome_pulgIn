<!-- 组件：选择工作台界面语言并执行安全的语言切换。 -->
<template>
  <section class="languages">
    <header>
      <WorkbenchBackButton :disabled="busy" :label="t('settings.back')" @click="$emit('back')" /><strong>{{
        t('settings.language')
      }}</strong>
    </header>
    <a-radio-group v-model:value="locale" class="language-options" :aria-label="t('settings.language')">
      <a-radio v-for="option in options" :key="option.value" class="language" :value="option.value" :disabled="busy">{{ option.label }}</a-radio>
    </a-radio-group>
    <p v-if="failed" role="alert">{{ t('settings.languageFailed') }}</p>
    <a-button class="save" html-type="button" :disabled="busy || locale === currentLocale" @click="save" :loading="busy">
      {{ t('settings.save') }}
    </a-button>
  </section>
</template>
<script>
import WorkbenchBackButton from '../../components/WorkbenchBackButton.vue';
import { ref } from 'vue';
import { Radio, Button } from 'ant-design-vue';
import { settingsLanguages, t } from '../i18n';
export default {
  components: { AButton: Button, WorkbenchBackButton, ARadio: Radio, ARadioGroup: Radio.Group },
  name: 'IframeLanguageSettings',
  props: {
    currentLocale: { type: String, required: true },
    applyLanguage: { type: Function, required: true },
  },
  emits: ['back'],
  setup(props) {
    const locale = ref(props.currentLocale),
      busy = ref(false),
      failed = ref(false);
    const options = settingsLanguages;
    const save = async () => {
      if (busy.value || locale.value === props.currentLocale) return;
      busy.value = true;
      failed.value = false;
      const requestedLocale = locale.value;
      try {
        if (await props.applyLanguage(requestedLocale) === false) failed.value = true;
      } catch (_) {
        failed.value = true;
      } finally {
        busy.value = false;
      }
    };
    return { t, locale, busy, failed, options, save };
  },
};
</script>
<style lang="less" scoped>
.languages {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  padding-bottom: 12px;
  box-sizing: border-box;
  color: #2d493e;
  font-size: 12px;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 16px;
}

.language-options { display: flex; flex-direction: column; flex: none; font-size: inherit; }
.language {
  flex-direction: row-reverse;
  margin: 0;
  color: inherit;
  font-size: inherit;
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 46px;
  flex: none;
  padding: 0 2px;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.language :deep(.ant-radio-inner) {
  box-sizing: border-box;
  width: 14px;
  height: 14px;
  transition-property: border-color, background-color;
}
.language::after { display: none; }
.language :deep(.ant-radio + span) {
  flex: 1;
  padding: 0;
  text-align: left;
}
.language :deep(.ant-radio-checked:not(.ant-radio-disabled) .ant-radio-inner) {
  border-color: var(--settings-primary, #00a062);
  background: #fff;
}
.language :deep(.ant-radio .ant-radio-inner::after) {
  inset: 2px;
  width: auto;
  height: auto;
  margin: 0;
  transform: none;
  transition: opacity 120ms ease-out;
}
.language :deep(.ant-radio:not(.ant-radio-disabled) .ant-radio-inner::after) {
  background: var(--settings-primary, #00a062);
}
.language :deep(.ant-radio-checked::after) {
  content: none;
}
@media (prefers-reduced-motion: reduce) {
  .language :deep(.ant-radio-inner),
  .language :deep(.ant-radio .ant-radio-inner::after) {
    transition: none;
  }
}
.save {
  width: 100%;
  min-height: 42px;
  margin-top: auto;
  flex: none;
  border: 0;
  border-radius: 12px;
  background: #08a969;
  color: white;
}
.save:disabled {
  opacity: 0.5;
}
</style>
