<!-- 查询和选择当前 WhatsApp 账号可发送的模板。 -->
<template>
  <div class="template-panel" @keydown.esc.stop="$emit('close')">
    <section
      class="template-sheet"
      :class="{ 'is-preview': preview }"
      role="dialog"
      :aria-label="t('workbench.sendTemplate')"
    >
      <header>
        <WorkbenchBackButton v-if="preview" :label="t('workbench.back')" @click="closePreview" />
        <div class="heading">
          <strong>{{
            preview ? t('workbench.templatePreview') : t('workbench.sendTemplate')
          }}</strong>
        </div>
        <a-button
          type="text"
          :aria-label="t('workbench.close')"
          @click="$emit('close')"
        >
          <CloseOutlined />
        </a-button>
      </header>
      <div v-show="!preview" class="catalog-body">
        <form class="filters" @submit.prevent="search">
          <label class="search-field">
            <SearchOutlined aria-hidden="true" />
            <a-input
              ref="searchInput"
              class="template-search-input"
              v-model:value="query"
              :aria-label="t('workbench.templateSearch')"
              :placeholder="t('workbench.templateSearch')"
              @input="queueSearch"
              @keydown.enter.prevent="search"
            />
          </label>
          <a-select
            class="language-select"
            :value="language || undefined"
            :placeholder="t('workbench.language')"
            :aria-label="t('workbench.language')"
            :options="languages"
            :loading="languagesLoading"
            :disabled="languagesLoading"
            show-search
            allow-clear
            option-filter-prop="label"
            :get-popup-container="popupContainer"
            :list-height="160"
            @change="changeLanguage"
          />
        </form>
        <p v-if="languagesFailed" class="notice warning" role="status">
          {{ t('workbench.templateLanguagesFailed') }}
          <a-button type="text" @click="loadLanguages">{{
            t('workbench.retry')
          }}</a-button>
        </p>
        <div class="entries" :aria-busy="catalog.loading">
          <p v-if="catalog.loading && !catalog.items.length" class="notice" role="status">
            <WorkbenchLoading />
          </p>
          <p v-else-if="!catalog.items.length && !catalog.failed" class="notice">
            {{ t('workbench.templateEmpty') }}
          </p>
          <article v-for="item in catalog.items" :key="item.id" class="entry">
            <a-button
              type="text"
              class="entry-content"
              @click="openPreview(item)"
            >
              <strong>{{ item.name || item.meta_template_id }}</strong>
              <span class="meta">
                <span v-if="item.language_name || item.language">{{
                  item.language_name || item.language
                }}</span>
                <span v-if="isCarouselTemplate(item)">{{ t('workbench.carousel') }}</span>
              </span>
              <span v-if="item.content" class="summary"><TemplateText :text="item.content" /></span>
            </a-button>
            <div class="entry-actions">
              <a-button
                type="text"
                class="preview-button"
                @click="openPreview(item)"
              >
                {{ t('workbench.templatePreviewFull') }}
              </a-button>
              <a-button
                type="text"
                class="entry-send"
                :disabled="busy || submitting"
                @click="send(item)"
              >
                {{ t('workbench.send') }}
              </a-button>
            </div>
          </article>
          <p v-if="catalog.failed" class="notice error" role="alert">
            {{ t('workbench.templateLoadFailed') }}
            <a-button type="text" :disabled="catalog.loading" @click="loadMore">
              {{ t('workbench.retry') }}
            </a-button>
          </p>
          <a-button
            type="text"
            v-else-if="catalog.hasMore"
            class="more"
            :disabled="catalog.loading"
            @click="loadMore"
          >
            <WorkbenchLoading v-if="catalog.loading" /><span>{{ t('workbench.more') }}</span>
          </a-button>
        </div>
      </div>
      <template v-if="preview">
        <div class="preview-body" :aria-busy="previewLoading">
          <strong class="preview-name">{{ preview.name || preview.meta_template_id }}</strong>
          <span class="preview-language">{{ preview.language_name || preview.language }}</span>
          <p v-if="previewLoading" class="notice" role="status"><WorkbenchLoading /></p>
          <p v-if="previewFailed" class="notice warning" role="status">
            {{ t('workbench.templatePreviewFailed') }}
            <a-button type="text" @click="openPreview(preview)">{{
              t('workbench.retry')
            }}</a-button>
          </p>
          <p v-if="!previewUsable" class="notice error" role="alert">
            {{ t('workbench.templateUnavailable') }}
          </p>
          <div v-if="previewRow" class="preview-card">
            <TemplateMessage :key="String(preview.id)" :row="previewRow" :media-api="mediaApi"
              :wa-phone="conversation.service_account" />
          </div>
        </div>
        <footer>
          <a-button
            type="text"
            class="preview-send"
            :disabled="busy || submitting || previewLoading || !previewUsable"
            @click="send(preview)"
          >
            {{ busy || submitting ? t('workbench.sending') : t('workbench.send') }}
          </a-button>
        </footer>
      </template>
      <p v-if="issue || failedSend" class="notice error send-issue" role="alert">
        {{ issue || t('workbench.templateSendFailed') }}
      </p>
    </section>
  </div>
