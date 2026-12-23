import Recorder from "recorder-core";
import "recorder-core/src/engine/mp3";
import "recorder-core/src/engine/mp3-engine";
import { limitVoiceReplySamples } from "./voiceReply.mjs";

// Use a private stream/context. recorder-core's default stream is global and may
// belong to another recorder; cancelling a voice reply must never close a call.
export async function openVoiceReplyRecorder(onProcess, onEnded, signal) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !AudioContext) {
    throw Object.assign(new Error("Recording unavailable"), { name: "NotSupportedError" });
  }
  const audioContext = new AudioContext();
  let stream;
  let recorder;
  let recordedSamples = 0;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", close);
    if (stream) stream.getTracks().forEach(track => {
      track.removeEventListener("ended", onEnded);
      track.stop();
    });
    if (recorder) recorder.close();
    if (audioContext.state !== "closed") audioContext.close().catch(() => {});
  };
  signal?.addEventListener("abort", close, { once: true });
  try {
    // Resume while still in the click gesture, before the permission promise.
    await audioContext.resume();
    if (signal?.aborted) throw new Error("Recording cancelled");
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
    if (signal?.aborted) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error("Recording cancelled");
    }
    stream.getAudioTracks().forEach(track => track.addEventListener("ended", onEnded));
    recorder = Recorder({
      type: "mp3", sampleRate: 44100, bitRate: 128,
      sourceStream: stream, runningContext: audioContext,
      onProcess: (buffers, power, duration, sampleRate, newIndex) => {
        recordedSamples = limitVoiceReplySamples(buffers, newIndex, sampleRate, recordedSamples);
        // Let recorder-core finish consuming the final buffer before stop/encode.
        Promise.resolve().then(() => { if (!closed) onProcess(power, Math.min(duration, 300000)); });
      },
    });
    await new Promise((resolve, reject) => recorder.open(resolve, () => reject(new Error("Recorder open failed"))));
    return { start: () => recorder.start(), stop: (...args) => recorder.stop(...args), close };
  } catch (error) {
    close();
    throw error;
  }
}
