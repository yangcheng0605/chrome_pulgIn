const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { buildCallAck, createExtensionCalls } = require('../../../src/iframe/omni/bridge/calls');
const { createIframeOmniSocket } = require('../../../src/iframe/omni/socket');
const { prepareOmniHandshake } = require('../../../src/iframe/omni/socket/omniHandshake.mjs');
const { buildVoiceConsultControl } = require('../../../src/iframe/omni/socket/protocol');
const { createConsultSession } = require('../../../src/iframe/omni/voice/utils/consult');
const { isAgentDirectoryEnabled, parseAgentDirectory, canCallDirectoryAgent } =
  require('../../../src/iframe/omni/agent/directory');
const { createPhoneController, createVoiceRuntime } = require('../../../src/iframe/omni/voice/utils/phone');
const { prepareInternalDial } = require('../../../src/iframe/omni/voice/utils/internalDial');
const { prepareHostDial } = require('../../../src/iframe/omni/voice/utils/hostDial');
const { serializeAcknowledgement, createHostAcknowledgements } =
  require('../../../src/iframe/omni/bridge/acknowledgements.mjs');
const { defaultHostButton, updateHostButton } = require('../../../src/iframe/omni/bridge/hostButton.mjs');
const { defaultHostVoiceConfig, updateHostVoiceConfig } = require('../../../src/iframe/omni/bridge/hostConfig.mjs');
const { parseAgentStatusCode, findHostAgentStatus, confirmedAgentStatusCode, claimHostAgentStatus } =
  require('../../../src/iframe/omni/bridge/agentStatus.mjs');
const { bestEndpoint, createEndpointProbe } = require('../../../src/iframe/omni/settings/diagnostics.mjs');
const { createTeamTransition, restoreTeamSession } = require('../../../src/iframe/omni/settings/teamTransition.mjs');

test('Omni ticket uses the active HTTPS origin and has no credentials in either URL', async () => {
  const ticket = 'a'.repeat(64);
  const origin = 'https://region.example.invalid';
  const request = { origin, token: 'fixture-session', windowId: 'fixture-window', lang: 'zh_CN' };
  const handshake = await prepareOmniHandshake({ ...request, request: async (url, options) => {
    assert.equal(url, origin + '/gw/v1/omni/ag/chat/ticket?wind_unique_id=fixture-window&lang=zh_CN');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'fixture-session');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    return Response.json({ ticket });
  } });
  assert.deepEqual(handshake, { url: 'wss://region.example.invalid/gw/v1/omni/ag/chat',
    protocols: ['omni.chat.v1', 'ticket.' + ticket] });
  await assert.rejects(prepareOmniHandshake({ ...request,
    request: async () => Response.json({ ticket: 'invalid' }),
  }), /Invalid chat ticket/);
  await assert.rejects(prepareOmniHandshake({ ...request, origin: origin.replace('https:', 'http:'),
    request: async () => assert.fail('credentials sent to HTTP'),
  }), /requires an HTTPS/);
});

test('Omni ticket acquisition is single-flight, aborts on disposal and does not retry 401/403', async () => {
  let resolveTicket;
  let pendingSignal;
  let attempts = 0;
  const statuses = [];
  const options = {
    getToken: () => 'fixture-token',
    WebSocket: class { constructor() { assert.fail('no Socket expected'); } },
    getVoiceRegistration: async () => ({ required: false }),
    onStatus: status => statuses.push(status),
    setTimeout: () => assert.fail('no retry expected'),
    prepareHandshake: (_, signal) => {
      attempts++;
      pendingSignal = signal;
      return new Promise(resolve => { resolveTicket = resolve; });
    },
  };
  const socket = createIframeOmniSocket(options);
  const opened = socket.connect();
  await socket.connect();
  assert.equal(attempts, 1);
  socket.dispose();
  assert.equal(pendingSignal.aborted, true);
  resolveTicket({ url: 'wss://synthetic.invalid', protocols: [] });
  await opened;
  assert.deepEqual(statuses, []);
  for (const status of [401, 403]) {
    const denied = createIframeOmniSocket({ ...options,
      prepareHandshake: async () => { throw Object.assign(new Error('Denied'), { status }); },
    });
    await denied.connect();
    denied.dispose();
  }
  assert.deepEqual(statuses, ['token-expired', 'token-expired']);
});

