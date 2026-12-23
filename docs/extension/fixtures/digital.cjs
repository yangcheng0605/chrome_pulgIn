const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createParentDigital } = require('../../../src/iframe/omni/bridge/digital');
const { createTitleAttention } = require('../../../src/iframe/omni/bridge/titleAttention');
const { buildAssistantRequest, buildEndSummaryRequest, buildConversationDetails, buildDigitalTransfer } =
  require('../../../src/iframe/omni/socket/protocol');
const assistant = require('../../../src/iframe/omni/conversation/utils/assistant');
const { createSendTranslation } = require('../../../src/iframe/omni/conversation/translation/sendTranslation.js');
const { contextReference, createContextReader } = require('../../../src/iframe/omni/conversation/utils/context.js');
const { adjacentConversation, createComposerShortcuts } = require('../../../src/iframe/omni/conversation/utils/composerShortcuts.js');
const { createHistoryLoader } = require('../../../src/iframe/omni/conversation/utils/history.js');

test('history fills a short initial batch and keeps the next page available', async () => {
  const rows = Array.from({ length: 22 }, (_, index) => ({ conversation_id: String(index) }));
  const pages = [rows.slice(0, 3), rows.slice(3, 21), rows.slice(21)];
  const requests = [];
  const history = createHistoryLoader({ fetchPage: async query => {
    requests.push(query);
    return { data: { code: 0, data: { conversations: pages[query.page - 1], total: rows.length } } };
  } });
  await history.loadMore();
  assert.deepEqual(requests.map(({ page, page_size }) => [page, page_size]), [[1, 20], [2, 20]]);
  assert.deepEqual(history.getState(), { items: rows.slice(0, 21), page: 2, total: 22, hasMore: true, loading: false });
  await history.loadMore();
  assert.deepEqual(history.getState(), { items: rows, page: 3, total: 22, hasMore: false, loading: false });
});

test('visitor receipts batch aliases, ignore foreign rows and commit deduplication only after a successful write', async () => {
  const { createMessagingSession } = await import('../../../src/iframe/omni/conversation/utils/messaging.js');
  const writes = [];
  let writable = false;
  const messaging = createMessagingSession({ getUser: () => ({ defaultTenantId: 'tenant', id: 'agent' }),
    now: () => 1234, write: payload => { writes.push(payload); return writable; } });
  const conversation = { conversation_id: 'a', customer_id: 'customer-a', service_account: 'account',
    user_channel_id: 'visitor-a' };
  const first = { method: 'send', role: 'visitor', message_id: 'one', channel_message_id: 'provider-id',
    conversation_id: 'a', tenant_id: 'tenant' };
  const rows = [first, { ...first, message_id: 'same-message-in-storage' },
    { ...first, channel_message_id: '', message_id: 'two', status: 'delivered' },
    { ...first, channel_message_id: '', message_id: 'wrong-tenant', tenant_id: 'foreign' },
    { ...first, channel_message_id: '', message_id: 'wrong-conversation', conversation_id: 'b' }];
  assert.equal(messaging.markRead(conversation, rows), false);
  assert.equal(messaging.hasRead(conversation, ['one']), false);
  writable = true;
  assert.equal(messaging.markRead(conversation, rows), true);
  assert.deepEqual(writes[1].message.delivery, [
    { ref_message_id: 'one', timestamp: 1234, status: 'read', msg: '' },
    { ref_message_id: 'two', timestamp: 1234, status: 'delivered', msg: '' },
  ]);
  messaging.connectionLost();
  assert.equal(messaging.hasRead(conversation, ['same-message-in-storage']), true);
  assert.equal(messaging.markRead(conversation, rows), false);
  assert.equal(messaging.markRead({ ...conversation, conversation_id: 'b' }, [{ ...first, conversation_id: 'b' }]), true);
  assert.equal(messaging.markRead({ ...conversation, isHistoryConversation: true }, rows), false);
  assert.equal(writes.length, 3);
});

