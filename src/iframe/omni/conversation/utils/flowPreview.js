/** 模块：解析真实 Flow ID 和预览地址，控制只读加载、重试及上下文隔离。 */
/** Flow previews are read-only GET results; never derive a Flow ID from a Flow token. */
import { getWhatsAppInteractive } from '../../shared/utils/whatsappInteractive.js';

export function flowId(value) {
  if (typeof value === 'string') return value.trim();
  return Number.isSafeInteger(value) && value > 0 ? String(value) : '';
}

export const flowMessageScope = row => JSON.stringify([
  row?.conversation_id || '', row?.message_id || row?.id || '', row?.client_message_id || '',
]);

export const isFlowButton = button => String(button?.type || '').toUpperCase() === 'FLOW';

export function getFlowMessage(row) {
  const interactive = getWhatsAppInteractive(row);
  return interactive?.type === 'flow' ? interactive : null;
}

export function flowPreviewUrl(response) {
  if (response?.data?.code !== 0) return '';
  const value = response.data.data?.preview?.preview_url;
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return '';
  try {
    const url = new URL(value);
    return !url.username && !url.password ? url.href : '';
  } catch (_) {
    return '';
  }
}

/** The sandbox needs a separate origin when scripts and same-origin storage are enabled. */
export function canEmbedFlowPreview(value, parentOrigin) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
      url.origin !== parentOrigin;
  } catch (_) {
    return false;
  }
}

/** One preview entry's request; late results cannot cross its identity or message scope. */
export function createFlowPreview({ fetchPreview, getScope, onChange = () => {} }) {
  let revision = 0;
  let disposed = false;
  let state = { loading: false, error: '', url: '' };
  const publish = patch => { state = { ...state, ...patch }; onChange({ ...state }); };
  return {
    reset() {
      revision++;
      if (!disposed) publish({ loading: false, error: '', url: '' });
    },
    dispose() { disposed = true; revision++; },
    async load(value) {
      if (disposed || state.loading) return '';
      const id = flowId(value);
      if (!id) { publish({ error: 'missingId', url: '' }); return ''; }
      const attempt = ++revision;
      const scope = getScope();
      const valid = () => !disposed && attempt === revision && scope === getScope();
      publish({ loading: true, error: '', url: '' });
      try {
        const response = await fetchPreview(id);
        if (!valid()) return '';
        const url = flowPreviewUrl(response);
        publish({ url, error: url ? '' : 'loadFailed' });
        return url;
      } catch (_) {
        if (valid()) publish({ error: 'loadFailed', url: '' });
        return '';
      } finally {
        if (!disposed && attempt === revision) {
          publish({ loading: false, ...(scope !== getScope() ? { url: '', error: '' } : {}) });
        }
      }
    },
  };
}