test('Omni supervised transfer stays bound to one SIP dialog and waits for platform confirmation', async () => {
  const state = {};
  const context = { allowed: true, connected: true, callActive: true, dialogId: 'first-leg',
    conversationId: 'call-one', tenantId: 'tenant', agentId: 'source', ringTimeout: 5 };
  const user = { id: context.agentId, defaultTenantId: context.tenantId };
  const target = { skillset_id: 'filter', agent: { user_id: 'destination' } };
  const writes = [];
  let rejectCancel = true;
  let deadline;
  const consult = createConsultSession({
    state, getContext: () => context, prepare: async () => true, notify: () => {},
    setTimeout: callback => { deadline = callback; return 1; },
    clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    send(command, to) {
      if (command === 'CONSULT_CANCEL' && rejectCancel) return false;
      writes.push(buildVoiceConsultControl(user, { conversation_id: context.conversationId }, to, command, state.supervised));
      return true;
    },
  });
  const start = () => consult.start(target, { supervised: true });
  const status = (value, id = context.conversationId) => consult.receive({
    method: 'agent-status', message_type: 'event', conversation_id: id, channel: 'voice',
    message: { agent_id: context.agentId, status: value },
  });
  assert.equal(await consult.start({ ...target, agent: { user_id: user.id } }, { supervised: true }), false);
  assert.equal(await consult.start({ targetType: 'external' }, { supervised: true }), false);
  assert.deepEqual(await Promise.all([start(), start()]), [true, false]);
  deadline();
  status('CONSULT_BRIDGE');
  assert.equal(state.phase, 'dialing');
  assert.equal(state.remaining, null);
  assert.equal(consult.transfer(), false);
  assert.equal(consult.merge(), false);
  assert.equal(consult.cancel(), false);
  rejectCancel = false;
  context.connected = false;
  assert.equal(consult.cancel(), false);
  context.connected = true;
  assert.equal(consult.cancel(), true);
  assert.equal(consult.cancel(), false);
  status('CONSULT_CANCELED', 'another-call');
  assert.equal(state.phase, 'cancelling');
  status('CONSULT_CANCELED');
  assert.equal(state.phase, 'idle');
  assert.deepEqual(writes.map(frame => frame.message), ['SUPERVISED_TRANSFER', 'CONSULT_CANCEL'].map(command => ({
    command, destination_type: 'AGENT', destination: 'destination', agent_id: 'source',
  })));

  const pending = start();
  context.dialogId = 'replacement-leg';
  assert.equal(await pending, false);
  assert.equal(writes.length, 2);
  assert.equal(await start(), true);
  consult.receive({ method: 'member-exit', message_type: 'event', conversation_id: context.conversationId,
    channel: 'voice', message: { role: 'agent', id: 'destination' } });
  assert.equal(state.phase, 'dialing');
  consult.receive({ method: 'member-exit', message_type: 'event', conversation_id: context.conversationId,
    channel: 'voice', message: { role: 'agent', id: 'source' } });
  assert.equal(state.phase, 'idle');
});

test('Omni directory sorts online agents and only dials a valid extension and SIP user part', () => {
  assert.equal(isAgentDirectoryEnabled({ enableAgentInternalCall: '1' }), true);
  assert.equal(isAgentDirectoryEnabled({ enableAgentInternalCall: '0' }), false);
  const agents = parseAgentDirectory({ data: { code: 0, data: { records: [
    { id: 'offline', online: 0, extension_number: 601, sip_number: 'SIP_601' },
    { id: 'online', online: '1', extension_number: 602, sip_number: 'SIP_602',
      skillsets: [{ name: 'Sales' }, { name: 'Support' }] },
    { id: 'bad', online: true, extension_number: 603, sip_number: 'sip:other@example.invalid' },
  ] } } });
  assert.deepEqual(agents.map(row => row.id), ['online', 'bad', 'offline']);
  assert.equal(agents[0].skillsets, 'Sales, Support');
  assert.deepEqual(agents.map(canCallDirectoryAgent), [true, false, false]);
  assert.throws(() => parseAgentDirectory({ data: { code: 500, data: { records: [] } } }));
});

test('Omni unconfirmed host hangup is unlocked after 8 seconds without inventing an end callback', () => {
  const timers = new Map();
  const codes = [];
  let nextTimer = 0;
  let call;
  let hangups = 0;
  let surveys = 0;
  let endsSynchronously = false;
  let rejectHangup = false;
  const bridge = createExtensionCalls({
    getCall: () => call, canSurvey: () => true,
    hangup() {
      hangups++;
      if (endsSynchronously) endCall();
      return !rejectHangup;
    },
    survey: () => { surveys++; return true; },
    send: (type, content) => { if (type === 'dialStatus') codes.push(content.code); },
    setTimeout(callback, ms) {
      assert.equal(ms, 8000);
      const id = ++nextTimer;
      timers.set(id, callback);
      return id;
    },
    clearTimeout: id => timers.delete(id),
  });
  function startCall(id) {
    call = { callId: id, phase: 'active', direction: 'inbound' };
    bridge.event({ name: 'onCallReceived', call, callId: id });
  }
  function endCall() {
    call = { ...call, phase: 'ended' };
    bridge.event({ name: 'onCallHangup', call });
  }
  const end = (id, hangupType = 1) => bridge.requestHangup({ callId: id, hangupType });
  startCall('first');
  rejectHangup = true;
  assert.equal(end('first'), false);
  assert.equal(timers.size, 0);
  rejectHangup = false;
  assert.equal(end('first'), true);
  assert.equal(end('first'), false);
  timers.get(nextTimer)();
  assert.equal(hangups, 2, 'timeout does not send another hangup itself');
  assert.deepEqual(codes, [1]);
  endsSynchronously = true;
  assert.equal(end('first'), true);
  endCall();
  assert.deepEqual(codes, [1, 5]);
  assert.equal(timers.size, 0);

  startCall('survey');
  assert.equal(end('survey', 2), true);
  const staleTimeout = timers.get(nextTimer);
  bridge.reset();
  assert.equal(timers.size, 0);
  startCall('replacement');
  assert.equal(end('replacement', 2), true);
  staleTimeout();
  assert.equal(end('survey', 2), false);
  assert.equal(end('replacement', 2), false);
  assert.equal(surveys, 2);
  endCall();
  assert.equal(timers.size, 0);
  assert.deepEqual(codes, [1, 5, 1, 1, 5]);
});

