<template>
  <div class="survey-message">
    <component :is="url ? 'a' : 'div'" class="survey-message-card" :href="url || undefined"
      :target="url ? '_blank' : undefined" :rel="url ? 'noopener noreferrer' : undefined">
      <img :src="surveyIcon" alt="" />
      <span>
        <strong>{{ t('workbench.satisfactionSurvey') }}</strong>
        <small>{{ row.message?.survey_template_name || '—' }}</small>
      </span>
    </component>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import i18n from '../i18n_config';
import surveyIcon from '../assets/satisfaction.svg';
import { surveyMessageUrl } from './utils/satisfaction';

const props = defineProps({ row: { type: Object, required: true }, linkable: Boolean });
const { t } = i18n.global;
const url = computed(() => props.linkable ? surveyMessageUrl(props.row) : '');
</script>

<style scoped>
.survey-message { width: 156px; max-width: 100%; }
.survey-message-card { display: flex; gap: 9px; align-items: center; color: #17231f; }
.survey-message-card img { width: 28px; height: 28px; flex: none; }
.survey-message-card span { min-width: 0; }
.survey-message-card strong, .survey-message-card small { display: block; overflow-wrap: anywhere; }
.survey-message-card strong { font-size: 13px; font-weight: 600; }
.survey-message-card small { margin-top: 2px; color: #6b7672; font-size: 11px; }
a.survey-message-card:hover strong { text-decoration: underline; text-underline-offset: 2px; }
</style>
