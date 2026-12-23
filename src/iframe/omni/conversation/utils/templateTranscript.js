/** 模块：归一化聊天记录中的 WhatsApp 模板组件和按钮内容。 */
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const upper = (value) => String(value || '').toUpperCase();
const text = (value) => (typeof value === 'string' ? value : '');

/** Meta send payloads stored in transcripts differ from PC template definitions.
 * Normalize only display data; never replace the server's source or send payload.
 */
function normalizeParts(parts) {
  if (!Array.isArray(parts)) return [];
  const normalized = [];
  const buttons = [];
  for (const part of parts.filter(record)) {
    const type = upper(part.type);
    const parameters = Array.isArray(part.parameters) ? part.parameters.filter(record) : [];
    if (type === 'BUTTON') {
      const subtype = upper(part.sub_type);
      // QUICK_REPLY payload is the only button display value available in this wire shape.
      // A URL parameter is a dynamic suffix, not the configured button caption.
      const label =
        text(part.text) ||
        (subtype === 'QUICK_REPLY'
          ? text(parameters.find((parameter) => typeof parameter.payload === 'string')?.payload)
          : '');
      if (subtype === 'FLOW') {
        // Wire action.flow_token is not the configured flow_id used by PC previews.
        buttons.push({ type: subtype, text: label, flow_id: part.flow_id });
      } else if (label) buttons.push({ type: subtype, text: label });
      continue;
    }
    if (type === 'BUTTONS') {
      if (Array.isArray(part.buttons)) buttons.push(...part.buttons.filter(record));
      continue;
    }
    if (type === 'CAROUSEL') {
      normalized.push({
        ...part,
        type,
        cards: Array.isArray(part.cards)
          ? part.cards
              .filter(record)
              .map((card) => ({ ...card, components: normalizeParts(card.components) }))
          : [],
      });
      continue;
    }
    if (type === 'HEADER') {
      const source = [part, ...parameters].find(
        (value) => value.image || value.video || value.document
      );
      const media = source?.image || source?.video || source?.document || {};
      normalized.push({
        ...part,
        type,
        format:
          upper(part.format) ||
          (source?.video ? 'VIDEO' : source?.document ? 'DOCUMENT' : source?.image ? 'IMAGE' : ''),
        media_id: part.media_id || part.mediaId || media.id || '',
        url: part.url || media.link || '',
        filename: part.filename || part.file_name || part.fileName || media.filename || media.file_name || media.fileName || '',
      });
      continue;
    }
    normalized.push({ ...part, type, format: upper(part.format) });
  }
  if (buttons.length) normalized.push({ type: 'BUTTONS', buttons });
  return normalized;
}

export function getTranscriptTemplateComponents(row) {
  const template = row?.message?.original?.template || row?.original?.template;
  return normalizeParts(template?.components).map((part) =>
    part.type === 'BODY' && !part.text
      ? { ...part, text: text(row.message?.text) || text(row.content) }
      : part
  );
}
