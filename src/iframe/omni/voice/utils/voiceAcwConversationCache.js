const ACW_STATUS = "ACW";
const ACW_INTERRUPT_STATUSES = new Set(["OFFERED", "RINGING", "ACTIVE"]);

const toNumber = (value, fallback = 0) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const getConversationId = (payload = {}) =>
  String(payload.conversationId || payload.conversation_id || payload.message?.conversation_id || "");

const isAcwEnabled = (value) => value === true || value === 1 || value === "1" || value === "true";

const isEarlierVoiceStatus = (status, previous) => {
  const version = toNumber(status?.status_version);
  const previousVersion = toNumber(previous?.status_version);
  if (version > 0 && previousVersion > 0 && version !== previousVersion) return version < previousVersion;
  const start = toNumber(status?.status_start_time_ms);
  const previousStart = toNumber(previous?.status_start_time_ms);
  return start > 0 && previousStart > 0 && start < previousStart;
};

const buildVoiceAcwConfigPatch = ({ conversationId = "", statusMessage = {} } = {}) => {
  const finalConversationId = String(conversationId || statusMessage.conversation_id || "");
  const status = String(statusMessage.status || "");
  if (!finalConversationId || status !== "ACTIVE") {
    return null;
  }
  const acwTimeout = Math.max(0, toNumber(statusMessage.acw_timeout, 0));
  return {
    conversationId: finalConversationId,
    acwEnabled: isAcwEnabled(statusMessage.acw_enabled) && acwTimeout > 0,
    acwTimeout,
  };
};

const buildVoiceAcwPatch = ({ conversationId = "", statusMessage = {}, acwConfig = {}, now = Date.now() } = {}) => {
  const finalConversationId = String(conversationId || statusMessage.conversation_id || "");
  const status = String(statusMessage.status || "");
  const acwTimeout = Math.max(0, toNumber(statusMessage.acw_timeout, acwConfig.acwTimeout || 0));
  const acwEnabled = Object.prototype.hasOwnProperty.call(statusMessage, "acw_enabled")
    ? isAcwEnabled(statusMessage.acw_enabled) && acwTimeout > 0
    : acwConfig.acwEnabled === true && acwTimeout > 0;
  if (!finalConversationId || status !== ACW_STATUS || !acwEnabled) {
    return null;
  }
  const platformStartTime = toNumber(statusMessage.status_start_time_ms);
  const acwStartTime = platformStartTime || now;
  return {
    conversationId: finalConversationId,
    acw: true,
    acwEnabled: true,
    acwTimeout,
    acwStartTime,
    acwStatusStartTime: platformStartTime || acwConfig.acwStatusStartTime || 0,
    acwStatusVersion: toNumber(statusMessage.status_version) || acwConfig.acwStatusVersion || 0,
    expireAt: acwStartTime + acwTimeout * 1000,
  };
};

const isVoiceAcwExitStatus = (status) => {
  const normalizedStatus = String(status || "");
  return !!normalizedStatus && normalizedStatus !== ACW_STATUS;
};

const shouldRemoveVoiceAcwConversation = (status, entry = {}) =>
  entry?.acw === true && isVoiceAcwExitStatus(status);

const isActiveVoiceAcwEntry = (entry = {}) => entry?.acw === true;

const isVoiceAcwInterruptStatus = (status) => ACW_INTERRUPT_STATUSES.has(String(status || ""));

const normalizeVoiceAcwStorage = (items = [], now = Date.now()) => {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.conversationId && item.conversation && item.memberExited === true && toNumber(item.expireAt, 0) > now)
    .map((item) => ({
      conversationId: String(item.conversationId),
      conversation: item.conversation,
      memberExited: item.memberExited === true,
      acw: item.acw === true,
      acwEnabled: item.acwEnabled === true,
      acwTimeout: toNumber(item.acwTimeout, 0),
      acwStartTime: toNumber(item.acwStartTime, 0),
      acwStatusStartTime: toNumber(item.acwStatusStartTime, 0),
      acwStatusVersion: toNumber(item.acwStatusVersion, 0),
      expireAt: toNumber(item.expireAt, 0),
    }));
};

module.exports = {
  ACW_STATUS,
  buildVoiceAcwConfigPatch,
  buildVoiceAcwPatch,
  isEarlierVoiceStatus,
  getConversationId,
  isVoiceAcwInterruptStatus,
  isVoiceAcwExitStatus,
  shouldRemoveVoiceAcwConversation,
  isActiveVoiceAcwEntry,
  normalizeVoiceAcwStorage,
};
