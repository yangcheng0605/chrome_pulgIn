const type = value => String(value || '').split(';')[0].trim().toLowerCase();
const amrMimeTypes = ['audio/amr', 'audio/x-amr', 'audio/amr-wb'];

function isAmrPath(value) {
  if (!value) return false;
  try {
    return /\.(amr|awb)$/i.test(decodeURIComponent(new URL(value, 'https://media.invalid/').pathname));
  } catch (_) { return false; }
}

export function isAmrAudio(mime, filename, url) {
  return amrMimeTypes.includes(type(mime)) || isAmrPath(filename) || isAmrPath(url);
}

function wave(samples) {
  if (!(samples instanceof Float32Array) || !samples.length) throw Error('Invalid AMR samples');
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset, value) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    if (!Number.isFinite(samples[i])) throw Error('Invalid AMR sample');
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, sample * (sample < 0 ? 32768 : 32767), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function decode(buffer, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./amrWorker.js', import.meta.url));
    function finish(error, samples) {
      signal.removeEventListener('abort', cancel);
      worker.terminate();
      if (error) reject(error);
      else resolve(samples);
    }
    const cancel = () => finish(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }) => {
      if (data?.command === 'decode') finish(null, data.amr);
      else finish(Error('Invalid AMR decoder response'));
    };
    worker.onerror = () => finish(Error('AMR decode failed'));
    worker.onmessageerror = () => finish(Error('Invalid AMR decoder response'));
    try { worker.postMessage({ command: 'decode', buffer: new Uint8Array(buffer) }, [buffer]); }
    catch (error) { finish(error); }
  });
}

/** Decode the same AMR-NB format supported by the iframe and return WAV bytes. */
export async function decodeAmrAudio(url, signal) {
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  signal.throwIfAborted();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => controller.abort(Error('AMR decode timed out')), 30000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw Error('AMR download failed');
    const buffer = await response.arrayBuffer();
    if (String.fromCharCode(...new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 6))) !== '#!AMR\n') {
      throw Error('Unsupported AMR header');
    }
    const samples = await decode(buffer, controller.signal);
    controller.signal.throwIfAborted();
    return wave(samples);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
