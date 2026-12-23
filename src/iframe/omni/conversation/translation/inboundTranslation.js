/** 组合逻辑：消费入站翻译事件和翻译配置，将译文关联到正确消息。 */
import { onBeforeUnmount, ref, watch } from 'vue';
import { createInboundTranslation } from './inboundTranslation.mjs';
import { createInboundRecovery } from './inboundRecovery.mjs';

/** Isolated display state; the shared PC helpers never receive a store or global socket. */
export function useInboundTranslation({ getContext, getMessages, getEvents, getApi }) {
  const revision = ref(0);
  const recoveryFailed = ref(false);
  const recovering = ref(false);
  const received = new WeakSet();
  let inbound;
  let recovery;
  let attempted = new Set();
  let disposed = false;
  let generation = 0;
  const changed = () => {
    if (!disposed) revision.value++;
  };
  const eligibleMessages = () =>
    getMessages().filter(
      (row) =>
        row.method === 'send' &&
        (!row.message_type || row.message_type === 'text') &&
        row.message_id &&
        typeof row.message?.text === 'string' &&
        row.message.text.trim()
    );
  const recover = async (retry = false) => {
    if (disposed || !getContext().key || !recovery || !getApi()?.recoverInbound) return;
    const snapshot = generation;
    if (retry) {
      attempted.clear();
      recoveryFailed.value = false;
    }
    const ids = [...new Set(eligibleMessages().map((row) => String(row.message_id)))].filter(
      (id) => !attempted.has(id)
    );
    ids.forEach((id) => attempted.add(id));
    // Each PC request accepts at most 100 IDs. Recover every loaded page, not only its first batch.
    for (let offset = 0; offset < ids.length; offset += 100) {
      if (disposed || snapshot !== generation) return;
      await recovery.recover(ids.slice(offset, offset + 100));
    }
  };
  watch(
    () => getContext().key,
    () => {
      generation++;
      inbound?.dispose();
      recovery?.dispose();
      attempted = new Set();
      recoveryFailed.value = false;
      recovering.value = false;
      const context = getContext();
      const snapshot = generation;
      const valid = () => !disposed && snapshot === generation;
      inbound = createInboundTranslation({ getMessages: eligibleMessages, onChange: changed });
      recovery = createInboundRecovery({
        request: (data) => getApi().recoverInbound(data),
        onRecovered: (results) => {
          if (valid()) inbound.mergeRecovered(results);
        },
        onDiagnostic: () => {
          if (valid()) recoveryFailed.value = true;
        },
        onChange: () => {
          if (valid()) recovering.value = recovery.pendingCount() > 0;
        },
      });
      const scope = { ...context, enabled: !!context.key };
      inbound.setContext(scope);
      recovery.setContext(scope);
      if (context.key) recover();
    },
    { immediate: true, flush: 'sync' }
  );
  watch(
    () =>
      getMessages().map((row) => [row.message_id, row.method, row.message_type, row.message?.text]),
    () => {
      inbound?.onMessagesChanged();
      recover();
    },
    { deep: true }
  );
  watch(
    getEvents,
    (events) => {
      for (const event of events || []) {
        if (!event || typeof event !== 'object' || received.has(event)) continue;
        received.add(event);
        inbound?.receive(event);
      }
    },
    { immediate: true, flush: 'sync' }
  );
  watch(
    () => getContext().connected,
    (connected, previous) => {
      if (connected && previous === false) recover(true);
    }
  );
  onBeforeUnmount(() => {
    disposed = true;
    generation++;
    inbound?.dispose();
    recovery?.dispose();
  });
  return {
    recoveryFailed,
    recovering,
    recover: () => recover(true),
    resultFor: (row) => {
      void revision.value;
      return inbound?.resultFor(row) || null;
    },
  };
}
