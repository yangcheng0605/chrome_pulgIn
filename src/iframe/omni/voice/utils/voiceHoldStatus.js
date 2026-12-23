const getVoiceHoldStatusFromAgentStatus = (message = {}) => {
  if (message.status === "HOLD") return true;
  if (message.status === "ACTIVE" && message.status_reason_code === "CHANNEL_UNHOLD") {
    return false;
  }
  return null;
};

function getVoiceStatusCallId(message) {
  const id = message.call_id ||
    (getVoiceHoldStatusFromAgentStatus(message) !== null ? message.call_uuid : undefined);
  return String(id ?? '');
}

module.exports = { getVoiceHoldStatusFromAgentStatus, getVoiceStatusCallId };