</template>

<script>
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { Input, Button, Select } from 'ant-design-vue';
import { CloseOutlined, SearchOutlined } from '@ant-design/icons-vue';
import i18n from '../i18n_config.js';
import TemplateMessage from './TemplateMessage.vue';
import TemplateText from './TemplateText.vue';
import {
  createTemplateCatalog,
  normalizeTemplate,
  mergeTemplateDetail,
  templatePreview,
  templateScope,
  isCarouselTemplate,
  isApprovedTemplate,
  templateMatchesAccount,
} from './utils/templates.js';

const { t } = i18n.global;
export default {
  name: 'IframeTemplatePicker',
  components: {
    AInput: Input,
    AButton: Button,
    WorkbenchBackButton,
    WorkbenchLoading,

    ASelect: Select,
    CloseOutlined,
    SearchOutlined,
    TemplateMessage,
    TemplateText,
  },
  props: {
    api: { type: Object, required: true },
    mediaApi: { type: Object, required: true },
    conversation: { type: Object, required: true },
    sendEntry: { type: Function, required: true },
    busy: { type: Boolean, default: false },
    issue: { type: String, default: '' },
  },
  emits: ['close'],
  setup(props, { emit }) {
    const query = ref('');
    const searchInput = ref(null);
    const language = ref('');
    const languages = shallowRef([]);
    const languagesLoading = ref(false);
    const languagesFailed = ref(false);
    const catalog = shallowRef({ items: [] });
    const preview = shallowRef(null);
    const previewLoading = ref(false);
    const previewFailed = ref(false);
    const submitting = ref(false);
    const failedSend = ref(false);
    const scope = templateScope(props.conversation);
    let disposed = false;
    let timer = null;
    let previewGeneration = 0;
    let languagesGeneration = 0;
    const valid = () => !disposed && templateScope(props.conversation) === scope;
    const loader = createTemplateCatalog({
      api: props.api,
      getConversation: () => props.conversation,
      onChange: (value) => {
        catalog.value = value;
      },
    });
    const popupContainer = (trigger) => trigger.closest('.workbench') || trigger.parentElement;
    const previewRow = computed(() => templatePreview(preview.value));
    const previewUsable = computed(
      () =>
        isApprovedTemplate(preview.value) &&
        templateMatchesAccount(preview.value, props.conversation)
    );
    function clearSearch() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }
    function resetQuery() {
      loader.setQuery({ name: query.value, language: language.value });
    }
    function search() {
      clearSearch();
      resetQuery();
      return loader.loadMore();
    }
    function queueSearch() {
      clearSearch();
      resetQuery();
      timer = setTimeout(() => {
        timer = null;
        loader.loadMore();
      }, 500);
    }
    function changeLanguage(value) {
      language.value = value || '';
      return search();
    }
    async function loadLanguages() {
      const current = ++languagesGeneration;
      languagesLoading.value = true;
      languagesFailed.value = false;
      try {
        const response = await props.api.getLanguages();
        if (!valid() || current !== languagesGeneration) return;
        if (response?.data?.code !== 0 || !Array.isArray(response.data.data))
          throw new Error('Languages unavailable');
        languages.value = response.data.data
          .filter((item) => item && item.code != null && item.name)
          .map((item) => ({ value: item.code, label: item.name }));
      } catch (_) {
        if (valid() && current === languagesGeneration) languagesFailed.value = true;
      } finally {
        if (valid() && current === languagesGeneration) languagesLoading.value = false;
      }
    }
    async function openPreview(value) {
      if (!valid()) return;
      const selected = normalizeTemplate(value);
      if (!selected) return;
      const current = ++previewGeneration;
      preview.value = selected;
      previewLoading.value = true;
      previewFailed.value = false;
      failedSend.value = false;
      try {
        const response = await props.api.getTemplate(selected.id);
        if (!valid() || current !== previewGeneration) return;
        if (
          response?.data?.code !== 0 ||
          !response.data.data ||
          typeof response.data.data !== 'object' ||
          Array.isArray(response.data.data)
        )
          throw new Error('Preview unavailable');
        preview.value = mergeTemplateDetail(selected, response.data.data);
      } catch (_) {
        if (valid() && current === previewGeneration) previewFailed.value = true;
      } finally {
        if (valid() && current === previewGeneration) previewLoading.value = false;
      }
    }
    function closePreview() {
      previewGeneration++;
      preview.value = null;
      previewLoading.value = false;
    }
    async function send(item) {
      if (!valid() || props.busy || submitting.value) return false;
      submitting.value = true;
      failedSend.value = false;
      try {
        const sent = await props.sendEntry(item);
        if (!valid()) return false;
        if (sent) emit('close');
        else failedSend.value = true;
        return !!sent;
      } catch (_) {
        if (valid()) failedSend.value = true;
        return false;
      } finally {
        if (valid()) submitting.value = false;
      }
    }
    onMounted(() => {
      search();
      loadLanguages();
      nextTick(() => searchInput.value?.focus({ preventScroll: true }));
    });
    onBeforeUnmount(() => {
      disposed = true;
      clearSearch();
      previewGeneration++;
      languagesGeneration++;
      loader.dispose();
    });
    return {
      t,
      query,
      searchInput,
      language,
      languages,
      languagesLoading,
      languagesFailed,
      loadLanguages,
      catalog,
      preview,
      previewLoading,
      previewFailed,
      previewRow,
      previewUsable,
      submitting,
      failedSend,
      popupContainer,
      search,
      queueSearch,
      changeLanguage,
      loadMore: loader.loadMore,
      openPreview,
      closePreview,
      send,
      isCarouselTemplate,
    };
  },
};
</script>