test('Omni direct transfer follows the SIP leg when the platform corrects its conversation', async t => {
  const { createRenderer, shallowRef } = require('vue');
  const { useDirectTransferGuard } = await import('../../../src/iframe/omni/voice/utils/directTransferGuard.js');
  const storage = new Map();
  const priorStorage = Object.getOwnPropertyDescriptor(global, 'localStorage');
  Object.defineProperty(global, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  } });
  global.window = new EventTarget();
  const call = shallowRef({ conversationId: 'provisional', dialogId: 'call-one_TAG_remote' });
  const renderer = createRenderer({ createComment: () => ({}), insert() {}, remove() {} });
  let guard;
  const context = { origin: 'test.invalid', tenantId: 'tenant', agentId: 'agent', call };
  const app = renderer.createApp({ setup() { guard = useDirectTransferGuard(context); return () => null; } });
  t.after(() => {
    app.unmount();
    delete global.window;
    if (priorStorage) Object.defineProperty(global, 'localStorage', priorStorage);
    else delete global.localStorage;
  });
  app.mount({});

  let writes = 0;
  const send = () => { writes++; return true; };
  assert.equal(guard.submit(send), 'written');
  call.value = { ...call.value, conversationId: 'confirmed' };
  assert.equal(guard.pending.value, true);
  assert.equal(guard.submit(send), 'blocked');
  guard.end('different-leg_TAG_remote');
  assert.equal(guard.pending.value, true);
  guard.end(call.value.dialogId);
  assert.equal(guard.pending.value, false);
  assert.equal(guard.submit(send), 'blocked');
  call.value = { ...call.value, dialogId: 'call-two_TAG_remote' };
  assert.equal(guard.submit(send), 'written');
  assert.equal(writes, 2);
});

test('Omni diagnostic reports final MOS after an answer and keeps a refused node unmeasured', async () => {
  const timers = new Map();
  let nextTimer = 0;
  let sdk;
  const runs = [];
  const probe = createEndpointProbe({
    createSdk: () => (sdk = { myEvents: new EventEmitter(),
      placeCall: (target, headers) => { runs.push([target, headers]); return true; },
      disconnect: () => {}, hangupCall: () => {} }),
    hash: () => 'synthetic', token: 'fixture-token', audioSrcPath: 'fixture',
    setTimer(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearTimer: id => timers.delete(id),
  });
  function runTimer(delay) {
    const [id, timer] = [...timers].find(([, entry]) => entry.delay === delay);
    timers.delete(id);
    timer.callback();
  }
  const endpoint = { domain: 'fixture.invalid', url: 'wss://fixture.invalid/sip', utcDate: 'fixture' };
  const identity = { sipNum: '1000', email: 'seat@example.invalid' };
  const successful = probe.test(endpoint, identity);
  sdk.myEvents.emit('onCallAnswered');
  assert.equal([...timers.values()].some(timer => timer.delay === 7000), false);
  sdk.myEvents.emit('onRegistered');
  runTimer(500);
  sdk.myEvents.emit('onCallAnswered');
  sdk.myEvents.emit('onCallHangup', '200 OK', { mos: 4.4 });
  runTimer(0);
  assert.equal(await successful, 4.4);

  const diagnostics = [];
  const refused = probe.test(endpoint, identity, result => diagnostics.push(result));
  sdk.myEvents.emit('onRegistered');
  runTimer(500);
  sdk.myEvents.emit('onCallHangup', '');
  sdk.lastResponse = { statusCode: 603 };
  sdk.lastCcCode = '811';
  runTimer(0);
  assert.equal(await refused, null);
  assert.deepEqual(diagnostics.at(-1), { stage: 'calling', code: 603, reason: 'callEnded', registered: true, serviceCode: 811 });
  assert.deepEqual(runs, Array.from({ length: 2 }, () => ['9196', ['X-Callee-Country-Code: ""']]));
  const unreachable = { name: 'unreachable', reason: 'connectionFailed', code: 1006 };
  const unmeasured = { name: 'refused', ...diagnostics.at(-1), mos: null };
  const measured = { name: 'measured', mos: 4.4 };
  assert.equal(bestEndpoint([unreachable]), null);
  assert.equal(bestEndpoint([unmeasured, measured], 'refused'), measured);
});

test('Omni team recovery uses the same identity and verifies the target before clearing its checkpoint', async () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key) };
  const identity = { token: 'synthetic-token', origin: 'https://fixture.invalid', deviceId: 'device' };
  const transition = createTeamTransition(storage);
  const target = await transition.prepare(identity, 'agent', 'second-team');
  transition.confirm(target);
  const reopened = createTeamTransition(storage);
  assert.equal(await reopened.read({ ...identity, deviceId: 'other-device' }), null);
  assert.deepEqual(await reopened.read(identity), target);
  const restore = { refreshAuth: async () => ({ data: { code: 0 } }), isCurrent: () => true };
  const response = (team, account = 'agent') => ({ code: 0, data: { userInfo: {
    defaultTenantId: team, id: account, useNewSystem: 1,
  } } });
  await assert.rejects(restoreTeamSession(target, { ...restore, readSession: async () => response('first-team') }));
  await assert.rejects(restoreTeamSession(target, { ...restore, readSession: async () => response('second-team', 'other-agent') }));
  const confirmed = response('second-team');
  assert.equal(await restoreTeamSession(target, { ...restore, readSession: async () => confirmed }), confirmed);
  reopened.clear(target);
  assert.equal(await reopened.read(identity), null);
});

