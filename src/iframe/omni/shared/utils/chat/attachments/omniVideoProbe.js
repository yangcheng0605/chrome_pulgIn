/**
 * Module: measures video facts from a local File using the browser decoder.
 *
 * Only measurement lives here. Normalization and the decision about what a
 * missing fact means belong to omniVideoMetadata.mjs, so this module stays a
 * thin wrapper over <video>/<canvas>.
 */
import { normalizeVideoFacts, videoMetadataUnavailableError } from './omniVideoMetadata.mjs';

const METADATA_TIMEOUT_MS = 8000;
const SEEK_TIMEOUT_MS = 8000;

/** The poster is taken at the first second so it is not a fade-in frame. */
export const THUMBNAIL_AT_SECONDS = 1;
export const THUMBNAIL_MAX_WIDTH = 640;
const THUMBNAIL_QUALITY = 0.8;

const withTimeout = (promise, ms, reason) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(reason)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });

function waitForEvent(element, event, errorMessage, run) {
  return new Promise((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error(errorMessage)); };
    const cleanup = () => {
      element.removeEventListener(event, done);
      element.removeEventListener('error', fail);
    };
    element.addEventListener(event, done, { once: true });
    element.addEventListener('error', fail, { once: true });
    if (run) run();
  });
}

function openVideo(objectUrl) {
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;
  return video;
}

function closeVideo(video, objectUrl) {
  video.removeAttribute('src');
  video.load();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Reads the duration in seconds. Rejects when the browser cannot decode the
 * container or codec, which is the expected outcome for .3gp (H.263) on Chromium.
 */
export async function probeVideoDuration(file) {
  const objectUrl = URL.createObjectURL(file);
  const video = openVideo(objectUrl);
  try {
    await withTimeout(waitForEvent(video, 'loadedmetadata', 'video metadata unavailable'),
      METADATA_TIMEOUT_MS, 'video metadata timed out');
    const { duration } = video;
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('video duration unavailable');
    return duration;
  } finally {
    closeVideo(video, objectUrl);
  }
}

/** Grabs a real frame as a JPEG so the thumbnail is measured, never invented. */
export async function captureVideoThumbnail(file, durationSeconds) {
  const objectUrl = URL.createObjectURL(file);
  const video = openVideo(objectUrl);
  try {
    await withTimeout(waitForEvent(video, 'loadedmetadata', 'video metadata unavailable'),
      METADATA_TIMEOUT_MS, 'video metadata timed out');
    const seekTo = Math.min(THUMBNAIL_AT_SECONDS, durationSeconds / 2);
    await withTimeout(
      waitForEvent(video, 'seeked', 'video frame unavailable', () => { video.currentTime = seekTo; }),
      SEEK_TIMEOUT_MS,
      'video seek timed out',
    );
    const { videoWidth: width, videoHeight: height } = video;
    if (!width || !height) throw new Error('video frame unavailable');
    const scale = Math.min(1, THUMBNAIL_MAX_WIDTH / width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('thumbnail canvas unavailable');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', THUMBNAIL_QUALITY));
    if (!blob) throw new Error('thumbnail capture failed');
    return blob;
  } finally {
    closeVideo(video, objectUrl);
  }
}

/**
 * Measures a video and uploads a real thumbnail through the caller's own upload
 * transport. Rejects with the coded error when a fact cannot be measured, so the
 * caller can refuse the send instead of shipping an invalid payload.
 */
export async function measureVideoForUpload(file, uploadBlob) {
  try {
    const durationSeconds = await probeVideoDuration(file);
    const facts = normalizeVideoFacts({ durationSeconds, byteSize: file.size });
    if (!facts) throw videoMetadataUnavailableError();
    return { ...facts, thumbnail: await uploadBlob(await captureVideoThumbnail(file, durationSeconds)) };
  } catch (error) {
    throw error?.code ? error : videoMetadataUnavailableError();
  }
}