test('reconnect fills the gap across pages without moving the older transcript cursor', async () => {
  const { createTranscriptLoader } = await import('../../../src/iframe/omni/conversation/utils/transcripts.js');
  const row = id => ({ id, method: 'send', role: 'visitor', conversation_id: 'case' });
  const requests = [];
  let latest = [row('previous'), row('anchor')];
  const pages = { next: [row('anchor'), row('missed')], previous: [row('earliest')] };
  const loader = createTranscriptLoader({ limit: 2, fetchPage: async ({ message_id = '' }) => {
    requests.push(message_id);
    return { data: { code: 0, data: { transcripts: message_id ? pages[message_id] : latest } } };
  } });
  loader.select('case');
  await loader.loadMore();
  latest = [row('next'), row('realtime')];
  loader.receive(row('realtime'));
  await loader.refreshLatest();
  assert.deepEqual(loader.getState().items.map(item => item.id).sort(), ['anchor', 'missed', 'next', 'previous', 'realtime']);
  assert.equal(loader.getState().hasMore, true);
  await loader.loadMore();
  assert.deepEqual(requests, ['', '', 'next', 'previous']);
  assert.equal(loader.getState().hasMore, false);
  assert.equal(loader.getState().items.filter(item => item.id === 'earliest').length, 1);
});

test('stored failure settles a pending echo in the transcript and outbox without another write', async () => {
  const { createTranscriptLoader } = await import('../../../src/iframe/omni/conversation/utils/transcripts.js');
  const { createMessagingSession } = await import('../../../src/iframe/omni/conversation/utils/messaging.js');
  const conversation = { conversation_id: 'case' };
  const writes = [];
  const messaging = createMessagingSession({ getUser: () => ({ id: 'agent' }),
    write: payload => writes.push(payload), makeId: () => 'client-id' });
  const pending = messaging.sendText(conversation, 'one outgoing message', null, 'webchat');
  const stored = { ...pending, id: 'storage-id', message_id: 'server-id', status: 'failed' };
  const loader = createTranscriptLoader({ onStoredMessage: messaging.receive,
    fetchPage: async () => ({ data: { code: 0, data: { transcripts: [stored] } } }) });
  loader.select('case');
  loader.receive(pending);
  messaging.connectionLost();
  assert.equal(messaging.getMessages(conversation)[0].status, 'sending');
  await loader.refreshLatest();
  loader.receive(pending);
  messaging.receive(pending);
  assert.deepEqual(loader.getState().items.map(row => row.status), ['failed']);
  assert.deepEqual(messaging.getMessages(conversation).map(row => row.status), ['failed']);
  assert.equal(writes.length, 1);
});

test('WhatsApp validity counts down to expiry and ignores obsolete responses', async () => {
  const { createWhatsappWindow, isWhatsappWindowInbound, whatsappSessionParams } =
    await import('../../../src/iframe/omni/conversation/utils/whatsappWindow.js');
  const inbound = { method: 'send', message_type: 'text', role: 'visitor' };
  const mixed = { sub_channel: ['webchat', 'whatsapp'] };
  assert.equal(isWhatsappWindowInbound(inbound, { sub_channel: 'whatsapp' }), true);
  assert.equal(isWhatsappWindowInbound(inbound, mixed), false);
  assert.equal(isWhatsappWindowInbound({ ...inbound, channel: 'webchat', ...mixed }, mixed), false);
  assert.equal(isWhatsappWindowInbound({ ...inbound, channel: 'digital', ...mixed }, mixed), false);
  assert.equal(isWhatsappWindowInbound({ ...inbound, channel: 'digital', sub_channel: ['2'], chat_type: '1' }), true);
  assert.equal(isWhatsappWindowInbound({ ...inbound, channel: 'digital', sub_channel: 'webchat' }), false);
  assert.equal(isWhatsappWindowInbound({ ...inbound, chat_type: 0, channel: 'whatsapp' }), false);
  assert.equal(isWhatsappWindowInbound({ ...inbound, message_type: 'event', channel: 'whatsapp' }), false);
  assert.deepEqual(whatsappSessionParams({ cdpProfile: { id: 'fallback', whats_app_phone: '15550100' } }),
    { customer_id: 'fallback', customer_phone: '15550100' });
  const calls = [];
  let timestamp = 0, alarm = null, complete;
  let context = { conversationId: 'first', customerId: 'customer-a', serviceAccount: '15550001', phone: '15550100' };
  const result = (reply, seconds) => ({ data: { code: 0, data: { reply, remaining_time: seconds } } });
  let response = Promise.resolve(result(true, 2));
  const clock = createWhatsappWindow({ getContext: () => context,
    request: (account, params) => { calls.push([account, params]); return response; }, onChange: () => {},
    now: () => timestamp, schedule: fn => { alarm = fn; return 1; }, cancel: () => { alarm = null; } });
  await clock.refresh();
  assert.deepEqual(clock.getState(), { status: 'open', remaining: 2 });
  assert.deepEqual(calls[0], ['15550001', { customer_id: 'customer-a', customer_phone: '15550100' }]);
  timestamp = 1000;
  alarm();
  assert.deepEqual(clock.getState(), { status: 'open', remaining: 1 });
  timestamp = 2000;
  alarm();
  assert.deepEqual(clock.getState(), { status: 'closed', remaining: 0 });
  response = new Promise(resolve => { complete = resolve; });
  const old = clock.refresh();
  context = { conversationId: 'second', customerId: 'customer-b', serviceAccount: '15550002' };
  clock.reset();
  response = Promise.resolve(result(false, 0));
  await clock.refresh();
  complete(result(true, 999));
  await old;
  assert.deepEqual(clock.getState(), { status: 'closed', remaining: 0 });
  assert.deepEqual(calls.at(-1), ['15550002', { customer_id: 'customer-b' }]);
  clock.dispose();
});

