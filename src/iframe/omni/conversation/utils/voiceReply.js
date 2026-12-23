/** 模块：计算当前渠道的录音发送能力及音频消息载荷。 */
const channels = require('../../voice/utils/omniChannelUtils.js');

/** PC opens recording only for an unambiguous WhatsApp presentation channel. */
function supportsVoiceReply(conversation = {}, selectedChannel = '') {
  const subChannels = channels.getDigitalSubChannels(conversation.sub_channel);
  const presentation = selectedChannel || subChannels[0];
  return (
    presentation === 'whatsapp' && (selectedChannel === 'whatsapp' || subChannels.length === 1)
  );
}
function canRecordVoiceReply(conversation = {}, selectedChannel = '') {
  return (
    supportsVoiceReply(conversation, selectedChannel) &&
    !!conversation.conversation_id &&
    !conversation.isHistoryConversation &&
    !['unallocated', 'robot'].includes(conversation.conversationStatus) &&
    !channels.isVoiceConversationEntity(conversation)
  );
}
function voiceReplyMedia(media, file) {
  if (!media || typeof file?.filename !== 'string' || file.mime_type !== 'audio/mpeg') return null;
  const id = media.media_id;
  const url = media.media_link || '';
  if (
    (id != null && !['number', 'string'].includes(typeof id)) ||
    typeof url !== 'string' ||
    (!(id != null && String(id).trim()) && !url.trim())
  )
    return null;
  return { type: 'audio', id: id || null, url, filename: file.filename, mime_type: 'audio/mpeg' };
}
module.exports = { supportsVoiceReply, canRecordVoiceReply, voiceReplyMedia };
