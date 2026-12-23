/** 模块：提取 FAQ 草稿，管理联想偏好、建议查询及过期结果取消。 */
/** PC FAQ media are images, sent individually before the text. Never silently drop one. */
export function getFaqDraft(record) {
  if (!record || (record.media_infos != null && !Array.isArray(record.media_infos))) return null;
  const text = typeof record.content === 'string' ? record.content : '';
  const media = [];
  for (const item of record.media_infos || []) {
    if (
      !item ||
      (item.url != null && typeof item.url !== 'string') ||
      (item.id != null && !['string', 'number'].includes(typeof item.id)) ||
      ((item.id == null || !String(item.id).trim()) &&
        (typeof item.url !== 'string' || !item.url.trim()))
    )
      return null;
    media.push({ id: item.id ?? null, url: item.url || '' });
  }
  return text.trim() || media.length ? { text, media } : null;
}

/** Account-scoped PC personal preference; update the switch only after confirmation. */
export function createFaqPreferences({ api, state }) {
  let generation = 0;
  let disposed = false;
  function reset() {
    generation++;
    Object.assign(state, {
      loaded: false,
      loading: false,
      saving: false,
      enabled: false,
      id: null,
      error: '',
    });
  }
  async function load() {
    reset();
    if (disposed) return false;
    const current = generation;
    state.loading = true;
    try {
      const response = await api.getPreferences();
      if (disposed || current !== generation) return false;
      const data = response?.data?.data;
      if (response?.data?.code !== 0 || data?.id == null)
        throw new Error('FAQ preferences unavailable');
      state.id = data.id;
      state.enabled = [true, 1, '1', 'true'].includes(data.enable_faq_autocomplete);
      state.loaded = true;
      return true;
    } catch (_) {
      if (!disposed && current === generation) state.error = 'load';
      return false;
    } finally {
      if (!disposed && current === generation) state.loading = false;
    }
  }
  async function setEnabled(enabled) {
    if (disposed || !state.loaded || state.loading || state.saving) return false;
    const current = generation;
    state.saving = true;
    state.error = '';
    try {
      const response = await api.setPreferences({
        id: state.id,
        enable_faq_autocomplete: !!enabled,
      });
      if (disposed || current !== generation) return false;
      if (response?.data?.code !== 0) throw new Error('FAQ preferences not saved');
      state.enabled = !!enabled;
      return true;
    } catch (_) {
      if (!disposed && current === generation) state.error = 'save';
      return false;
    } finally {
      if (!disposed && current === generation) state.saving = false;
    }
  }
  function dispose() {
    disposed = true;
    reset();
  }
  reset();
  return { load, setEnabled, reset, dispose };
}

/** Suggest without stealing input focus; discard stale drafts, accounts and responses. */
export function createFaqSuggestions({
  api,
  getContext,
  onChange,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let generation = 0;
  let timer = null;
  let disposed = false;
  function dismiss() {
    generation++;
    if (timer !== null) clearTimer(timer);
    timer = null;
    onChange([], 0);
  }
  function update() {
    dismiss();
    const context = { ...getContext() };
    if (disposed || !context.enabled || !context.available || !context.draft.trim()) return;
    const current = generation;
    const valid = () => {
      const latest = getContext();
      return (
        !disposed &&
        current === generation &&
        latest.enabled &&
        latest.available &&
        latest.conversationId === context.conversationId &&
        latest.draft === context.draft
      );
    };
    timer = setTimer(async () => {
      timer = null;
      if (!valid()) return;
      try {
        const response = await api.getEntries({
          page_number: 1,
          page_size: 3,
          faq_status: true,
          content: context.draft.trim(),
        });
        if (valid() && response?.data?.code === 0 && Array.isArray(response.data.list)) {
          const matches = response.data.list.filter((item) => getFaqDraft(item));
          onChange(matches, Number(response.data.total) || matches.length);
        }
      } catch (_) {
        // PC autocomplete failures do not interrupt typing or ordinary sending.
      }
    }, 1000);
  }
  function dispose() {
    disposed = true;
    dismiss();
  }
  return { update, dismiss, dispose };
}