test('attachment downloads preserve signed URLs and select the original filename', async () => {
  const { fileDownloadUrl, fileDownloadName } = await import('../../../src/iframe/omni/conversation/utils/fileDownload.mjs');
  const { toCarouselDisplayCards } = await import('../../../src/iframe/omni/shared/views/omni/chat/components/carouselMessage.js');
  const url = 'https://files.example.invalid/raw/only%20leaf.txt?signature=a%2Bb&order=z%2Fx';
  assert.equal(fileDownloadUrl(url), url);
  assert.equal(fileDownloadUrl('https://user:password@files.example.invalid/file'), '');
  assert.equal(fileDownloadUrl('javascript:void(0)'), '');
  assert.equal(fileDownloadName('客户附件 ①.txt', 'attachment; filename="server.bin"', url), '客户附件 ①.txt');
  assert.equal(fileDownloadName('', "attachment; filename=server.bin; filename*=UTF-8''%E5%90%88%E5%90%8C.txt", url), '合同.txt');
  assert.equal(fileDownloadName('', 'attachment; filename="invoice; final.pdf"', url), 'invoice; final.pdf');
  assert.equal(fileDownloadName('', '', url), 'only leaf.txt');
  assert.equal(fileDownloadName('', '', 'https://files.example.invalid/'), 'attachment');
  const [card] = toCarouselDisplayCards({ carousel_cards: [{ components: [{ type: 'HEADER', format: 'DOCUMENT',
    parameters: [{ document: { id: 'doc-id', link: url, filename: '合同.txt' } }] }] }] });
  assert.deepEqual([card.format, card.mediaId, card.url, card.filename], ['DOCUMENT', 'doc-id', url, '合同.txt']);
});

