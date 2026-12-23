/** 模块：查询并筛选可发送模板，处理账号归属、详情、预览及请求隔离。 */
import channels from '../../voice/utils/omniChannelUtils.js';
import { getCarouselCards } from '../../shared/views/omni/chat/components/carouselMessage.js';

const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const identifier = (value) =>
  (typeof value === 'string' && !!value.trim()) ||
  (typeof value === 'number' && Number.isFinite(value));
const firstId = (...values) => values.find(identifier);

export const canUseTemplates = (conversation) =>
  !conversation.isHistoryConversation &&
  !!conversation.conversation_id &&
  channels.hasChannel(conversation.sub_channel, 'whatsapp') &&
  !!(conversation.waba_id || conversation.service_account);

export const templateScope = (conversation) =>
  JSON.stringify([
    conversation.conversation_id,
    conversation.waba_id,
    conversation.service_account,
    channels.normalizeChannelList(conversation.sub_channel),
    !!conversation.isHistoryConversation,
  ]);

export function normalizeTemplate(item) {
  if (!record(item)) return null;
  const templateId = firstId(item.meta_template_id, item.template_id, item.id);
  if (templateId == null) return null;
  const components = Array.isArray(item.components) ? item.components : [];
  const body = components.find((part) => String(part?.type).toUpperCase() === 'BODY')?.text;
  return {
    ...item,
    id: firstId(item.id, templateId),
    meta_template_id: templateId,
    content:
      [item.content, item.body, body].find((value) => typeof value === 'string' && value) || '',
  };
}

export const isApprovedTemplate = (item) =>
  item?.status == null || ['2', 'APPROVED'].includes(String(item.status).toUpperCase());
export const isCarouselTemplate = (item) =>
  String(item?.template_type || item?.templateType || '').toUpperCase() === 'CAROUSEL' ||
  getCarouselCards(item).length > 0;
export const templateMatchesAccount = (item, conversation) =>
  !item?.waba_id || !conversation.waba_id || String(item.waba_id) === String(conversation.waba_id);

export function mergeTemplateDetail(selected, detail) {
  const normalized = normalizeTemplate({ ...detail, id: selected.id });
  return normalizeTemplate({
    ...selected,
    ...detail,
    id: selected.id,
    meta_template_id: selected.meta_template_id,
    content: normalized?.content || selected.content,
    carousel_cards: getCarouselCards(detail).length
      ? getCarouselCards(detail)
      : getCarouselCards(selected),
  });
}

