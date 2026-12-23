const nonEmptyString = value => typeof value === "string" && value.length > 0;
const validTimestamp = value => Number.isSafeInteger(value) && value >= 0;
// Gateway's WebSocket envelope uses a decimal string; Toolkit emits a number.
// Accept both wire forms without allowing JS coercion of blanks or exponents.
const validEnvelopeTimestamp = value => validTimestamp(value) ||
  (typeof value === "string" && /^\d+$/.test(value) && validTimestamp(Number(value)));

export function parseInboundTranslationPatch(patch) {
  const message = patch?.message;
  if (message?.schema_version !== 1) return { reason: message?.schema_version == null ? "malformed" : "unsupported_version" };
  if (patch?.message_type !== "event" || patch?.method !== "translation-result" ||
      !nonEmptyString(patch.tenant_id) || !nonEmptyString(patch.to) || !nonEmptyString(patch.conversation_id) ||
      !nonEmptyString(patch.message_id) || !validEnvelopeTimestamp(patch.create_time) || !nonEmptyString(patch.channel) ||
      !["public", "private"].includes(patch.visibility) || patch.role !== "server" || patch.from_id !== "toolkit-service" ||
      !nonEmptyString(message.ref_message_id) || !nonEmptyString(message.source_language) || !nonEmptyString(message.target_language) ||
      typeof message.translated_content !== "string" || !validTimestamp(message.completed_at)) return { reason: "malformed" };
  return { result: Object.freeze({ refMessageId: message.ref_message_id, result: Object.freeze({ content: message.translated_content, targetLanguage: message.target_language }) }) };
}