test('Omni host voice settings apply explicit boolean fields as independent partial updates', () => {
  assert.deepEqual(defaultHostVoiceConfig, { dialDisabled: false, callbackDisabled: false, offlineDisable: false });
  const disabled = updateHostVoiceConfig(defaultHostVoiceConfig, { dialDisabled: true, offlineDisable: true });
  assert.deepEqual(disabled, { dialDisabled: true, callbackDisabled: false, offlineDisable: true });
  assert.equal(updateHostVoiceConfig(disabled, Object.assign(Object.create({ callbackDisabled: true }), {
    offlineDisable: 'false', callingBgUrl: '/example.png',
  })), disabled);
  assert.deepEqual(updateHostVoiceConfig(disabled, { dialDisabled: false, callbackDisabled: true }),
    { dialDisabled: false, callbackDisabled: true, offlineDisable: true });
});

test('Omni callAck matches the iframe treatment of blank, malformed and valid parameters', () => {
  for (const blank of ['', '  ']) assert.equal(buildCallAck(blank), null);
  for (const params of ['{bad JSON', '{}', 'null', '{"manualCallUid":null}']) {
    assert.deepEqual(buildCallAck(params), { manualCallUid: '' });
  }
  for (const manualCallUid of ['crm-0001', 0, 42]) {
    assert.deepEqual(buildCallAck(JSON.stringify({ manualCallUid, privateField: 'not echoed' })), { manualCallUid });
  }
});

test('Omni host statuses match the current READY and NOT_READY reason directory', () => {
  const ready = { status: 'READY', reasonCode: 67 };
  const reason = { status: 'NOT_READY', reasonCode: '71' };
  const options = [
    { status: 'NOT_READY', reasonCode: 67 }, ready, reason,
    { status: 'READY', reasonCode: 72 }, { status: 'ACW', reasonCode: 81 },
  ];
  for (const invalid of [null, true, [], ' ', 0, -1, 1.2, Infinity, '999999999999999999']) {
    assert.equal(parseAgentStatusCode(invalid), null);
  }
  assert.equal(findHostAgentStatus(options, '67'), ready);
  assert.equal(findHostAgentStatus(options, 71), reason);
  for (const invalid of [61, 72, 81]) assert.equal(findHostAgentStatus(options, invalid), undefined);
  assert.equal(confirmedAgentStatusCode(options, 'READY', 0), 67);
  assert.equal(confirmedAgentStatusCode(options, 'NOT_READY', 71), 71);
  for (const [status, code] of [['NOT_READY', 0], ['NOT_READY', 67], ['NOT_READY', 66], ['ACW', 71]]) {
    assert.equal(confirmedAgentStatusCode(options, status, code), null);
  }
  assert.equal(confirmedAgentStatusCode([], 'READY', 0), null);
});

test('Omni retains late status ownership and recognizes retries from a replacement document', () => {
  const original = { tabId: 1, documentId: 'first-document', url: 'https://example.invalid/' };
  const replacement = { ...original, documentId: 'second-document' };
  const pending = claimHostAgentStatus(undefined, original, 0);
  assert.equal(pending.source, original);
  assert.equal(claimHostAgentStatus(pending, replacement, 11000), null);
  assert.equal(claimHostAgentStatus(pending, { ...original, url: 'https://example.invalid/changed' }, 11000).ambiguous, false);
  const retry = claimHostAgentStatus(pending, replacement, 31000);
  assert.equal(retry.source, replacement);
  assert.equal(retry.ambiguous, true);
  assert.equal(claimHostAgentStatus(retry, replacement, 40000).ambiguous, true);
});

test('Omni merges host button configuration and limits styles to its appearance', () => {
  const initial = updateHostButton(defaultHostButton, {
    show: true, buttonText: 'Open CRM', eventName: 'crm:open', style: {
      background: '#1d4ed8', fontWeight: 700, 'border-radius': '12px', position: 'fixed',
      backgroundImage: 'url(https://example.invalid/image)', zIndex: 100000, color: ['red'],
    },
  });
  assert.deepEqual(initial, { show: true, buttonText: 'Open CRM', eventName: 'crm:open',
    style: { 'background-color': '#1d4ed8', 'font-weight': 700, 'border-radius': '12px' } });
  assert.equal(updateHostButton(initial, { unsupported: 1, style: [] }), initial);
  assert.equal(updateHostButton(initial, { show: true }), initial);
  assert.deepEqual(updateHostButton(initial, { show: false, eventName: 'webCallReceived', style: null }),
    { show: false, buttonText: 'Open CRM', eventName: '', style: {} });
  assert.deepEqual(defaultHostButton, { show: false, buttonText: '', eventName: '', style: {} });
});

