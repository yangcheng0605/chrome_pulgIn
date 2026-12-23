<!-- 公共组件：打开 WhatsApp Flow 只读预览弹窗，保留新窗口打开和失败重试。 -->
<template>
  <div ref="root" class="flow-preview-control">
    <a-button ref="trigger" type="text" class="flow-preview-entry"
      :disabled="!available || !id" :title="!id ? t('missingId') : !available ? t('unavailable') : t('open')"
      @click="open">
      <FormOutlined aria-hidden="true" /><span>{{ label || t('open') }}</span>
    </a-button>
    <small v-if="!id" class="flow-preview-hint">{{ t('missingId') }}</small>
    <a-modal :open="visible" class="iframe-flow-preview-modal" :title="t('title')"
      :footer="null" :get-container="container" width="calc(100% - 24px)"
      :style="{ maxWidth: '640px' }" centered :after-close="restoreFocus" @cancel="close">
      <div class="flow-preview-frame">
        <div v-if="state.loading || (embedAllowed && frameLoading)" class="flow-preview-loading" role="status">
          <WorkbenchLoading />{{ t('loading') }}
        </div>
        <div v-if="state.error || frameError || (state.url && !embedAllowed)" class="flow-preview-failed" role="alert">
          <span>{{ t(state.error || 'frameFailed') }}</span>
          <a-button :aria-label="common('retry')" @click="load">{{ common('retry') }}</a-button>
        </div>
        <iframe v-if="visible && embedAllowed && !frameError" :key="frameVersion" :src="state.url"
          :title="t('title')" referrerpolicy="no-referrer"
          sandbox="allow-scripts allow-forms allow-same-origin"
          @load="frameLoading = false" @error="failFrame" />
      </div>
      <div class="flow-preview-footer">
        <small>{{ t('previewOnly') }}</small>
        <div class="flow-preview-actions">
          <a-button v-if="state.url" :href="state.url" target="_blank" rel="noopener noreferrer">
            <ExportOutlined aria-hidden="true" />{{ t('newWindow') }}
          </a-button>
          <a-button :aria-label="common('close')" @click="close">{{ common('close') }}</a-button>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import { Button, Modal } from 'ant-design-vue';
import { FormOutlined, ExportOutlined } from '@ant-design/icons-vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import i18n from '../i18n_config.js';
import { createFlowPreview, flowId, canEmbedFlowPreview } from './utils/flowPreview.js';

const t = key => i18n.global.t(`workbench.flowPreview.${key}`);
const common = key => i18n.global.t(`workbench.${key}`);

export default {
  name: 'IframeFlowPreviewButton',
  components: { AButton: Button, AModal: Modal, WorkbenchLoading, FormOutlined, ExportOutlined },
  props: {
    flowId: { type: [String, Number], default: '' },
    label: { type: String, default: '' },
    sourceKey: { type: String, default: '' },
    carouselCard: Boolean,
  },
  setup(props) {
    const context = inject('omniFlowPreview', null);
    const root = ref(null), trigger = ref(null), visible = ref(false);
    const state = ref({ loading: false, error: '', url: '' });
    const embedAllowed = computed(() => !!state.value.url &&
      canEmbedFlowPreview(state.value.url, window.location.origin));
    const frameLoading = ref(false), frameError = ref(false), frameVersion = ref(0);
    const id = computed(() => flowId(props.flowId));
    const available = computed(() => props.carouselCard && context?.carouselAvailable
      ? context.carouselAvailable() : !!context?.available());
    const currentScope = () => JSON.stringify([context?.getScope(), props.sourceKey, id.value]);
    const scope = computed(currentScope);
    const runtime = createFlowPreview({
      getScope: currentScope,
      fetchPreview: value => context.fetchPreview(value),
      onChange: value => { state.value = value; },
    });
    function close() {
      visible.value = false;
      runtime.reset();
      frameLoading.value = false;
      frameError.value = false;
      frameVersion.value++;
    }
    async function load() {
      if (!visible.value || !available.value || !id.value || state.value.loading) return;
      frameError.value = false;
      frameLoading.value = true;
      const operation = ++frameVersion.value;
      const startedScope = currentScope();
      const url = await runtime.load(id.value);
      if (!url && operation === frameVersion.value && startedScope === currentScope())
        frameLoading.value = false;
    }
    function open() {
      if (!available.value || !id.value || visible.value) return;
      visible.value = true;
      load();
    }
    function failFrame() { frameError.value = true; frameLoading.value = false; }
    function restoreFocus() { (trigger.value?.$el || trigger.value)?.focus?.({ preventScroll: true }); }
    watch([scope, available], close, { flush: 'sync' });
    onBeforeUnmount(() => { runtime.dispose(); });
    return {
      t, common, root, trigger, visible, state, id, available, embedAllowed,
      frameLoading, frameError, frameVersion, open, close, load, failFrame, restoreFocus,
      container: () => root.value?.closest('.workbench') || document.body,
    };
  },
};
</script>

<style lang="less" scoped>
.flow-preview-control { min-width: 0; }
.flow-preview-entry.ant-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: auto;
  min-height: 32px;
  margin-top: 8px;
  padding: 7px 4px 0;
  border: 0;
  border-top: 1px solid #dce9e2;
  border-radius: 0;
  color: #008957;
  font: inherit;
  line-height: 1.5;
  white-space: normal;
  box-shadow: none;
  &:disabled { color: #93a39c; cursor: not-allowed; }
  &:focus-visible { background: #e7f3ed; }
  > span:last-child { min-width: 0; overflow-wrap: anywhere; }
}
.flow-preview-hint { display: block; margin-top: 4px; color: #718079; font-size: 10px; line-height: 1.5; }
:global(.iframe-flow-preview-modal .ant-modal-content) {
  display: flex;
  flex-direction: column;
  max-height: ~'calc(100vh - 24px)';
  overflow: hidden;
  border-radius: 16px;
}
:global(.iframe-flow-preview-modal .ant-modal-header) { flex: none; padding: 12px 14px; }
:global(.iframe-flow-preview-modal .ant-modal-title) { padding-right: 24px; color: #173b30; font-size: 14px; }
:global(.iframe-flow-preview-modal .ant-modal-body) {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 0;
  overflow: hidden;
}
.flow-preview-frame {
  position: relative;
  flex: 1 1 auto;
  height: ~'min(60vh, calc(100vh - 200px), 560px)';
  min-height: 100px;
  background: #f7faf8;
  iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
}
.flow-preview-loading, .flow-preview-failed {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 100%;
  padding: 16px;
  color: #61796d;
  font-size: 12px;
  text-align: center;
}
.flow-preview-loading { position: absolute; inset: 0; pointer-events: none; background: #f7faf8; }
.flow-preview-failed { flex-direction: column; }
.flow-preview-footer {
  flex: none;
  padding: 10px 12px 12px;
  border-top: 1px solid #e6eee9;
  small { display: block; color: #718079; font-size: 11px; line-height: 1.5; }
}
.flow-preview-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
.flow-preview-actions .ant-btn, .flow-preview-failed .ant-btn {
  height: auto;
  min-height: 30px;
  padding: 4px 9px;
  border-color: #dce8e2;
  border-radius: 8px;
  color: #087f55;
  font-size: 12px;
  white-space: normal;
  box-shadow: none;
  &:focus-visible { border-color: #079566; background: #edf7f1; }
}
</style>
