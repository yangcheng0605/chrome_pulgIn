<!-- 组件：FAQ 分类与条目选择面板，支持直接发送或填入草稿。 -->
<template>
  <div class="faq-panel" @keydown.esc.stop="$emit('close')">
    <section class="faq-sheet" role="dialog" :aria-label="t('workbench.faqTitle')">
      <header>
        <div class="heading">
          <strong>{{ t('workbench.faqTitle') }}</strong>
        </div>
        <a-button
          type="text"
          ref="closeButton"
          :aria-label="t('workbench.close')"
          @click="$emit('close')"
        >
          <CloseOutlined />
        </a-button>
      </header>
      <div class="faq-body">
        <form class="faq-filters" @submit.prevent="search()">
          <div class="faq-search-row">
            <a-input
              v-model:value="query"
              :aria-label="t('workbench.faqSearch')"
              :placeholder="t('workbench.faqSearch')"
              @input="queueSearch"
            />
            <a-button type="text" html-type="submit" :aria-label="t('workbench.faqSearch')"
              ><SearchOutlined
            /></a-button>
            <a-button
              type="text"
              class="filter-toggle"
              :class="{ active: language || type }"
              :aria-expanded="filtersExpanded"
              @click="filtersExpanded = !filtersExpanded"
            >
              {{ t('workbench.faqFilter') }}
            </a-button>
          </div>
          <div v-show="filtersExpanded" class="filter-fields">
            <label class="faq-field">
              <!-- <span>{{ t('workbench.language') }}</span> -->
              <a-select
                :value="language || undefined"
                :placeholder="t('workbench.language')"
                allow-clear
                :options="languageOptions"
                :loading="languagesLoading"
                :disabled="languagesLoading || languagesFailed"
                :get-popup-container="popupContainer"
                :list-height="192"
                :aria-label="t('workbench.language')"
                @change="changeLanguage"
              />
            </label>
            <label class="faq-field">
              <!-- <span>{{ t('workbench.faqType') }}</span> -->
              <a-select
                :value="type || undefined"
                :placeholder="t('workbench.faqType')"
                allow-clear
                :options="typeOptions"
                :get-popup-container="popupContainer"
                :list-height="192"
                :aria-label="t('workbench.faqType')"
                @change="changeType"
              />
            </label>
          </div>
        </form>
        <a-radio-group
          v-if="language && groups.length"
          class="category-tabs"
          :value="group"
          :aria-label="t('workbench.faqGroup')"
          @change="selectCategory($event.target.value)"
        >
          <a-radio-button v-for="item in categoryTabs" :key="item.id" :value="item.id">
            {{ item.name }}<span v-if="item.count != null">（{{ item.count }}）</span>
          </a-radio-button>
        </a-radio-group>
        <div class="autocomplete-row">
          <div class="autocomplete-label">
            <span>{{ t('workbench.faqAutocomplete') }}</span>
            <a-tooltip
              :title="t('workbench.faqAutocompleteHint')"
              :trigger="['hover', 'focus', 'click']"
              :get-popup-container="popupContainer"
              overlay-class-name="iframe-faq-tooltip"
              color="#fff"
              placement="bottomLeft"
            >
              <a-button
                type="text"
                class="help-button"
                :aria-label="t('workbench.faqAutocompleteHint')"
              >
                <QuestionCircleOutlined />
              </a-button>
            </a-tooltip>
            <small v-if="preferences.loading || preferences.saving"><WorkbenchLoading /></small>
          </div>
          <a-switch
            class="autocomplete-switch"
            size="small"
            :checked="!!preferences.enabled"
            :aria-label="t('workbench.faqAutocomplete')"
            :loading="preferences.loading || preferences.saving"
            :disabled="!preferences.loaded || preferences.loading || preferences.saving"
            @change="setAutocomplete"
          />
        </div>
        <p
          v-if="preferences.error"
          class="issue"
          :class="{ warning: preferences.error === 'load' }"
          role="alert"
        >
          {{
            t(
              preferences.error === 'load'
                ? 'workbench.faqPreferenceLoadFailed'
                : 'workbench.faqPreferenceSaveFailed'
            )
          }}
          <a-button type="text" v-if="preferences.error === 'load'" @click="reloadPreferences">
            {{ t('workbench.retry') }}
          </a-button>
        </p>

        <p v-if="languagesFailed" class="issue warning" role="alert">
          {{ t('workbench.faqLanguagesFailed') }}
          <a-button type="text" @click="loadLanguages">{{ t('workbench.retry') }}</a-button>
        </p>

        <div class="entries" :aria-busy="loading">
          <p v-if="loading && !items.length" class="notice"><WorkbenchLoading /></p>
          <p v-else-if="failed" class="issue" role="alert">
            {{ t('workbench.faqLoadFailed') }}
            <a-button type="text" @click="loadPage(retryPage)">{{ t('workbench.retry') }}</a-button>
          </p>
          <p v-else-if="!items.length" class="notice">{{ t('workbench.faqEmpty') }}</p>
          <article v-for="item in items" :key="item.id" class="entry">
            <div class="entry-main">
              <a-button
                type="text"
                class="entry-content"
                :title="item.content"
                :disabled="busy || !isUsableEntry(item)"
                @click="$emit('choose', item)"
              >
                <strong v-if="item.question">{{ item.question }}</strong>
                <div class="entry-meta">
                  <span v-if="languageName(item)" :title="t('workbench.language')">{{
                    languageName(item)
                  }}</span>
                  <span v-if="groupName(item)" :title="t('workbench.faqGroup')">{{
                    groupName(item)
                  }}</span>
                </div>
                <span class="entry-answer">{{ item.content }}</span>
              </a-button>
            </div>
            <a-button type="text" class="entry-send" :disabled="busy || !isUsableEntry(item)"
              @click="send(item)">{{ t('workbench.send') }}</a-button>
            <div v-if="Array.isArray(item.media_infos) && item.media_infos.length" class="media-preview">
              <img
                v-for="(media, index) in item.media_infos.filter((media) => media?.url)"
                :key="index"
                :src="media.url"
                loading="lazy"
                alt=""
              />
              <p>{{ t('workbench.faqImageCount', { count: item.media_infos.length }) }}</p>
            </div>
          </article>
          <a-button
            type="text"
            v-if="hasMore && !failed"
            class="more"
            :disabled="loading || busy"
            @click="loadPage(page + 1)"
          >
            <WorkbenchLoading v-if="loading" /><span>{{ t('workbench.more') }}</span>
          </a-button>
        </div>
      </div>
      <p v-if="issue" class="issue draft-issue" role="alert">{{ issue }}</p>
    </section>
  </div>
