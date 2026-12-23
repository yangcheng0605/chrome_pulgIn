/** 组合逻辑：管理逐条消息翻译、会话翻译语言及运行配置的读取和保存。 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createManualTranslation } from './manualTranslation.mjs';
import { useTranslationRuntimeState } from './useTranslationRuntimeState.js';
import { parseToolkitTranslationLanguages } from './toolkitTranslationLanguages.mjs';
import { useInboundTranslation } from './inboundTranslation.js';
import channels from '../../voice/utils/omniChannelUtils.js';

const supported = ['whatsapp', 'viber', 'line', 'webchat', 'zoa'];
const enabled = (value) => [true, 1, '1', 'true'].includes(value);
export const translationChannels = (conversation) =>
  channels
    .getDigitalSubChannels(conversation?.sub_channel)
    .filter((item) => supported.includes(item));

/** The PC manual operation needs a stable server record and its exact source text. */
export function manualTranslationMessage(row) {
  if (
    !row ||
    row.method !== 'send' ||
    (row.message_type && row.message_type !== 'text') ||
    row.message?.message_type === 'survey' ||
    [
      'suggested_response',
      'regenerated_response',
      'conversation_summary',
      'regenerated_summary',
    ].includes(row.assist_reply_type) ||
    ['sending', 'dispatch_unknown', 'failed', '0', 'init'].includes(String(row.status))
  )
    return null;
  const channel =
    channels.getPrimaryChannel(row.sub_channel) || channels.getPrimaryChannel(row.channel);
  if (
    channel &&
    channel !== 'digital' &&
    !supported.includes(channel) &&
    !['2', '5', '8', '10', '11'].includes(channel)
  )
    return null;
  const id = row.message_id || row.id;
  const content = row.message?.text ?? row.content;
  if (!id || typeof content !== 'string' || !content.trim()) return null;
  return { id: String(id), content };
}

