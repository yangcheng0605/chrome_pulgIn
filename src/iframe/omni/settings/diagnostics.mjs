/** 模块：管理麦克风和节点连接检测，处理测试取消及媒体资源释放。 */
import { disconnectPhone, waitForRelease } from '../voice/utils/transportShutdown.mjs';

/** Local media is owned by the diagnostic page, never by the workbench phone. */
export function createMicrophoneProbe({ mediaDevices, createContext, onLevel, requestFrame, cancelFrame }) {
  let generation = 0, stream, context, frame;
  function stop() {
    generation++;
    if (frame != null) cancelFrame(frame);
    frame = null;
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    if (context) { try { Promise.resolve(context.close()).catch(() => {}); } catch (_) { /* already closed */ } }
    context = null;
    onLevel(0);
  }
  async function start(deviceId) {
    stop();
    const attempt = generation;
    const acquired = await mediaDevices.getUserMedia({ audio: deviceId ? { deviceId: { exact: deviceId } } : true });
    if (attempt !== generation) { acquired.getTracks().forEach(track => track.stop()); return null; }
    stream = acquired;
    try {
      context = createContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const update = () => {
        if (attempt !== generation) return;
        analyser.getByteTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
        onLevel(Math.min(20, Math.round(rms * 100)));
        frame = requestFrame(update);
      };
      update();
      await context.resume?.();
      if (attempt !== generation) return null;
      const devices = await mediaDevices.enumerateDevices();
      return attempt === generation ? devices : null;
    } catch (error) { if (attempt === generation) stop(); throw error; }
  }
  return { start, stop };
}

