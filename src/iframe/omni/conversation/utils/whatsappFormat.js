/** 模块：判断 WhatsApp 格式编辑能力及草稿范围，处理跨渠道标记清理。 */
import channelUtils from '../../voice/utils/omniChannelUtils.js';

/** Read message ownership independently of the currently selected composer channel. */
export const isWhatsappMessage = (row, conversation = {}) => {
  const primary = channelUtils.getPrimaryChannel(row?.channel);
  const sub = channelUtils.getPrimaryChannel(row?.sub_channel);
  if (primary === 'whatsapp' || primary === '2') return true;
  if (primary && primary !== 'digital') return false;
  if (sub) return sub === 'whatsapp' || sub === '2';
  const scope = channelUtils.normalizeChannelList(conversation.sub_channel);
  return !primary && scope.length === 1 && scope[0] === 'whatsapp';
};

/** The projected sending conversation already contains the selected sub-channel. */
export const supportsWhatsappFormat = (conversation = {}) =>
  channelUtils.getDigitalSubChannels(conversation.sub_channel)[0] === 'whatsapp';

export const formatTranslationKey = (key) =>
  `workbench.formatting.${String(key).replace('interactive.chat.idnex.', '')}`;

export const formatDraftScope = (conversation = {}, tenantId = '', agentId = '') =>
  conversation.conversation_id
    ? JSON.stringify([String(tenantId), String(agentId), String(conversation.conversation_id)])
    : '';

/** A different conversation owns a different draft, even when its channel changes. */
export const shouldStripChannelFormatting = (previous, current) =>
  !!previous && !!previous.id && previous.id === current.id &&
  previous.supported && !current.supported;