/** Page-owned adapter: no PC store, shared request client, draft or socket mutation. */
export function useConversationTranslation({
  getContext,
  getMessages,
  getApi,
  getEvents = () => [],
  crypto = globalThis.crypto,
}) {
  const revision = ref(0);
  const languages = ref([]);
  const catalogLoading = ref(false);
  const catalogFailed = ref(false);
  const issue = ref('');
  let disposed = false;
  let catalogGeneration = 0;
  let manual;
  let manualScope;
  const context = computed(getContext);
  const displayEnabled = computed(() => {
    const current = context.value;
    return (
      !!getApi() &&
      enabled(current.enabled) &&
      !!current.conversation.conversation_id &&
      translationChannels(current.conversation).length > 0
    );
  });
  const visible = computed(
    () =>
      displayEnabled.value &&
      !context.value.conversation.isHistoryConversation &&
      !context.value.ended
  );
  const displayScope = computed(() => {
    const current = context.value;
    const conversation = current.conversation;
    return displayEnabled.value && current.tenantId && current.userId
      ? JSON.stringify([
          String(current.tenantId),
          String(current.userId),
          String(conversation.conversation_id),
          conversation.customer_id ?? null,
          conversation.service_account ?? null,
          conversation.user_channel_id ?? null,
          channels.normalizeChannelList(conversation.channel),
          channels.normalizeChannelList(conversation.sub_channel),
        ])
      : '';
  });
  const scope = computed(() => (visible.value ? displayScope.value : ''));
  const inbound = useInboundTranslation({
    getApi,
    getMessages: () => getMessages().filter(manualTranslationMessage),
    getEvents,
    getContext: () => ({
      key: displayScope.value,
      tenantId: context.value.tenantId,
      userId: context.value.userId,
      conversationId: context.value.conversation.conversation_id,
      connected: context.value.connected,
    }),
  });
  const runtime = useTranslationRuntimeState({
    setSessionState: (data) => getApi().saveSessionState(data),
    setCustomerLanguage: (id, data) => getApi().saveCustomerLanguage(id, data),
    fetchRuntimeState: (params) => getApi().getRuntime(params),
    setAgentLanguage: (data) => getApi().saveAgentLanguage(data),
    onError: () => {
      if (!disposed) issue.value = 'saveFailed';
    },
    onPendingConfirmation: () => {
      if (!disposed) issue.value = '';
    },
  });
  const targetLanguage = computed(() => {
    const language = runtime.runtimeState.value?.agentLanguage;
    // The user explicitly chose the call-center setting as the tenant default source.
    const value =
      language?.source === 'tenant_default' ? context.value.defaultLanguage : language?.language;
    return typeof value === 'string' ? value.trim() : '';
  });
  const runtimeReady = computed(
    () =>
      !!scope.value &&
      !!runtime.runtimeState.value &&
      !runtime.loading.value &&
      !runtime.loadFailed.value &&
      !runtime.saving.agentLanguage &&
      !runtime.pendingConfirmation.value
  );
  const ready = computed(() => runtimeReady.value && context.value.connected && !!targetLanguage.value);
  const customerLanguage = computed(() => {
    const language = runtime.runtimeState.value?.customerLanguage;
    const value =
      language?.source === 'tenant_default' ? context.value.defaultLanguage : language?.language;
    return typeof value === 'string' ? value.trim() : '';
  });
  const sendAvailable = computed(
    () =>
      visible.value &&
      !!scope.value &&
      context.value.conversation.customer_id != null &&
      context.value.conversation.customer_id !== '' &&
      runtime.runtimeState.value?.policyEnabled === true &&
      !!customerLanguage.value
  );
  const sendReady = computed(
    () =>
      sendAvailable.value &&
      !runtime.loading.value &&
      !runtime.loadFailed.value &&
      !runtime.pendingConfirmation.value &&
      !runtime.saving.customerLanguage
  );

  function newManualSession() {
    manual?.dispose();
    manual = createManualTranslation({
      crypto,
      request: (data) => getApi().translateText(data),
      getMessage: (id) =>
        getMessages()
          .map(manualTranslationMessage)
          .find((row) => row?.id === id),
      onChange: () => {
        if (!disposed) revision.value++;
      },
      onError: (key) => {
        if (!disposed && key.endsWith('-unavailable')) issue.value = 'unavailable';
      },
    });
  }
  async function loadLanguages() {
    if (disposed || !scope.value || catalogLoading.value) return;
    const generation = ++catalogGeneration;
    catalogLoading.value = true;
    catalogFailed.value = false;
    try {
      const parsed = parseToolkitTranslationLanguages(await getApi().getLanguages());
      if (!parsed) throw new Error('Invalid translation language catalog');
      if (!disposed && generation === catalogGeneration) languages.value = parsed;
    } catch (_) {
      if (!disposed && generation === catalogGeneration) {
        languages.value = [];
        catalogFailed.value = true;
      }
    } finally {
      if (!disposed && generation === catalogGeneration) catalogLoading.value = false;
    }
  }
  newManualSession();
  watch(
    scope,
    () => {
      catalogGeneration++;
      languages.value = [];
      catalogLoading.value = false;
      catalogFailed.value = false;
      issue.value = '';
      runtime.setScope({
        key: scope.value,
        customerId: context.value.conversation.customer_id ?? null,
      });
      if (scope.value) loadLanguages();
    },
    { immediate: true, flush: 'sync' }
  );
  watch(
    [scope, ready, targetLanguage],
    () => {
      const nextScope = JSON.stringify([scope.value, targetLanguage.value]);
      if (nextScope !== manualScope) {
        manualScope = nextScope;
        newManualSession();
      }
      manual.setContext({
        tenantId: context.value.tenantId,
        conversationId: context.value.conversation.conversation_id,
        targetLanguage: targetLanguage.value,
        ready: ready.value,
      });
    },
    { immediate: true, flush: 'sync' }
  );

  const stateFor = (row) => {
    void revision.value;
    const message = manualTranslationMessage(row);
    const state =
      scope.value && message
        ? manual.stateFor(message)
        : { loading: false, result: null, error: null };
    const automatic = displayScope.value ? inbound.resultFor(row) : null;
    return {
      ...state,
      result: state.result || (automatic ? { ...automatic, source: 'inbound' } : null),
    };
  };
  const canTranslate = (row) => visible.value && !!scope.value && !!manualTranslationMessage(row);
  const translate = (row) => {
    if (!ready.value || !canTranslate(row)) return;
    issue.value = '';
    return manual.translate(manualTranslationMessage(row));
  };
  async function saveLanguage(language) {
    if (!settingsReady.value || !languages.value.some((item) => item.language === language))
      return false;
    issue.value = '';
    return runtime.saveAgentLanguage(language);
  }
  const settingsReady = computed(
    () => runtimeReady.value && context.value.connected && !runtime.saving.session && !runtime.saving.customerLanguage
  );
  async function saveCustomerLanguage(language) {
    if (
      !settingsReady.value ||
      context.value.conversation.customer_id == null ||
      context.value.conversation.customer_id === '' ||
      !languages.value.some((item) => item.language === language)
    )
      return false;
    issue.value = '';
    return runtime.saveCustomerLanguage(language);
  }
  async function saveSession(enabled) {
    if (
      !settingsReady.value ||
      runtime.runtimeState.value?.policyEnabled !== true ||
      typeof enabled !== 'boolean'
    )
      return false;
    issue.value = '';
    return runtime.saveSessionEnabled(enabled);
  }
  const languageLabel = (value) =>
    languages.value.find((item) => item.language === value)?.name || value;
  const refresh = () => {
    if (disposed) return;
    inbound.recover();
    if (scope.value) return runtime.refreshRuntimeState();
  };
  watch(
    () => context.value.connected,
    (connected, previous) => {
      if (connected && previous === false && scope.value) runtime.refreshRuntimeState();
    }
  );
  onMounted(() => {
    if (typeof window !== 'undefined') window.addEventListener('focus', refresh);
  });
  onBeforeUnmount(() => {
    disposed = true;
    catalogGeneration++;
    manual.dispose();
    runtime.setScope({ key: '' });
    if (typeof window !== 'undefined') window.removeEventListener('focus', refresh);
  });
  return {
    visible,
    displayEnabled,
    inbound,
    settingsReady,
    saveCustomerLanguage,
    saveSession,
    ready,
    runtimeReady,
    targetLanguage,
    customerLanguage,
    sendAvailable,
    sendReady,
    sendScope: scope,
    languages,
    catalogLoading,
    catalogFailed,
    issue,
    runtime,
    stateFor,
    canTranslate,
    translate,
    saveLanguage,
    languageLabel,
    loadLanguages,
    refresh,
  };
}
