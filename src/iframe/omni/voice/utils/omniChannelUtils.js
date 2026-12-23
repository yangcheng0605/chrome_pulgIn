const normalizeChannelList = (value) => {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : value === null || value === undefined
        ? []
        : [value];
  return values
    .map((item) => String(item || "").trim().toLowerCase())
    .filter(Boolean);
};

const isVoiceEventChannel = (value) => {
  const channels = normalizeChannelList(value);
  return !channels.length || channels.includes("voice");
};

const getPrimaryChannel = (value) => normalizeChannelList(value)[0] || "";

const hasChannel = (value, channel) =>
  normalizeChannelList(value).includes(String(channel || "").toLowerCase());

const isMultiChannel = (value) => normalizeChannelList(value).length > 1;

const getDigitalSubChannels = (value) =>
  normalizeChannelList(value).filter((channel) => channel !== "voice");

const isActiveVoiceConversation = (conversation = {}) => {
  const activeVoice = conversation.has_active_voice_channel;
  return (isMultiChannel(conversation.channel) || isMultiChannel(conversation.sub_channel))
    && (activeVoice === true || activeVoice === 1 || activeVoice === "1")
    && conversation.__voiceEnded !== true;
};

const resolveConversationSubChannel = (conversation = {}) => {
  const multi = isMultiChannel(conversation?.channel) || isMultiChannel(conversation?.sub_channel);
  if (multi && !isActiveVoiceConversation(conversation)) {
    const digitalSubs = getDigitalSubChannels(conversation?.sub_channel);
    if (digitalSubs.length) return digitalSubs[0];
  }
  return getPrimaryChannel(conversation?.sub_channel);
};

const isVoiceConversationEntity = (conversation = {}) => {
  if (conversation?.__voiceTemp === true) return true;
  const multi = isMultiChannel(conversation?.channel) || isMultiChannel(conversation?.sub_channel);
  if (multi) {
    return isActiveVoiceConversation(conversation);
  }
  return getPrimaryChannel(conversation?.channel) === "voice" || getPrimaryChannel(conversation?.sub_channel) === "voice";
};

module.exports = {
  normalizeChannelList,
  isVoiceEventChannel,
  getPrimaryChannel,
  hasChannel,
  isMultiChannel,
  getDigitalSubChannels,
  isActiveVoiceConversation,
  resolveConversationSubChannel,
  isVoiceConversationEntity,
};