test('Omni host acknowledgements preserve the iframe log format and sanitize the popup URL', async () => {
  const date = new Date('2026-12-02T02:03:04Z');
  const content = { manualCallUid: 'fixture-callback', code: 0, meta: { name: '客服' } };
  const circular = {};
  circular.self = circular;
  for (const value of [null, [], 1, 'text', circular, { tooLong: 'a'.repeat(16384) }]) {
    assert.equal(serializeAcknowledgement(value), '');
  }
  const reports = [];
  const logger = createHostAcknowledgements({
    getContext: () => ({
      enabled: true, scope: 'session', url: 'chrome-extension://fixture/popup.html?token=secret#/nxcc?auth=secret',
      userAgent: 'Fixture-UA', user: { id: 7, defaultTenantId: 19, tenantNickName: 'Fixture team' }, sipNum: '1001',
    }),
    report: async records => { reports.push(records); return { data: { code: '0' } }; },
    now: () => date,
  });
  assert.equal(await logger.receive(serializeAcknowledgement(content)), true);
  assert.deepEqual(reports, [[{
    from: 'saas-frontend-iframe', user_agent: 'Fixture-UA', type: 'ackMessage',
    message: {
      url: 'chrome-extension://fixture/popup.html#/nxcc',
      local_time: date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
      message: JSON.stringify(content), tenant_nick_name: 'Fixture team', tenant_id: '19', user_id: '7', sip_num: '1001',
    },
  }]]);
});

test('Omni host acknowledgement logs skip stale sessions and silently discard failures', async () => {
  const context = { enabled: true, scope: 'first', url: 'chrome-extension://fixture/popup.html' };
  let attempts = 0;
  const logger = createHostAcknowledgements({
    getContext: () => context,
    report: async () => { attempts++; throw Error('Fixture rejected the log'); },
  });
  const receipt = serializeAcknowledgement({ manualCallUid: 'fixture-callback', code: 5 });
  const stale = logger.receive(receipt);
  context.scope = 'second';
  assert.equal(await stale, false);
  assert.equal(attempts, 0);
  assert.equal(await logger.receive(receipt), false);
  assert.equal(attempts, 1);
  const closing = logger.receive(receipt);
  logger.dispose();
  assert.equal(await closing, false);
  assert.equal(await logger.receive(receipt), false);
  assert.equal(attempts, 1);
});

test('web number normalization uses the legacy lookup and default once', async () => {
  const { normalizeOmniWebNumber } = await import('../../../src/iframe/omni/webNumber.mjs');
  const identify = async number => number === '12025550100' ? '1' : '';
  const fallback = async () => '1';
  const normalize = (callee, countryCode) => normalizeOmniWebNumber({ callee, countryCode }, identify, fallback);
  assert.equal((await normalize('2025550100', '1')).newcallee, '12025550100');
  assert.equal((await normalize('12025550100', '1')).newcallee, '12025550100');
  assert.equal((await normalize('12025550100')).newcallee, '12025550100');
  assert.equal((await normalize('+1 (202) 555-0100')).newcallee, '12025550100');
  assert.equal((await normalize('0012025550100')).newcallee, '12025550100');
  assert.equal((await normalize('5550100')).newcallee, '15550100');
  assert.equal((await normalize('opaque%2Btarget', '1')).newcallee, 'opaque%2Btarget');
  assert.equal((await normalizeOmniWebNumber({ callee: '5550100' }, identify, () => ''))
    .countryUnavailable, true);
});

test('Omni host privacy uses the normalized plain target and preserves encrypted input', async () => {
  const command = { callee: '12025550100', originalCallee: '2025550100', countryCode: '1' };
  const policy = encryptType => Promise.resolve({ data: { code: 0, data: { encryptType, type: 0 } } });
  assert.equal((await prepareHostDial(command, { getHostDialPrivacy: () => policy(0) }, () => true))
    .number, command.callee);
  for (const mode of [1, 3]) {
    const prepared = await prepareHostDial(command, { getHostDialPrivacy: () => policy(mode) }, () => true,
      () => assert.fail('Opaque host numbers must not be sent for background country lookup'));
    assert.equal(prepared.number, command.originalCallee);
  }
  const result = await prepareHostDial(command, {
    getHostDialPrivacy: () => policy(2),
    resolveHostNumber: input => {
      assert.deepEqual(input, { originPhone: command.callee, countryCode: '1' });
      return { data: { code: 0, data: { realPhone: command.callee, displayPhone: '***0100' } } };
    },
  }, () => true);
  assert.equal(result.displayNumber, '***0100');
  await assert.rejects(prepareHostDial({ ...command, countryUnavailable: true },
    { getHostDialPrivacy: () => policy(0) }, () => true), /Dial country unavailable/);
});

test('extension-generated numeric inputs use each Omni internal privacy mode', async () => {
  for (const mode of [0, 1, 2, 3]) {
    const inputs = [];
    const number = '12025550100';
    const value = await prepareInternalDial(number, '1', {
      getInternalDialPrivacy: async () => ({ data: { code: 0, data: { encryptType: mode, type: 1 } } }),
      resolveHostNumber: async input => {
        inputs.push(input);
        return { data: { code: 0, data: {
          displayPhone: '***0100', realPhone: number, encryptPhone: 'safe%2Bcipher',
        } } };
      },
    }, () => true);
    assert.equal(value.number, [1, 3].includes(mode) ? 'safe%2Bcipher' : number);
    const input = { originPhone: number, countryCode: '1' };
    assert.deepEqual(inputs, [[], [{ ...input, oprType: 2 }], [input], [{ ...input, oprType: 2 }, input]][mode]);
  }
});

