import { computed, onBeforeUnmount, shallowRef, watch } from 'vue';
import { createWhatsappWindow, whatsappSessionParams } from '../conversation/utils/whatsappWindow';
import { messageChannels } from '../conversation/utils/channels';

export function useWorkbenchWhatsappWindow({ user, selected, available, connected, request }) {
  const state = shallowRef({ status: 'idle', remaining: 0 });
  const enabled = computed(() => available.value && !!selected.value?.conversation_id &&
    !selected.value.isHistoryConversation && messageChannels(selected.value).includes('whatsapp'));
  const context = () => {
    const conversation = selected.value || {};
    const { customer_id: customerId, customer_phone: phone } = whatsappSessionParams(conversation);
    return {
      tenantId: user.defaultTenantId,
      agentId: user.id,
      conversationId: conversation.conversation_id,
      serviceAccount: conversation.service_account,
      customerId,
      phone,
    };
  };
  const contextKey = computed(() => JSON.stringify(context()));
  const clock = createWhatsappWindow({ getContext: context, request, onChange: value => { state.value = value; } });
  const scopeRevision = shallowRef(0);

  function refresh() {
    if (enabled.value && connected.value) return clock.refresh({ keepOpen: true });
  }

  watch([enabled, connected, contextKey], () => {
    clock.reset();
    scopeRevision.value++;
  }, { flush: 'sync' });
  watch(scopeRevision, () => { void refresh(); }, { immediate: true });
  onBeforeUnmount(clock.dispose);
  return { enabled, state, contextKey, refresh };
}