test('composer gives IME candidate selection and newlines precedence over workbench shortcuts', () => {
  const actions = [];
  let sendable = false;
  const shortcuts = createComposerShortcuts({ canSend: () => sendable, send: () => actions.push('send'),
    navigate: direction => actions.push(direction) });
  const key = (name, extra) => {
    const event = { key: name, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
    shortcuts.keydown(event);
    return !!event.defaultPrevented;
  };

  assert.equal(key('Enter'), true);
  assert.deepEqual(actions, []);
  sendable = true;
  shortcuts.compositionStart();
  assert.equal(key('Enter'), false);
  assert.equal(key('ArrowDown', { shiftKey: true }), false);
  shortcuts.compositionEnd();
  assert.equal(key('Enter'), true);
  assert.deepEqual(actions, []);
  shortcuts.keyup({ key: 'Enter' });
  assert.equal(key('Enter', { isComposing: true }), false);
  assert.equal(key('Enter', { keyCode: 229 }), false);
  assert.equal(key('Enter', { target: { composing: true } }), false);
  assert.equal(key('Enter', { shiftKey: true }), false);
  assert.equal(key('ArrowDown', { shiftKey: true, altKey: true }), false);
  assert.equal(key('Enter', { repeat: true }), true);
  assert.equal(key('ArrowDown', { shiftKey: true, repeat: true }), true);
  assert.deepEqual(actions, []);
  assert.equal(key('Enter'), true);
  assert.equal(key('ArrowDown', { shiftKey: true }), true);
  assert.equal(key('ArrowUp', { shiftKey: true }), true);
  assert.deepEqual(actions, ['send', 1, -1]);
  shortcuts.reset();

  const first = { conversation_id: 1 }, last = { conversation_id: '2' };
  const items = [first, { conversation_id: 'task', __itemType: 'task' }, {}, last];
  assert.equal(adjacentConversation(items, '1', 1), last);
  assert.equal(adjacentConversation(items, 2, -1), first);
  assert.equal(adjacentConversation(items, '2', 1), undefined);
  assert.equal(adjacentConversation(items, 'unknown', 1), undefined);
});

test('composer chords require a fresh physical press outside IME and AltGraph', () => {
  const actions = [];
  const shortcuts = createComposerShortcuts({ canSend: () => true, send() {}, navigate() {},
    sendOriginalAndNext: () => actions.push('original'), acceptSuggestion: () => actions.push('suggestion') });
  const key = attributes => {
    const event = { preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...attributes };
    shortcuts.keydown(event);
    return !!event.defaultPrevented;
  };
  const ctrlAlt = { key: 'Alt', code: 'AltLeft', altKey: true, ctrlKey: true };
  const space = { key: ' ', code: 'Space', shiftKey: true };
  const enter = { key: 'Enter', code: 'Enter', shiftKey: true };
  assert.equal(key({ ...ctrlAlt, getModifierState: key => key === 'AltGraph' }), false);
  shortcuts.keyup({ code: 'AltRight', ctrlKey: true });
  shortcuts.compositionStart();
  assert.equal(key(ctrlAlt), false);
  assert.equal(key(space), false);
  assert.equal(key({ ...enter, keyCode: 229 }), false);
  shortcuts.compositionEnd();
  assert.equal(key(ctrlAlt), false);
  assert.equal(key(enter), false);
  shortcuts.keyup(enter);
  assert.equal(key(ctrlAlt), true);
  assert.equal(key({ ...ctrlAlt, repeat: true }), true);
  assert.deepEqual(actions, ['original']);
  shortcuts.keyup({ code: 'AltLeft', ctrlKey: true });
  assert.equal(key(space), true);
  assert.equal(key(enter), true);
  assert.equal(key({ ...enter, repeat: true }), true);
  assert.deepEqual(actions, ['original', 'suggestion']);
  shortcuts.keyup({ code: 'ShiftLeft' });
  assert.equal(key(enter), false);
  assert.equal(key(space), true);
  shortcuts.reset();
  assert.equal(key(enter), false);
});

test('conversation context fails closed when permissions or a configured profile cannot be verified', async () => {
  const response = data => ({ data: { code: 0, data } });
  const reference = contextReference({ context_id: 'source-context', skillset_id: 'support' });
  assert.equal(contextReference({ __itemType: 'task', context_id: 'source-context', skillset_id: 'support' }), null);
  let skillset = response({ context_enabled: true, context_display_config_id: ' ' });
  let profile = response({ fields: [
    { field_name: 'private', channels: ['voice'] },
    { field_name: 'visible', channels: ['all'] },
    { field_name: '.' },
    { field_name: 'data' },
  ] });
  let context = response({ data: { private: 'voice only', visible: 'for all channels' } });
  const calls = [];
  let state;
  const reader = createContextReader({
    getSkillsetById: async () => skillset,
    getContextDisplayConfigById: async id => { calls.push(id); return profile; },
    getContextById: async id => { calls.push(id); return context; },
  }, value => { state = value; });

  await reader.load(reference);
  assert.deepEqual(state, { status: 'failed' });
  assert.deepEqual(calls, []);

  skillset = response({ context_enabled: true, context_display_config_id: ' ', context_display_config: { id: 'display' } });
  await reader.load(reference);
  assert.deepEqual(state, { status: 'ready', sections: [{ key: 'key_summary', items: [{
    label: 'visible', value: 'for all channels',
  }] }] });
  assert.deepEqual(calls, ['display', 'source-context']);

  context = { status: 200, data: { code: 403 } };
  await reader.load(reference);
  assert.deepEqual(state, { status: 'hidden' });

  calls.length = 0;
  profile = { status: 403 };
  await reader.load(reference);
  assert.deepEqual(state, { status: 'hidden' });
  assert.deepEqual(calls, ['display']);
});

test('voice replies cap the actual PCM and reuse uploaded MP3 bytes after a write failure', async () => {
  const { createVoiceReply, limitVoiceReplySamples } =
    await import('../../../src/iframe/omni/conversation/utils/voiceReply.mjs');
  const buffers = [new Int16Array(4)];
  assert.equal(limitVoiceReplySamples(buffers, 0, 2, 599), 600);
  assert.equal(buffers[0].length, 1);
  let uploads = 0, sends = 0, released = 0;
  const controller = createVoiceReply({
    getScope: () => 'wa-conversation',
    isAllowed: () => true,
    createUrl: () => 'blob:preview',
    revokeUrl: () => { released++; },
    openRecorder: async () => ({
      start() {},
      close() {},
      stop(result) { result(new Blob([new Uint8Array([255, 251])], { type: 'audio/mp3' }), 1200); },
    }),
    upload: async file => {
      uploads++;
      assert.equal(file.type, 'audio/mpeg');
      assert.match(file.name, /\.mp3$/);
      return { media_id: 'known-media' };
    },
    send: async (media, file) => {
      sends++;
      assert.equal(media.media_id, 'known-media');
      assert.equal(file.scope, 'wa-conversation');
      if (sends === 1) throw Error('Simulated socket write failure');
    },
  });
  await controller.start();
  controller.stop();
  assert.equal(controller.getState().stage, 'preview');
  await controller.submit();
  assert.equal(controller.getState().stage, 'sendError');
  await controller.submit();
  assert.equal(controller.getState().stage, 'idle');
  assert.deepEqual({ uploads, sends, released }, { uploads: 1, sends: 2, released: 1 });
});

test('AI assistance sends private commands and keeps waiting for the matching result', () => {
  const user = { id: 'agent-a', defaultTenantId: 'tenant-a' };
  const conversation = { conversation_id: 'conversation-a', customer_id: 'customer-a',
    parameters: { assist: '1', routing: { dnis: 'assistant-a' } } };
  const command = { method: 'get-suggestion', value: '  Answer clearly.  ', conversationId: 'conversation-a',
    assistantId: 'assistant-a' };
  const payload = buildAssistantRequest(user, conversation, command, 'assistant-request', () => 1000);
  assert.equal(payload.visibility, 'private');
  assert.equal(payload.tenant_id, 'tenant-a');
  assert.deepEqual(payload.message, { type: 'suggested_response', data: 'Answer clearly.' });
  assert.equal(buildAssistantRequest(user, { ...conversation, isHistoryConversation: true }, command, 'a'), null);
  assert.equal(buildAssistantRequest(user, { ...conversation, __assistantExited: true }, command, 'a'), null);
  assert.deepEqual(buildEndSummaryRequest(user, conversation, 'List next steps', 'summary-request').message,
    { type: 'conversation_summary', data: 'List next steps' });

  let state;
  const requests = assistant.createAssistantRequests({
    getContext: () => ({ conversation, tenantId: 'tenant-a', agentId: 'agent-a', connected: true }),
    send: () => true, onChange: value => { state = value; }, now: () => 1000,
  });
  assert.equal(requests.generate('Generate a reply'), true);
  const event = { method: 'assist-response', conversation_id: 'conversation-a', tenant_id: 'tenant-a', to: 'agent-a',
    create_time: 1100, message: { type: 'suggested_response', data: 'A reply' } };
  assert.equal(requests.receive({ ...event, to: 'agent-b' }), false);
  assert.equal(requests.receive({ ...event, create_time: 900 }), false);
  assert.equal(state.busy, true);
  assert.equal(requests.receive(event), true);
  assert.equal(state.busy, false);
  assert.equal(requests.generate('Another reply'), true);
  assert.equal(requests.receive({ ...event, message: { ...event.message, data: '' } }), true);
  assert.deepEqual(state, { busy: false, issue: 'emptyResult' });
  requests.dispose();
});

test('an in-flight translated draft cannot be submitted into a different conversation', async () => {
  let key = 'first';
  let reply;
  let requested;
  const issues = [];
  const translation = createSendTranslation({
    getContext: () => ({ key, targetLanguage: 'es', ready: true }),
    request: payload => {
      requested = payload;
      return new Promise(resolve => { reply = resolve; });
    },
    onIssue: issue => issues.push(issue),
  });
  const stale = translation.translate('Original draft');
  await Promise.resolve();
  assert.equal(requested.purpose, 'translate_and_send');
  key = 'second';
  reply({ data: { code: 0, data: { operation_id: requested.operation_id,
    outcome: 'succeeded', source_language: 'en', target_language: 'es', translated_content: 'Texto traducido' } } });
  assert.equal(await stale, null);
  assert.deepEqual(issues, []);
});

test('scheduled callback validates wall time in the selected offset and keeps the routing contract', async () => {
  const { buildCallbackPayload } = await import('../../../src/iframe/omni/conversation/utils/callbackTask.js');
  const now = Date.parse('2026-12-01T09:00:00Z');
  const draft = { conversation: { conversation_id: 'c1', skillset_id: 8, skillset_name: 'Current', call_id: 'sip-id' },
    schedule: '2026-12-01T05:15', phone: ' +12025550123 ', comment: 'Follow up', sticky: false, prefer: true,
    zone: { time_zone: 'UTC-05:00' }, skillset: { id: 9, name: 'Selected' } };
  assert.deepEqual(buildCallbackPayload(draft, now).payload, { schedule_time: '2026-12-01 05:15:00',
    timezone: 'UTC-05:00', phone_number: '+12025550123', comment: 'Follow up', sticky_agent: false,
    perfer_agent: true, skillset_id: 9, skillset_name: 'Selected', original_callid: 'sip-id', conversation_id: 'c1' });
  const assigned = buildCallbackPayload({ ...draft, sticky: true }, now).payload;
  assert.deepEqual([assigned.sticky_agent, assigned.perfer_agent, assigned.skillset_id], [true, false, 8]);
  assert.deepEqual(buildCallbackPayload({ ...draft, zone: { time_zone: 'UTC+08:00' } }, now), { error: 'callbackFutureTime' });
  assert.deepEqual(buildCallbackPayload({ ...draft, schedule: '2027-02-30T05:15' }, now), { error: 'callbackFutureTime' });
});

test('callback task details require the selected task and terminal states remain read-only', async () => {
  const { readCallbackTask, isTerminalCallbackTask, formatScheduledCallbackTime } =
    await import('../../../src/iframe/omni/conversation/utils/callbackTask.js');
  const task = { _id: 'selected', status: 'expired', phone: '5550100' };
  assert.deepEqual(readCallbackTask({ data: { code: 0, data: { data: { records: [{ _id: 'other' }, task] } } } }, 'selected'), task);
  assert.throws(() => readCallbackTask({ data: { code: 0, data: { _id: 'other' } } }, 'selected'));
  assert.equal(isTerminalCallbackTask(task), true);
  assert.equal(isTerminalCallbackTask({ ...task, status: 'assigned' }), false);
  assert.throws(() => readCallbackTask({ data: { code: 0, data: { ...task, assignment: { assigned_agent_id: 'other' } } } },
    'selected', { id: 'seat', defaultTenantId: 5 }));
  assert.equal(formatScheduledCallbackTime({ schedule: { schedule_time: '2026-12-02T01:00:00Z', timezone: 'UTC-05:00' } }),
    '2026-12-01 20:00:00');
  assert.equal(formatScheduledCallbackTime({ schedule_time: '2026-12-01 20:00:00', timezone: 'UTC-05:00' }),
    '2026-12-01 20:00:00');
});

test('digital transfer targets the actual agent user ID and rejects incomplete destinations', () => {
  const user = { id: 17, defaultTenantId: 42 };
  const conversation = { conversation_id: 'c1', sub_channel: 'whatsapp,voice' };
  const base = { message_type: 'event', method: 'contact-control', tenant_id: '42', conversation_id: 'c1',
    customer_id: '', channel: 'digital', sub_channel: 'whatsapp,voice', from_id: '17', role: 'agent' };
  assert.deepEqual(buildDigitalTransfer(user, conversation, { skillset_id: '9' }), { ...base,
    message: { command: 'TRANSFER', destination_type: 'SKILLSET', skillset_id: '9', agent_id: '17', destination: '9' } });
  assert.deepEqual(buildDigitalTransfer(user, conversation, { skillset_id: '9', agent: { id: 'seat', user_id: 'agent' } }), { ...base,
    message: { command: 'TRANSFER', destination_type: 'AGENT', skillset_id: '9', agent_id: '17', destination: 'agent' } });
  assert.equal(buildDigitalTransfer(user, conversation, { skillset_id: '9', agent: {} }), null);
});

test('digital survey links are hosted on the authenticated service and carry the iframe request fields', async () => {
  const { createSurveyMessage, surveyMessageUrl } = await import('../../../src/iframe/omni/conversation/utils/satisfaction.js');
  const requests = [];
  const options = { user: { defaultTenantId: 42 }, locale: 'zh-CN', origin: 'https://fixture.invalid',
    conversation: { conversation_id: 'c1', customer_id: 16, channel: 'digital', sub_channel: 'webchat',
      parameters: { satisfaction_digital_id: 'template' } },
    createLink: async request => { requests.push(request); return { data: { code: 0, data: { k: 'a&b' } } }; } };
  const survey = await createSurveyMessage(options);
  assert.deepEqual(requests[0], { survey_template_id: 'template', customer_id: '16', conversation_id: 'c1',
    tenant_id: 42, channel: 'digital', sub_channel: 'webchat' });
  assert.equal(survey.channel, 'webchat');
  assert.equal(surveyMessageUrl({ message: survey.message }),
    'https://fixture.invalid/#/omni/satisfaction-survey?survey_template_id=template&k=a%26b&lang=zh-CN');
  assert.equal(surveyMessageUrl({ content: 'javascript:alert(1)' }), '');
  await assert.rejects(createSurveyMessage({ ...options, createLink: async () => ({ data: { code: 500 } }) }));
});

test('FAQ suggestions discard stale results and keep image IDs in the draft', async () => {
  const { createFaqSuggestions, getFaqDraft } = await import('../../../src/iframe/omni/conversation/utils/faq.js');
  const record = { content: 'answer', media_infos: [{ id: 9 }] };
  assert.deepEqual(getFaqDraft(record), { text: 'answer', media: [{ id: 9, url: '' }] });
  assert.equal(getFaqDraft({ ...record, media_infos: [{ id: '' }] }), null);
  const context = { enabled: false, available: true, conversationId: 'a', draft: ' question ' };
  const requests = [], changes = [];
  let timer, answer;
  const suggestions = createFaqSuggestions({
    api: { getEntries: query => { requests.push(query); return new Promise(resolve => { answer = resolve; }); } },
    getContext: () => context, onChange: (rows, total) => changes.push([rows, total]),
    setTimer: (run, delay) => { assert.equal(delay, 1000); timer = run; return run; }, clearTimer: () => { timer = null; },
  });
  suggestions.update();
  assert.equal(timer, undefined);
  context.enabled = true;
  suggestions.update();
  const stale = timer();
  assert.deepEqual(requests[0], { page_number: 1, page_size: 3, faq_status: true, content: 'question' });
  context.conversationId = 'b';
  answer({ data: { code: 0, total: 1, list: [record] } });
  await stale;
  assert.deepEqual(changes.at(-1), [[], 0]);
  suggestions.update();
  const active = timer();
  answer({ data: { code: 0, total: 1, list: [record] } });
  await active;
  assert.deepEqual(changes.at(-1), [[record], 1]);
  suggestions.dispose();
});

test('Flow preview requests stay scoped and require an actual Flow ID', async () => {
  const { canEmbedFlowPreview, createFlowPreview, flowPreviewUrl, getFlowMessage } =
    await import('../../../src/iframe/omni/conversation/utils/flowPreview.js');
  const action = { parameters: { flow_token: 'submission-token' } };
  assert.deepEqual(getFlowMessage({ message: { original: { interactive: { type: 'flow', action } } } }).action, action);
  assert.equal(getFlowMessage({ message: { interactive: { type: 'nfm_reply', action } } }), null);
  assert.equal(flowPreviewUrl({ data: { code: 0, data: { preview: { preview_url: 'https://a:b@fixture.invalid/a' } } } }), '');
  assert.equal(canEmbedFlowPreview('https://fixture.invalid/path', 'https://fixture.invalid'), false);
  let scope = 'first-conversation';
  const states = [], fetched = [];
  let resolve;
  const preview = createFlowPreview({ getScope: () => scope, onChange: state => states.push(state),
    fetchPreview: id => { fetched.push(id); return new Promise(done => { resolve = done; }); } });
  assert.equal(await preview.load(action.parameters.flow_id), '');
  assert.deepEqual(fetched, []);
  const pending = preview.load('valid-flow-id');
  scope = 'second-conversation';
  resolve({ data: { code: 0, data: { preview: { preview_url: 'https://fixture.invalid/form' } } } });
  assert.equal(await pending, '');
  assert.deepEqual(fetched, ['valid-flow-id']);
  assert.deepEqual(states.at(-1), { loading: false, error: '', url: '' });
});

test('digital callbacks report real ends and tag deltas without reporting summary submissions', () => {
  const events = [];
  const owner = { scope: 'one', tenantId: '2', agentId: '7', enabled: true };
  const item = { conversation_id: 'c1', customer_id: 'p1', tenant_id: '2',
    channel: 'digital,voice', sub_channel: 'webchat,voice', wrap_up_tag: ['A'] };
  const bridge = createParentDigital(body => events.push(body), {
    getContext: () => owner, getActive: () => [item], now: () => 42,
  });
  const operation = {};
  assert.equal(bridge.tagsSubmitted(item, { wrap_up_tag: ['A'] }, { operation }), false);
  assert.equal(bridge.tagsSubmitted(item, { wrap_up_tag: ['B'] }, {
    operation, tagCatalog: [{ id: '2', name: 'B' }],
  }), true);
  assert.equal(bridge.tagsSubmitted(item, { wrap_up_tag: ['B'] }, { operation }), false);
  assert.deepEqual(events[0], {
    event: 'tagsChanged', conversationId: 'c1', customerId: 'p1',
    channel: 'digital,voice', occurredAt: 42, data: {
      added: [{ id: '2', name: 'B' }], removed: [{ name: 'A' }],
    },
  });
  assert.equal(bridge.tagsSubmitted(item, { remark: 'Active summary' }), false);
  assert.equal(bridge.tagsSubmitted({ ...item, isHistoryConversation: true }, { remark: '' }), false);
  assert.equal(events.length, 1);
  const ended = { method: 'conversation-ended', message_type: 'event', tenant_id: '2',
    conversation_id: 'c1', customer_id: 'p1', message: { reason: 9 } };
  assert.equal(bridge.receive({ ...ended, method: 'member-exit' }), false);
  assert.equal(bridge.receive({ ...ended, channel: 'voice' }), false);
  assert.equal(bridge.receive({ ...ended, tenant_id: '3' }), false);
  assert.ok(bridge.receive({ ...ended, channel: 'digital' }));
  assert.equal(bridge.receive({ ...ended, channel: 'digital' }), false);
  assert.deepEqual(events.map(({ event, data }) => [event, data]).slice(1), [['ended', { reason: 9 }]]);
});

test('a fused voice terminal updates the leg and a late full terminal can use the open chat once', () => {
  const { fusionEventAction } = require('../../../src/iframe/omni/conversation/utils/lifecycle');
  const owner = { enabled: true, scope: 'scope', tenantId: 'tenant', agentId: 'agent' };
  const item = { tenant_id: 'tenant', conversation_id: 'fused', customer_id: 'customer', channel: 'voice',
    sub_channel: ['voice', 'webchat'], has_active_voice_channel: true };
  const event = { method: 'conversation-ended', message_type: 'event', tenant_id: 'tenant', to: 'agent',
    conversation_id: 'fused', customer_id: 'customer', channel: 'voice', message: { reason: 'completed' } };
  assert.equal(fusionEventAction(event, item, owner), 'voice-ended');
  assert.equal(fusionEventAction({ ...event, tenant_id: 'different' }, item, owner), '');
  const events = [];
  let selected = { ...item, isHistoryConversation: true };
  const bridge = createParentDigital(value => events.push(value), { getContext: () => owner, getActive: () => [],
    getSelected: () => selected, now: () => 42 });
  assert.equal(bridge.receive({ ...event, channel: 'digital' }), false);
  selected = item;
  assert.equal(bridge.receive(event), false);
  assert.equal(bridge.receive({ ...event, channel: '', customer_id: 'other' }), false);
  assert.equal(bridge.receive({ ...event, channel: '' }), true);
  assert.equal(bridge.receive({ ...event, channel: 'digital' }), false);
  assert.deepEqual(events, [{ event: 'ended', conversationId: 'fused', customerId: 'customer', channel: 'voice,digital',
    occurredAt: 42, data: { reason: 'completed' } }]);
});

test('tag and summary writes use the iframe update-agent-cdr envelope', () => {
  const user = { id: '7', defaultTenantId: '2' };
  const item = { conversation_id: 'c1', customer_id: 'p1' };
  const payload = buildConversationDetails(user, item, { wrap_up_tag: ['A', 'A'] }, () => 42);
  assert.equal(payload.method, 'update-agent-cdr');
  assert.deepEqual(payload.message.cdr.attributes, { wrap_up_tag: ['A'] });
  assert.equal(buildConversationDetails(user, item, { wrap_up_tag: ['A'], remark: '' }), null);
});

test('title attention follows settings, selected conversation and cleanup', () => {
  global.window = new EventTarget();
  const events = [];
  const view = { navigation: 'workbench', tab: 'active', current: null };
  const owner = { scope: 'one', enabled: true, agentId: '7', tenantId: '2' };
  const settings = { loaded: true, value: { message_flashing: false, new_message_header_notification: 1 } };
  const bridge = createTitleAttention(body => events.push(body), {
    getContext: () => owner, getSettings: () => settings, getView: () => view, now: () => 42,
  });
  const message = { conversation_id: 'c1', role: 'visitor', tenant_id: '2', method: 'send' };
  assert.equal(bridge.receive(message), false);
  settings.value.message_flashing = 1;
  assert.ok(bridge.receive(message));
  assert.equal(bridge.receive(message), false);
  view.current = { conversation_id: 'c1' };
  assert.ok(bridge.receive(message));
  assert.deepEqual(events.map(row => row.data.active), [true, false]);
  bridge.dispose();
  assert.equal(events.at(-1).data.active, false);
  delete global.window;
});