test('Omni uses the iframe platform screen pop and preserves unresolved variables', async () => {
  const { buildOmniPopupUrl, incomingOmniEvent, omniPopupKeys, omniPopupInfo, flattenPopupContext } =
    await import('../../../src/iframe/omni/screenPopup.mjs');
  const user = { id: 'agent', defaultTenantId: 'west' };
  const base = 'https://crm.example.invalid/';
  const event = {
    message_type: 'event', method: 'agent-status', tenant_id: 'west', message_id: 'message1',
    message: { agent_id: 'agent', status: 'RINGING', direction: 'inbound', call_id: 'call',
      caller_number: '+1 2025550100', screen_popup_enabled: true,
      screen_popup_url: base + 'omni?phone={{caller_number}}&source={{source}}&missing={{unknown}}' },
  };
  assert.ok(incomingOmniEvent(event, user));
  assert.equal(incomingOmniEvent({ ...event, channel: ['digital'] }, user), false);
  assert.ok(incomingOmniEvent({ ...event, channel: ['digital', 'voice'] }, user));
  assert.equal(incomingOmniEvent({ ...event, to: 'another-agent' }, user), false);
  assert.equal(incomingOmniEvent({ ...event,
    message: { ...event.message, screen_popup_enabled: false },
  }, user), false);
  const repeat = { ...event, message_id: 'message2' };
  assert.ok(omniPopupKeys(repeat, user).some(key => omniPopupKeys(event, user).includes(key)));
  const context = flattenPopupContext({ data: { code: 0, data: { data: { flow: { source: 'Form' } } } } });
  const info = omniPopupInfo(event, context);
  assert.equal(buildOmniPopupUrl(info),
    base + 'omni?phone=%2B1%202025550100&source=Form&missing={{unknown}}');
  assert.equal(buildOmniPopupUrl({ ...info, platformEnabled: false }), '');
  assert.equal(buildOmniPopupUrl({ ...info, platformUrl: 'javascript:alert(1)' }), '');
});

test('Omni buffers observed dial phases until the stable outbound call ID is available', () => {
  const callbacks = [];
  const bridge = createExtensionCalls({ send: (type, content) => callbacks.push(content), now: () => 4000 });
  const call = { direction: 'outbound', callId: '' };
  bridge.event({ name: 'placeCall', call });
  bridge.event({ name: 'onCallAnswering', call });
  Object.assign(call, { serverConnected: true, serverConnectedAt: 4250 });
  bridge.event({ name: 'agent-status', call });
  assert.deepEqual(callbacks, []);
  bridge.event({ name: 'placeCallOK', call, callId: 'established-leg' });
  assert.deepEqual(callbacks.map(row => [row.callId, row.code, row.connected, row.callConnectedTimestamp]), [
    ['established-leg', 0, undefined, undefined],
    ['established-leg', 2, 0, null],
    ['established-leg', 2, 1, 4250],
  ]);
});

