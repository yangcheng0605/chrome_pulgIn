/**
 * Module: video facts required by the Viber /api/viber/mt contract.
 *
 * NXCloud rejects a video message whose messageData.thumbnail / videoSize /
 * duration are missing or empty, so these values must come from real
 * measurement. Nothing here may invent a value: when a fact cannot be measured
 * or falls outside the provider limits the caller gets null and has to decide
 * what to do instead.
 */

/** Viber caps video at 600 seconds and 200MB. */
export const VIDEO_MAX_SECONDS = 600;
export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;

const VIDEO_METADATA_FIELDS = ['thumbnail', 'video_size', 'duration'];

/** Providers that reject a video whose metadata is missing or empty. */
export const VIDEO_METADATA_CHANNELS = ['viber'];

/** Stable code so the UI can translate the refusal instead of showing raw text. */
export const VIDEO_METADATA_UNAVAILABLE = 'videoMetadataUnavailable';

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

export const isVideoMime = (mime) =>
  typeof mime === 'string' && mime.trim().toLowerCase().startsWith('video/');

/**
 * Converts measured video facts into the Omni message fields. Both fields are
 * strings on the wire because the Omni message contract carries them as strings;
 * the gateway converts them to the JSON numbers the provider expects.
 *
 * @param {{durationSeconds?: number, byteSize?: number}} facts
 * @returns {{video_size: string, duration: string} | null} null when unusable
 */
export function normalizeVideoFacts({ durationSeconds, byteSize } = {}) {
  if (!isFiniteNumber(durationSeconds) || !isFiniteNumber(byteSize)) return null;
  if (byteSize <= 0 || byteSize > VIDEO_MAX_BYTES) return null;
  if (durationSeconds <= 0 || durationSeconds > VIDEO_MAX_SECONDS) return null;
  return {
    video_size: String(Math.round(byteSize)),
    duration: String(Math.round(durationSeconds)),
  };
}

/**
 * Appends the measured metadata to an outbound Omni message. Fields without a
 * value are omitted so a malformed payload cannot masquerade as a measured one.
 */
export function withVideoMetadata(message, metadata) {
  if (!metadata) return message;
  const next = { ...message };
  for (const field of VIDEO_METADATA_FIELDS) {
    const value = metadata[field];
    if (value != null && String(value).trim() !== '') next[field] = String(value);
  }
  return next;
}

/** True when any target channel cannot accept a video without measured metadata. */
export function needsVideoMetadata(channels = []) {
  return (channels || []).some((channel) => VIDEO_METADATA_CHANNELS.includes(channel));
}

/** A video the browser could not measure must be refused, never guessed at. */
export function videoMetadataUnavailableError() {
  return Object.assign(new Error('video metadata unavailable'), { code: VIDEO_METADATA_UNAVAILABLE });
}
