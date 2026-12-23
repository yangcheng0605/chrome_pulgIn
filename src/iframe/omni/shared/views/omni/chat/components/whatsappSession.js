const pickChannelValue = (val) => {
  if (Array.isArray(val)) return String(val[0] || "").toLowerCase();
  return String(val || "").toLowerCase();
};

const isWhatsappConversation = (conversation = {}) =>
  pickChannelValue(conversation.sub_channel) === "whatsapp";

const normalizeExpirationTimestamp = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const timestamp = Number(value);
  return Number.isFinite(timestamp) ? timestamp : null;
};

const normalizeWhatsappSession = (session = null) => {
  if (!session || typeof session !== "object") {
    return {
      expirationTimestamp: null,
      remainingTime: 0,
      reply: false,
      noSession: true,
      callingEnabled: 0,
      callingReply: 0,
    };
  }

  const remainingTime = Math.max(Number(session.remaining_time || 0), 0);
  const reply = session.reply === true && remainingTime > 0;

  return {
    expirationTimestamp: normalizeExpirationTimestamp(session.expiration_timestamp),
    remainingTime,
    reply,
    noSession: !reply,
    callingEnabled: Number(session.calling_enabled || 0),
    callingReply: Number(session.calling_reply || 0),
  };
};

const shouldRefreshWhatsappSessionForMessage = (message = {}, conversation = {}) => {
  if (!isWhatsappConversation(conversation)) return false;
  if (Number(message.chat_type) !== 1) return false;

  const conversationId = conversation.conversation_id || "";
  if (conversationId) {
    return String(message.conversation_id || "") === String(conversationId);
  }

  return (
    String(message.customer_id || "") === String(conversation.customer_id || conversation.id || "") &&
    String(message.user_channel_id || "") === String(conversation.user_channel_id || "")
  );
};

module.exports = {
  normalizeExpirationTimestamp,
  normalizeWhatsappSession,
  shouldRefreshWhatsappSessionForMessage,
};