<style lang="less" scoped>
@import '../styles/controls.less';
.workbench-button-layout();

.template-panel {
  position: absolute;
  z-index: 15;
  top: 8px;
  right: 8px;
  bottom: 8px;
  left: 8px;
  display: flex;
  align-items: flex-end;
  pointer-events: none;
}
.template-sheet {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: 0;
  max-height: min(100%, 480px);
  pointer-events: auto;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid #dfe7e1;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 -6px 24px rgba(16, 41, 32, 0.09);
  color: #243c31;
  font-size: 12px;

  :deep(*) {
    box-sizing: border-box;
  }
  header {
    display: flex;
    flex: none;
    align-items: flex-start;
    gap: 8px;
    padding: 12px 12px 10px;
  }
  .heading {
    display: grid;
    flex: 1;
    min-width: 0;
    gap: 3px;
    strong {
      font-size: 13px;
      line-height: 1.6;
    }
    small {
      color: #62766d;
      font-size: 11px;
      line-height: 1.5;
    }
  }
  button:not(.workbench-back-button) {
    padding: 6px 8px;
    border: 0;
    border-radius: 7px;
    color: #087b52;
    background: #f0f6f2;
    font: inherit;
    cursor: pointer;
    touch-action: manipulation;
    transition: background-color 0.15s ease;
    &:hover:not(:disabled) {
      background: #e6f0e9;
    }
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  header > button:not(.workbench-back-button) {
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    color: #60786a;
    background: #f2f5f2;
  }
  .catalog-body {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .filters {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 0 12px 10px;
    // border-bottom: 1px solid #e5ebe6;
  }
  .search-field {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 0 9px;
    border: 1px solid #dce6df;
    border-radius: 8px;
    background: #fff;
    color: #718478;
    &:focus-within {
      border-color: #00a062;
      box-shadow: 0 0 0 2px rgba(0, 160, 98, 0.1);
    }
    input {
      width: 100%;
      min-width: 0;
      height: 34px;
      padding: 0;
      border: 0;
      border-radius: 0;
      color: #243c31;
      background: transparent;
      font: inherit;
    }
    :deep(svg) {
      display: block;
      width: 14px;
      height: 14px;
    }
  }
  .filters .search-field input.template-search-input:focus {
    outline: none;
    box-shadow: none;
  }
  .filters .language-select {
    flex: 0 0 96px;
    width: 96px;
    min-width: 0;
    font-size: 11px;
    :deep(.ant-select-selector) {
      border-radius: 8px;
    }
    &.ant-select-single:not(.ant-select-customize-input) :deep(.ant-select-selector) {
      height: 36px;
      padding: 0 8px;
    }
    :deep(.ant-select-selection-item),
    :deep(.ant-select-selection-placeholder) {
      line-height: 34px;
    }
  }
  .entries,
  .preview-body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-gutter: stable;
  }
  .entries {
    padding: 0 12px;
  }
  .entry {
    padding: 12px;
    border: 1px solid #e5ebe6;
    margin: 12px 0;
    border-radius: 10px;
  }
  button.entry-content {
    display: grid;
    align-content: start;
    gap: 5px;
    width: 100%;
    min-width: 0;
    padding: 0;
    border-radius: 0;
    background: transparent;
    color: #243c31;
    text-align: left;
    &:hover:not(:disabled) {
      background: transparent;
    }
    strong {
      font-size: 12px;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    color: #6a7a70;
    font-size: 10px;
    line-height: 1.6;
    > span + span {
      padding: 0 5px;
      border-radius: 4px;
      background: #f1f3ed;
    }
  }
  .summary {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    color: #546b5d;
    line-height: 1.65;
  }
  .entry-actions {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    button {
      min-height: 30px;
      font-size: 11px;
    }
    .preview-button {
      color: #5f7466;
      background: transparent;
    }
    .entry-send {
      min-width: 48px;
      padding: 5px 12px;
      border: 1px solid #cee3d5;
      background: #f2f9f4;
    }
  }
  &.is-preview header {
    border-bottom: 1px solid #e5ebe6;
  }
  .preview-body {
    padding: 12px;
    background: #f8f8f8;
  }
  .preview-name {
    display: block;
    font-size: 13px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }
  .preview-language {
    display: block;
    margin: 4px 0 12px;
    color: #62766d;
    font-size: 11px;
  }
  .preview-card {
    padding: 12px;
    border: 1px solid #e2e8e1;
    border-radius: 10px;
    background: #fff;
    font-size: 13px;
    line-height: 1.75;
    :deep(.rich-message) {
      width: 100%;
    }
    :deep(.carousel-viewport) {
      scrollbar-width: none;
    }
    :deep(.carousel-viewport::-webkit-scrollbar) {
      display: none;
    }
    :deep(.media-message video),
    :deep(.media-message img) {
      max-height: 160px;
      object-fit: contain;
    }
  }
  .notice {
    margin: 0;
    padding: 10px 0;
    color: #62766d;
    line-height: 1.6;
    button {
      margin-left: 4px;
    }
  }
  .catalog-body > .notice {
    flex: none;
    padding: 8px 12px;
  }
  .warning {
    color: #9a6819;
  }
  .error {
    color: #bb4b4b;
  }
  .send-issue {
    flex: none;
    padding: 8px 12px;
    border-top: 1px solid #f4dedd;
    background: #fff5f4;
  }
  .more {
    width: 100%;
    margin: 8px 0;
  }
  footer {
    flex: none;
    padding: 10px 12px;
    border-top: 1px solid #e5ebe6;
    background: #fff;
    button.preview-send {
      width: 100%;
      min-height: 36px;
      background: var(--workbench-primary-color, #00a062);
      color: #fff;
      &:hover:not(:disabled) {
        background: #066d48;
      }
    }
  }
  &.is-preview footer button.preview-send {
    background: var(--workbench-primary-color, #00a062);
    color: #fff;
    font-size: 12px;
    font-weight: 500;
    &:hover:not(:disabled) {
      background: #008f58;
    }
  }
}
.template-panel.iframe-faq-enter-active,
.template-panel.iframe-faq-leave-active {
  transition: opacity 0.18s ease;
  .template-sheet {
    transition: transform 0.18s ease;
  }
}
.template-panel.iframe-faq-enter-from,
.template-panel.iframe-faq-leave-to {
  opacity: 0;
  .template-sheet {
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .template-panel.iframe-faq-enter-active,
  .template-panel.iframe-faq-leave-active {
    transition-duration: 0.01ms;
    .template-sheet {
      transition-duration: 0.01ms;
    }
  }
}
</style>