/** Runs one temporary PC-compatible 9196 test at a time; no business Socket. */
export function createEndpointProbe({ createSdk, hash, token, audioSrcPath,
  setTimer = setTimeout, clearTimer = clearTimeout, timeoutMs = 35000, sampleMs = 7000 }) {
  let cancelled = false;
  let finishCurrent;
  let completion;

  function cancel() {
    cancelled = true;
    finishCurrent?.(null);
    return completion;
  }
  async function test(endpoint, identity, onProgress = () => {}) {
    if (cancelled) return null;
    completion = new Promise((resolve, reject) => {
      let sdk, finished = false, registered = false, answered = false, dialed = false;
      let stage = 'connecting', code = null, serviceCode = null, hangupPending = false;
      const timers = [], listeners = [];
      const progress = (reason = '') => { try { onProgress({ stage, code, reason, registered, ...(serviceCode != null ? { serviceCode } : {}) }); } catch (_) { /* observers must not interrupt cleanup */ } };
      const statusCode = value => {
        const number = Number(typeof value === 'string' ? value.match(/^\s*([1-6]\d{2})(?:\s|$)/)?.[1] : value);
        return Number.isInteger(number) && number >= 100 && number <= 699 ? number : null;
      };
      const readRejection = value => {
        code = statusCode(sdk?.lastResponse?.statusCode) || statusCode(sdk?.statusInfo) || statusCode(value) || code;
        const number = Number(sdk?.lastCcCode);
        if (Number.isInteger(number) && number > 0 && number <= 99999) serviceCode = number;
      };
      const finish = (value, reason = 'cancelled') => {
        if (finished) return;
        finished = true;
        progress(value != null ? 'complete' : reason);
        timers.forEach(clearTimer);
        for (const [name, handler] of listeners) sdk?.myEvents?.off?.(name, handler);
        if (dialed) {
          try { Promise.resolve(sdk?.hangupCall()).catch(() => {}); } catch (_) { /* already ended */ }
        }
        Promise.resolve()
          .then(() => waitForRelease(disconnectPhone(sdk)))
          .finally(() => { finishCurrent = null; })
          .then(() => resolve(value), reject);
      };
      finishCurrent = finish;
      const mos = (report = sdk?.report) => {
        const value = Number(report?.mos);
        return value >= 1 && value <= 5 ? value : null;
      };
      try {
        progress();
        sdk = createSdk({ nxuser: identity.sipNum, nxpass: hash(`${identity.email}:${endpoint.domain}:${endpoint.utcDate}`),
          nxtype: 7, logLevel: 'error', retries: 0, playTone: 0x1FF,
          audioElementId: 'omni-diagnostic-remote', playElementId: 'omni-diagnostic-play',
          audioSrcPath, domain: endpoint.domain, wssurl: endpoint.url,
          ccAgent: identity.email, ccToken: token, ccQueue: identity.groupNo });
        // NxwCall emits `error` after onConnectFail and after asynchronous disconnect.
        // This local listener must outlive terminal listener cleanup to consume those
        // rejections; it does not change errors on the workbench SDK or the window.
        sdk.myEvents.on('error', () => {});
        const on = (name, handler) => { sdk.myEvents.on(name, handler); listeners.push([name, handler]); };
        on('onServerConnect', () => { if (!finished && !registered) { stage = 'registering'; progress(); } });
        on('onUnregistered', value => {
          if (!finished && !registered) { stage = 'registering'; code = statusCode(value); progress(); }
        });
        on('onReject', value => { if (!finished && dialed && !answered) { readRejection(value); progress(); } });
        on('onRegistered', () => {
          if (finished || cancelled || registered) return;
          registered = true;
          stage = 'calling'; code = null; progress();
          sdk.reportInterval = 1000;
          timers.push(setTimer(() => {
            if (!finished && !cancelled) {
              try {
                dialed = true;
                if (sdk.placeCall('9196', ['X-Callee-Country-Code: ""']) === false) { dialed = false; finish(null, 'callEnded'); }
              }
              catch (_) { finish(null, 'callEnded'); }
            }
          }, 500));
        });
        on('onCallAnswered', () => {
          if (!dialed || finished || answered) return;
          answered = true;
          stage = 'sampling'; code = null; progress();
          timers.push(setTimer(() => {
            if (finished) return;
            finish(mos(), 'noMos');
          }, sampleMs));
        });
        on('onCallHangup', (value, report) => {
          if (!dialed || finished || hangupPending) return;
          hangupPending = true;
          // SIP.js can emit Terminated/onCallHangup before NxwCall's onReject
          // delegate records the final response. Read it after that callback turn.
          timers.push(setTimer(() => {
            if (finished) return;
            readRejection(value);
            dialed = false;
            finish(answered ? mos(report) ?? mos() : null, answered ? 'noMos' : 'callEnded');
          }, 0));
        });
        // Match PC: unregister/disconnect/reject notifications alone are not a
        // completed test. Registration can still recover after these events.
        on('onConnectFail', error => {
          const wsCode = Number(error?.code || String(error?.message || '').match(/\(code:\s*(\d{4})\)/)?.[1]);
          stage = 'connecting'; code = Number.isInteger(wsCode) && wsCode >= 1000 && wsCode <= 4999 ? wsCode : null;
          finish(null, 'connectionFailed');
        });
        timers.push(setTimer(() => finish(null, 'timeout'), timeoutMs));
      } catch (_) { finish(null, 'failed'); }
    });
    return completion;
  }
  return { test, cancel };
}

export function bestEndpoint(items, currentEndpoint = '') {
  const measured = items.filter(item => Number.isFinite(item.mos) && item.mos >= 1 && item.mos <= 5)
    .reduce((best, item) => !best || item.mos > best.mos ? item : best, null);
  if (measured) return measured;
  // A SIP response proves the registered endpoint is reachable, but does not
  // establish call quality. Never fall back to a failed connection or timeout.
  const reachable = items.filter(item => item.registered && (item.reason === 'noMos'
    || (item.reason === 'callEnded' && Number.isInteger(item.code) && item.code >= 400 && item.code <= 699)));
  return reachable.find(item => item.name === currentEndpoint) || reachable[0] || null;
}
