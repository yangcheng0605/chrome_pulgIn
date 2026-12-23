/** 模块：管理当前通话的咨询准备、振铃、接通、取消、转接和本地合并状态。 */
/** Isolated consultation lifecycle, shared by the workbench and its call controls. */
export function createConsultSession({
  state,
  getContext,
  prepare,
  send,
  notify,
  setTimeout: schedule = setTimeout,
  clearTimeout: cancelTimer = clearTimeout,
  setInterval: repeat = setInterval,
  clearInterval: stopRepeat = clearInterval,
  now = Date.now,
}) {
  let generation = 0;
  let controller = null;
  let timer = null;
  let ticker = null;
  let owner = null;
  function stopTimers() {
    if (timer !== null) cancelTimer(timer);
    if (ticker !== null) stopRepeat(ticker);
    timer = null;
    ticker = null;
  }
  function reset() {
    generation++;
    controller?.abort();
    controller = null;
    stopTimers();
    owner = null;
    Object.assign(state, {
      phase: 'idle',
      supervised: false,
      conversationId: '',
      target: null,
      name: '',
      remaining: null,
      participants: [],
    });
  }
  reset();
  function current() {
    const context = getContext();
    return (
      context.callActive &&
      context.connected &&
      context.controlAvailable !== false &&
      sameOwner(context) &&
      String(context.conversationId) === state.conversationId
    );
  }
  function sameOwner(context) {
    return owner && String(context.agentId ?? '') === owner.agentId &&
      String(context.tenantId ?? '') === owner.tenantId &&
      (!state.supervised || String(context.dialogId ?? '') === owner.dialogId);
  }
  function write(command) {
    if (!current() || !state.target) return false;
    try {
      return send(command, state.target) === true;
    } catch (_) {
      return false;
    }
  }
  function control(command, nextPhase) {
    if (
      (state.supervised && (command !== 'CONSULT_CANCEL' || state.phase !== 'dialing')) ||
      !['dialing', 'connected'].includes(state.phase) ||
      (['CONSULT_TRANSFER', 'CONSULT_CONFERENCE'].includes(command) && state.phase !== 'connected')
    )
      return false;
    const previous = state.phase;
    state.phase = nextPhase;
    if (!write(command)) {
      state.phase = previous;
      notify(state.supervised ? 'transferFailed' : 'consultFailed', 'error');
      return false;
    }
    if (state.supervised) return true;
    // PC meetingStatus=3 is a local state after writing, not a backend merge acknowledgement.
    if (command === 'CONSULT_CONFERENCE') {
      stopTimers();
      state.remaining = null;
      if (state.phase === 'merging') state.phase = 'conference';
    } else {
      // Like PC, a submitted cancel/hangup/transfer closes the local consultation.
      // This does not end the main SDK call or manufacture a server acknowledgement.
      reset();
    }
    notify(command === 'CONSULT_CONFERENCE' ? 'consultMergeRequested' :
      command === 'CONSULT_TRANSFER' ? 'consultTransferRequested' : 'consultCancelRequested');
    return true;
  }
  function cancel() {
    return control(state.phase === 'dialing' ? 'CONSULT_CANCEL' : 'CONSULT_HANGUP', 'cancelling');
  }
  async function start(target, { supervised = false } = {}) {
    const context = getContext();
    if (
      state.phase !== 'idle' ||
      !context.allowed ||
      !context.conversationId ||
      !target ||
      (target.targetType !== 'external' && !target.agent?.user_id) ||
      (supervised && (
        !context.tenantId || !context.agentId ||
        target.targetType === 'external' || String(target.agent.user_id) === String(context.agentId)
      ))
    )
      return false;
    const attempt = ++generation;
    controller = new AbortController();
    const signal = controller.signal;
    owner = {
      agentId: String(context.agentId ?? ''),
      tenantId: String(context.tenantId ?? ''),
      dialogId: String(context.dialogId ?? ''),
    };
    Object.assign(state, {
      phase: 'preparing',
      supervised,
      conversationId: String(context.conversationId),
      target,
      name: target.agent?.nick_name || target.agent?.user_name || target.externalNumber || '',
      participants: [
        { key: 'customer', role: 'customer', name: context.customerName || '', number: context.customerNumber || '' },
        { key: 'target', role: target.targetType === 'external' ? 'external' : 'agent',
          name: target.agent?.nick_name || target.agent?.user_name || '',
          number: target.targetType === 'external' ? target.externalNumber : target.agent?.sip_number || '' },
      ],
    });
    let ready = false;
    try {
      ready = await prepare({ signal });
    } catch (_) {
      ready = false;
    }
    if (attempt !== generation || signal.aborted) return false;
    controller = null;
    if (!ready || !current() || !getContext().allowed) {
      reset();
      notify('consultPrepareFailed', 'warning');
      return false;
    }
    state.phase = 'dialing';
    if (!write(supervised ? 'SUPERVISED_TRANSFER' : 'CONSULT')) {
      reset();
      notify(supervised ? 'transferFailed' : 'consultFailed', 'error');
      return false;
    }
    const seconds = Number(getContext().ringTimeout);
    if (state.phase === 'dialing' && Number.isFinite(seconds) && seconds > 0) {
      const deadline = now() + seconds * 1000;
      state.remaining = Math.ceil(seconds);
      ticker = repeat(() => {
        state.remaining = Math.max(0, Math.ceil((deadline - now()) / 1000));
      }, 1000);
      timer = schedule(() => {
        // Supervised transfer waits for the actual backend outcome at the deadline.
        if (state.supervised) {
          state.remaining = null;
          stopTimers();
        } else if (state.phase === 'dialing') {
          reset();
        }
      }, seconds * 1000);
    }
    if (!supervised) notify('consultRequested');
    return true;
  }
  function receive(event) {
    if (
      state.phase === 'idle' ||
      event?.status === 'error' ||
      event?.message_type !== 'event'
    )
      return;
    const context = getContext();
    const body = event.message || {};
    const conversationId = event.conversation_id || body.conversation_id;
    if (
      !sameOwner(context) ||
      (event.tenant_id != null && String(event.tenant_id) !== owner.tenantId) ||
      (event.to != null && event.to !== '' && String(event.to) !== owner.agentId) ||
      event.channel === 'digital' || body.channel === 'digital' ||
      (event.conversation_id && body.conversation_id &&
        String(event.conversation_id) !== String(body.conversation_id)) ||
      (conversationId && String(conversationId) !== state.conversationId) ||
      String(context.conversationId) !== state.conversationId
    )
      return;
    if (
      state.supervised && conversationId &&
      (event.method === 'conversation-ended' ||
        (['member-exit', 'agent-disconnected'].includes(event.method) &&
          body.role === 'agent' && String(body.id) === owner.agentId))
    ) {
      reset();
      return;
    }
    if (event.method !== 'agent-status' || String(body.agent_id) !== owner.agentId) return;
    if (state.supervised && state.phase === 'preparing' && body.status === 'CONSULT_CANCELED') return;
    if (!state.supervised && body.status === 'CONSULT_BRIDGE' && state.phase === 'dialing') {
      stopTimers();
      state.phase = 'connected';
      state.remaining = null;
    } else if (['CONSULT_CANCELED', 'READY', 'NOT_READY', 'ACW'].includes(body.status)) reset();
  }
  function invalidatePreparation() {
    if (state.phase === 'preparing') reset();
  }
  return {
    start,
    cancel,
    transfer: () => control('CONSULT_TRANSFER', 'transferring'),
    merge: () => control('CONSULT_CONFERENCE', 'merging'),
    receive,
    reset,
    invalidatePreparation,
  };
}