/** Build a display-only snapshot. These media/variable structures never enter the socket body. */
export function templatePreview(item) {
  const template = normalizeTemplate(item);
  if (!template) return null;
  const parts = (Array.isArray(template.components) ? template.components : [])
    .filter(record)
    .map((part) => {
      const result = { ...part, type: String(part.type || '').toUpperCase() };
      if (result.type === 'HEADER') {
        result.format = String(part.format || '').toUpperCase();
        const media =
          part[result.format.toLowerCase()] ||
          part.parameters?.[0]?.[result.format.toLowerCase()] ||
          {};
        result.media_id = part.media_id || media.id || '';
        const example = part.example?.header_handle;
        const handle = Array.isArray(example) ? example[0] : example;
        result.url =
          part.url ||
          media.link ||
          part.example?.custom_header_handle_url ||
          (typeof handle === 'string' && /^https?:\/\//i.test(handle) ? handle : '');
        result.filename = part.filename || part.example?.file_name || '';
      }
      return result;
    });
  if (!parts.some((part) => part.type === 'HEADER')) {
    const media = template.additional?.mediaInfo;
    if (template.header_text)
      parts.unshift({ type: 'HEADER', format: 'TEXT', text: template.header_text });
    else if (media && (media.mediaId || media.url)) {
      const format = String(media.mediaType || 'DOCUMENT').toUpperCase();
      parts.unshift({
        type: 'HEADER',
        format: format.includes('IMAGE')
          ? 'IMAGE'
          : format.includes('VIDEO')
          ? 'VIDEO'
          : 'DOCUMENT',
        media_id: media.mediaId || '',
        url: media.url || '',
        filename: media.original_filename || media.mediaName || '',
      });
    }
  }
  if (!parts.some((part) => part.type === 'BODY') && template.content)
    parts.push({ type: 'BODY', text: template.content });
  if (!parts.some((part) => part.type === 'FOOTER') && template.footer_text)
    parts.push({ type: 'FOOTER', text: template.footer_text });
  if (!parts.some((part) => part.type === 'BUTTONS') && Array.isArray(template.button_components))
    parts.push({ type: 'BUTTONS', buttons: template.button_components });
  for (const [flag, type] of [
    ['call_permission_request', 'CALL_PERMISSION_REQUEST'],
    ['request_contact_info', 'REQUEST_CONTACT_INFO'],
  ]) {
    if (template.additional?.[flag] === true && !parts.some((part) => part.type === type))
      parts.push({ type });
  }
  return {
    method: 'send',
    message_type: 'template',
    role: 'agent',
    sub_channel: 'whatsapp',
    message: { text: template.content },
    whatsAppTemplate: { components: parts },
    carousel_cards: getCarouselCards(template),
  };
}

/** Page/filter approved templates with the same WABA/phone context as the PC list. */
export function createTemplateCatalog({ api, getConversation, onChange, size = 20 }) {
  const scope = templateScope(getConversation());
  let disposed = false;
  let generation = 0;
  let query = { name: '', language: undefined };
  let state = { items: [], page: 0, loading: false, failed: false, hasMore: false };
  const valid = () => !disposed && scope === templateScope(getConversation());
  const publish = () => onChange({ ...state, items: [...state.items] });
  function setQuery(value) {
    generation++;
    query = { name: value.name?.trim() || '', language: value.language || undefined };
    state = { items: [], page: 0, loading: false, failed: false, hasMore: false };
    if (valid()) publish();
  }
  async function loadMore() {
    if (
      !valid() ||
      state.loading ||
      !canUseTemplates(getConversation()) ||
      (state.page && !state.hasMore)
    )
      return;
    const current = generation;
    const conversation = getConversation();
    const page = state.page + 1;
    state = { ...state, loading: true, failed: false };
    publish();
    try {
      const response = await api.getTemplates({
        page,
        size,
        ...query,
        waba_id: conversation.waba_id,
        phone: conversation.service_account,
        status: 2,
      });
      if (!valid() || current !== generation) return;
      const data = response?.data?.data;
      const rows = data?.list || data?.items;
      if (response?.data?.code !== 0 || !Array.isArray(rows))
        throw new Error('Template list unavailable');
      const items = [...state.items];
      for (const value of rows) {
        const item = normalizeTemplate(value);
        if (
          item &&
          isApprovedTemplate(item) &&
          templateMatchesAccount(item, conversation) &&
          !items.some((entry) => String(entry.id) === String(item.id))
        )
          items.push(item);
      }
      const total = data.total == null ? NaN : Number(data.total);
      state = {
        items,
        page,
        loading: false,
        failed: false,
        hasMore:
          rows.length > 0 && (Number.isFinite(total) ? page * size < total : rows.length >= size),
      };
      publish();
    } catch (_) {
      if (valid() && current === generation) {
        state = { ...state, loading: false, failed: true };
        publish();
      }
    }
  }
  publish();
  return {
    setQuery,
    loadMore,
    dispose() {
      disposed = true;
      generation++;
    },
  };
}

/** Templates skip ordinary-text window/sensitive gates, but remain bound to a writable WA conversation. */
export function createTemplateSender({ api, getConversation, isAvailable, send, onBusy, onIssue }) {
  let busy = false;
  let disposed = false;
  let generation = 0;
  async function submit(value) {
    if (busy || disposed || !isAvailable()) return false;
    let selected = normalizeTemplate(value);
    const conversation = getConversation();
    if (
      !selected ||
      !canUseTemplates(conversation) ||
      !isApprovedTemplate(selected) ||
      !templateMatchesAccount(selected, conversation)
    ) {
      onIssue('templateUnavailable');
      return false;
    }
    const scope = templateScope(conversation);
    const current = generation;
    const valid = () =>
      !disposed &&
      generation === current &&
      isAvailable() &&
      scope === templateScope(getConversation());
    busy = true;
    onBusy(true);
    try {
      if (isCarouselTemplate(selected) && !getCarouselCards(selected).length) {
        try {
          const response = await api.getTemplate(selected.id);
          if (response?.data?.code === 0 && record(response.data.data))
            selected = mergeTemplateDetail(selected, response.data.data);
        } catch (_) {
          /* PC permits sending the approved list item when preview detail is unavailable. */
        }
      }
      if (!valid()) return false;
      if (
        !selected ||
        !isApprovedTemplate(selected) ||
        !templateMatchesAccount(selected, getConversation())
      ) {
        onIssue('templateUnavailable');
        return false;
      }
      const echo = send(selected);
      if (!echo) onIssue('templateSendFailed');
      return !!echo;
    } finally {
      if (generation === current) {
        busy = false;
        if (!disposed) onBusy(false);
      }
    }
  }
  return {
    submit,
    invalidate() {
      generation++;
      if (busy) {
        busy = false;
        if (!disposed) onBusy(false);
      }
    },
    dispose() {
      disposed = true;
      generation++;
      busy = false;
    },
  };
}
