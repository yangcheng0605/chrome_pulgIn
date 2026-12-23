/** 模块：加载会话标签／总结，维护编辑、失焦提交队列、脏数据和请求隔离。 */
import tagRecordModule from './tagRecords.js';
/** Match PC conversationInfo.vue CDR reads and update-agent-cdr attributes. */
export const conversationInfoScope = (tenantId, agentId, conversation = {}) =>
  JSON.stringify([
    String(tenantId ?? ''),
    String(agentId ?? ''),
    String(conversation.conversation_id ?? ''),
    String(conversation.customer_id ?? ''),
    conversation.channel || '',
    conversation.sub_channel || '',
    !!conversation.isHistoryConversation,
  ]);
export function normalizeConversationTags(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      parsed = raw ? [raw] : [];
    }
  }
  return [
    ...new Set(
      (Array.isArray(parsed) ? parsed : [])
        .map((item) =>
          typeof item === 'string' ? item : item?.tag_name || item?.name || item?.label || ''
        )
        .filter((name) => typeof name === 'string' && name.trim())
    ),
  ];
}
export function createConversationDetails({ api, getContext, save, onChange = () => {} }) {
  let disposed = false,
    generation = 0;
  let catalogRecords = [],
    originalTagRecords = [];
  const initialState = () => ({
    loading: false,
    failed: false,
    loaded: false,
    tagsLoading: false,
    tagsFailed: false,
    tagOptions: [],
    tags: [],
    remark: '',
    originalTags: [],
    originalRemark: '',
    busy: '',
    issue: '',
    issueKind: '',
    submitted: '',
    tagsLoaded: false,
  });
  const state = initialState();
  const publish = () =>
    onChange({ ...state, tags: [...state.tags], tagOptions: [...state.tagOptions] });
  const current = (version, key) =>
    !disposed && version === generation && key === getContext().scope;
  async function loadTags() {
    if (disposed || state.tagsLoading) return;
    const version = generation,
      key = getContext().scope;
    state.tagsLoading = true;
    state.tagsFailed = false;
    publish();
    try {
      const response = await api.getConversationTags();
      if (!current(version, key)) return;
      if (response?.data?.code !== 0 || !Array.isArray(response.data.data?.list))
        throw Error('Invalid tag catalog');
      state.tagOptions = normalizeConversationTags(response.data.data.list);
      catalogRecords = tagRecordModule.tagRecords(response.data.data.list);
      state.tagsFailed = false;
      state.tagsLoaded = true;
    } catch (_) {
      if (current(version, key)) state.tagsFailed = true;
    } finally {
      if (current(version, key)) {
        state.tagsLoading = false;
        publish();
      }
    }
  }
  async function load() {
    if (disposed || state.loading || state.busy) return;
    const version = ++generation,
      context = getContext(),
      key = context.scope;
    state.loading = true;
    state.failed = false;
    state.loaded = false;
    state.issue = '';
    state.tagsLoading = false;
    publish();
    if (!context.readonly && !state.tagsLoaded) loadTags();
    try {
      const response = await api.getConversationInfo({
        conversation_id: context.conversationId,
        page: 1,
        page_size: 1,
      });
      if (!current(version, key)) return;
      if (response?.data?.code !== 0 || !Array.isArray(response.data.data?.items))
        throw Error('Invalid CDR');
      const row = response.data.data.items.find(
        (item) => String(item.conversation_id) === String(context.conversationId)
      );
      if (
        (!row && response.data.data.items.length > 0) ||
        (row?.tenant_id != null &&
          context.tenantId != null &&
          String(row.tenant_id) !== String(context.tenantId)) ||
        (row?.customer_id != null &&
          context.customerId != null &&
          String(row.customer_id) !== String(context.customerId))
      )
        throw Error('Missing matching CDR');
      // Active conversations may not have a CDR yet. Keep the current snapshot in that case.
      // A retry must also preserve edits that have not been submitted successfully.
      if (row && !dirty('tags')) {
        originalTagRecords = tagRecordModule.tagRecords(row.wrap_up_tag);
        state.tags = normalizeConversationTags(row.wrap_up_tag);
        state.originalTags = [...state.tags];
      }
      if (row && !dirty('remark')) {
        state.remark = typeof row.remark === 'string' ? row.remark : '';
        state.originalRemark = state.remark;
      }
    } catch (_) {
      if (current(version, key)) state.failed = true;
    } finally {
      if (current(version, key)) {
        state.loading = false;
        state.loaded = !state.failed;
        publish();
      }
    }
  }
  function editTags(value) {
    if (
      disposed ||
      getContext().readonly ||
      !state.loaded ||
      !state.tagsLoaded ||
      state.tagsLoading ||
      state.tagsFailed
    )
      return;
    state.tags = normalizeConversationTags(value);
    state.issue = '';
    state.submitted = '';
    publish();
  }
  function editRemark(value) {
    if (disposed || getContext().readonly || !state.loaded) return;
    state.remark = String(value);
    state.issue = '';
    state.submitted = '';
    publish();
  }
  async function performSubmit(kind) {
    const context = getContext();
    if (
      disposed ||
      context.readonly ||
      !context.connected ||
      !state.loaded ||
      state.busy ||
      !['tags', 'remark'].includes(kind)
    )
      return false;
    if (kind === 'tags' && (!state.tagsLoaded || state.tagsLoading || state.tagsFailed))
      return false;
    if (kind === 'remark' && state.remark.length > 2000) {
      state.issue = 'tooLong';
      state.issueKind = kind;
      publish();
      return false;
    }
    const tags = [...state.tags],
      remark = state.remark;
    if (
      kind === 'tags'
        ? JSON.stringify([...tags].sort()) === JSON.stringify([...state.originalTags].sort())
        : remark === state.originalRemark
    )
      return false;
    const version = generation,
      key = context.scope;
    state.busy = kind;
    state.issue = '';
    state.submitted = '';
    publish();
    try {
      const accepted = await save(kind === 'tags' ? { wrap_up_tag: tags } : { remark }, key, {
        previousTags: originalTagRecords.map((item) => ({ ...item })),
        tagCatalog: catalogRecords,
      });
      if (!current(version, key)) return false;
      if (!accepted) throw Error('Not accepted');
      if (kind === 'tags') {
        state.originalTags = tags;
        const retained = tagRecordModule
          .tagRecords(tags)
          .map((item) => originalTagRecords.find((record) => record.name === item.name) || item);
        originalTagRecords = tagRecordModule.resolveTagRecords(retained, catalogRecords);
      } else state.originalRemark = remark;
      state.submitted = kind;
      return true;
    } catch (_) {
      if (current(version, key)) {
        state.issue = 'sendFailed';
        state.issueKind = kind;
      }
      return false;
    } finally {
      if (current(version, key)) {
        state.busy = '';
        publish();
      }
    }
  }
  let queue = Promise.resolve();
  function submit(kind) {
    const version = generation,
      key = getContext().scope;
    const task = queue.then(() => (current(version, key) ? performSubmit(kind) : false));
    queue = task.catch(() => false);
    return task;
  }
  const dirty = (kind) =>
    kind === 'tags'
      ? JSON.stringify([...state.tags].sort()) !== JSON.stringify([...state.originalTags].sort())
      : state.remark !== state.originalRemark;
  async function flush() {
    const version = generation,
      key = getContext().scope;
    await queue;
    if (!current(version, key)) return false;
    if (getContext().readonly) return true;
    for (const kind of ['tags', 'remark']) {
      if (dirty(kind) && !(await submit(kind))) return false;
      if (!current(version, key)) return false;
    }
    return true;
  }
  function select() {
    if (disposed) return;
    generation++;
    Object.assign(state, initialState());
    const snapshot = getContext().conversation || {};
    catalogRecords = [];
    originalTagRecords = tagRecordModule.tagRecords(snapshot.wrap_up_tag);
    state.tags = normalizeConversationTags(snapshot.wrap_up_tag);
    state.originalTags = [...state.tags];
    state.remark = typeof snapshot.remark === 'string' ? snapshot.remark : '';
    state.originalRemark = state.remark;
    publish();
    return load();
  }
  return {
    select,
    flush,
    load,
    loadTags,
    editTags,
    editRemark,
    submit,
    dispose() {
      disposed = true;
      generation++;
    },
  };
}
