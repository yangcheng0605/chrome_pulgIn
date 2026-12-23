/** 模块：加载坐席资料及技能组，管理自动／手动就绪模式的保存与请求隔离。 */
/** Current-agent data and work mode, isolated from the PC and legacy stores. */
function createAgentProfile(api, onChange = () => {}) {
  let version = 0;
  let disposed = false;
  let state = {
    loading: false,
    loaded: false,
    skillsets: [],
    hasSkill: false,
    mode: '',
    saving: false,
    error: '',
  };
  const snapshot = () => ({ ...state, skillsets: [...state.skillsets] });
  const update = (patch) => {
    state = { ...state, ...patch };
    if (!disposed) onChange(snapshot());
  };
  async function load() {
    if (disposed) return;
    const current = ++version;
    update({
      loading: true,
      loaded: false,
      skillsets: [],
      hasSkill: false,
      mode: '',
      saving: false,
      error: '',
    });
    try {
      const response = await api.getCurrentAgent();
      if (disposed || current !== version) return;
      if (response?.data?.code !== 0 || !response.data.data)
        throw new Error('Agent request failed');
      const data = response.data.data;
      const skillsets = Array.isArray(data.skillsets)
        ? data.skillsets.map((item) => item?.name).filter(Boolean)
        : [];
      update({
        loading: false,
        loaded: true,
        skillsets,
        hasSkill: Array.isArray(data.skillsets) && data.skillsets.length > 0,
        mode: data.work_mode === 'manual-in' ? 'manual-in' : 'auto-in',
      });
    } catch (_) {
      if (!disposed && current === version) update({ loading: false, error: 'load' });
    }
  }
  async function setMode(mode) {
    if (
      disposed ||
      !state.loaded ||
      !state.hasSkill ||
      state.saving ||
      state.mode === mode ||
      !['auto-in', 'manual-in'].includes(mode)
    )
      return;
    const current = version;
    update({ saving: true, error: '' });
    try {
      const response = await api.setWorkMode(mode);
      if (disposed || current !== version) return;
      if (response?.data?.code !== 0 || response.data.data?.work_mode !== mode)
        throw new Error('Mode request failed');
      update({ mode, saving: false });
      return true;
    } catch (_) {
      if (disposed || current !== version) return;
      update({ saving: false, error: 'mode' });
      return false;
    }
  }
  function clear() {
    if (disposed) return;
    version++;
    update({
      loading: false,
      loaded: false,
      skillsets: [],
      hasSkill: false,
      mode: '',
      saving: false,
      error: '',
    });
  }
  return {
    load,
    setMode,
    clear,
    getState: snapshot,
    dispose() {
      disposed = true;
      version++;
    },
  };
}
module.exports = { createAgentProfile };