</template>

<script>
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { CloseOutlined, SearchOutlined, QuestionCircleOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';
import { getFaqDraft } from './utils/faq.js';
import { Input, Button, Select, Radio, Switch, Tooltip } from 'ant-design-vue';

const { t } = i18n.global;
const pageSize = 10;

export default {
  name: 'IframeFaqPicker',
  components: {
    ARadioGroup: Radio.Group,
    ARadioButton: Radio.Button,
    ASwitch: Switch,
    AInput: Input,
    AButton: Button,
    WorkbenchLoading,
    CloseOutlined,
    SearchOutlined,
    QuestionCircleOutlined,
    ATooltip: Tooltip,
    ASelect: Select,
  },
  props: {
    api: { type: Object, required: true },
    initialQuery: { type: String, default: '' },
    preferences: { type: Object, default: () => ({ loaded: false }) },
    setAutocomplete: { type: Function, default: () => false },
    reloadPreferences: { type: Function, default: () => false },
    busy: { type: Boolean, default: false },
    issue: { type: String, default: '' },
    sendEntry: { type: Function, required: true },
  },
  emits: ['choose', 'close'],
  setup(props, { emit }) {
    const closeButton = ref(null);
    const popupContainer = (trigger) => trigger.closest('.workbench') || trigger.parentElement;
    const query = ref(props.initialQuery);
    const filtersExpanded = ref(false);
    const language = ref('');
    const type = ref('');
    const group = ref('');
    const languages = shallowRef([]);
    const languageOptions = computed(() => [
      ...languages.value.map((item) => ({
        value: String(item.language_id),
        label: item.language_name,
      })),
    ]);
    const typeOptions = computed(() => [
      { value: '0', label: t('workbench.faqQuestions') },
      { value: '1', label: t('workbench.faqPhrases') },
    ]);
    const groups = shallowRef([]);
    const categoryTabs = computed(() => {
      const tabs = groups.value
        .filter((item) => item && item.group_name != null)
        .map((item) => ({
          id: item.id == null ? '' : String(item.id),
          name: item.group_name,
          count: item.group_size ?? null,
        }));
      return tabs.some((item) => item.id === '')
        ? tabs
        : [{ id: '', name: t('workbench.faqAllGroups'), count: null }, ...tabs];
    });
    const items = shallowRef([]);
    const loading = ref(false);
    const languagesLoading = ref(false);
    const languagesFailed = ref(false);
    const failed = ref(false);
    const page = ref(1);
    const retryPage = ref(1);
    const total = ref(0);
    const hasMore = computed(() => items.value.length < total.value);
    let generation = 0;
    let languageGeneration = 0;
    let disposed = false;
    let timer = null;
    let previousFocus;
    let groupGeneration = 0;

    function languageName(item) {
      return (
        item.language ||
        item.language_name ||
        languages.value.find((entry) => String(entry.language_id) === String(item.language_id))
          ?.language_name ||
        ''
      );
    }
    function groupName(item) {
      return (
        item.group_type ||
        item.group_name ||
        groups.value.find((entry) => String(entry.id) === String(item.group_id))?.group_name ||
        ''
      );
    }
    const isUsableEntry = (item) => !!getFaqDraft(item);
    async function loadLanguages() {
      const current = ++languageGeneration;
      languagesLoading.value = true;
      languagesFailed.value = false;
      try {
        const response = await props.api.getLanguages();
        if (disposed || current !== languageGeneration) return;
        if (response?.data?.code !== 0 || !Array.isArray(response.data.data ?? []))
          throw new Error('FAQ languages unavailable');
        languages.value = response.data.data ?? [];
      } catch (_) {
        if (!disposed && current === languageGeneration) languagesFailed.value = true;
      } finally {
        if (!disposed && current === languageGeneration) languagesLoading.value = false;
      }
    }
    async function loadPage(nextPage = 1, current = generation) {
      if (disposed || current !== generation || loading.value) return;
      loading.value = true;
      failed.value = false;
      retryPage.value = nextPage;
      try {
        const response = await props.api.getEntries({
          page_number: nextPage,
          page_size: pageSize,
          content: query.value.trim(),
          type: type.value === '' ? null : Number(type.value),
          language_id: language.value || null,
          group_id: group.value || null,
          faq_status: true,
        });
        if (disposed || current !== generation) return;
        if (response?.data?.code !== 0 || !Array.isArray(response.data.list))
          throw new Error('FAQ entries unavailable');
        items.value = nextPage === 1 ? response.data.list : [...items.value, ...response.data.list];
        page.value = nextPage;
        total.value = response.data.list.length
          ? Number(response.data.total) || items.value.length
          : items.value.length;
      } catch (_) {
        if (!disposed && current === generation) failed.value = true;
      } finally {
        if (!disposed && current === generation) loading.value = false;
      }
    }
    async function search(refreshGroups = false) {
      clearTimeout(timer);
      const current = ++generation;
      items.value = [];
      page.value = 1;
      total.value = 0;
      loading.value = false;
      failed.value = false;
      if (refreshGroups) {
        const currentGroups = ++groupGeneration;
        const selectedLanguage = language.value;
        group.value = '';
        groups.value = [];
        loading.value = true;
        try {
          const response = await props.api.getGroups({
            language_id: language.value || null,
            status: true,
          });
          if (disposed || currentGroups !== groupGeneration || selectedLanguage !== language.value)
            return;
          if (response?.data?.code !== 0 || !Array.isArray(response.data.data ?? []))
            throw new Error('FAQ groups unavailable');
          groups.value = response.data.data ?? [];
        } catch (_) {
          // Like PC, unavailable categories leave the FAQ list usable without an error banner.
          if (!disposed && currentGroups === groupGeneration && selectedLanguage === language.value)
            groups.value = [];
        }
        if (disposed || current !== generation) return;
        loading.value = false;
      }
      await loadPage(1, current);
    }
    function changeLanguage(value) {
      language.value = value ?? '';
      return search(true);
    }
    function changeType(value) {
      type.value = value ?? '';
      return search();
    }
    function selectCategory(id) {
      group.value = id;
      return search();
    }
    function queueSearch() {
      // Invalidate immediately so a previous query cannot repopulate these results.
      generation++;
      loading.value = false;
      items.value = [];
      total.value = 0;
      page.value = 1;
      retryPage.value = 1;
      failed.value = false;
      clearTimeout(timer);
      timer = setTimeout(() => search(), 1000);
    }
    async function send(item) {
      if (props.busy || !isUsableEntry(item)) return;
      if (await props.sendEntry(item) && !disposed) emit('close');
    }
    onMounted(() => {
      previousFocus = document.activeElement;
      nextTick(() => (closeButton.value?.$el || closeButton.value)?.focus({ preventScroll: true }));
      loadLanguages();
      search();
    });
    onBeforeUnmount(() => {
      disposed = true;
      generation++;
      languageGeneration++;
      clearTimeout(timer);
      previousFocus?.focus?.({ preventScroll: true });
    });
    return {
      t,
      closeButton,
      popupContainer,
      query,
      filtersExpanded,
      language,
      type,
      group,
      languages,
      languageOptions,
      typeOptions,
      groups,
      categoryTabs,
      selectCategory,
      changeLanguage,
      changeType,
      items,
      loading,
      languagesLoading,
      languagesFailed,
      loadLanguages,
      languageName,
      groupName,
      failed,
      page,
      retryPage,
      hasMore,
      search,
      queueSearch,
      loadPage,
      isUsableEntry,
      send,
    };
  },
};
</script>

<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.faq-panel {
  position: absolute;
  z-index: 16;
  top: 8px;
  display: flex;
  align-items: flex-end;
  pointer-events: none;
  right: 8px;
  bottom: 8px;
  left: 8px;
}
.faq-sheet {
  box-sizing: border-box;
  overflow: hidden;
  :deep(*) {
    box-sizing: border-box;
  }
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 0;
  max-height: min(100%, 480px);
  pointer-events: auto;
  padding: 12px;
  border: 1px solid #dce8e2;
  border-radius: 16px;
  box-shadow: 0 -6px 24px rgba(16, 41, 32, 0.12);
  background: #fff;
  color: #18372e;
  font-size: 12px;
  header {
    display: flex;
    flex-shrink: 0;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
    font-size: 14px;
  }
  button {
    border: 0;
    padding: 8px;
    border-radius: 9px;
    color: #087d53;
    background: #eef8f3;
    cursor: pointer;
  }
  button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
  header button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
  }
  .heading {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    flex: 1;
    min-width: 0;
  }
  .help-button {
    display: inline-grid;
    flex-shrink: 0;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    color: #668076;
    background: transparent;
  }
  .faq-body {
    min-height: 0;
    margin: -4px;
    padding: 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .faq-filters {
    display: grid;
    width: 100%;
    min-width: 0;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin: 0;
    padding: 0 0 12px;
  }
  .faq-search-row {
    display: grid;
    // Preserve the Grid line range; Less 3 otherwise evaluates it as division.
    grid-column: ~'1 / -1';
    grid-template-columns: minmax(0, 1fr) 36px auto;
    gap: 8px;
    width: 100%;
    min-width: 0;
  }
  .filter-fields {
    display: grid;
    grid-column: ~'1 / -1';
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .filter-toggle.active {
    color: #087d53;
    background: #e4f5eb;
  }
  .faq-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
    width: 100%;
    min-width: 0;
    margin: 0;
    color: #668076;
    line-height: 1.5;
  }
  .category-tabs {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    margin: 0 -4px 6px;
    padding: 4px;
    :deep(.ant-radio-button-wrapper) {
      flex-shrink: 0;
      height: auto;
      white-space: nowrap;
      padding: 7px 9px;
      border: 0;
      border-radius: 8px;
      line-height: 1.5;
      background: #f3f6f4;
      color: #668076;
      font-size: 11px;
      &::before {
        display: none;
      }
      &.ant-radio-button-wrapper-checked {
        color: #087d53;
        background: #e4f5eb;
      }
    }
  }
  .autocomplete-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 44px;
    align-items: start;
    gap: 8px;
    margin-bottom: 10px;
  }
  .autocomplete-label {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    min-height: 40px;
    small {
      color: #668076;
    }
  }
  .autocomplete-switch {
    margin-top: 12px;
    background: #c7d7cf;
  }
  .autocomplete-switch.ant-switch-checked {
    background: #18b778;
  }
  .faq-search-row > input {
    width: 100%;
    min-width: 0;
    min-height: 40px;
    border: 1px solid #dce8e2;
    border-radius: 9px;
    padding: 7px 9px;
    color: #18372e;
    background: #fff;
  }
  .faq-search-row > input:focus {
    outline: none;

    border-color: #18b778;
  }
  .entries {
    min-width: 0;
  }
  .entry {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
    padding: 11px;
    border: 1px solid #e6eee9;
    border-radius: 12px;
    background: #fff;
  }
  .entry-main {
    min-width: 0;
  }
  .entry-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    span {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-radius: 5px;
      padding: 2px 0;
      color: #7a8e80;
      background: transparent;
      font-size: 11px;
      line-height: 1.4;
    }
  }
  .entry-answer {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    overflow: hidden;
    line-height: 1.6;
  }
  .entry-content {
    display: grid;
    width: 100%;
    gap: 5px;
    padding: 0;
    text-align: left;
    background: transparent;
    color: #18372e;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .entry-content strong {
    font-size: 12px;
  }
  .entry-send {
    min-height: 32px;
    padding: 4px 8px;
    color: #008957;
    background: #eaf7f0;
    border-radius: 8px;
  }
  .media-preview {
    grid-column: ~'1 / -1';
    grid-row: 2;
    color: #668076;
    img {
      width: 56px;
      height: 56px;
      margin-right: 6px;
      border-radius: 8px;
      object-fit: cover;
    }
  }
  .notice {
    padding: 16px 0;
    text-align: center;
    color: #668076;
  }
  .issue {
    padding: 8px 10px;
    color: #a94343;
    background: #fff2f1;
    border-radius: 9px;
  }
  .draft-issue {
    flex-shrink: 0;
    margin: 8px 0 0;
  }
  .warning {
    color: #8d651a;
    background: #fff8e8;
  }
  .more {
    display: block;
    margin: 10px auto;
  }
}
</style>