test('Omni registration, Socket and SDK share the scoped lifecycle and Extension callbacks', async () => {
  const order = [];
  const frames = [];
  const callbacks = [];
  const statusVersions = [];
  const dtmfDigits = [];
  const voiceUser = { id: '1', defaultTenantId: '2', tenantNickName: 'Tester' };
  let current;
  let socket;
  let sdk;
  let answerAllowed = true;
  let automaticAnswer = false;
  let answers = 0;
  let sdkMuted = false;
  let muteResult = 'success';
  let now = 4000;
  const bridge = createExtensionCalls({
    send: (type, content) => callbacks.push({ type, content }),
    getCall: () => current,
    hangup: () => runtime.hangupCall(),
    survey: () => false,
    canSurvey: () => false,
    now: () => now,
  });
  const phases = () => callbacks.filter(item => item.type === 'dialStatus' && item.content.code === 2)
    .map(item => [item.content.connected, item.content.callConnectedTimestamp]);
  class FakeSocket {
    static OPEN = 1;
    constructor(url) {
      order.push('socket');
      assert.match(url, /\/gw\/v1\/omni\/ag\/chat/);
      socket = this;
      this.readyState = 1;
      queueMicrotask(() => this.onopen());
    }
    send(message) { frames.push(JSON.parse(message)); }
    close() { this.readyState = 3; }
    emit(message) { this.onmessage({ data: JSON.stringify(message) }); }
  }
  const runtime = createVoiceRuntime({
    createSocket: createIframeOmniSocket, createPhone: createPhoneController,
    onSocketEvent: event => {
      if (event.message?.status_version) statusVersions.push(event.message.status_version);
    },
    socketOptions: {
      WebSocket: FakeSocket, getToken: () => 'synthetic-token',
      prepareHandshake: async () => ({ url: 'wss://synthetic.invalid/gw/v1/omni/ag/chat',
        protocols: ['omni.chat.v1', 'ticket.' + 'a'.repeat(64)] }),
      getUser: () => voiceUser, checkSkills: async () => true,
    },
    phoneOptions: {
      getRegistration: async params => {
        order.push('registration');
        assert.equal(params.device_unique_identification, 'extension-device');
        return { data: { code: 0, data: {
          domain: 'synthetic.invalid', url: 'wss://synthetic.invalid/sip', sip_number: '1001',
          email: 'agent@example.invalid', utc_date: 'date',
        } } };
      },
      getDeviceId: () => 'extension-device', getToken: () => 'synthetic-token',
      audioSrcPath: 'chrome-extension://synthetic/assets/media', hash: s => s,
      now: () => now,
      canAnswer: () => answerAllowed,
      getSettings: () => ({ enabled: automaticAnswer, delay: 0 }),
      getCustomConfig: () => ({ offlineDisable: true }),
      onStatus: bridge.status,
      onCallEvent: bridge.event,
      onCallState: value => { current = value; },
      createSdk: cfg => {
        order.push('sdk');
        assert.equal(cfg.omniReg, 1);
        assert.equal(cfg.nxuser, '1001');
        assert.equal(cfg.playTone, 0x1df);
        const myEvents = new EventEmitter();
        sdk = {
          myEvents, lastCallId: '', lastFsUUID: '', playTone: cfg.playTone,
          mySimpleUser: { activeSession: {}, isMuted: () => sdkMuted, async sendDTMF(digit) {
            dtmfDigits.push(digit);
            if (digit === '#') throw new Error('DTMF was not sent');
          } },
          placeCall(number, headers) {
            assert.equal(number, '12025550100');
            assert.ok(headers.includes('X-NXCC-Skillset-ID: 21'));
            myEvents.emit('placeCall', number);
            sdk.lastCallId = 'outbound-sip';
            myEvents.emit('placeCallOK');
          },
          answerCall: () => { answers++; return true; },
          muteCall(muted) {
            if (muteResult === 'throw') throw new Error('SDK mute failed');
            if (muteResult === 'rejected') return false;
            if (muteResult === 'success') sdkMuted = muted;
          },
          holdCall: value => { myEvents.emit('onCallHold', value); return true; },
          hangupCall: () => { myEvents.emit('onCallHangup'); return true; },
          disconnect: () => { order.push('dispose-sdk'); },
        };
        queueMicrotask(() => myEvents.emit('onRegistered'));
        return sdk;
      },
    },
  });
  try {
    await runtime.start();
    assert.deepEqual(order.slice(0, 3), ['registration', 'socket', 'sdk']);
    assert.equal(frames[0].message.status, 'LOGGED_IN');
    assert.equal(frames[0].message.sip_number, '1001');
    assert.equal(frames[1].method, 'get-current-conversations');
    sdk.playTone &= ~0x1;
    runtime.setOfflineToneDisabled(false);
    assert.equal(sdk.playTone, 0x1fe, 're-enabling the offline tone preserves other tone bits');
    runtime.setOfflineToneDisabled(true);
    assert.equal(sdk.playTone, 0x1de);
    assert.equal(runtime.placeCall('12025550100', ['X-NXCC-Skillset-ID: 21'],
      { hostCall: true, orderId: 'crm-order', params: '{}' }), true);
    sdk.myEvents.emit('onCallAnswering');
    sdk.myEvents.emit('onCallAnswering');
    assert.deepEqual(callbacks.map(item => item.content.code), [4, 0, 2]);
    assert.deepEqual(phases(), [[0, null]]);
    const status = (message = {}, envelope = {}) => socket.emit({
      message_type: 'event', method: 'agent-status', tenant_id: '2', to: '1',
      channel: 'voice', conversation_id: 'platform-conversation',
      message: { agent_id: '1', status: 'ACTIVE', call_id: 'outbound-sip', ...message }, ...envelope,
    });
    status({}, { to: 'another-agent' });
    status({}, { tenant_id: 'another-tenant' });
    status({}, { channel: 'digital' });
    status({}, { status: 'error' });
    status({ agent_id: 'another-agent' });
    status({ call_id: 'earlier-voice-leg' });
    assert.equal(current.conversationId, '');
    now = 4100;
    sdk.myEvents.emit('onCallAnswered');
    assert.equal(current.connectedAt, 4100);
    assert.deepEqual(phases(), [[0, null]], 'the SDK answer alone cannot confirm platform connection');
    now = 4200;
    status();
    assert.deepEqual(phases(), [[0, null], [1, 4200]]);
    assert.equal(callbacks.at(-1).content.orderId, 'crm-order');
    const mediaSession = sdk.mySimpleUser.activeSession;
    sdk.mySimpleUser.activeSession = null;
    assert.equal(runtime.muteCall(true), false, 'a missing SDK media session cannot be muted');
    assert.equal(current.muted, false);
    sdk.mySimpleUser.activeSession = mediaSession;
    for (const result of ['rejected', 'throw', 'no-op']) {
      muteResult = result;
      assert.equal(runtime.muteCall(true), false, result);
      assert.equal(current.muted, false, result);
    }
    muteResult = 'success';
    assert.equal(runtime.muteCall(true), true, 'undefined SDK return with confirmed session state succeeds');
    assert.equal(current.muted, true);
    muteResult = 'no-op';
    assert.equal(runtime.muteCall(false), false);
    assert.equal(current.muted, true, 'failed unmute keeps the last reported state');
    muteResult = 'success';
    assert.equal(runtime.muteCall(false), true);
    assert.equal(current.muted, false);
    assert.equal(runtime.muteCall(true), true);
    assert.equal(await runtime.sendDTMF('77'), false);
    assert.deepEqual(await Promise.all([runtime.sendDTMF('7'), runtime.sendDTMF('#')]), [true, false]);
    assert.deepEqual(dtmfDigits, ['7', '#']);
    assert.equal(runtime.holdCall(true), true);
    assert.equal(current.held, false, 'SDK hold does not change the platform-confirmed state');
    status({ status: 'HOLD', call_id: undefined });
    assert.equal(current.held, false, 'the conversation ID alone is insufficient for a hold');
    status({ status: 'HOLD', status_version: 4 });
    assert.equal(current.held, true);
    now = 4300;
    status({ status_reason_code: 'CHANNEL_UNHOLD', status_version: 3 });
    assert.equal(current.held, true, 'an older platform retrieve cannot roll back the hold');
    status({ status_reason_code: 'CHANNEL_UNHOLD', status_version: 5 });
    assert.equal(current.held, false);
    status({ status_reason_code: 'CHANNEL_UNHOLD', status_version: 6 });
    assert.deepEqual(statusVersions, [4, 5, 6], 'a current idempotent platform status is forwarded without replaying an older one');
    status({ satisfaction_ivr_mode: 'manual' });
    assert.deepEqual(phases(), [[0, null], [1, 4200]], 'active updates and unhold preserve the first connection');
    assert.equal(bridge.requestHangup({ callId: 'wrong', hangupType: 1 }), false);
    assert.equal(bridge.requestHangup({ callId: 'outbound-sip', hangupType: 1 }), true);
    assert.equal(current.muted, false, 'the ended call clears its mute state');
    assert.equal(runtime.muteCall(false), false);
    assert.equal(callbacks.at(-1).content.code, 5);
    assert.equal(callbacks.at(-1).content.callId, 'outbound-sip');
    assert.equal(callbacks.at(-1).content.callConnectedTimestamp, 4200);

    sdk.lastCallId = 'inbound-sip';
    sdk.lastCcCallId = 'inbound-cc';
    sdk.lastFsUUID = 'inbound-fs';
    sdk.lastRequest = { getHeader: name => ({
      'X-NXCC-Caller-DID': '12025550101',
      'X-AICC-HasEncrypt': 'true',
      'X-AICC-DisplayCaller': '***0100',
    }[name]) };
    answerAllowed = false;
    automaticAnswer = true;
    sdk.myEvents.emit('onCallReceived', '12025550100@synthetic.invalid');
    assert.equal(callbacks.at(-1).content.code, 1);
    assert.equal(callbacks.at(-1).content.caller, '***0100');
    assert.equal(callbacks.at(-1).content.callId, 'inbound-cc');
    assert.equal(runtime.answerCall(), false);
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(answers, 0, 'neither manual nor automatic answer can run while the host is signing out');
    assert.equal(current.phase, 'ringing');
    answerAllowed = true;
    assert.equal(runtime.answerCall(), true);
    assert.equal(answers, 1);
    sdk.myEvents.emit('onCallAnswering');
    sdk.myEvents.emit('onCallAnswered');
    assert.equal(current.muted, false, 'the next inbound SIP leg starts unmuted');
    assert.deepEqual(phases(), [[0, null], [1, 4200], [0, null]]);
    now = 4350;
    status({ call_id: 'inbound-cc', direction: 'inbound' }, { conversation_id: 'inbound-conversation' });
    assert.deepEqual(phases().at(-1), [1, 4350], 'ACTIVE can match the current inbound INVITE CC identifier');
    assert.equal(callbacks.at(-1).content.callId, 'inbound-cc');
    status({ status: 'HOLD', call_id: 'outbound-sip', direction: 'outbound' }, { conversation_id: 'inbound-conversation' });
    assert.equal(current.held, false, 'the previous outbound SIP leg cannot hold the current inbound call');
    status({ status: 'HOLD', call_id: undefined, call_uuid: 'inbound-fs', direction: 'outbound' },
      { conversation_id: 'inbound-conversation' });
    assert.equal(current.held, true, 'an exact FreeSWITCH UUID can confirm hold in the platform leg direction');
    assert.equal(runtime.hangupCall(), true);
    assert.equal(callbacks.at(-1).content.callConnectedTimestamp, 4350);
    assert.deepEqual(callbacks.filter(item => item.type === 'dialStatus').map(item => item.content.code),
      [4, 0, 2, 2, 5, 1, 2, 2, 5]);
    assert.equal(runtime.placeCall('12025550100', ['X-NXCC-Skillset-ID: 21'],
      { hostCall: true, conversationId: 'platform-conversation' }), true);
    assert.equal(bridge.requestHangup({ callId: 'inbound-cc', hangupType: 1 }), false);
    assert.notEqual(current.phase, 'ended');
    now = 4400;
    status({ call_id: undefined, direction: 'inbound' });
    assert.deepEqual(phases(), [[0, null], [1, 4200], [0, null], [1, 4350]],
      'a different direction on a reused conversation cannot confirm the current call without a matching leg');
    status({ call_id: undefined, direction: 'outbound' });
    sdk.myEvents.emit('onCallAnswering');
    assert.deepEqual(phases(), [[0, null], [1, 4200], [0, null], [1, 4350], [1, 4400]],
      'a new call may connect, and an answering event arriving after confirmation is ignored');
    sdk.myEvents.emit('onCallHold', true);
    status({ status: 'HOLD', call_id: undefined });
    status({ status: 'HOLD', call_id: 'inbound-cc' });
    assert.equal(current.held, false, 'late SDK, unscoped and previous-leg hold events leave the next call active');
  } finally {
    runtime.dispose();
  }
  assert.equal(socket.readyState, 3);
  assert.equal(order.at(-1), 'dispose-sdk');
});
