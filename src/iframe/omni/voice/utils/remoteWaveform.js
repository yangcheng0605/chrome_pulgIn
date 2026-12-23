/** 模块：只读分析 SDK 现有远端音频流，管理可见性、采样频率、切流和分析器释放。 */
/** A read-only tap of the existing remote stream. Never owns SDK tracks or playback. */
function createRemoteWaveform(options) {
  const {
    getAudio,
    onSamples,
    onUnavailable = () => {},
    getFrameInterval = () => 50,
    document: doc = document,
    createContext = () => new (window.AudioContext || window.webkitAudioContext)(),
    setTimeout: schedule = setTimeout,
    clearTimeout: cancel = clearTimeout,
    requestAnimationFrame: requestFrame = requestAnimationFrame,
    cancelAnimationFrame: cancelFrame = cancelAnimationFrame,
  } = options;
  let active = false, disposed = false, audio = null, stream = null, tracks = [];
  let context = null, source = null, analyser = null, samples = null;
  let poll = null, frame = null, version = 0, lastDraw = -Infinity;
  let failedStream = null, failedTracks = [];
  const audioEvents = ['loadedmetadata', 'playing', 'emptied', 'loadstart'];
  const sameTracks = (a, b) => a.length === b.length && a.every((track, i) => track === b[i]);
  const enabled = () => active && !disposed && !doc.hidden;
  function hide() {
    try { onUnavailable(); } catch (_) { /* Visualization must not affect calls. */ }
  }
  function stopFrames() {
    if (frame !== null) cancelFrame(frame);
    frame = null;
    lastDraw = -Infinity;
  }
  function release() {
    version++;
    stopFrames();
    stream?.removeEventListener?.('addtrack', refresh);
    stream?.removeEventListener?.('removetrack', refresh);
    tracks.forEach(track => track.removeEventListener?.('ended', refresh));
    context?.removeEventListener?.('statechange', stateChanged);
    try { source?.disconnect(); } catch (_) { /* Already disconnected. */ }
    try { analyser?.disconnect(); } catch (_) { /* Already disconnected. */ }
    try { context?.close()?.catch?.(() => {}); } catch (_) { /* Optional Web Audio. */ }
    context = source = analyser = samples = stream = null;
    tracks = [];
    hide();
  }
  function fail() {
    failedStream = stream;
    failedTracks = tracks.slice();
    release();
  }
  function draw(time) {
    frame = null;
    if (!enabled() || !analyser || context?.state === 'suspended' || context?.state === 'closed') return;
    if (time - lastDraw >= getFrameInterval()) {
      lastDraw = time;
      try {
        analyser.getByteTimeDomainData(samples);
        onSamples(samples);
      } catch (_) {
        fail();
        return;
      }
    }
    if (enabled() && analyser) frame = requestFrame(draw);
  }
  function stateChanged() {
    if (!enabled() || !context || context.state !== 'running') {
      stopFrames();
      hide();
    } else if (frame === null) frame = requestFrame(draw);
  }
  function resume() {
    if (!enabled() || context?.state !== 'suspended') return;
    const captured = version;
    try {
      Promise.resolve(context.resume()).then(() => {
        if (!disposed && captured === version) stateChanged();
      }).catch(() => { if (!disposed && captured === version) fail(); });
    } catch (_) { fail(); }
  }
  function bindAudio(next) {
    if (audio === next) return;
    audioEvents.forEach(name => audio?.removeEventListener?.(name, refresh));
    audio = next;
    audioEvents.forEach(name => audio?.addEventListener?.(name, refresh));
  }
  function refresh() {
    if (poll !== null) cancel(poll);
    poll = null;
    if (!enabled()) {
      release();
      bindAudio(null);
      return;
    }
    try {
      bindAudio(getAudio());
      const next = audio?.srcObject;
      const nextTracks = next?.getAudioTracks?.().filter(track => track.readyState !== 'ended') || [];
      if (stream !== next || !sameTracks(tracks, nextTracks)) {
        release();
        if (nextTracks.length && !(failedStream === next && sameTracks(failedTracks, nextTracks))) {
          stream = next;
          tracks = nextTracks;
          stream.addEventListener?.('addtrack', refresh);
          stream.addEventListener?.('removetrack', refresh);
          tracks.forEach(track => track.addEventListener?.('ended', refresh));
          context = createContext();
          analyser = context.createAnalyser();
          analyser.fftSize = 512;
          samples = new Uint8Array(analyser.fftSize);
          source = context.createMediaStreamSource(stream);
          source.connect(analyser); // No connection to destination: playback remains with the SDK.
          context.addEventListener?.('statechange', stateChanged);
          stateChanged();
          resume();
        }
      }
    } catch (_) { fail(); }
    // srcObject replacement has no dedicated DOM event. Low-rate polling also
    // catches SDK replacements that keep the same audio element or stream object.
    poll = schedule(refresh, 500);
  }
  doc.addEventListener('visibilitychange', refresh);
  doc.addEventListener('pointerdown', resume);
  return {
    setActive(value) {
      if (disposed || active === !!value) return;
      active = !!value;
      if (!active) { failedStream = null; failedTracks = []; }
      refresh();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (poll !== null) cancel(poll);
      poll = null;
      release();
      bindAudio(null);
      doc.removeEventListener('visibilitychange', refresh);
      doc.removeEventListener('pointerdown', resume);
    },
  };
}
module.exports = { createRemoteWaveform };
