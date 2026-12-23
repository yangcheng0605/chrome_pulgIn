const resolveCdrChannel = (channel) => channel || "voice";

const CHANNEL_CODE_NAME_MAP = {
  1: "sms",
  2: "whatsapp",
  3: "voice",
  4: "email",
  5: "viber",
  6: "instagram",
  7: "messenger",
  8: "line",
  9: "zns",
  10: "webchat",
  11: "zoa",
};

const resolveOmniChannelName = (channel) => {
  const value = Array.isArray(channel) ? channel[0] : channel;
  const channelCode = Number(value);
  if (CHANNEL_CODE_NAME_MAP[channelCode]) {
    return CHANNEL_CODE_NAME_MAP[channelCode];
  }
  return String(value || "").trim().toLowerCase();
};

const resolveTransferChannel = () => "digital";

const resolveContactControlChannel = (command, channel, destinationType) => {
  if (command !== "TRANSFER") return channel;
  return destinationType === "IVR" ? "voice" : resolveTransferChannel();
};

const normalizeChannelList = (channel) => {
  const values = Array.isArray(channel)
    ? channel
    : typeof channel === "string"
      ? channel.split(",")
      : [];
  return values.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean);
};

const resolveWebSocketEventChannel = (method, message = {}, currentChannel) => {
  if (method !== "contact-control") return null;
  const channels = normalizeChannelList(currentChannel);
  if (channels.length > 1) {
    return resolveContactControlChannel(message.command, null, message.destination_type);
  }
  return channels[0] || "voice";
};

module.exports = {
  resolveCdrChannel,
  resolveOmniChannelName,
  resolveTransferChannel,
  resolveContactControlChannel,
  resolveWebSocketEventChannel,
};
