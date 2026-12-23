import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import activeModule from '../conversation/utils/active';
import { belongsToCallbackOwner, callbackTaskId, isTerminalCallbackTask } from '../conversation/utils/callbackTask';
import protocol from '../socket/protocol';

export function useCallbackTasks({ api, user, current, connected, canDial, visible, items,
  createContext, dial, openVoice, send, refresh, report }) {
  const openedTask = ref('');
  const creating = ref('');
  const pendingCompletion = shallowRef(new Map());
  const removed = new Set();
  const operations = new Set();
  let disposed = false;
  const available = () => !disposed && current();
  const canAct = computed(() => available() && connected.value && visible.value);
  const selected = computed(() => items.value.find(task => callbackTaskId(task) === openedTask.value) || null);
  const selectedNeedsCompletion = computed(() => pendingCompletion.value.has(openedTask.value));
  const creatingFor = computed(() => {
    const conversation = canAct.value && createContext();
    return creating.value && String(conversation?.conversation_id || '') === creating.value ? conversation : null;
  });

  const belongs = task => task?.tenant_id == null || String(task.tenant_id) === String(user.defaultTenantId);

  function rememberCompletion(task, pending) {
    const next = new Map(pendingCompletion.value);
    if (pending) next.set(callbackTaskId(task), task);
    else next.delete(callbackTaskId(task));
    pendingCompletion.value = next;
  }

  function receive(event) {
    if (!available() || !connected.value || event?.message_type !== 'event' || !belongs(event) ||
        (event.to != null && event.to !== '' && String(event.to) !== String(user.id))) return;
    if (event.method === 'pumpup') {
      const snapshot = activeModule.parseActiveSnapshot(event);
      if (!snapshot) return;
      const tasks = snapshot.filter(task => task.__itemType === 'task' && belongsToCallbackOwner(task, user) && !removed.has(callbackTaskId(task)));
      const ids = new Set(tasks.map(callbackTaskId));
      items.value = [...tasks, ...[...pendingCompletion.value].filter(([id]) => !ids.has(id)).map(([, task]) => task)];
    } else if (event.method === 'task-offered') {
      const offered = event.message?.task || event.task || event.message || event;
      if ((event.message?.agent_id == null || String(event.message.agent_id) === String(user.id)) &&
          belongsToCallbackOwner(offered, user) && !removed.has(callbackTaskId(offered))) {
        items.value = activeModule.applyTaskOffered(items.value, event);
      }
    }
  }

  function openTask(task) {
    const id = callbackTaskId(task);
    if (canAct.value && items.value.some(item => callbackTaskId(item) === id)) openedTask.value = id;
  }

  function closeTaskView() { openedTask.value = ''; }

  function openCreate() {
    const conversation = canAct.value && createContext();
    if (conversation?.conversation_id) creating.value = String(conversation.conversation_id);
  }

  function closeCreate() { creating.value = ''; }

  async function save(payload) {
    const id = String(creatingFor.value?.conversation_id || '');
    if (!id || String(payload?.conversation_id) !== id) return false;
    const response = await api.createCallbackTask(payload);
    if (!available() || String(creatingFor.value?.conversation_id || '') !== id || response?.data?.code !== 0) return false;
    closeCreate();
    report('callbackSaved', 'success');
    return true;
  }

  function canOperate(task) {
    const id = callbackTaskId(task);
    return canAct.value && id && id === openedTask.value && selected.value &&
      belongsToCallbackOwner(task, user) && !isTerminalCallbackTask(selected.value) && !isTerminalCallbackTask(task);
  }

  function notifyClosed(task) {
    try { return send(protocol.buildCallbackTaskClose(user, task)) === true; }
    catch (_) { return false; }
  }

  function remove(task) {
    const id = callbackTaskId(task);
    removed.add(id);
    rememberCompletion(task, false);
    items.value = items.value.filter(item => callbackTaskId(item) !== id);
    if (openedTask.value === id) closeTaskView();
  }

  async function cancel(task) {
    const id = callbackTaskId(task);
    if (!canOperate(task) || pendingCompletion.value.has(id) || operations.has(id)) return false;
    operations.add(id);
    try {
      const response = await api.cancelCallbackTask(id);
      if (!available() || response?.data?.code !== 0) return false;
      notifyClosed(task);
      remove(task);
      if (connected.value) refresh();
      report('taskCancelled', 'success');
      return true;
    } catch (_) {
      return false;
    } finally {
      operations.delete(id);
    }
  }

  async function complete(task) {
    try {
      const response = await api.completeCallbackTask(callbackTaskId(task));
      if (!available() || response?.data?.code !== 0) return false;
      remove(task);
      if (connected.value) refresh();
      return true;
    } catch (_) {
      return false;
    }
  }

  async function place(task) {
    const id = callbackTaskId(task);
    if (!canOperate(task) || !canDial.value || operations.has(id) || pendingCompletion.value.has(id)) return false;
    const number = String(task.phone_number || task.phone || '').trim().replace(/^\+/, '');
    if (!/^\d+$/.test(number)) { report('taskDialFailed'); return false; }
    operations.add(id);
    try {
      if (!await dial(number, () => canOperate(task) && canDial.value)) {
        if (canOperate(task)) report('taskDialFailed');
        return false;
      }
      if (!available()) return true;
      rememberCompletion(task, true);
      const notified = notifyClosed(task);
      closeTaskView();
      openVoice();
      const completed = await complete(task);
      if (available() && (!completed || !notified)) report('taskCompletionFailed');
      return true;
    } finally {
      operations.delete(id);
    }
  }

  async function retryCompletion(task) {
    const id = callbackTaskId(task);
    if (!canOperate(task) || !pendingCompletion.value.has(id) || operations.has(id)) return false;
    operations.add(id);
    try {
      const completed = await complete(task);
      if (!completed && available()) report('taskCompletionFailed');
      return completed;
    } finally {
      operations.delete(id);
    }
  }

  watch([connected, visible], ([online, shown]) => {
    if (!online) items.value = [];
    if (!online || !shown) { closeTaskView(); closeCreate(); }
  });
  watch(selected, task => { if (!task) closeTaskView(); });
  watch(creatingFor, (conversation, previous) => { if (!conversation && previous) closeCreate(); });
  onBeforeUnmount(() => { disposed = true; });

  return { canAct, selected, selectedNeedsCompletion, creatingFor, receive, openTask, closeTaskView,
    openCreate, closeCreate, save, cancel, place, retryCompletion };
}
