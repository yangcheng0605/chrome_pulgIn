const DELIVERY_STATUS_RANK = {
  sending: 0,
  pending: 1,
  queued: 1,
  dispatch_unknown: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

export function createOmniDeliveryStatusEvent(response = {}) {
  if (response.method !== "status" || !response.conversation_id) return null;

  const channelMessageId = response?.message?.channel_message_id || "";
  const deliveries = Array.isArray(response?.message?.delivery)
    ? response.message.delivery
    : [];
  const updates = deliveries
    .map((delivery = {}) => {
      const refMessageId = delivery.ref_message_id || "";
      return {
        ref_message_id: refMessageId,
        channel_message_id: channelMessageId,
        reference_ids: [...new Set([refMessageId, channelMessageId].filter(Boolean))],
        status: delivery.status || "",
        error_reason: delivery.delivery_error || delivery.msg || delivery.error_reason || response.message?.delivery_error || "",
        error_code: delivery.error_code ?? response.message?.error_code ?? null,
        timestamp: delivery.timestamp || response.create_time || Date.now(),
      };
    })
    .filter((delivery) => delivery.ref_message_id && delivery.status);

  if (!updates.length) return null;

  return {
    conversation_id: response.conversation_id,
    customer_id: response.customer_id || "",
    user_channel_id: response.primary_contact || "",
    role: response.role || "",
    updates,
    timeStamp: Date.now(),
  };
}

export function shouldApplyOmniDeliveryStatus(currentStatus = "", nextStatus = "") {
  if (!nextStatus || currentStatus === "read") return false;
  if (nextStatus === "failed") {
    return !["delivered", "read"].includes(currentStatus);
  }

  const currentRank = DELIVERY_STATUS_RANK[currentStatus];
  const nextRank = DELIVERY_STATUS_RANK[nextStatus];
  if (currentRank === undefined || nextRank === undefined) return true;
  return nextRank >= currentRank;
}
