export const VOICE_REPLY_MAX_SECONDS = 300;
export const VOICE_REPLY_MAX_BYTES = 16 * 1000 * 1000;

// Include both the account and routing identity: a customer can have multiple conversations.
export function voiceReplyScope(conversation = {}, options = {}) {
  return JSON.stringify([
    options.architecture, options.tenantId, options.userId, options.channel,
    conversation.conversation_id || conversation.saas_conversation_id || conversation.id,
    conversation.customer_id || conversation.id, conversation.user_channel_id,
    conversation.service_account, conversation.service_account_name,
    conversation.chat_channel, conversation.channel, conversation.sub_channel, conversation.waba_id,
  ]);
}

export function voiceReplyFileName(now = Date.now()) {
  return `recording_${now}.mp3`;
}

// Timer callbacks can be delayed in background tabs. Cap the actual PCM supplied
// to the encoder as well, rather than just clamping the number shown in the UI.
export function limitVoiceReplySamples(buffers, startIndex, sampleRate, recordedSamples) {
  const maximum = VOICE_REPLY_MAX_SECONDS * sampleRate;
  let samples = recordedSamples;
  for (let i = startIndex; i < buffers.length; i++) {
    const remaining = Math.max(0, maximum - samples);
    if (buffers[i].length > remaining) buffers[i] = buffers[i].subarray(0, remaining);
    samples += buffers[i].length;
  }
  return samples;
}

// Framework-independent lifecycle. Uploading never implicitly sends a message.
// A generation invalidates permission/encoding/upload callbacks after cancellation or navigation.
export function createVoiceReply({
  openRecorder, upload, send, getScope, isAllowed, onChange = () => {},
  createUrl = blob => URL.createObjectURL(blob), revokeUrl = url => URL.revokeObjectURL(url),
  schedule = setTimeout, unschedule = clearTimeout,
}) {
  let state = { stage: "idle", seconds: 0, levels: [], url: "", progress: 0, error: "" };
  let generation = 0;
  let recorder;
  let timer;
  let blob;
  let media;
  let scope;
  let filename;
  let recordingAbort;
  let disposed = false;
  const update = values => { state = { ...state, ...values }; onChange(state); };
  const close = () => {
    recordingAbort?.abort();
    recordingAbort = null;
    unschedule(timer);
    timer = null;
    if (recorder) { recorder.close(); recorder = null; }
  };
  const valid = id => !disposed && id === generation && scope === getScope();
  const reset = () => {
    generation++;
    close();
    if (state.url) revokeUrl(state.url);
    blob = media = null;
    scope = null;
    update({ stage: "idle", seconds: 0, levels: [], url: "", progress: 0, error: "" });
  };
  const stop = () => {
    if (state.stage !== "recording" || !recorder) return;
    const id = generation;
    unschedule(timer);
    update({ stage: "encoding" });
    recorder.stop((result, duration) => {
      if (!valid(id)) return;
      close();
      if (!result?.size || !duration) { reset(); update({ error: "empty" }); return; }
      if (result.size > VOICE_REPLY_MAX_BYTES) { reset(); update({ error: "tooLarge" }); return; }
      // The encoder produces MP3 bytes; normalize the MIME to the WhatsApp whitelist.
      blob = new Blob([result], { type: "audio/mpeg" });
      filename = voiceReplyFileName();
      update({ stage: "preview", seconds: Math.min(VOICE_REPLY_MAX_SECONDS, Math.ceil(duration / 1000)), url: createUrl(blob) });
    }, () => {
      if (!valid(id)) return;
      reset();
      update({ error: "recordFailed" });
    });
  };
  const start = async () => {
    if (disposed || !isAllowed() || !["idle", "preview", "uploadError", "sendError"].includes(state.stage)) return;
    reset();
    const id = generation;
    scope = getScope();
    recordingAbort = new AbortController();
    update({ stage: "requesting" });
    try {
      const opened = await openRecorder((power, duration) => {
        if (!valid(id) || state.stage !== "recording") return;
        update({ seconds: Math.min(VOICE_REPLY_MAX_SECONDS, Math.floor(duration / 1000)), levels: [...state.levels.slice(-47), Math.max(3, Math.min(100, power || 0))] });
        if (duration >= VOICE_REPLY_MAX_SECONDS * 1000) stop();
      }, () => {
        if (valid(id) && state.stage === "recording") { reset(); update({ error: "recordFailed" }); }
      }, recordingAbort.signal);
      if (!valid(id) || !isAllowed()) { opened.close(); if (id === generation) reset(); return; }
      recorder = opened;
      update({ stage: "recording" });
      recorder.start();
      timer = schedule(stop, VOICE_REPLY_MAX_SECONDS * 1000);
    } catch (error) {
      if (!valid(id)) return;
      reset();
      update({ error: error?.name === "NotAllowedError" ? "permissionDenied" : error?.name === "NotSupportedError" ? "unsupported" : "microphoneUnavailable" });
    }
  };
  const submit = async () => {
    if (!blob || !isAllowed() || !["preview", "uploadError", "sendError"].includes(state.stage)) return;
    const id = generation;
    if (!valid(id)) { reset(); return; }
    try {
      if (!media) {
        update({ stage: "uploading", progress: 0, error: "" });
        const uploaded = await upload(new File([blob], filename, { type: "audio/mpeg" }), percent => {
          if (valid(id)) update({ progress: percent });
        });
        if (!valid(id)) return;
        media = uploaded;
      }
      if (!isAllowed()) { update({ stage: "preview", error: "unavailable" }); return; }
      update({ stage: "sending", error: "" });
      // send resolves when handed to the existing transport, not on delivery to WhatsApp.
      // Subsequent delivery/failure/retry is owned by the existing message bubble.
      await send(media, { filename, mime_type: "audio/mpeg", scope });
      if (valid(id)) reset();
    } catch (_) {
      if (valid(id)) update({ stage: media ? "sendError" : "uploadError", error: media ? "sendFailed" : "uploadFailed" });
    }
  };
  return { start, stop, submit, reset, getState: () => state, destroy() { reset(); disposed = true; } };
}
