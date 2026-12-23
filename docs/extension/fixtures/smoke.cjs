// Run with Node 22+ and puppeteer-core from a temporary npm installation.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync, readdirSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

const puppeteer = require(process.env.PUPPETEER_CORE || 'puppeteer-core');
const dist = resolve(process.argv[2] || 'dist');
const baseline = process.argv.includes('--baseline');
const voice = process.argv.includes('--voice');
const voiceLifecycle = process.argv.includes('--voice-lifecycle');
const agentDirectory = process.argv.includes('--agent-directory');
const voiceAcw = process.argv.includes('--voice-acw');
const digital = process.argv.includes('--digital');
const conversationScroll = process.argv.includes('--conversation-scroll');
const conversationMarks = process.argv.includes('--conversation-marks');
const customerPermissions = process.argv.includes('--customer-permissions');
const customerActions = process.argv.includes('--customer-actions');
const omniSettings = process.argv.includes('--settings');
const workMode = process.argv.includes('--work-mode');
const callbacks = process.argv.includes('--callbacks');
const translation = process.argv.includes('--translation');
const assistant = process.argv.includes('--assistant');
const emailEditor = process.argv.includes('--email-editor');
const smsChannels = process.argv.includes('--sms-channels');
const whatsappComposer = process.argv.includes('--whatsapp-composer');
const whatsappCalling = process.argv.includes('--whatsapp-calling');
const whatsappTranscript = process.argv.includes('--whatsapp-transcript');
const richMessages = process.argv.includes('--rich-messages');
const viberMessages = process.argv.includes('--viber-messages');
const carouselMessages = process.argv.includes('--carousel-messages');
const audioMessages = process.argv.includes('--audio-messages');
const conversationContext = process.argv.includes('--conversation-context');
const whatsappWindow = process.argv.includes('--whatsapp-window');
const composerShortcuts = process.argv.includes('--composer-shortcuts');
const composerChords = process.argv.includes('--composer-chords');
const composerFiles = process.argv.includes('--composer-files');
const faqDirect = process.argv.includes('--faq-direct');
const readReceipts = process.argv.includes('--read-receipts');
const attachmentDownloads = process.argv.includes('--attachment-downloads');
const imagePreview = process.argv.includes('--image-preview');
const chatBackground = process.argv.includes('--chat-background');
const hostAcknowledgements = process.argv.includes('--host-acknowledgements');
const hostButton = process.argv.includes('--host-button');
const hostAgentStatus = process.argv.includes('--host-agent-status');
const hostEmailLogin = process.argv.includes('--host-email-login');
const hostLoginOut = process.argv.includes('--host-login-out');
const hostCallAck = process.argv.includes('--host-call-ack');
const hostDialStatus = process.argv.includes('--host-dial-status');
const hostWorkerResume = process.argv.includes('--host-worker-resume');
const hostVoiceConfig = process.argv.includes('--host-voice-config');
const notificationCenter = process.argv.includes('--message-center');
const omniLocales = process.argv.includes('--omni-locales');
const headful = process.argv.includes('--headful');
const loginOnly = process.argv.includes('--login');
const mfa = process.argv.includes('--mfa');
const customerHtml = readFileSync(join(__dirname, 'customer.html'));
const emailFixtureImage = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRuoAAAAASUVORK5CYII=', 'base64');
// One second of synthetic VP8 video for the media regressions.
const fixtureVideo = Buffer.from([
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAIWEU2bdLpNu4tTq4QVSalmU6yBoU27i1Or',
  'hBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggIA7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrX',
  'sYMPQkBNgIxMYXZmNjEuNy4xMDBXQYxMYXZmNjEuNy4xMDBEiYhAj0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIrf9Xf0e9',
  '9d6cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4JCwgRC6gRCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNP',
  'REVSRIeMTGF2ZjYxLjcuMTAwc3PWY8CLY8WIrf9Xf0e99d5nyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhn',
  'yKFFo4hEVVJBVElPTkSHkzAwOjAwOjAxLjAwMDAwMDAwMAAfQ7Z12OeBAKO8gQAAgPACAJ0BKhAAEAAARwiFhYiFhIgCAgJ1',
  'qgP4A/oCDU0YAP79bvP/4rWHWcX/it//02TxV4z/6YsAo5WBAfQAsQEABxDsABgAGFgv9AAIAAAcU7trkbuPs4EAt4r3gQHx',
  'ggGj8IED',
].join(''), 'base64');
const profile = mkdtempSync(join(tmpdir(), 'nxlink-chrome-'));
const fixture = createServer((req, response) => {
  if (req.url.startsWith('/fixture-chat-background/')) {
    response.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
    response.end('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="seagreen"/></svg>');
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(req.url === '/flow-preview' ? '<h1>Isolated Flow fixture</h1>' : customerHtml);
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function until(read, label, timeout = 10000) {
  const deadline = Date.now() + timeout;
  do {
    const result = await read();
    if (result) return result;
    await sleep(50);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + label);
}

const infoDrawer = '.omni-context-drawer.ant-drawer-open';
const infoClose = infoDrawer + ' .context-info header button';
async function waitForDrawer(popup, selector) {
  await popup.waitForFunction(selector => {
    const panel = document.querySelector(selector + ' .ant-drawer-content-wrapper');
    if (!panel) return false;
    const bounds = panel.getBoundingClientRect();
    return bounds.width > 0 && bounds.height > 0 && bounds.right <= innerWidth + 1 &&
      bounds.bottom <= innerHeight + 1 && !panel.getAnimations().some(animation => animation.playState === 'running');
  }, {}, selector);
}
async function openOmniInfo(popup, tab) {
  await popup.$eval('.context-trigger', button => button.click());
  await popup.waitForSelector(infoDrawer + ' [role="tab"]');
  await waitForDrawer(popup, infoDrawer);
  if (tab) await selectOmniInfoTab(popup, tab);
}
async function selectOmniInfoTab(popup, label) {
  await until(() => popup.$$eval(infoDrawer + ' [role="tab"]', (tabs, label) => {
    const target = tabs.find(tab => tab.textContent.trim() === label);
    target?.click();
    return !!target;
  }, label), 'conversation info tab ' + label);
}
async function closeOmniInfo(popup) {
  await popup.$eval(infoClose, button => button.click());
  await popup.waitForSelector(infoDrawer, { hidden: true });
}
async function openOmniActions(popup) {
  await popup.$eval('.session-more', button => button.click());
  await popup.waitForSelector('.omni-actions-drawer.ant-drawer-open .action-grid');
  await waitForDrawer(popup, '.omni-actions-drawer.ant-drawer-open');
}
async function pressOmniAction(popup, label) {
  await openOmniActions(popup);
  await until(() => popup.$$eval('.omni-actions-drawer.ant-drawer-open .action-grid button:not([disabled])', (actions, label) => {
    const target = actions.find(button => button.textContent.trim() === label);
    target?.click();
    return !!target;
  }, label), 'conversation action ' + label);
}

async function mockPlatform(popup, requests, settings) {
  await popup.setRequestInterception(true);
  popup.on('request', async request => {
    const url = new URL(request.url());
    if (!url.hostname.endsWith('.nxcloud.com') && !url.hostname.endsWith('.nxlink.ai')) {
      return request.continue();
    }
    const headers = request.headers();
    const token = headers.authorization || headers.usertoken;
    const multipart = headers['content-type']?.startsWith('multipart/form-data');
    const body = request.postData() && !multipart ? JSON.parse(request.postData()) : null;
    const path = url.pathname;
    const previews = settings.digital?.imagePreview;
    if (previews && path.startsWith('/fixture-preview/')) {
      previews.hits.push(url.href);
      if (path.endsWith('/expired')) {
        return request.respond({ status: 403, contentType: 'text/plain', body: 'Signature expired' }).catch(() => {});
      }
      return request.respond({ status: 200, contentType: 'image/svg+xml',
        headers: { 'cache-control': 'no-store' },
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="seagreen"/></svg>' })
        .catch(() => {});
    }
    if (settings.digital?.richEmail && path === '/fixture-inline.png') {
      return request.respond({ status: 200, contentType: 'image/png', body: emailFixtureImage }).catch(() => {});
    }
    if (settings.digital?.whatsappTranscript && path === '/fixture-quote.png') {
      return request.respond({ status: 200, contentType: 'image/png', body: emailFixtureImage }).catch(() => {});
    }
    if (settings.digital?.richMessages && path === '/fixture-structured.png') {
      return request.respond({ status: 200, contentType: 'image/png', body: emailFixtureImage }).catch(() => {});
    }
    if (settings.digital?.richMessages && path === '/fixture-history-video.webm') {
      return request.respond({ status: 200, contentType: 'video/webm', body: fixtureVideo }).catch(() => {});
    }
    if (settings.digital?.viberMessages && path === '/fixture-viber.png') {
      return request.respond({ status: 200, contentType: 'image/png', body: emailFixtureImage }).catch(() => {});
    }
    if (settings.digital?.viberMessages && path === '/fixture-viber.webm') {
      return request.respond({ status: 200, contentType: 'video/webm', body: fixtureVideo }).catch(() => {});
    }
    if (settings.digital?.viberMessages && path === '/fixture-viber.pdf') {
      return request.respond({ status: 200, contentType: 'application/pdf', body: 'Viber document fixture' }).catch(() => {});
    }
    const downloads = settings.digital?.attachments;
    const asset = downloads?.assets[path];
    if (asset) {
      downloads.hits.push(url.href);
      const failed = asset.failures > 0;
      if (failed) asset.failures--;
      if (asset.gate) await asset.gate;
      return request.respond({ status: failed ? 503 : 200, contentType: 'application/octet-stream', body: asset.bytes,
        headers: { 'access-control-allow-origin': '*', 'content-disposition': 'attachment; filename="storage-key.bin"' } })
        .catch(() => {}).finally(() => { asset.responded = true; });
    }
    if (settings.digital?.carouselMessages && path === '/fixture-carousel.png') {
      return request.respond({ status: 200, contentType: 'image/png', body: emailFixtureImage }).catch(() => {});
    }
    if (settings.digital?.carouselMessages && path === '/fixture-carousel.webm') {
      return request.respond({ status: 200, contentType: 'video/webm', body: fixtureVideo }).catch(() => {});
    }
    if (settings.customerActions && path.startsWith('/customer-action-file/')) {
      settings.customerActions.mediaHits.push(request.url());
      return request.respond({ status: 200, contentType: 'application/octet-stream',
        headers: { 'access-control-allow-origin': '*' }, body: `Fixture bytes: ${path}` }).catch(() => {});
    }
    const audio = settings.digital?.audioMessages;
    if (audio?.files[path]) {
      audio.mediaHits.push(url.href);
      const sample = audio.files[path];
      const headers = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range || '');
      if (range) {
        const start = Number(range[1]);
        const end = Math.min(range[2] ? Number(range[2]) : sample.bytes.length - 1, sample.bytes.length - 1);
        headers['content-range'] = `bytes ${start}-${end}/${sample.bytes.length}`;
        return request.respond({ status: 206, contentType: sample.type, body: sample.bytes.subarray(start, end + 1),
          headers }).catch(() => {});
      }
      return request.respond({ status: 200, contentType: sample.type, body: sample.bytes, headers }).catch(() => {});
    }
    if (request.method() !== 'OPTIONS') requests.push({ path, origin: url.origin, url: url.href, token, body, multipart,
      method: request.method(), language: request.headers().lang });
    let status = 200;
    let result = { code: 500 };
    if (path === '/gw/v1/omni/ag/chat/ticket' && request.method() === 'POST') {
      if (settings.ticketFailures > 0) {
        settings.ticketFailures--;
        status = 503;
      } else if (!headers.authorization) {
        status = 401;
      } else {
        const count = requests.filter(row => row.path === path && row.method === 'POST').length;
        result = { ticket: count.toString(16).padStart(64, '0') };
      }
    }
    if (path.endsWith('/captcha/start_image_verify')) result = { code: 0, data: { key: 'test' } };
    if (path.endsWith('/user/contact_verification')) result = { code: 0, data: { is_exist: true } };
    if (path.endsWith('/sso_config/is_exist')) result = { code: 0, data: true };
    if (path.endsWith('/user/login')) {
      result = { code: 0, data: { token: body?.loginMethod === 1 ? settings.phoneToken : 'email-legacy' } };
      if (body?.email === 'mfa@example.invalid' && settings.mfa) result = settings.mfa.login;
    }
    if (settings.mfa && path.includes('/user/mfa/login/')) {
      result = settings.mfa.respond(path, body);
    }
    if (path.endsWith('/user/is_login')) {
      if (settings.sessionGate) await settings.sessionGate;
      if (token === 'expired') status = 401;
      else if (settings.sessionError) status = 503;
      else result = {
        code: 0, data: {
          userInfo: {
            id: token, defaultTenantId: settings.activeTeam || 'synthetic',
            useNewSystem: token?.endsWith('-omni') || (settings.legacyTeams && settings.activeTeam === 'omni-team') ? 1 : 0,
            ...(settings.legacyTeams && {
              nickname: 'Legacy fixture agent', email: 'legacy@example.invalid',
              tenantName: settings.legacyTeams.find(row => row.tenant_id === (settings.activeTeam || 'synthetic'))?.tenant_name,
              systemRoles: [{ system_id: 5, role_name: 'Administrator' }],
            }),
            ...(settings.hostAcknowledgements && { tenantNickName: 'Synthetic team' }),
            ...(settings.agentDirectory && { enableAgentInternalCall: settings.agentDirectory.enabled }),
          },
          voiceSeat: !(settings.legacyTeams && settings.activeTeam === 'omni-team') &&
            token !== 'digital-omni' && !token?.startsWith('customer-test-'),
          textSeat: !(settings.voiceAcw?.voiceOnly && token === 'voice-omni'),
        }
      };
    }
    if (path.endsWith('/webCall/register')) result = { code: 407, msg: 'Synthetic no seat' };
    if (path.endsWith('/ccCountry/v/allForMe') && settings.countryGate) {
      await settings.countryGate;
      status = 401;
      result = { code: 401 };
    }
    if (path.endsWith('/user/logout') || path.endsWith('/login/notice') || path.endsWith('/user/switch_language'))
      result = { code: 0 };
    if (settings.hostLogout && path.endsWith('/user/logout')) {
      const { gate, code, status: httpStatus } = settings.hostLogout;
      if (gate) await gate;
      status = httpStatus || 200;
      result = { code };
    }
    if (settings.hostAcknowledgements && path === '/gw/v1/omni/admin/log-reports') {
      status = settings.hostAcknowledgements.status || 200;
      result = { code: settings.hostAcknowledgements.code ?? 0 };
    }
    if (settings.omniSettings && token === 'voice-omni') {
      if (path.endsWith('/tenant/tenantsInSwitch')) result = {
        code: 0, data: [
          { tenant_id: 'synthetic', company_name: 'First fixture team' },
          { tenant_id: 'second-team', company_name: 'Second fixture team' },
        ]
      };
      if (path.endsWith('/user/switch_tenant') && request.method() === 'PUT' && body?.tenant_id === 'second-team') {
        await settings.teamSwitchGate;
        if (!settings.rejectTeamSwitch) {
          settings.requestedTeam = body.tenant_id;
          result = { code: 0 };
        }
      }
      if (path.endsWith('/gw/v1/omni/ag/auth/refresh') && request.method() === 'POST' && settings.requestedTeam) {
        settings.refreshAttempts = (settings.refreshAttempts || 0) + 1;
        if (settings.refreshAttempts > (settings.failRefreshCount ?? 1)) {
          settings.activeTeam = settings.requestedTeam;
          result = { code: 0 };
        }
      }
      if (path.endsWith('/getEndPointDataList')) result = {
        code: 0, data: {
          email: 'voice@example.invalid', sipNum: '1001', groupNo: '2001', userEndPointName: 'Fixture node one',
          webCallRegisters: [1, 2].map(index => ({
            name: `Fixture node ${index === 1 ? 'one' : 'two'}`,
            url: `wss://probe-${index}.local.invalid/sip`, domain: `probe-${index}.local.invalid`, utcDate: 'synthetic'
          })),
        }
      };
    }
    if (settings.legacyTeams && token === 'fixture-legacy-voice') {
      if (path.endsWith('/tenant/tenantsInSwitch')) result = { code: 0, data: settings.legacyTeams };
      if (path.endsWith('/user/switch_tenant') && request.method() === 'PUT' &&
          settings.legacyTeams.some(row => row.tenant_id === body?.tenant_id)) {
        await settings.teamSwitchGate;
        if (!settings.rejectTeamSwitch) {
          settings.requestedTeam = body.tenant_id;
          result = { code: 0 };
        }
      }
      if (path.endsWith('/gw/v1/omni/ag/auth/refresh') && settings.requestedTeam && !settings.rejectTeamRefresh) {
        settings.activeTeam = settings.requestedTeam;
        result = { code: 0 };
      }
    }
    if (settings.legacyVoice && token === 'fixture-legacy-voice') {
      const legacy = {
        '/cc/api/fs/webCall/register': {
          domain: 'legacy.local.invalid', url: 'wss://legacy.local.invalid/sip', sipNum: '1001',
          email: 'legacy@example.invalid', utcDate: 'fixture', groupNo: '2001', callMonitorInterval: 30,
        },
        '/cc/api/fs/asm/ws/getEndpoint': { asmIp: '127.0.0.1', asmPort: 443 },
        '/cc/api/ccDidNumber/v/myUsefulNumber': [{ routerId: '31', routerName: 'Fixture', type: 1 }],
        '/cc/api/ccDidNumber/v1/myUsefulDidNumber': [],
        '/cc/api/callcentre/cc/tasklist': { taskDataList: [] },
        '/cc/api/ccCountry/v/allForMe': [],
        '/cc/api/ccConfig/v1/infoMap': {},
        '/cc/api/ccConfig/v1/queryDesensitization': { encryptType: 0, type: 0 },
      };
      if (Object.hasOwn(legacy, path)) result = { code: 0, data: legacy[path] };
      if (path === '/cc/api/fs/asm/ws/ticket' && request.method() === 'POST') {
        const tickets = settings.legacyAsmTickets;
        if (tickets.failures > 0) {
          tickets.failures--;
          status = 503;
        } else {
          const ticket = '00000000-0000-4000-8000-' + String(tickets.issued.length + 1).padStart(12, '0');
          tickets.issued.push(ticket);
          result = { code: 0, data: { ticket } };
        }
      }
    }
    if (settings.voice && token === 'voice-omni') {
      const voice = {
        '/gw/v1/omni/admin/agents/register': {
          domain: 'voice.local.invalid', url: 'wss://voice.local.invalid/sip',
          sip_number: '1001', email: 'voice@example.invalid', utc_date: 'synthetic', group_no: '2001',
        },
        '/gw/v1/omni/admin/agents/me': {
          skillsets: [{ id: '21', name: 'Voice skill' }],
          work_mode: body?.work_mode || 'auto-in'
        },
        '/gw/v1/omni/admin/agents/routings': [{ id: '31', name: 'Synthetic route' }],
        '/gw/v1/omni/admin/agents/did-numbers': [{ id: '41', number: '12025550101', type: 0 }],
        '/gw/v1/omni/admin/skillsets/21': {
          id: '21', name: 'Synthetic skill', channel_type: ['voice'], router_ids: ['31'],
          nx_line_enable: 1, number_ids: ['41'],
        },
        '/gw/v1/omni/admin/skillsets': { records: [{ id: '21', name: 'Synthetic skill' }] },
        '/gw/v1/omni/admin/countries/me': [{ id: '1', code: '1', iso_2: 'US' }],
        '/gw/v1/omni/admin/not-ready-codes/bundle': [
          { status: 'READY', name: 'Ready', status_reason_codes: [{ code: 67, name: 'Ready' }] },
          { status: 'NOT_READY', name: 'Not ready', status_reason_codes: [{ code: 66, name: 'Meeting with the support team' }] },
        ],
        '/gw/v1/omni/admin/tenants': { auto_answer: false, satisfaction_ivr_mode: 'disabled', scheduled_callback: !!settings.callbacks },
        '/gw/v1/omni/cs/contexts/browser-fixture': { data: { flow: settings.context } },
        '/cc/api/fs/ccConfig/v1/queryDesensitization': { encryptType: 0, type: 0 },
        '/cc/api/ccConfig/v1/queryDesensitization': { encryptType: 0, type: 0 },
      };
      if (Object.hasOwn(voice, path)) result = { code: 0, data: voice[path] };
      if (settings.workMode && path === '/gw/v1/omni/admin/agents/me') {
        const modes = settings.workMode;
        if (request.method() === 'GET') {
          result.data.work_mode = modes.saved;
        } else if (request.method() === 'PATCH') {
          const next = modes.nextSave;
          modes.nextSave = null;
          await next?.gate;
          if (next?.response) result = next.response;
          else {
            modes.saved = body.work_mode;
            result = { code: 0, data: { work_mode: modes.saved } };
          }
        }
      }
      if (settings.hostCallAck && path === '/cc/api/fs/ccConfig/v1/queryDesensitization') {
        await settings.hostCallAck.gate;
        if (settings.hostCallAck.reject) result = { code: 500 };
      }
      if (settings.hostVoiceConfig && path === '/cc/api/ccConfig/v1/queryDesensitization') {
        await settings.hostVoiceConfig.privacyGate;
      }
      if (settings.hostAgentStatus && path.endsWith('/not-ready-codes/bundle')) {
        await settings.hostAgentStatus.directoryGate;
        status = settings.hostAgentStatus.directoryHttpStatus || 200;
        result = settings.hostAgentStatus.directoryReply || { code: 0, data: settings.hostAgentStatus.directory };
      }
      if ((settings.hostAgentStatus || settings.voiceAcw) && path.endsWith('/user/switch_online_status')) {
        await settings.voiceAcw?.syncGate;
        result = { code: 0 };
      }
      if (settings.callbacks) {
        if (path.endsWith('/timeZone')) result = { code: 0, data: [
          { id: 105, time_zone: 'UTC+08:00', area: 'Fixture default · Beijing, Chongqing, Hong Kong SAR, Urumqi, Singapore, Kuala Lumpur' },
          { id: 1, time_zone: 'UTC-05:00', area: 'Fixture west' },
        ] };
        if (path.endsWith('/cbm/tasks')) {
          const taskId = url.searchParams.get('_id');
          if (request.method() === 'GET') {
            const task = settings.callbacks.find(item => item.task_id === taskId);
            result = { code: 0, data: { records: task ? [{ ...task, comment: `Details for ${taskId}`,
              ...(taskId === 'reassigned' && { assignment: { assigned_agent_id: 'other-seat' } }),
            }] : [] } };
          } else if (request.method() === 'POST') result = { code: 0, data: { _id: 'created-unassigned' } };
          else if (request.method() === 'DELETE') {
            result = { code: settings.cancelFailed ? 0 : 500 };
            settings.cancelFailed = true;
          }
        }
        if (path.endsWith('/cbm/tasks/update')) {
          result = { code: settings.completionFailed ? 0 : 500 };
          settings.completionFailed = true;
        }
        if (path === '/cc/api/ccConfig/v1/queryDesensitization' && settings.denyDial) result = { code: 500 };
      }
      if (path.endsWith('/agents/register') && settings.otherDevice) result = { code: 409 };
      if (path.endsWith('/contexts/browser-fixture') && settings.contextGate) await settings.contextGate;
    }
    if (settings.voiceLifecycle && token === 'voice-omni') {
      if (path === '/gw/v1/omni/rq/cdr') result = { code: 0, data: { items: [] } };
      if (path === '/gw/v1/omni/admin/agents') result = { code: 0, data: { records: [
        { id: 'self-record', user_id: 'voice-omni', nick_name: 'Current Fixture' },
        { id: 'consult-record', user_id: 'consult-agent', nick_name: 'Consult Fixture', sip_number: '1002' },
      ] } };
      if (path === '/gw/v1/omni/admin/agents/routings') result.data.push({ id: '32', name: 'Backup route' });
      if (path === '/gw/v1/omni/admin/skillsets/21') result.data.router_ids.push('32');
      if (path.endsWith('/cs/transcripts/lifecycle-main')) result = { code: 0, data: { transcripts: [{
        method: 'member-join', message_type: 'event', message_id: 'voice-joined', channel: 'voice',
        conversation_id: 'lifecycle-main', create_time: Date.now(), message: { name: 'Voice Fixture', role: 'visitor' },
      }] } };
      if (path.endsWith('/cs/transcripts/lifecycle-fused')) result = { code: 0, data: { transcripts: [] } };
      if (decodeURIComponent(path).endsWith('/cs/transcripts/echo:9196-fixture')) result = settings.echoTranscript.failed
        ? { code: 500 } : { code: 0, data: { transcripts: [] } };
      if (path.endsWith('/sensitive-words/check')) result = { code: 0, data: { blocked: false } };
    }
    if (settings.agentDirectory && path === '/gw/v1/omni/admin/agents' && url.searchParams.has('size')) {
      result = settings.agentDirectory.fail ? { code: 500 } : { code: 0, data: { records: [
        { id: 'offline', user_name: 'offline@example.invalid', nick_name: 'Offline seat', online: false,
          extension_number: '601', sip_number: 'SIP_601' },
        { id: 'online', user_name: 'online@example.invalid', nick_name: 'Online seat', online: '1',
          extension_number: '602', sip_number: 'SIP_602', skillsets: [{ name: 'Finance' }] },
      ] } };
    }
    if (settings.voiceAcw && token === 'voice-omni' && path.includes('/cs/transcripts/acw-fixture-')) {
      result = { code: 0, data: { transcripts: [] } };
    }
    if (settings.whatsappCalling && token === 'voice-omni') {
      const wa = settings.whatsappCalling;
      if (path === '/gw/v1/omni/admin/whatsapps/12025550177/sessions') {
        result = { code: 0, data: { reply: wa.open, remaining_time: wa.open ? 3600 : 0, calling_enabled: 1,
          calling_reply: wa.granted && url.searchParams.get('customer_phone') === wa.phone ? 1 : 0,
          expiration_timestamp: Math.floor(Date.now() / 1000) + 3600 } };
      }
      const customer = {
        '/gw/v1/omni/admin/customer-fields': [{ name: 'whats_app_phone', is_display: true,
          effective_permissions: { visible: true, readable: wa.readable } }],
        '/gw/v1/omni/admin/skillsets/21/customer-display-config': { source: 'profile', fields: [
          { definition: { id: 'whats_app_phone', name: 'whats_app_phone',
            effective_permissions: { visible: true, readable: wa.profileReadable } } },
        ] },
        '/admin/cdp/customer/list': { items: [{ id: 'whatsapp-customer', tenant_id: 'synthetic',
          whats_app_phone: wa.phone, sms_phone: '12025550166' }] },
        '/admin/saas_plat/basic_settings': { salt_status: 1, role_need_desensitize: true },
        '/gw/v1/omni/cs/transcripts/wa-calling': { transcripts: [] },
      };
      if (Object.hasOwn(customer, path)) result = { code: 0, data: customer[path] };
    }
    if (settings.digital && (token === 'digital-omni' || token?.startsWith('customer-test-') ||
      ((settings.customerActions || settings.hostLogout || settings.hostVoiceConfig) && token === 'voice-omni'))) {
      const customerRole = settings.digital.customerRoles?.[token];
      const caseId = url.searchParams.get('conversation_id') || path.split('/').at(-1);
      const template = {
        id: 'approved-follow-up', meta_template_id: 'fixture-meta', waba_id: 'fixture-waba',
        name: 'Follow up', language: 'en', status: 2, content: 'List preview {{1}}'
      };
      const original = {
        message_type: 'text', method: 'send', message_id: 'stored-' + caseId,
        role: 'visitor', conversation_id: caseId, create_time: Date.now() - 500,
        message: { text: caseId === 'history-c' ? 'Archived message' : 'Stored conversation text' },
      };
      const mock = {
        '/gw/v1/omni/admin/agents/me': {
          skillsets: [{ id: '21', name: 'Digital skill' }],
          work_mode: body?.work_mode || 'auto-in'
        },
        '/gw/v1/omni/admin/agents/routings': [],
        '/gw/v1/omni/admin/agents/did-numbers': [],
        '/gw/v1/omni/admin/skillsets/21': { id: '21', channel_type: ['digital'] },
        '/gw/v1/omni/admin/skillsets': { records: [{ id: '31', name: 'Digital transfer team' }] },
        '/gw/v1/omni/admin/agents': { records: [{ id: 'seat-record', user_id: 'transfer-user', nick_name: 'Transfer Agent' }] },
        '/gw/v1/omni/ag/survey-links': { k: 'fixture-survey-key' },
        '/gw/v1/omni/admin/digital/settings': { message_flashing: 1 },
        '/gw/v1/omni/admin/digital/user-settings': {
          id: 'fixture-faq-settings', enable_faq_autocomplete: !!settings.digital.faqEnabled,
        },
        '/home/api/faqTenantLanguage': [{ language_id: 1, language_name: 'English' }],
        '/home/api/faqGroup': [{ id: 2, group_name: 'Orders', group_size: 1 }],
        '/gw/v1/omni/admin/tenants': { auto_answer: false },
        '/gw/v1/omni/rq/conversation/history': { total: 1, conversations: [settings.digital.history] },
        '/gw/v1/omni/rq/conversation/history/transcripts': {
          transcripts: caseId === 'history-c' ? settings.digital.historyLayoutRows || [original] : [original],
        },
        '/gw/v1/omni/cs/transcripts': { transcripts: url.searchParams.has('message_id') ? [
          { ...original, id: 'customer-older-1', message: { text: 'Earlier customer transcript' } },
        ] : [
          ...Array.from({ length: 27 }, (_, i) => ({ ...original, id: `customer-first-${i}`, message: { text: `Archived message ${i}` } })),
          { id: 'customer-start', method: 'visitor-contact', message_type: 'event', create_time_display: '2026-11-20 15:52:56' },
          { ...original, id: 'customer-history-message', message: { text: 'Customer transcript text' } },
          { ...original, id: 'customer-agent-message', role: 'agent', message: { text: 'Agent transcript text' } },
        ] },
        '/gw/v1/omni/cs/transcripts/active-c': {
          transcripts: settings.digital.latestMessage ?
            [original, settings.digital.latestMessage] : [original]
        },
        '/gw/v1/omni/cs/transcripts/email-c': {
          transcripts: [{
            ...original, message_type: 'email',
            channel: 'email', message: {
              id: 'incoming-email-1', subject: 'Incoming email',
              from: { address: 'visitor@example.invalid' }
            }
          }]
        },
        '/gw/v1/omni/cs/transcripts/whatsapp-c': {
          transcripts: [{
            ...original, message_type: 'template',
            channel: 'whatsapp', whatsAppTemplate: { components: [
              { type: 'BODY', text: 'Stored template {{1}}' },
              { type: 'BUTTONS', buttons: [{ type: 'FLOW', flow_id: 'fixture-template', text: 'Template Flow' }] },
            ] }
          }, ...['fixture-interactive', ''].map((id, index) => ({
            ...original, message_id: `fixture-flow-${index}`, message_type: 'interactive', channel: 'whatsapp',
            message: { original: { interactive: { type: 'flow', body: { text: 'Complete a form' }, action: {
              parameters: { flow_id: id, flow_token: 'synthetic-not-an-id', flow_cta: id ? 'Interactive Flow' : 'Missing Flow' },
            } } } },
          }))]
        },
        '/home/api/flows/fixture-template/preview': { preview: { preview_url: settings.digital.preview } },
        '/home/api/flows/fixture-interactive/preview': { preview: { preview_url: settings.digital.preview } },
        '/gw/v1/omni/admin/whatsapp-templates': {
          total: 3, list: [template,
            { ...template, id: 'foreign-template', name: 'Other account', waba_id: 'other-waba' },
            { ...template, id: 'pending-template', name: 'Pending approval', status: 1 }]
        },
        '/gw/v1/omni/admin/whatsapp-templates/approved-follow-up': {
          ...template, content: 'Full follow-up {{1}}',
          components: [{ type: 'HEADER', format: 'TEXT', text: 'Account update' },
          { type: 'BODY', text: 'Full follow-up {{1}}' }, { type: 'FOOTER', text: 'Support team' },
          { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: 'Confirm' }] }]
        },
        '/home/api/whatsapi/languages': [{ code: 'en', name: 'English' }],
        '/gw/v1/omni/email/messages/incoming-email-1': { text_body: 'Full incoming email body' },
        '/gw/v1/omni/email/messages': { message_id: 'fixture-email-1' },
        '/gw/v1/omni/admin/emails': { list: [{ email: 'agent@example.invalid' }] },
        '/gw/v1/omni/rq/cdr': {
          items: [{
            conversation_id: caseId, customer_id: 'customer-1',
            tenant_id: 'synthetic', wrap_up_tag: [], remark: ''
          }]
        },
        '/gw/v1/omni/admin/tags': { list: [{ id: 'tag-1', name: 'Follow up' }] },
        '/gw/v1/omni/admin/customer-fields': customerRole?.fields || [
          {
            id: 'full_name', name: 'full_name', label: 'Full name', is_display: true, is_preset: true,
            effective_permissions: { visible: true, readable: true, writable: true }
          },
        ],
        '/gw/v1/omni/admin/skillsets/21/customer-display-config': customerRole?.profile || { source: 'global', fields: null },
        '/admin/cdp/customer/list': {
          total: 1, items: [customerRole?.record || {
            id: 'customer-1', tenant_id: 'synthetic',
            full_name: 'Synthetic Customer', desensitize: 0
          }]
        },
        '/admin/cdp/customer/my_list': { total: 0, items: [] },
        '/admin/cdp/customer/updateCustomerForChat': {},
        '/gw/v1/omni/toolkit/sensitive-words/check': {},
      };
      if (Object.hasOwn(mock, path) && ((!settings.hostLogout && !settings.hostVoiceConfig) || result.code !== 0)) {
        result = { code: 0, data: mock[path] };
      }
      const ownerOptions = settings.customerActions?.ownerOptions;
      if (ownerOptions && path === '/gw/v1/omni/admin/agents' && url.searchParams.has('keyword')) {
        const keyword = url.searchParams.get('keyword').toLowerCase();
        const records = ownerOptions.records.filter(agent => agent.nick_name.toLowerCase().includes(keyword));
        result = { code: 0, data: { records } };
        if (ownerOptions.failures > 0) {
          ownerOptions.failures--;
          result = { code: 500 };
        }
      }
      if (ownerOptions && path === '/admin/cdp/customer/updateCustomerForChat' &&
          Object.hasOwn(body || {}, 'seat_user_id')) {
        const owner = ownerOptions.records.find(agent => String(agent.user_id) === String(body.seat_user_id));
        if (owner || body.seat_user_id === 0) {
          customerRole.record.seat_user_id = owner?.user_id ?? 0;
          customerRole.record.belong_seat_user = owner?.nick_name ?? '';
        } else {
          result = { code: 400 };
        }
      }
      if (ownerOptions && path === '/admin/cdp/customer' && request.method() === 'POST') {
        result = { code: 0, data: 'created-customer' };
      }
      const scrollFixture = settings.digital.conversationScroll;
      if (scrollFixture && path === '/gw/v1/omni/rq/conversation/history') {
        const page = Number(url.searchParams.get('page'));
        const pageSize = Number(url.searchParams.get('page_size'));
        const initialSize = settings.digital.shortHistoryPage || pageSize;
        const offset = page === 1 ? 0 : initialSize + (page - 2) * pageSize;
        const size = page === 1 ? initialSize : pageSize;
        result = { code: 0, data: { total: scrollFixture.length, conversations: scrollFixture.slice(offset, offset + size) } };
      }
      if (scrollFixture && path.startsWith('/gw/v1/omni/cs/transcripts/scroll-')) {
        result = { code: 0, data: { transcripts: [original] } };
      }
      if (path === '/admin/cdp/customer/updateCustomerForChat' && settings.digital.customerWriteFailure) {
        result = { code: 500 };
      }
      const sms = settings.digital.sms;
      if (sms) {
        if (path.startsWith('/gw/v1/omni/cs/transcripts/sms-')) {
          result = { code: 0, data: { transcripts: [{ ...original, method: 'member-join', message_type: 'event',
            role: 'agent', message: { name: 'Omni agent' } }] } };
        }
        const fields = ['sms_phone', 'email'].map(name => ({ name, is_display: true,
          effective_permissions: { visible: true, readable: true, writable: false } }));
        if (path.endsWith('/admin/customer-fields')) result = { code: 0, data: fields };
        if (path.endsWith('/skillsets/22/customer-display-config')) {
          result = { code: 0, data: { source: 'profile', fields: fields.map(field => ({ definition: {
            ...field, effective_permissions: { ...field.effective_permissions, readable: field.name === 'email' },
          } })) } };
        }
        if (path === '/admin/cdp/customer/list' && sms.records[body?.customer_ids?.[0]]) {
          const record = sms.records[body.customer_ids[0]];
          if (sms.profileGate?.id === record.id) await sms.profileGate.ready;
          result = { code: 0, data: { items: [record], total: 1 } };
        }
        if (path.endsWith('/admin/sms-templates')) {
          result = sms.templateCount++ === 0 ? { code: 500 } : { code: 0, data: { list: sms.templates } };
        }
        if (path.endsWith('/do/sms/messages')) {
          result = sms.sendCount++ === 0 ? { code: 500 } : { code: 0, data: { message_id: 'fixture-sms' } };
        }
      }
      if (path.endsWith('/toolkit/sensitive-words/check') && settings.composerChords) {
        if (body?.content === 'Draft from a closed view') await settings.composerChords.pendingCheck;
        result = { code: 0, data: { enabled: true, revision: 'chords-fixture', matches: [],
          blocked: body?.content === 'Blocked draft' } };
      }
      const reconnect = settings.digital.reconnect;
      if (reconnect && path.endsWith('/toolkit/sensitive-words/check') && body?.content === reconnect.draftText) {
        await reconnect.draftGate;
      }
      if (reconnect && path.endsWith('/cs/transcripts/active-c')) {
        const cursor = url.searchParams.get('message_id') || '';
        result = reconnect.failure ? { code: 500 } : { code: 0, data: {
          transcripts: cursor ? reconnect.pages[cursor] || [] : reconnect.pages.latest || [original],
        } };
      }
      if (/\/gw\/v1\/omni\/admin\/whatsapps\/[^/]+\/sessions$/.test(path)) {
        const open = settings.digital.whatsappVoice?.open !== false;
        result = { code: 0, data: { reply: open, remaining_time: open ? 3600 : 0 } };
        const account = path.split('/').at(-2);
        const validity = settings.digital.whatsappWindow?.[account];
        if (validity) {
          const { gate, reply, remaining, failure } = validity;
          if (gate) await gate;
          result = failure ? { code: 500 } : { code: 0, data: { reply, remaining_time: remaining } };
        }
      }
      if (settings.digital.whatsappVoice && path === '/gw/v1/omni/ag/upload' && multipart && request.method() === 'POST')
        result = { code: 0, data: { media_id: 'fixture-voice-media' } };
      const files = settings.digital.composerFiles;
      const reads = settings.digital.readReceipts;
      const transcriptConversation = path.startsWith('/gw/v1/omni/cs/transcripts/') && path.split('/').at(-1);
      if (reads && Object.hasOwn(reads.rows, transcriptConversation)) {
        if (reads.gates[transcriptConversation]) await reads.gates[transcriptConversation];
        result = { code: 0, data: { transcripts: reads.rows[transcriptConversation] } };
      }
      if (files && /\/cs\/transcripts\/composer-file-/.test(path)) result = { code: 0, data: { transcripts: [] } };
      if (files && path.endsWith('/conversation/history/transcripts')) result = { code: 0, data: { transcripts: files.historyRows } };
      if (files && path === '/gw/v1/omni/ag/upload' && multipart && request.method() === 'POST') {
        const index = ++files.uploads;
        if (files.gate) await files.gate;
        result = index === 1 ? { code: 500 } : { code: 0, data: {
          media_id: `composer-upload-${index}`, url: `https://nxlink.nxcloud.com/fixture-upload-${index}`,
        } };
      }
      if (settings.digital.assistantHistory && path.endsWith('/conversation/history/transcripts'))
        result = { code: 0, data: { transcripts: [original, settings.digital.assistantHistory] } };
      if (settings.digital.whatsappTranscript) {
        const transcript = settings.digital.whatsappTranscript;
        if (path.endsWith('/cs/transcripts/wa-quote-active')) {
          result = { code: 0, data: { transcripts: url.searchParams.get('message_id') ? transcript.older : transcript.first } };
        }
        if (path.endsWith('/conversation/history/transcripts')) {
          result = { code: 0, data: { transcripts: transcript.history } };
        }
        if (path === '/home/api/media/getMediaUrl' && url.searchParams.get('media_id') === 'quote-thumb') {
          result = { code: 0, data: { url: `${url.origin}/fixture-quote.png` } };
        }
      }
      if (settings.digital.richMessages) {
        if (path.endsWith('/cs/transcripts/rich-message-c') || path === '/gw/v1/omni/cs/transcripts') {
          result = { code: 0, data: { transcripts: settings.digital.richMessages } };
        }
        if (path.endsWith('/conversation/history/transcripts')) {
          result = { code: 0, data: { transcripts: settings.digital.richMessages.map(row => ({
            ...row, conversation_id: caseId,
          })) } };
        }
        if (path === '/home/api/media/getMediaUrl' &&
          ['structured-header', 'legacy-template-header'].includes(url.searchParams.get('media_id'))) {
          result = { code: 0, data: { url: `${url.origin}/fixture-structured.png` } };
        }
      }
      if (settings.digital.viberMessages) {
        const viber = settings.digital.viberMessages;
        if (path.endsWith('/cs/transcripts/viber-rich-c') || path === '/gw/v1/omni/cs/transcripts') {
          result = { code: 0, data: { transcripts: viber.rows } };
        }
        if (path.endsWith('/conversation/history/transcripts')) {
          result = { code: 0, data: { transcripts: viber.historyRows } };
        }
        if (path === '/home/api/media/getUrlByMediaId') {
          const mediaId = url.searchParams.get('media_id');
          if (['viber-image', 'viber-image-file', 'viber-video'].includes(mediaId)) {
            result = { code: 0, data: { url: `${url.origin}/fixture-viber.${mediaId === 'viber-video' ? 'webm' : 'png'}` } };
          }
          if (mediaId === 'viber-document') result = { code: 0, data: { url: `${url.origin}/fixture-viber.pdf` } };
        }
      }
      if (settings.digital.carouselMessages) {
        const carousel = settings.digital.carouselMessages;
        if (path.endsWith('/cs/transcripts/carousel-c') || path === '/gw/v1/omni/cs/transcripts') {
          result = { code: 0, data: { transcripts: carousel.rows } };
        }
        if (path.endsWith('/conversation/history/transcripts')) {
          result = { code: 0, data: { transcripts: carousel.historyRows } };
        }
        if (path === '/home/api/media/getMediaUrl') {
          const id = url.searchParams.get('media_id');
          if (['carousel-image', 'carousel-video'].includes(id)) {
            result = { code: 0, data: { url: `${url.origin}/fixture-carousel.${id === 'carousel-image' ? 'png' : 'webm'}` } };
          }
        }
        if (/\/home\/api\/flows\/carousel-(one|two|three)\/preview$/.test(path)) {
          if (carousel.previewGate) await carousel.previewGate;
          result = { code: 0, data: { preview: { preview_url: carousel.previewUrl } } };
        }
      }
      if (audio) {
        if (path.endsWith('/cs/transcripts/audio-c')) result = { code: 0, data: { transcripts: audio.activeRows } };
        if (path.endsWith('/conversation/history/transcripts') || path === '/gw/v1/omni/cs/transcripts') {
          result = { code: 0, data: { transcripts: audio.historyRows } };
        }
        if (path.endsWith('/media/getMediaUrl') && url.searchParams.get('media_id') === 'historical-amr') {
          result = { code: 0, data: { url: `${url.origin}/fixture-amr?signature=one%2Btwo&order=b%2Fa` } };
        }
      }
      if (downloads) {
        if (path.endsWith('/cs/transcripts/download-active')) result = { code: 0, data: { transcripts: downloads.activeRows } };
        if (path.endsWith('/conversation/history/transcripts')) result = { code: 0, data: { transcripts: downloads.historyRows } };
        if (path === '/gw/v1/omni/cs/transcripts') result = { code: 0, data: { transcripts: downloads.customerRows } };
        if (path.endsWith('/email/messages/download-incoming-email')) result = { code: 0, data: downloads.mailDetail };
        if (path.endsWith('/media/getMediaUrl') && url.searchParams.get('media_id') === 'chat-download-id') {
          downloads.chatLookupCount++;
          result = { code: 0, data: { url: `${url.origin}/fixture-download/chat?signature=one%2Btwo&attempt=${downloads.chatLookupCount}` } };
        }
      }
      if (previews) {
        if (path.endsWith('/cs/transcripts/preview-active')) result = { code: 0, data: { transcripts: previews.activeRows } };
        if (path.endsWith('/conversation/history/transcripts')) result = { code: 0, data: { transcripts: previews.historyRows } };
        if (path === '/gw/v1/omni/cs/transcripts') result = { code: 0, data: { transcripts: previews.customerRows } };
        if (path.endsWith('/media/getMediaUrl') && url.searchParams.get('media_id') === 'preview-history-id') {
          result = { code: 0, data: { url: previews.historyUrl } };
        }
        if (path.endsWith('/media/getMediaUrl') && url.searchParams.get('media_id') === 'preview-active-id') {
          result = { code: 0, data: { url: previews.activeUrl } };
        }
      }
      const contextCard = settings.digital.contextCard;
      if (contextCard && Object.hasOwn(contextCard.responses, path)) {
        if (contextCard.gates[path]) await contextCard.gates[path];
        if (contextCard.failures[path]) {
          contextCard.failures[path]--;
          status = 503;
        } else {
          result = { code: 0, data: contextCard.responses[path] };
        }
      }
      if (settings.digital.richEmail) {
        const email = settings.digital.richEmail;
        if (path.endsWith('/conversation/history/transcripts') && caseId === 'email-history') {
          result = { code: 0, data: { transcripts: [{ ...original, message_type: 'email', channel: 'email',
            message: { id: 'incoming-email-1', subject: 'Incoming email', from: { address: 'visitor@example.invalid' } },
          }] } };
        }
        if (path.endsWith('/email/messages/incoming-email-1')) {
          result = { code: 0, data: { subject: 'Incoming email', from: { address: 'visitor@example.invalid' },
            to: [{ address: 'agent@example.invalid' }], internal_date: '2026-11-30 08:30:00',
            html_body: '<p><strong>Original formatted body</strong></p><div onclick="void(0)">Original text</div>' +
              '<script>void(0)</script><a href="javascript:void(0)">Invalid link</a>',
            attachments: [{ file_name: 'original-file.txt', storage_key: 'original-storage' }],
          } };
        }
        if (path === '/gw/v1/omni/ag/upload' && multipart && request.method() === 'POST') {
          email.uploadCount = (email.uploadCount || 0) + 1;
          result = { code: 0, data: { id: 'email-attachment-' + email.uploadCount } };
        }
        if (path === '/home/api/media/upload' && multipart && request.method() === 'POST')
          result = { code: 0, data: { url: 'https://nxlink.nxcloud.com/fixture-inline.png' } };
        if (path === '/gw/v1/omni/email/attachments' && request.method() === 'DELETE')
          result = { code: 0 };
      }
      if (path === '/gw/v1/omni/ag/survey-links' && body?.survey_template_id === 'survey-error') result = { code: 500 };
      if (path === '/gw/v1/omni/admin/digital/user-settings' && request.method() === 'PUT') {
        settings.digital.faqEnabled = body?.enable_faq_autocomplete;
      }
      if (path === '/home/api/faq' && request.method() === 'GET') {
        const query = url.searchParams.get('content') || '';
        const match = ['shipping', 'order'].some(keyword => query.toLowerCase().includes(keyword));
        result = { code: 0, total: match ? 1 : 0, list: match ? [{ id: 10, question: 'Shipping status',
          content: 'Your order ships tomorrow.', language_id: 1, group_id: 2, media_infos: [{ id: 'faq-image-1' }],
        }] : [] };
        if (settings.faqDirect) result = { code: 0, total: settings.faqDirect.entries.length,
          list: settings.faqDirect.entries };
      }
      if (settings.faqDirect && path.endsWith('/toolkit/sensitive-words/check') &&
          body?.content === settings.faqDirect.gatedText) await settings.faqDirect.gate;
      if (request.method() === 'GET' && path.endsWith('/flows/fixture-template/preview') && !settings.digital.previewFailed) {
        settings.digital.previewFailed = true;
        result = { code: 0, data: { preview: { preview_url: 'javascript:void(0)' } } };
      }
      if (settings.translation) {
        const state = settings.translation;
        const translationPath = '/gw/v1/omni/toolkit/translation';
        const preference = language => ({ language, source: 'preference' });
        if (path === '/gw/v1/omni/admin/tenants')
          result = { code: 0, data: { real_time_translation: true, default_translation_language: state.defaultLanguage || 'en' } };
        if (path === translationPath + '/languages')
          result = { code: 0, data: { languages: [{ language: 'en', name: 'English' }, { language: 'es', name: 'Spanish' },
            ...(state.defaultLanguage === 'zh' ? [{ language: 'zh', name: '中文（简体）' }] : [])] } };
        if (path === translationPath + '/runtime-state')
          result = { code: 0, data: { policy_enabled: true, session_enabled: state.automatic,
            agent_language: state.agentLanguage ? preference(state.agentLanguage) : { language: 'zh', source: 'tenant_default' },
            customer_language: url.searchParams.has('customer_id') ? preference(state.customerLanguage) : null } };
        if (path === translationPath + '/session-state' && body) {
          state.automatic = body.enabled;
          result = { code: 0, data: { enabled: body.enabled } };
        }
        if (path === translationPath + '/preferences/me/language' && body) {
          state.agentLanguage = body.language;
          result = { code: 0, data: preference(body.language) };
        }
        if (path === translationPath + '/preferences/customers/customer-1/language' && body) {
          state.customerLanguage = body.language;
          result = { code: 0, data: preference(body.language) };
        }
        if (path === translationPath + '/inbound-results/batch' && body) {
          result = { code: 0, data: { results: body.items.map(item => ({ ...item, found: true,
            translated_content: 'Recovered ' + item.message_id, target_language: 'en' })) } };
        }
        if (path === translationPath + '/operations/text' && body) {
          const value = { operation_id: body.operation_id, target_language: body.target_language,
            source_language: 'en', outcome: 'succeeded', translated_content: 'Translated ' + body.content };
          const explicit = body.purpose === 'explicit';
          result = (state.failNextSend && body.purpose === 'translate_and_send') || (explicit && state.failNextExplicit)
            ? { code: 25010 } : { code: 0, data: value };
          if (explicit) state.failNextExplicit = false;
          if (body.purpose === 'translate_and_send') state.failNextSend = false;
        }
      }
    }
    if (settings.customerActions && token === 'voice-omni') {
      const fixture = settings.customerActions;
      if (path === '/cc/api/ccConfig/v1/queryDesensitization' && fixture.privacyGate) await fixture.privacyGate;
      if (path.endsWith('/basic_settings')) result = { code: 0, data: { salt_key: 'fixture' } };
      if (path === '/gw/v1/omni/admin/skillsets/21') result = { code: 0, data: {
        id: '21', name: 'Synthetic skill', channel_type: ['voice', 'digital'], router_ids: ['31'], nx_line_enable: 1,
      } };
      if (path.endsWith('/agents/routings')) result = { code: 0, data: [{ id: '31', name: 'Synthetic route' }] };
      if (path.endsWith('/agents/did-numbers')) result = { code: 0, data: [{ id: '41', number: '12025550101', type: 0 }] };
      if (path === '/gw/v1/omni/cs/transcripts') result = { code: 0, data: { transcripts: fixture.rows } };
      if (path === '/gw/v1/omni/email/messages/customer-fixture-email') result = { code: 0, data: {
        subject: 'Customer fixture mail', text_body: 'Mail with attachment',
        attachments: [{ file_name: 'Original mail.txt', url: fixture.url(url.origin, 'email') }],
      } };
      if (path.endsWith('/media/getMediaUrl') || path.endsWith('/media/getUrlByMediaId')) {
        result = { code: 0, data: { url: fixture.url(url.origin, url.searchParams.get('media_id')) } };
      }
    }
    return request.respond({
      status: request.method() === 'OPTIONS' ? 204 : status,
      contentType: 'application/json',
      headers: {
        'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT,GET,PATCH,POST,DELETE,OPTIONS',
        'access-control-allow-headers': '*'
      },
      body: request.method() === 'OPTIONS' ? '' : JSON.stringify(result),
    }).catch(() => { });
  });
}

async function checkLoginPaths({ browser, popup, popupUrl, options, customer, post, matches }) {
  const requests = [];
  const settings = {};
  await mockPlatform(popup, requests, settings);
  const loginPath = endpoint => '/admin/saas_plat/user/' + endpoint;
  const registerPath = '/cc/api/fs/webCall/register';
  const calls = path => requests.filter(request => request.path === path);
  const count = async (kind, code) => (await matches(customer, kind))
    .filter(row => code == null || row.data.content?.code === code).length;
  const token = () => popup.evaluate(() => localStorage.getItem('iframe_token'));
  const omni = '[data-workbench="omni"]';
  const login = '.mobile-box-login';
  const popupBounds = page => page.evaluate(async () => {
    const { width, height } = await chrome.windows.getCurrent();
    return { width, height };
  });
  const legacyBounds = await popupBounds(popup);
  const legacyContent = await popup.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const logoutOmni = async () => {
    await popup.$eval('[data-navigation="settings"]', button => button.click());
    await popup.waitForSelector('.settings-page .sign-out');
    await popup.$eval('.settings-page .sign-out', button => button.click());
    await popup.waitForSelector('.settings-page .ant-modal .ant-btn-primary', { visible: true });
    await popup.$eval('.settings-page .ant-modal .ant-btn-primary', button => button.click());
    await popup.waitForSelector(login);
  };
  const logoutLegacy = async () => {
    const before = await count('logout');
    await popup.$eval('.mobile-tab .mobile-list:last-child', button => button.click());
    await popup.waitForSelector('.logoutBtn', { visible: true });
    await popup.$eval('.logoutBtn', button => button.click());
    await popup.waitForSelector('.loginout .ant-btn-primary', { visible: true });
    await popup.$eval('.loginout .ant-btn-primary', button => button.click());
    await popup.waitForSelector(login);
    await until(async () => await count('logout') === before + 1, 'legacy logout');
    assert.equal(await token(), null);
  };

  await post(customer, { type: 'login', message: { type: 'invalid-init', content: {} } });
  await sleep(150);
  assert.equal(calls(loginPath('login')).length, 0);
  assert.equal(calls(loginPath('is_login')).length, 0);

  let unblockSession;
  settings.sessionGate = new Promise(resolve => { unblockSession = resolve; });
  const existsBefore = await count('agentExists', 2);
  await post(customer, {
    type: 'login', message: {
      type: 'init', content: {
        email: 'agent@example.invalid', password: 'Testing2026', service: 8, loginMethod: '0',
      }
    }
  });
  await until(() => calls(loginPath('is_login')).length === 1, 'web credential session probe');
  assert.equal(calls(registerPath).length, 0);
  assert.equal(await popup.$(omni), null);
  assert.equal(calls(loginPath('login'))[0].body.deviceType, 'Browser Extension');
  assert.equal(calls(loginPath('login'))[0].body.loginMethod, 0);
  assert.equal(calls(loginPath('login'))[0].origin, 'https://idn.nxlink.ai');
  assert.equal(calls(loginPath('is_login'))[0].origin, 'https://idn.nxlink.ai');
  const deviceId = calls(loginPath('login'))[0].body.deviceUniqueIdentification;
  unblockSession();
  settings.sessionGate = null;
  await until(async () => await count('agentExists', 2) === existsBefore + 1, 'legacy no-seat reply');
  assert.equal(await token(), 'email-legacy');
  assert.deepEqual(await popupBounds(popup), legacyBounds);
  assert.equal(calls(registerPath).length, 1);
  await until(async () => await count('loginstatus') === 1, 'legacy no-seat loginstatus');
  const noSeat = (await matches(customer, 'agentExists')).at(-1);
  const loginStatus = (await matches(customer, 'loginstatus'))[0];
  assert.ok(noSeat.sequence < loginStatus.sequence);
  assert.ok(!popup.url().includes('email-legacy'));

  const hangupBefore = await count('customizedHangupCode', 1);
  const childFrame = await customer.evaluateHandle(() => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    return frame;
  });
  const child = await childFrame.asElement().contentFrame();
  const postFromFrame = data => child.evaluate(data => parent.postMessage(data, '*'), data);
  await postFromFrame({ type: 'hangupConfig', content: { callId: 'synthetic-id', hangupType: 1 } });
  await until(async () => await count('customizedHangupCode', 1) === hangupBefore + 1, 'legacy iframe hangup reply');

  function recordCallMessages() {
    window.callCommands = [];
    window.hangupCommands = [];
    chrome.runtime.onMessage.addListener(message => {
      if (message.active === 'BackToPop_Call') window.callCommands.push(message.info.content);
      if (message.active === 'BackToPop_hangup') window.hangupCommands.push(message.info.content);
    });
  }
  await popup.evaluate(recordCallMessages);
  await popup.evaluateOnNewDocument(recordCallMessages);
  const callOut = {
    type: 'callOut', message: {
      type: 'callOut', content: {
        caller: '', callee: 2025550100, countryCode: '1', orderId: 'startup-test', params: '{}',
      }
    },
  };
  await post(customer, callOut);
  await until(() => popup.evaluate(() => window.callCommands.length === 1), 'normalized legacy call delivery');
  assert.deepEqual(await popup.evaluate(() => window.callCommands), [{
    caller: '', callee: '2025550100', countryCode: '1', orderId: 'startup-test', params: '{}',
    newcallee: '12025550100', origincallee: '2025550100', isExtended: true,
  }]);
  const probes = calls(loginPath('is_login')).length;
  let releaseRestore;
  settings.sessionGate = new Promise(resolve => { releaseRestore = resolve; });
  await popup.reload();
  await until(() => calls(loginPath('is_login')).length === probes + 1, 'restored legacy token check');
  await postFromFrame({ type: 'hangupConfig', content: { callId: 'call-before-ready', hangupType: 1 } });
  await until(() => popup.evaluate(() => window.hangupCommands.some(hangup => hangup.callId === 'call-before-ready')),
    'legacy hangup reaches the restoring workbench');
  assert.equal(await count('customizedHangupCode', 1), hangupBefore + 1);
  await postFromFrame(callOut);
  await sleep(250);
  await customer.reload();
  await customer.waitForSelector('.NXL_floating_button');
  assert.equal(await popup.evaluate(() => window.callCommands.length), 0);
  assert.equal(calls(registerPath).length, 1);
  releaseRestore();
  settings.sessionGate = null;
  await until(() => popup.evaluate(() => window.callCommands.length === 1), 'queued legacy call survives source reload');
  await until(async () => await count('customizedHangupCode', 1) === 1,
    'legacy hangup receives a single validation callback after restore');
  await until(() => calls(registerPath).length === 2, 'restored CC registration');
  await sleep(150);
  assert.equal(await popup.evaluate(() => window.callCommands.length), 1);
  await logoutLegacy();

  assert.equal(await popup.$('.box-right-tab button, .phoneInput, input[inputmode="numeric"]'), null);
  assert.ok(await popup.$('.box-right-tab .active.border-right'));
  await popup.locator('input[placeholder*="email" i]').fill('form@example.invalid');
  await popup.type('input[type="password"]', 'Testing2026');
  await popup.click('.submitLogin');
  await until(() => calls(registerPath).length === 3, 'email form reaches legacy');
  assert.equal(calls(loginPath('login'))[1].body.email, 'form@example.invalid');
  await logoutLegacy();

  // The shipped legacy template hides phone inputs. Exercise its existing component submit path.
  const submitPhone = () => popup.evaluate(async () => {
    const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router;
    const form = router.currentRoute.value.matched.at(-1).instances.default;
    form.childLogin();
    await form.$nextTick();
    form.formState.phone = '2025550100';
    form.formState.password = 'Testing2026';
    await form.$nextTick();
    await form.submitLogin();
  });
  settings.phoneToken = 'phone-legacy';
  await submitPhone();
  await until(() => calls(registerPath).length === 4, 'phone login reaches legacy');
  assert.equal(await token(), 'phone-legacy');
  assert.equal(calls(loginPath('login'))[2].body.phone, '862025550100');
  assert.equal(calls(loginPath('login'))[2].body.deviceUniqueIdentification, deviceId);
  await logoutLegacy();

  settings.phoneToken = 'phone-omni';
  await submitPhone();
  await popup.waitForSelector(omni);
  assert.equal(calls(loginPath('login'))[3].body.phone, '862025550100');
  assert.equal(calls(loginPath('login'))[3].body.deviceUniqueIdentification, deviceId);
  assert.equal(calls(registerPath).length, 4, 'Omni did not start CC registration');

  const resumesBefore = calls(loginPath('is_login')).length;
  settings.sessionError = true;
  await popup.reload();
  await popup.waitForSelector('.ant-alert-error');
  assert.equal(await token(), 'phone-omni');
  assert.equal(await popup.$(omni), null);
  settings.sessionError = false;
  await popup.click('.ant-alert-error button');
  await popup.waitForSelector(omni);
  assert.equal(calls(loginPath('is_login')).length, resumesBefore + 2);
  assert.equal(calls(registerPath).length, 4);

  const omniLogoutBefore = await count('logout');
  await logoutOmni();
  await until(async () => await count('logout') === omniLogoutBefore + 1, 'Omni logout');
  assert.equal(await token(), null);
  assert.equal(calls(loginPath('logout')).at(-1).token, 'phone-omni');

  await popup.evaluate(async () => {
    const region = 'https://chl-nxlink.nxcloud.com';
    localStorage.setItem('serviceAddress', region);
    await chrome.storage.local.set({ serviceAddress: region });
  });
  await popup.click('.google_btn');
  await popup.waitForSelector('.toBack', { visible: true });
  await popup.click('.toBack');
  await popup.waitForSelector(login);
  await post(customer, { type: 'login', message: { type: 'init', content: { service: 2, loginMethod: '1' } } });
  await popup.waitForSelector('.iframe_google_content input');
  await popup.type('.iframe_google_content input', 'synthetic-domain');
  const closeBeforeSso = await count('extensionClose');
  let providerUrl;
  const provider = browser.waitForTarget(target => {
    if (!target.url().startsWith('https://chl-nxlink.nxcloud.com/admin/saas_plat/sso/login?')) return false;
    providerUrl = new URL(target.url());
    return true;
  });
  await popup.click('.iframe_google_content .submitLogin');
  const providerTarget = await provider;
  const providerPage = await providerTarget.page();
  assert.equal(providerUrl.searchParams.get('device_unique_identification'), deviceId);
  assert.equal(providerUrl.searchParams.get('redirect_url'), popupUrl + '#/iframe_redirect');
  assert.equal(providerUrl.searchParams.has('pairingId'), false);
  assert.equal(await popup.$('.pairing'), null);
  const redirect = popupUrl + '#/iframe_redirect?loginType=2&isFrame=1&token=';
  const unrelated = await browser.newPage();
  await unrelated.goto(redirect + 'unrelated-legacy');
  await sleep(150);
  assert.equal(await token(), null);

  try { await providerPage.goto(redirect + 'sso-legacy'); }
  catch (error) { if (!providerPage.isClosed() && !String(error).includes('ERR_ABORTED')) throw error; }
  await until(() => calls(registerPath).length === 5, 'Google SSO reaches legacy');
  assert.equal(await token(), 'sso-legacy');
  assert.equal(await popup.$(omni), null);
  assert.equal(await popup.evaluate(() => localStorage.getItem('extension_login_method')), 'sso');
  assert.ok(!popup.url().includes('sso-legacy'));
  assert.equal(calls(loginPath('is_login')).at(-1).origin, 'https://chl-nxlink.nxcloud.com');
  assert.ok(requests.every(request => !request.path.includes('/sso/pairing') && !request.path.includes('/user/mfa/')));
  await unrelated.close();
  await customer.bringToFront();
  await sleep(150);
  assert.equal(await count('extensionClose'), closeBeforeSso);

  const expiredBefore = await count('tokenInvalid');
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'expired'));
  await popup.reload();
  await popup.waitForSelector(login);
  await until(async () => await count('tokenInvalid') === expiredBefore + 1, 'expired token reply');
  assert.equal(await token(), null);
  assert.equal(calls(registerPath).length, 5);
  const countriesBefore = calls('/cc/api/ccCountry/v/allForMe').length;
  const retryCount = calls(loginPath('is_login')).length;
  const loginCount = calls(loginPath('login')).length;
  let releaseExpiry;
  settings.sessionGate = new Promise(resolve => { releaseExpiry = resolve; });
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'expired'));
  await popup.reload();
  await until(() => calls(loginPath('is_login')).length === retryCount + 1, 'expired restore in progress');
  const expiredHangups = await count('customizedHangupCode');
  await post(customer, { type: 'hangupConfig', content: { callId: 'expired-session-call', hangupType: 1 } });
  await until(() => popup.evaluate(() => window.hangupCommands.some(hangup => hangup.callId === 'expired-session-call')),
    'hangup reaches the expired session while it is still restoring');
  await post(customer, {
    type: 'login', message: {
      type: 'init', content: {
        email: 'retry@example.invalid', password: 'Testing2026', service: 3,
      }
    }
  });
  await sleep(150);
  let releaseLegacyCountry;
  settings.countryGate = new Promise(resolve => { releaseLegacyCountry = resolve; });
  releaseExpiry();
  settings.sessionGate = null;
  await until(() => calls(loginPath('login')).length === loginCount + 1, 'single init survives expired restore');
  await until(() => calls(registerPath).length === 6, 'second web login reaches legacy');
  assert.equal(await token(), 'email-legacy');
  assert.equal(await count('customizedHangupCode'), expiredHangups, 'the new login does not receive the stale hangup');
  assert.equal(calls(loginPath('login')).at(-1).origin, 'https://idn.nxlink.ai');
  await until(() => calls('/cc/api/ccCountry/v/allForMe').length === countriesBefore + 1,
    'legacy request starts');
  await options.evaluate(() => localStorage.setItem('iframe_token', 'replacement-omni'));
  await popup.waitForSelector(omni);
  releaseLegacyCountry();
  settings.countryGate = null;
  await sleep(200);
  assert.equal(await token(), 'replacement-omni', 'late legacy error leaves the new identity active');
  assert.equal(calls(registerPath).length, 6);

  const closeCount = await count('extensionClose');
  const ownerTarget = popup.target();
  const ownerWindow = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
  await options.evaluate(id => chrome.windows.remove(id), ownerWindow);
  await until(async () => await count('extensionClose') === closeCount + 1, 'authenticated close');
  assert.equal(await options.evaluate(() => localStorage.getItem('iframe_token')), 'replacement-omni');
  const nextWindow = browser.waitForTarget(target =>
    target !== ownerTarget && target.url().startsWith(popupUrl));
  await customer.click('.NXL_floating_button');
  popup = await (await nextWindow).page();
  await mockPlatform(popup, requests, settings);
  await popup.waitForSelector(omni + ', .ant-alert-error');
  if (await popup.$('.ant-alert-error')) {
    // The first request can precede interception on a newly created window.
    await popup.click('.ant-alert-error button');
  }
  await popup.waitForSelector(omni);
  assert.equal(await token(), 'replacement-omni');
  assert.equal(calls(registerPath).length, 6);
  const display = await popup.evaluate(() => ({ width: screen.availWidth, height: screen.availHeight }));
  const targetWidth = Math.min(320, display.width - (legacyBounds.width - legacyContent.width));
  const targetHeight = Math.min(640, display.height - (legacyBounds.height - legacyContent.height));
  const contentSize = await until(() => popup.evaluate(({ targetWidth, targetHeight }) =>
    innerWidth >= targetWidth && innerHeight >= targetHeight && { width: innerWidth, height: innerHeight },
    { targetWidth, targetHeight }), 'native Omni popup content size');
  console.log('Omni popup content size:', contentSize);
  await logoutOmni();
  await until(async () => {
    const bounds = await popupBounds(popup);
    return bounds.width === legacyBounds.width && bounds.height === legacyBounds.height;
  }, 'default popup bounds restored at logout');
  console.log('Legacy popup bounds restored at logout:', await popupBounds(popup));
  const loggedOutTarget = popup.target();
  const closesAfterSignOut = await count('extensionClose');
  const loggedOutWindow = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
  await options.evaluate(id => chrome.windows.remove(id), loggedOutWindow);
  await until(async () => await count('extensionClose') === closesAfterSignOut + 1, 'explicit close after sign-out');
  const afterSignOut = browser.waitForTarget(target =>
    target !== loggedOutTarget && target.url().startsWith(popupUrl));
  await customer.click('.NXL_floating_button');
  popup = await (await afterSignOut).page();
  await popup.waitForSelector(login);
  assert.equal(await token(), null);
  console.log('Legacy email, hidden phone submit path, and Google SSO callback passed, along with Omni split, token restore, expired token, and popup lifecycle.');
  return popup;
}

async function checkPasswordMfa(popup, customer, post) {
  const requests = [];
  const prefix = '/user/mfa/login';
  const enrollId = 'A'.repeat(43);
  const tenantId = 'B'.repeat(43);
  const challenge = (action, challengeId, step) => ({
    action, challengeId, expiresAt: new Date(Date.now() + 60000).toISOString(), completePath: prefix + '/' + step,
  });
  const settings = { mfa: {
    login: { code: 12800, data: challenge('ENROLL_REQUIRED', enrollId, 'enrollment') },
    respond(path, body) {
      if (path.endsWith('/enrollment') && body.challengeId === enrollId) return { code: 0, data: {
        enrollmentId: 'synthetic-enrollment', otpauthUri: 'otpauth://totp/Fixture?secret=JBSWY3DPEHPK3PXP',
      } };
      if (path.endsWith('/enrollment/confirm') && body.challengeId === enrollId && body.enrollmentId === 'synthetic-enrollment') {
        if (body.otp !== '123456') return { code: 12801, message: 'Invalid test code' };
        return { code: 12800, data: { ...challenge('SELECT_TENANT', tenantId, 'tenant'),
          tenants: [{ id: '42', name: 'Test team' }] } };
      }
      if (path.endsWith('/tenant') && body.challengeId === tenantId && body.tenantId === '42')
        return { code: 0, data: { token: 'mfa-account-omni' } };
      return { code: 500 };
    },
  } };
  const token = () => popup.evaluate(() => localStorage.getItem('iframe_token'));
  const submit = () => popup.$eval('.ant-modal form', form => form.requestSubmit());
  await mockPlatform(popup, requests, settings);
  await customer.bringToFront();
  const previousSessionReads = requests.filter(row => row.path.endsWith('/user/is_login')).length;
  await post(customer, { type: 'login', message: { type: 'init', content: {
    email: 'mfa@example.invalid', password: 'Testing2026', service: 3,
  } } });
  await popup.waitForSelector('.mfa-qr canvas');
  await popup.waitForSelector('#mfa-login-otp:not([disabled])');
  assert.equal(await token(), null);
  assert.equal(requests.filter(row => row.path.endsWith('/user/is_login')).length, previousSessionReads);
  await popup.type('#mfa-login-otp', '000000');
  await submit();
  await popup.waitForFunction(() => document.querySelector('.ant-modal [role="alert"]')?.textContent === 'Invalid test code');
  assert.equal(await token(), null);
  await popup.type('#mfa-login-otp', '123456');
  await submit();
  await popup.waitForSelector('#mfa-login-tenant');
  assert.equal(await token(), null);
  assert.equal(requests.filter(row => row.path.endsWith('/user/is_login')).length, previousSessionReads);
  await submit();
  await popup.waitForSelector('[data-workbench="omni"]');
  assert.equal(await token(), 'mfa-account-omni');
  assert.equal(await popup.evaluate(() => localStorage.getItem('extension_login_method')), 'password');
  assert.equal(requests.filter(row => row.path.endsWith('/user/is_login')).length, previousSessionReads + 1);
  assert.ok(requests.every(row => !row.path.endsWith('/webCall/register')));
  console.log('Password MFA verified authenticator setup, incorrect-code retry, team selection, no pre-MFA session and Omni split.');
}

function installTestVoiceTransport() {
  const signals = { omni: [], sip: [], asm: [], asmConnections: [], socketPaths: [], lifecycle: [], chatHandshakes: [] };
  window.voiceSignals = signals;
  class FakeWebSocket extends EventTarget {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    constructor(url, protocol) {
      super();
      this.url = String(url);
      signals.socketPaths.push(new URL(this.url).pathname);
      signals.lifecycle.push(['create', this.url]);
      this.protocol = protocol || '';
      this.readyState = 0;
      setTimeout(() => {
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
        this.onopen?.();
      }, 0);
      if (this.url.includes('/gw/v1/omni/ag/chat')) {
        signals.connection = this;
        signals.chatHandshakes.push({ url: this.url, protocols: protocol });
      }
      if (this.url.includes('/cc/asm/websocket')) signals.asmConnections.push(this);
    }
    deliver(text) {
      const event = new MessageEvent('message', { data: text });
      this.dispatchEvent(event);
      this.onmessage?.(event);
    }
    send(data) {
      const text = String(data);
      if (this.url.includes('/cc/asm/websocket')) {
        signals.asm.push(JSON.parse(text));
        return;
      }
      if (this.url.includes('/gw/v1/omni/ag/chat')) {
        if (text === 'pong') return;
        const frame = JSON.parse(text);
        if (signals.rejectNextAgentStatus && frame.method === 'agent-status' && frame.message?.status === 'READY') {
          signals.rejectNextAgentStatus = false;
          throw Error('Fixture rejected READY write');
        }
        if (signals.rejectNextSnapshot && frame.method === 'get-current-conversations') {
          signals.rejectNextSnapshot = false;
          throw Error('Fixture rejected snapshot write');
        }
        if (signals.rejectNextEmail && frame.method === 'send' && frame.message_type === 'email') {
          signals.rejectNextEmail = false;
          throw Error('Fixture rejected email write');
        }
        if (signals.rejectNextVoiceReply && frame.method === 'send' && frame.message_type === 'audio') {
          signals.rejectNextVoiceReply = false;
          throw Error('Fixture rejected voice reply write');
        }
        const rejection = signals.rejectChatWrite;
        if (rejection && frame.method === 'send' && frame.message_type === rejection.type &&
            (frame.message?.media_id || frame.message?.text) === rejection.content) {
          signals.rejectChatWrite = null;
          throw Error('Fixture rejected chat write');
        }
        if (signals.rejectNextRemark && frame.method === 'update-agent-cdr' &&
            Object.hasOwn(frame.message?.cdr?.attributes ?? {}, 'remark')) {
          signals.rejectNextRemark = false;
          throw Error('Fixture rejected summary write');
        }
        if (signals.rejectNextMark && frame.method === 'update-agent-cdr' &&
            Object.hasOwn(frame.message?.cdr?.attributes ?? {}, 'marked')) {
          signals.rejectNextMark = false;
          throw Error('Fixture rejected mark write');
        }
        if (signals.rejectNextVoiceSurvey && frame.method === 'contact-control' && frame.message?.destination_type === 'IVR') {
          signals.rejectNextVoiceSurvey = false;
          throw Error('Fixture rejected survey transfer write');
        }
        signals.omni.push(frame);
        if (signals.unknownNextTransfer && frame.method === 'contact-control' && frame.message?.command === 'TRANSFER') {
          signals.unknownNextTransfer = false;
          throw Error('Fixture interrupted after recording the transfer write');
        }
        return;
      }
      const lines = text.split('\r\n');
      const method = lines[0].split(' ')[0];
      if (!['REGISTER', 'INVITE', 'ACK', 'CANCEL'].includes(method)) return;
      signals.sip.push(text);
      if (method === 'ACK') return;
      const get = name => lines.find(line => line.toLowerCase().startsWith(name + ':'));
      const to = get('to');
      const contact = get('contact');
      const reply = status => this.deliver([
        'SIP/2.0 ' + status,
        get('via'), get('from'), /;tag=/.test(to) ? to : to + ';tag=fixture',
        get('call-id'), get('cseq'),
        method === 'REGISTER' && contact,
        method === 'REGISTER' && 'Expires: 3600',
        'Content-Length: 0', '', '',
      ].filter(value => value !== false && value !== undefined).join('\r\n'));
      const legacy = this.url.includes('legacy.local.invalid');
      if (legacy && method === 'REGISTER' && !signals.legacyRegisterReleased) {
        signals.releaseLegacyRegister = () => {
          signals.legacyRegisterReleased = true;
          setTimeout(() => reply('200 OK'), 30);
        };
        return;
      }
      if ((legacy || signals.holdOmniInvite) && method === 'INVITE') {
        signals[legacy ? 'endLegacyInvite' : 'endOmniInvite'] = () => reply('487 Request Terminated');
        setTimeout(() => {
          if (!legacy) {
            signals.ringingOmniInvite = text;
            if (signals.resumeFixtureDialog) {
              const { order, dialog } = signals.resumeFixtureDialog;
              Object.assign(window.nxwcall, dialog);
              window.nxwcall.myEvents.emit('onProgress');
              signals.ringingFixtureOrder = order;
              signals.resumeFixtureDialog = null;
              return;
            }
          }
          reply('180 Ringing');
        }, 30);
        return;
      }
      setTimeout(() => {
        reply(method === 'INVITE' ? '486 Busy Here' : '200 OK');
        if (method === 'CANCEL') signals[legacy ? 'endLegacyInvite' : 'endOmniInvite']?.();
      }, 30);
    }
    close(code = 1000) {
      this.readyState = 3;
      signals.lifecycle.push(['close', this.url]);
      const event = new CloseEvent('close', { code });
      this.dispatchEvent(event);
      this.onclose?.(event);
    }
  }
  window.WebSocket = FakeWebSocket;
}

async function checkOmniSettings({ popup, customer, matches, post }) {
  const requests = [];
  const settings = { voice: true, omniSettings: true, rejectTeamSwitch: true, failRefreshCount: 2 };
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  const ready = '[data-workbench="omni"][data-phone-status="registered"]';
  await popup.waitForSelector(ready);
  await until(async () => (await matches(customer, 'dialStatus')).some(row => row.data.content?.code === 4),
    'Omni settings fixture is registered');
  const dialCallbacks = (await matches(customer, 'dialStatus')).length;
  const click = selector => popup.$eval(selector, element => element.click());
  await click('[data-navigation="settings"]');
  await click('[data-settings="troubleshooting"]');
  await click('.troubleshooting .problem:nth-of-type(2)');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await click('.line-test .primary');
  const invites = () => popup.evaluate(() => window.voiceSignals.sip.filter(frame => /^INVITE sip:/.test(frame)));
  const request = await until(async () => (await invites())[0], '9196 trial INVITE');
  assert.match(request.split('\r\n')[0], /^INVITE sip:9196@[^ ]+ SIP\/2\.0$/);
  assert.ok(await popup.evaluate(() => window.voiceSignals.lifecycle.some(([action, url]) =>
    action === 'create' && url === 'wss://voice.local.invalid/sip')));
  assert.ok(!/^X-(?:Callee-Country-Code|NXCC-(?:Router-ID|Skillset-ID|Out-Caller-Number)):/mi.test(request),
    'line test uses no manual routing or country headers');
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    sdk.myEvents.emit('onCallAnswered');
    const hangup = sdk.hangupCall;
    window.voiceSignals.restoreHangup = () => { sdk.hangupCall = hangup; };
    sdk.hangupCall = () => { throw new Error('Fixture rejected test hangup'); };
  });
  assert.equal(await popup.$('.active-call'), null, 'the diagnostic answer is isolated from business calls');
  await click('.line-test .stop');
  await popup.waitForSelector('.troubleshooting .error', { visible: true });
  assert.match(await popup.$eval('.troubleshooting .error', node => node.textContent), /Could not end the test call/);
  await popup.waitForSelector('.line-test .stop', { visible: true });
  assert.equal(await popup.$eval('[data-navigation="workbench"]', button => button.disabled), true);
  await popup.evaluate(() => { window.nxwcall.hangupCall = () => {}; });
  await click('.line-test .stop');
  await popup.waitForSelector('.line-test .stop:disabled');
  await popup.evaluate(() => window.nxwcall.myEvents.emit('error', new Error('Fixture async hangup failure')));
  await popup.waitForSelector('.troubleshooting .error', { visible: true });
  assert.match(await popup.$eval('.troubleshooting .error', node => node.textContent), /Could not end the test call/);
  await popup.waitForSelector('.line-test .stop:enabled');
  await popup.evaluate(() => window.voiceSignals.restoreHangup());
  await click('.line-test .stop');
  await popup.waitForSelector('.line-test .stop', { hidden: true });
  assert.equal((await matches(customer, 'dialStatus')).length, dialCallbacks);
  await click('.troubleshooting header button');

  await click('.troubleshooting .problem:nth-of-type(3)');
  await click('.troubleshooting .primary');
  const lifecycle = () => popup.evaluate(() => window.voiceSignals.lifecycle.map(([action, value]) => {
    const url = new URL(value);
    return `${action} ${url.pathname.includes('/omni/ag/chat') ? 'business' : url.hostname}`;
  }));
  await until(async () => (await invites()).length === 2, 'first node sends 9196 INVITE');
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    sdk._report = { mos: 3.8 };
    sdk.myEvents.emit('onCallAnswered');
  });
  await popup.waitForFunction(() => document.querySelector('.endpoint')?.textContent.includes('MOS 3.8'),
    { timeout: 10500 });
  await until(async () => (await invites()).length === 3, 'second node sends 9196 INVITE');
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    sdk.myEvents.emit('onCallAnswered');
    sdk._report = {};
    sdk.myEvents.emit('onCallHangup', '200 OK', { mos: 4.4 });
  });
  await until(async () => (await lifecycle()).includes('close probe-2.local.invalid'), 'both diagnostic nodes close', 12000)
    .catch(async error => {
      const details = await popup.$eval('.troubleshooting .diagnostic-content', element => element.innerText);
      throw new Error(`${error.message}\n${await lifecycle()}\n${details}`);
    });
  await popup.waitForSelector('.network-recommendation');
  assert.deepEqual(await popup.$$eval('.endpoint > span:last-child', entries => entries.map(entry => entry.textContent.trim())),
    ['MOS 3.8', 'MOS 4.4']);
  assert.equal(await popup.$eval('.network-recommendation strong', node => node.textContent), 'Fixture node two');
  assert.equal((await matches(customer, 'dialStatus')).length, dialCallbacks, 'node probes send no business dial phase');
  const beforeRestore = await lifecycle();
  const order = [
    beforeRestore.indexOf('close business'), beforeRestore.indexOf('close voice.local.invalid'),
    beforeRestore.indexOf('create probe-1.local.invalid'), beforeRestore.indexOf('close probe-1.local.invalid'),
    beforeRestore.indexOf('create probe-2.local.invalid'), beforeRestore.indexOf('close probe-2.local.invalid'),
  ];
  assert.ok(order.every(index => index >= 0), JSON.stringify(beforeRestore));
  assert.ok(Math.max(order[0], order[1]) < order[2] && order[2] < order[3] && order[3] < order[4] && order[4] < order[5],
    JSON.stringify(beforeRestore));
  assert.equal(beforeRestore.filter(item => item === 'create business').length, 1);
  await click('.troubleshooting .primary');
  await popup.waitForSelector(ready);
  await until(async () => (await lifecycle()).filter(item => item === 'create business').length === 2,
    'business transport restarts after explicit restoration');

  await click('.troubleshooting header button');
  await click('[data-settings="teams"]');
  await popup.bringToFront();
  const availableTeam = '.iframe-team-drawer .team:not(:disabled)';
  await popup.waitForFunction(selector => {
    const team = document.querySelector(selector);
    if (!team) return false;
    const { x, y, width, height } = team.getBoundingClientRect();
    return team.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  }, {}, availableTeam);
  await popup.click(availableTeam);
  const confirmTeam = '.iframe-team-drawer .confirm:enabled';
  await popup.waitForSelector(confirmTeam);
  const events = () => requests.filter(row => /\/(switch_tenant|auth\/refresh|is_login)$/.test(row.path))
    .map(row => row.path.split('/').at(-1));
  await popup.click(confirmTeam);
  await popup.waitForSelector('.iframe-team-drawer .error', { visible: true });
  assert.deepEqual(events().slice(-1), ['switch_tenant'], 'a rejected team switch does not start reauthentication');
  assert.equal(await popup.$eval(ready, element => element.inert), false);

  let releaseSwitch;
  settings.rejectTeamSwitch = false;
  settings.teamSwitchGate = new Promise(resolve => { releaseSwitch = resolve; });
  await popup.click(confirmTeam);
  await until(() => events().filter(event => event === 'switch_tenant').length === 2, 'confirmed switch is pending');
  assert.equal(await popup.$eval(ready, element => element.inert), true);
  await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    callee: '2025550100', countryCode: '1', orderId: 'team-switch-old-tenant',
  } } });
  await sleep(350);
  assert.equal((await invites()).length, 3, 'no new INVITE while a team switch is pending');
  releaseSwitch();
  await popup.waitForSelector('.ant-alert-error');
  assert.equal(await popup.$('[data-workbench]'), null);
  assert.deepEqual(events().slice(-2), ['switch_tenant', 'refresh']);
  await click('.ant-alert-error button');
  await until(() => settings.refreshAttempts === 2, 'manual reauthentication retries the checkpoint');
  await popup.waitForSelector('.ant-alert-error');
  assert.equal(await popup.$('[data-workbench]'), null);
  await popup.reload();
  await popup.waitForSelector(ready);
  assert.deepEqual(events().slice(-5), ['switch_tenant', 'refresh', 'refresh', 'refresh', 'is_login']);
  assert.equal(events().filter(event => event === 'switch_tenant').length, 2, 'neither auth retry resubmits the team switch');
  await until(() => popup.evaluate(() => window.voiceSignals.omni.some(frame => frame.tenant_id === 'second-team')),
    'Omni runtime uses the confirmed team');
  console.log('Omni settings: isolated 9196 answer and retryable hangup, node MOS and recommendation, team-switch guard, manual reauthentication and restore on reopening passed.');
}

async function checkHostVoiceConfig({ popup, customer, other, post, matches, settings, requests }) {
  const config = (page, patch) => post(page, { type: 'userCustomConfig', content: patch });
  const dial = '.phone-header .quick-action:not(.notification-action)';
  const field = '.customer-profile [data-field="sms_phone"] .field-call';
  const sipInvites = () => popup.evaluate(() => window.voiceSignals.sip.filter(row => row.startsWith('INVITE ')));
  const waitButton = (selector, disabled) => popup.waitForSelector(selector +
    (disabled ? ':disabled' : ':not(:disabled)'), { visible: true });
  const waitTone = enabled => popup.waitForFunction(value => Boolean(window.nxwcall?.playTone & 0x20) === value, {}, enabled);
  const privacyRequests = () => requests.filter(row => row.path === '/cc/api/ccConfig/v1/queryDesensitization').length;
  const click = selector => popup.$eval(selector, node => node.click());
  await waitButton(dial, false);
  await waitTone(false);
  assert.equal(await popup.evaluate(() => window.nxwcall.config.playTone), 0x1df,
    'the active page configuration is available when the SDK starts');
  assert.equal(await popup.evaluate(() => window.nxwcall.playTone & ~0x20), 0x1df);
  await click(dial);
  await popup.waitForSelector('.dial-sheet', { visible: true });
  await config(customer, { dialDisabled: true });
  await waitButton(dial, true);
  await popup.waitForSelector('.dial-sheet', { hidden: true });
  await waitTone(false);

  await config(other, { offlineDisable: false, dialDisabled: false });
  await other.bringToFront();
  await waitButton(dial, false);
  await waitTone(true);
  await customer.bringToFront();
  await waitButton(dial, true);
  await waitTone(false);
  const registerRequests = requests.filter(row => row.path.endsWith('/agents/register')).length;
  await config(customer, { offlineDisable: false, dialDisabled: 'false' });
  await waitTone(true);
  assert.equal(await popup.$eval(dial, button => button.disabled), true, 'a non-boolean patch does not clear the manual dial restriction');
  await config(customer, { offlineDisable: true });
  await waitTone(false);
  assert.equal(requests.filter(row => row.path.endsWith('/agents/register')).length, registerRequests,
    'changing the offline tone keeps the existing registration');

  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await openOmniInfo(popup);
  await waitButton(field, false);
  const originalRequests = privacyRequests();
  settings.denyDial = false;
  let releasePrivacy;
  settings.hostVoiceConfig.privacyGate = new Promise(resolve => { releasePrivacy = resolve; });
  await click(field);
  await until(() => privacyRequests() === originalRequests + 1, 'customer callback is waiting for number validation');
  await config(customer, { callbackDisabled: true });
  await waitButton(field, true);
  await config(customer, { callbackDisabled: false });
  releasePrivacy();
  settings.hostVoiceConfig.privacyGate = null;
  await waitButton(field, false);
  assert.deepEqual(await sipInvites(), [], 'the revoked in-flight callback cannot dial after the flag is re-enabled');
  settings.denyDial = true;
  await config(customer, { callbackDisabled: true });
  await waitButton(field, true);
  assert.equal(await popup.$eval(field, button => button.disabled), true);
  await click('.chat-heading .workbench-back-button');
  await waitButton(dial, true);
  await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    callee: '2025550110', countryCode: '1', orderId: 'host-dial-with-restrictions',
  } } });
  const ended = await until(async () => (await matches(customer, 'dialStatus')).find(({ data }) =>
    data.content?.code === 5 && data.content.orderId === 'host-dial-with-restrictions'), 'host callOut completes with both switches on');
  assert.equal(ended.data.content.direction, 1);
  assert.ok((await sipInvites()).some(frame => /^INVITE sip:12025550110@/.test(frame)));
  await popup.evaluate(() => { window.voiceSignals.sip.length = 0; });
  await waitTone(false);
  console.log('Omni host voice switches, per-document partial settings, live tone, in-flight customer callback cancellation and host callOut passed.');
}

async function checkCallbackTasks(popup, host) {
  const entries = ['cancel', 'dial', 'expired', 'reassigned'].map((id, i) => ({ task_id: id, type: 'callback',
    phone_number: `+1202555010${i}`, status: id === 'expired' ? 'expired' : 'assigned',
    schedule_time: '2099-06-01 14:00:00', timezone: 'UTC+08:00', skillset_name: 'Synthetic skill' }));
  const settings = { voice: true, callbacks: entries, denyDial: true };
  if (host) {
    settings.hostVoiceConfig = {};
    settings.digital = { customerRoles: { 'voice-omni': {
      fields: [{ id: 'sms_phone', name: 'sms_phone', label: 'Phone', is_display: true, is_preset: true,
        effective_permissions: { visible: true, readable: true, writable: false } }],
      record: { id: 'callback-customer', tenant_id: 'synthetic', full_name: 'Callback source',
        desensitize: 0, sms_phone: '+12025550109', smsCallPhone: '2025550109', sms_phone_home: 'US' },
    } } };
    await host.customer.bringToFront();
    await host.post(host.customer, { type: 'userCustomConfig', content: { offlineDisable: true } });
  }
  const requests = [];
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  const emit = frame => popup.evaluate(payload => window.voiceSignals.connection.deliver(JSON.stringify(payload)), frame);
  const conversations = [{ conversation_id: 'callback-source', channel: 'digital', sub_channel: 'webchat',
    customer_id: 'callback-customer', customer_name: 'Callback source', skillset_id: '21', skillset_name: 'Synthetic skill',
    phone_number: '+12025550109', original_callid: 'original-call' }];
  const snapshot = tasks => emit({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations, tasks } });
  const click = selector => popup.$eval(selector, node => node.click());
  const writes = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'task-close'));
  const invites = () => popup.evaluate(() => window.voiceSignals.sip.filter(row => row.startsWith('INVITE ')));
  await snapshot([]);
  if (host) await checkHostVoiceConfig({ popup, settings, requests, ...host });
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await popup.setViewport({ width: 256, height: 460 });
  assert.ok(await popup.$eval('.chat-heading', heading => heading.scrollWidth <= heading.clientWidth),
    'callback action fits the compact conversation toolbar');
  await popup.focus('.session-more');
  await popup.keyboard.press('Enter');
  const actionsDrawer = '.omni-actions-drawer.ant-drawer-open';
  await waitForDrawer(popup, actionsDrawer);
  await popup.waitForFunction(selector => document.activeElement?.matches(selector + ' header button'), {}, actionsDrawer);
  const actionsLayout = await popup.$$eval(actionsDrawer + ' .session-action', buttons => buttons.map(button => {
    const icon = button.querySelector('.session-action-icon');
    const rect = icon.getBoundingClientRect();
    return { label: button.textContent.trim(), y: Math.round(rect.y), width: Math.round(rect.width),
      height: Math.round(rect.height), background: getComputedStyle(icon).backgroundColor,
      artwork: !icon.querySelector('img') || icon.querySelector('img').naturalWidth > 0 };
  }));
  assert.deepEqual(actionsLayout.map(item => item.label), ['Transfer', 'Mark', 'Scheduled Callback', 'End Conversation']);
  assert.ok(actionsLayout.every(item => item.y === actionsLayout[0].y && item.width === 40 && item.height === 40 && item.artwork));
  assert.equal(actionsLayout.at(-1).background, 'rgb(239, 69, 76)');
  if (process.env.NXLINK_SMOKE_ACTIONS_SCREENSHOT) {
    await popup.setViewport({ width: 320, height: 640 });
    await waitForDrawer(popup, actionsDrawer);
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_ACTIONS_SCREENSHOT });
    await popup.setViewport({ width: 256, height: 460 });
  }
  const actionTriggerRestored = () => popup.waitForFunction(() => document.activeElement?.matches('.session-more[aria-expanded="false"]'));
  await popup.keyboard.press('Escape');
  await actionTriggerRestored();
  await openOmniActions(popup);
  await popup.mouse.click(12, 110);
  await actionTriggerRestored();
  await openOmniActions(popup);
  await click(actionsDrawer + ' header button');
  await actionTriggerRestored();
  await pressOmniAction(popup, 'Mark');
  await actionTriggerRestored();
  await pressOmniAction(popup, 'Remove mark');
  await actionTriggerRestored();
  assert.deepEqual(await popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'update-agent-cdr' && frame.conversation_id === 'callback-source')
    .map(frame => frame.message.cdr.attributes.marked)), [true, false]);
  await pressOmniAction(popup, 'Scheduled Callback');
  await popup.waitForSelector('.callback-create');
  await until(() => popup.$eval('.callback-create', form => form.textContent.includes('Fixture default')),
    'uses the effective workbench timezone');
  assert.ok(await popup.$eval('.callback-create', form => {
    const content = form.querySelector('.form-content');
    const card = form.querySelector('.form-card');
    const zone = form.querySelector('.ant-select-selection-item');
    const controls = [...card.querySelectorAll('.ant-select')];
    const right = card.getBoundingClientRect().right;
    const rows = [...card.querySelectorAll('.checkbox-row')];
    return content.scrollWidth <= content.clientWidth + 1 && zone.scrollWidth > zone.clientWidth &&
      controls.length === 2 && controls.every(control => control.getBoundingClientRect().right < right) &&
      controls[0].clientWidth === controls[1].clientWidth && rows.length === 2 && rows.every(row => {
        const box = row.querySelector('.ant-checkbox').getBoundingClientRect();
        const text = row.querySelector('.ant-checkbox + span').getBoundingClientRect();
        return Math.abs(text.left - box.right - 8) <= 1;
      });
  }), 'long time zone and checkbox groups fit a 256px popup without horizontal scroll');
  await popup.setViewport({ width: 320, height: 640 });
  await popup.$eval('.callback-create input[type="checkbox"]', control => control.click());
  assert.equal(await popup.$eval('#callback-phone', input => input.value), '+12025550109');
  await popup.locator('#callback-remark').fill('Synthetic appointment');
  await popup.bringToFront();
  await popup.locator('.callback-create .ant-picker input').click();
  const picker = '.omni-filter-dates:not(.ant-picker-dropdown-hidden)';
  const nextMonth = picker + ' .ant-picker-header-next-btn';
  await popup.waitForSelector(nextMonth, { visible: true });
  const monthLabel = await popup.$eval(picker + ' .ant-picker-header-view', node => node.innerText);
  await click(nextMonth);
  const dateSelector = await until(() => popup.$eval(picker, (panel, previous) => {
    if (panel.querySelector('.ant-picker-header-view')?.innerText === previous) return '';
    const date = panel.querySelector('td.ant-picker-cell-in-view:not(.ant-picker-cell-disabled)')?.getAttribute('title');
    return date && `td[title="${date}"]`;
  }, monthLabel), 'callback calendar shows the next month');
  await click(picker + ' ' + dateSelector + ' .ant-picker-cell-inner');
  const pickerOk = picker + ' .ant-picker-ok button:not([disabled])';
  await popup.waitForSelector(pickerOk, { visible: true, timeout: 5000 }).catch(async error => {
    const state = await popup.$$eval('.omni-filter-dates', panels => panels.map(panel => ({
      css: panel.className,
      month: panel.querySelector('.ant-picker-header-view')?.innerText,
      selected: panel.querySelector('.ant-picker-cell-selected')?.getAttribute('title'),
      confirm: panel.querySelector('.ant-picker-ok button')?.outerHTML,
    })));
    throw new Error('Callback calendar could not confirm ' + dateSelector + ': ' + JSON.stringify(state), { cause: error });
  });
  await click(pickerOk);
  const scheduleTime = await popup.$eval('.callback-create .ant-picker input', input => input.value);
  assert.match(scheduleTime, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  await click('.callback-create button[type="submit"]');
  const create = await until(() => requests.find(row => row.path.endsWith('/cbm/tasks') && row.body?.conversation_id === 'callback-source'),
    'callback form sends the actual request');
  assert.deepEqual(create.body, { schedule_time: scheduleTime, timezone: 'UTC+08:00',
    phone_number: '+12025550109', comment: 'Synthetic appointment', sticky_agent: true, skillset_id: '21',
    skillset_name: 'Synthetic skill', perfer_agent: false, original_callid: 'original-call', conversation_id: 'callback-source' });
  await popup.waitForSelector('.callback-create', { hidden: true });
  if (host) console.log('Scheduled callback creation remains available with both dial restrictions enabled.');
  await click('.chat-heading .workbench-back-button');
  assert.equal(await popup.$('.callback-task'), null, 'creation does not invent an assigned task');
  await emit({ message_type: 'event', method: 'task-offered', tenant_id: 'wrong-tenant', message: { task: entries[0] } });
  await emit({ message_type: 'event', method: 'task-offered', tenant_id: 'synthetic', to: 'wrong-seat', message: { task: entries[0] } });
  await emit({ message_type: 'event', method: 'task-offered', tenant_id: 'synthetic',
    message: { agent_id: 'wrong-seat', task: entries[0] } });
  assert.equal(await popup.$('.callback-task'), null, 'foreign task offers are ignored');
  await emit({ message_type: 'event', method: 'task-offered', tenant_id: 'synthetic', to: 'voice-omni', message: { task: entries[0] } });
  await popup.waitForSelector('.callback-task');

  async function openTask(number) {
    await until(() => popup.$$eval('.callback-task', (cards, number) => {
      const task = cards.find(card => card.textContent.includes(number));
      task?.click();
      return !!task;
    }, number), 'assigned callback ' + number);
    await until(() => popup.$eval('.callback-detail', el => el.textContent.includes('Details for ')), 'task details from HTTP');
  }
  await openTask(entries[0].phone_number);
  await click('.callback-detail .cancel-task');
  await popup.waitForSelector('.task-cancel-actions button:not([disabled])');
  await click('.task-cancel-actions button:first-child');
  assert.equal(requests.filter(row => row.path.endsWith('/cbm/tasks') && row.body?._id === 'cancel').length, 0);
  await click('.callback-detail .cancel-task');
  await click('.task-cancel-actions button:last-child');
  await popup.waitForSelector('.task-cancel-error');
  assert.equal((await writes()).length, 0, 'cancel failure does not close the socket task');
  await click('.task-cancel-actions button:last-child');
  await popup.waitForSelector('.callback-detail', { hidden: true });
  assert.deepEqual((await writes()).map(row => row.message.task_id), ['cancel']);

  await snapshot(entries);
  await openTask(entries[2].phone_number);
  assert.ok(await popup.$$eval('.callback-detail footer button', buttons => buttons.every(button => button.disabled)));
  await click('.callback-detail .workbench-back-button');
  await popup.$$eval('.callback-task', (cards, number) => cards.find(card => card.textContent.includes(number)).click(),
    entries[3].phone_number);
  await until(() => popup.$eval('.callback-detail', el => el.textContent.includes('Could not load the callback details.')),
    'reassigned task fails ownership validation');
  assert.ok(await popup.$$eval('.callback-detail footer button', buttons => buttons.every(button => button.disabled)));
  await click('.callback-detail .workbench-back-button');
  await openTask(entries[1].phone_number);
  await popup.waitForSelector('.callback-detail footer button:last-child:not([disabled])');
  await click('.callback-detail footer button:last-child');
  await popup.waitForSelector('.callback-detail footer button:last-child:not([disabled])');
  assert.equal((await invites()).length, 0);
  assert.deepEqual((await writes()).map(row => row.message.task_id), ['cancel']);
  settings.denyDial = false;
  await click('.callback-detail footer button:last-child');
  await until(async () => (await invites()).some(row => /^INVITE sip:12025550101@/i.test(row)), 'SDK dials the callback');
  const invite = (await invites())[0];
  assert.match(invite, /^X-NXCC-Router-ID:\s*31\s*$/im);
  assert.doesNotMatch(invite, /^X-Omni-Call-Conversation-ID:/im);
  await until(() => requests.some(row => row.path.endsWith('/cbm/tasks/update') && row.body?._id === 'dial' && row.body?.status === 'completed'),
    'completion write follows SIP start');
  assert.deepEqual((await writes()).map(row => row.message.task_id), ['cancel', 'dial']);
  await popup.waitForSelector('[data-view="voice"][aria-pressed="true"]');
  await click('[data-view="digital"]');
  await openTask(entries[1].phone_number);
  await until(() => popup.$eval('.callback-detail footer button:last-child', el => el.textContent.trim() === 'Retry status sync' && !el.disabled),
    'failed completion is retryable without redial');
  await click('.callback-detail footer button:last-child');
  await popup.waitForSelector('.callback-detail', { hidden: true });
  assert.equal((await invites()).length, 1);
  assert.equal(requests.filter(row => row.path.endsWith('/cbm/tasks/update')).length, 2);
  console.log('Omni callback creation, assignment offer, details, cancellation, terminal status, SIP dial, and completion retry passed.');
}

function focusEmailReplyStart(popup) {
  return popup.$eval('.email-contenteditable', node => {
    node.focus();
    const range = document.createRange();
    range.selectNodeContents(node.querySelector('p') || node);
    range.collapse(true);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    node.dispatchEvent(new MouseEvent('mouseup'));
  });
}

async function checkWhatsappComposer({ browser, popup, options, customer, popupUrl }) {
  const conversation = { conversation_id: 'whatsapp-c', tenant_id: 'synthetic',
    customer_name: 'WhatsApp composer fixture', channel: 'digital', sub_channel: 'whatsapp,webchat',
    cdpProfile: { id: 'customer-1', whats_app_phone: '12025550178' },
    service_account: '12025550177', user_channel_id: '12025550178', waba_id: 'fixture-waba' };
  const settings = { digital: { whatsappVoice: { open: false } } };
  const requests = [];
  const errors = [];
  popup.on('pageerror', error => errors.push(error.message));
  popup.on('console', entry => {
    if (entry.type() === 'error') errors.push(entry.text());
  });
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluateOnNewDocument(() => {
    window.recordingTracks = [];
    window.voiceUploads = [];
    const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (...args) => {
      const stream = await capture(...args);
      window.recordingTracks.push(...stream.getAudioTracks());
      return stream;
    };
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      const file = body instanceof FormData && body.get('file');
      if (file instanceof File && file.type === 'audio/mpeg') {
        file.slice(0, 8).arrayBuffer().then(bytes => window.voiceUploads.push({
          name: file.name, size: file.size, type: file.type, bytes: [...new Uint8Array(bytes)],
        }));
      }
      return send.call(this, body);
    };
  });
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN')), 'WhatsApp account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  const click = selector => popup.$eval(selector, node => node.click());
  const writes = (type) => popup.evaluate(kind => window.voiceSignals.omni.filter(row =>
    row.method === 'send' && row.message_type === kind), type);
  const editor = '.compose .whatsapp-format-content';
  const formatBar = '.whatsapp-format-toolbar-reveal';
  const formatButton = '.format-action';
  const waitForFormatToolbar = shown => popup.waitForFunction((selector, shown) => {
    const bar = document.querySelector(selector);
    return bar?.getAttribute('aria-hidden') === String(!shown) &&
      (shown ? bar.getBoundingClientRect().height >= 29 : bar.getBoundingClientRect().height === 0);
  }, {}, formatBar, shown);
  const showFormatButton = async () => {
    const rendered = await popup.$eval(formatButton, node => !!node.getClientRects().length &&
      getComputedStyle(node).visibility === 'visible').catch(() => false);
    if (!rendered) await popup.click('.composer-more-trigger');
    await popup.waitForSelector(formatButton + ':enabled', { visible: true });
  };
  const toggleFormatting = async shown => {
    await showFormatButton();
    await popup.click(formatButton);
    await waitForFormatToolbar(shown);
  };
  await emit({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [conversation] } });
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  try {
    await popup.waitForSelector('.voice-reply-action:disabled', { timeout: 5000 });
  } catch (error) {
    const view = await popup.evaluate(() => ({
      heading: document.querySelector('.chat-heading')?.textContent,
      compose: document.querySelector('.compose')?.textContent,
      controls: [...document.querySelectorAll('.compose-tools button')].map(button => button.getAttribute('aria-label')),
    }));
    throw new Error(error.message + ': ' + JSON.stringify({ view, errors, paths: requests.slice(-10).map(row => row.path) }),
      { cause: error });
  }
  assert.ok((await popup.$eval('.voice-reply-action', button => button.title)).match(/expired|Loading/));
  await until(() => popup.$eval('.voice-reply-action', node => node.title.includes('expired')), 'closed reply window');
  assert.equal(await popup.evaluate(() => window.recordingTracks.length), 0);

  await waitForFormatToolbar(true);
  assert.deepEqual(await popup.$$eval(formatBar + ' [data-format-key]', buttons => buttons.map(button =>
    button.dataset.formatKey)), ['bold', 'italic', 'strike', 'bulletList', 'orderedList', 'quote', 'inlineCode']);
  assert.ok(await popup.$eval(formatBar, bar => [...bar.querySelectorAll('button')].every(button => {
    const { left, right } = button.getBoundingClientRect();
    const bounds = bar.getBoundingClientRect();
    return left >= bounds.left && right <= bounds.right + 1;
  })), 'all seven tools fit at 256 px');
  await showFormatButton();
  assert.equal(await popup.$eval(formatButton, button => button.getAttribute('aria-label')), 'Hide formatting toolbar');
  await popup.type(editor, 'Review this');
  const bold = '.whatsapp-format-button--bold';
  await popup.waitForFunction(selector => {
    const button = document.querySelector(selector);
    if (!button) return false;
    const rect = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  }, {}, bold);
  const selectReview = () => popup.$eval(editor, node => {
    node.focus();
    const range = document.createRange();
    const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT).nextNode();
    range.setStart(text, 0);
    range.setEnd(text, 'Review'.length);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await selectReview();
  await popup.click(bold);
  const markup = await popup.$eval(editor, node => node.innerHTML);
  assert.match(markup, /<(strong|b)\b[^>]*>Review<\//i, JSON.stringify({ errors, markup }));
  await popup.setViewport({ width: 320, height: 640 });
  if (process.env.NXLINK_SMOKE_FORMAT_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_FORMAT_SCREENSHOT });
  await selectReview();
  await toggleFormatting(false);
  assert.equal(await popup.evaluate(() => window.getSelection().toString()), 'Review');
  assert.equal(await popup.$eval(editor, node => node.innerHTML), markup);
  assert.equal(await popup.$eval(formatButton, button => button.getAttribute('aria-label')), 'Show formatting toolbar');
  assert.ok(await popup.$$eval(formatBar + ' button', buttons => buttons.every(button => button.tabIndex === -1)));
  await toggleFormatting(true);
  assert.equal(await popup.evaluate(() => window.getSelection().toString()), 'Review');
  await popup.setViewport({ width: 256, height: 460 });
  await popup.$eval(editor, node => new Promise(resolve => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let lastText;
    while (walker.nextNode()) {
      if (walker.currentNode.data.replace(/\u200B/g, '')) lastText = walker.currentNode;
    }
    document.addEventListener('selectionchange', resolve, { once: true });
    const range = document.createRange();
    range.setStart(lastText, lastText.length);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }));
  await popup.click('.emoji-action');
  const emojiButton = '.composer-emoji-panel button';
  const emoji = await popup.$eval(emojiButton, node => node.textContent);
  await popup.click(emojiButton);
  assert.equal(await popup.$eval(editor, node => node.textContent.replace(/\u200B/g, '')), 'Review this' + emoji);
  const draftBeforeRecording = await popup.$eval(editor, node => node.textContent);

  settings.digital.whatsappVoice.open = true;
  await emit({ method: 'send', message_type: 'text', role: 'visitor', channel: 'whatsapp', tenant_id: 'synthetic',
    to: 'digital-omni', conversation_id: conversation.conversation_id, message_id: 'voice-window-reopened',
    create_time: Date.now(), message: { text: 'Hello' } });
  await popup.waitForSelector('.voice-reply-action:not(:disabled)');
  const recordOnce = async selector => {
    await popup.click(selector);
    await popup.waitForSelector('.voice-reply .recording-heading .recording, .voice-reply .issue');
    const issue = await popup.$('.voice-reply .issue');
    if (issue) throw Error(await issue.evaluate(node => node.textContent));
    await until(() => popup.$eval('.voice-reply .recording-heading time',
      node => /^00:0[1-9]/.test(node.textContent.trim())), 'recorded audio from fake microphone');
    await click('.voice-reply .stop-button');
    await popup.waitForSelector('.voice-reply audio[src^="blob:"]');
    await popup.waitForFunction(() => document.querySelector('.voice-reply audio')?.readyState >= 1);
    assert.equal(await popup.evaluate(() => window.recordingTracks.at(-1).readyState), 'ended');
  };
  await recordOnce('.voice-reply-action');
  await popup.click('.voice-reply button[aria-label="Preview recording"]');
  await popup.waitForSelector('.voice-reply button[aria-label="Pause preview"]');
  await recordOnce('.voice-reply button[aria-label="Record again"]');
  assert.equal((await writes('audio')).length, 0);
  assert.equal(await popup.$eval(editor, node => node.textContent), draftBeforeRecording);
  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.voice-reply-discard-modal .discard-confirm', { visible: true });
  await click('.voice-reply-discard-modal .discard-actions button:first-child');
  await popup.waitForSelector('.voice-reply-discard-modal', { hidden: true });
  assert.ok(await popup.$('.voice-reply audio'));

  await popup.evaluate(() => { window.voiceSignals.rejectNextVoiceReply = true; });
  await click('.voice-reply .send-button');
  await until(() => popup.$eval('.voice-reply .send-button', node => node.textContent.includes('Retry')),
    'retry after failed voice write');
  assert.equal((await writes('audio')).length, 0);
  assert.equal(requests.filter(row => row.path.endsWith('/ag/upload') && row.multipart).length, 1);
  const upload = await until(() => popup.evaluate(() => window.voiceUploads[0]), 'browser produced an MP3 upload');
  assert.equal(upload.type, 'audio/mpeg');
  assert.match(upload.name, /\.mp3$/);
  assert.ok(upload.size > 0 && (upload.bytes[0] === 0xff && (upload.bytes[1] & 0xe0) === 0xe0 ||
    upload.bytes.slice(0, 3).join(',') === '73,68,51'));
  await click('.voice-reply .send-button');
  const audio = await until(async () => (await writes('audio'))[0], 'voice message sent on explicit retry');
  const validity = new URL(requests.filter(row => row.path.endsWith('/whatsapps/12025550177/sessions')).at(-1).url);
  assert.equal(validity.searchParams.get('customer_id'), conversation.cdpProfile.id);
  assert.equal(validity.searchParams.get('customer_phone'), conversation.cdpProfile.whats_app_phone);
  assert.equal(audio.channel, 'whatsapp');
  assert.equal(audio.message.media_id, 'fixture-voice-media');
  assert.equal(audio.message.mime_type, 'audio/mpeg');
  assert.equal(requests.filter(row => row.path.endsWith('/ag/upload') && row.multipart).length, 1);
  await popup.waitForSelector('.voice-reply .recording-panel', { hidden: true });
  assert.equal(await popup.$eval(editor, node => node.textContent), draftBeforeRecording);
  await click('.compose button[type="submit"]');
  const text = await until(async () => (await writes('text'))[0], 'formatted WhatsApp text sent');
  assert.match(text.message.text, /\*Review\*/);
  assert.ok(text.message.text.includes(emoji));

  await toggleFormatting(false);
  const key = await popup.evaluate(() => Object.keys(localStorage).find(key => key.startsWith('omni-whatsapp-format-toolbar:')));
  assert.ok(key);
  assert.deepEqual(JSON.parse(key.slice('omni-whatsapp-format-toolbar:'.length)).slice(1), ['synthetic', 'digital-omni']);
  const chooseChannel = async channel => {
    await click('.contact-menu-trigger');
    const option = '.contact-channel[data-channel="' + channel + '"]';
    await popup.waitForSelector(option, { visible: true });
    await click(option);
    await popup.waitForSelector('.contact-menu-trigger[aria-expanded="false"]');
  };
  await chooseChannel('webchat');
  await popup.waitForSelector('.compose textarea', { visible: true });
  assert.equal(await popup.$(formatBar), null);
  await chooseChannel('');
  await waitForFormatToolbar(false);
  await click('.chat-heading .workbench-back-button');

  async function openFormatConversation(tenantId, id) {
    const chat = { ...conversation, tenant_id: tenantId, conversation_id: id };
    await emit({ message_type: 'event', method: 'pumpup', tenant_id: tenantId, message: { conversations: [chat] } });
    await popup.waitForSelector('.conversation');
    await click('.conversation');
    await popup.waitForSelector(editor, { visible: true });
  }
  await openFormatConversation('synthetic', 'whatsapp-other-c');
  await waitForFormatToolbar(false);
  assert.equal(await popup.evaluate(key => localStorage.getItem(key), key), 'false');

  const previous = popup.target();
  const windowId = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
  await options.evaluate(id => chrome.windows.remove(id), windowId);
  const reopened = browser.waitForTarget(target => target !== previous && target.url().startsWith(popupUrl));
  await customer.bringToFront();
  await customer.click('.NXL_floating_button');
  popup = await (await reopened).page();
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);

  async function restoreFormatSession(token, tenantId) {
    settings.activeTeam = tenantId;
    await popup.evaluate(token => localStorage.setItem('iframe_token', token), token);
    await popup.reload();
    await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
      'format preference account logged in');
    await openFormatConversation(tenantId, 'whatsapp-c');
  }
  await restoreFormatSession('digital-omni', 'synthetic');
  await waitForFormatToolbar(false);
  await options.evaluate(key => localStorage.setItem(key, 'true'), key);
  await waitForFormatToolbar(true);
  await options.evaluate(key => localStorage.setItem(key, 'false'), key);
  await waitForFormatToolbar(false);
  await restoreFormatSession('digital-omni', 'format-second-team');
  await waitForFormatToolbar(true);
  await restoreFormatSession('customer-test-format-other-omni', 'synthetic');
  await waitForFormatToolbar(true);
  await restoreFormatSession('digital-omni', 'synthetic');
  await waitForFormatToolbar(false);
  console.log('Omni WhatsApp toolbar defaults, caret, seven tools, channel/session/popup persistence, role isolation, emoji and audio passed.');
}

async function checkWhatsappCalling(popup, customer, matches) {
  const wa = { open: false, granted: false, readable: false, profileReadable: false, phone: '12025550199' };
  const requests = [];
  const conversation = { conversation_id: 'wa-calling', tenant_id: 'synthetic', customer_id: 'whatsapp-customer',
    customer_name: 'WhatsApp calling fixture', channel: 'digital', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: 'fixture-visitor', skillset_id: '21',
    whats_app_phone: wa.phone, customer_info: { phone: '12025550166' } };
  await mockPlatform(popup, requests, { voice: true, whatsappCalling: wa });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await popup.setViewport({ width: 256, height: 460 });
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  await emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations: [conversation] } });
  await popup.waitForSelector('.conversation');
  await popup.$eval('.conversation', button => button.click());
  const button = '.whatsapp-call-trigger';
  const dialog = '.iframe-wa-call-modal';
  const confirm = dialog + ' .wa-call-actions .ant-btn-primary';
  const inviteFrames = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'send' && frame.message_type === 'interactive'));
  const sipInvites = () => popup.evaluate(() => window.voiceSignals.sip.filter(frame => frame.startsWith('INVITE ')));
  const sessions = () => requests.filter(row => row.path.endsWith('/sessions'));
  const sessionPhone = row => new URL(row.url).searchParams.get('customer_phone');
  const visit = (id, response) => emit({ method: 'send', message_type: response ? 'interactive' : 'text',
    role: 'visitor', tenant_id: 'synthetic', to: 'voice-omni', channel: 'whatsapp', conversation_id: 'wa-calling',
    message_id: id, create_time: Date.now(), message: response ? {
      interactive: { type: 'call_permission_reply', call_permission_reply: { response } },
    } : { text: 'Hello' } });
  const ready = label => popup.waitForSelector(`${button}[aria-label="${label}"]:not(:disabled):not(.ant-btn-loading)`);
  await popup.waitForSelector(`${button}:disabled`);
  assert.match(await popup.$eval(button, node => node.title), /window has expired/i);
  assert.deepEqual(await inviteFrames(), []);
  assert.deepEqual(await sipInvites(), []);

  wa.open = true;
  await visit('wa-open');
  await ready('Invite to Call');
  const readsBeforeInvite = sessions().length;
  await popup.click(button);
  const invitation = await until(async () => (await inviteFrames())[0], 'WhatsApp invitation submitted to Socket');
  assert.equal(invitation.conversation_id, 'wa-calling');
  assert.equal(invitation.channel, 'whatsapp');
  assert.deepEqual(invitation.message, { text: '', interactive: {
    type: 'call_permission_request', action: { name: 'call_permission_request' },
  } });
  await popup.waitForSelector('.call-invitation');
  assert.equal(await popup.$eval('.call-invitation', node => node.textContent.trim()), 'Sent a call invitation');
  await popup.waitForFunction(() => document.querySelector('.compose [role="status"]')?.textContent.includes('Waiting for the customer'));
  assert.deepEqual(sessions().slice(readsBeforeInvite).map(sessionPhone), [null],
    'an unreadable WhatsApp field and the ordinary phone are not sent for permission lookup');
  assert.deepEqual(await sipInvites(), []);
  await visit('wa-decline', 'reject');
  await popup.waitForSelector('.call-permission-reply.reject');
  await ready('Invite to Call');
  assert.deepEqual(await sipInvites(), []);

  Object.assign(wa, { granted: true, readable: true });
  const profileReads = () => requests.filter(row => row.path.endsWith('/customer-display-config')).length;
  const beforeProfile = { definitions: profileReads(), sessions: sessions().length };
  await visit('wa-accept-profile-blocked', 'accept');
  await until(() => profileReads() > beforeProfile.definitions && sessions().length >= beforeProfile.sessions + 2,
    'permission checked for the current skillset');
  await ready('Invite to Call');
  // A visitor event independently refreshes the composer window and the calling permission.
  assert.deepEqual(sessions().slice(beforeProfile.sessions).map(row => sessionPhone(row) || '').sort(), ['', '12025550166']);
  assert.deepEqual(await sipInvites(), []);

  Object.assign(wa, { open: false, profileReadable: true });
  await visit('wa-accept', 'accept');
  await popup.waitForSelector('.call-permission-reply.accept');
  await ready('WhatsApp Call');
  await popup.click(button);
  await popup.waitForSelector(confirm + ':not(:disabled)', { visible: true });
  const description = await popup.$eval(dialog + ' .wa-call-description', node => node.textContent);
  assert.match(description, /1202555\*{4}/);
  assert.ok(!description.includes(wa.phone));
  assert.deepEqual(await sipInvites(), []);
  await popup.click(dialog + ' .wa-call-actions button:first-child');
  await popup.waitForSelector(dialog, { hidden: true });
  assert.deepEqual(await sipInvites(), []);

  await popup.click(button);
  await popup.waitForSelector(confirm + ':not(:disabled)', { visible: true });
  wa.granted = false;
  await popup.click(confirm);
  await popup.waitForSelector(dialog, { hidden: true });
  await popup.waitForFunction(() => document.querySelector('.compose [role="alert"]')?.textContent.includes('permission has changed'));
  assert.deepEqual(await sipInvites(), []);

  wa.granted = true;
  await visit('wa-accept-again', 'accept');
  await ready('WhatsApp Call');
  await popup.click(button);
  await popup.waitForSelector(confirm + ':not(:disabled)', { visible: true });
  wa.phone = '12025550388';
  await popup.click(confirm);
  await popup.waitForSelector(dialog, { hidden: true });
  await popup.waitForFunction(() => document.querySelector('.compose [role="alert"]')?.textContent.includes('number has changed'));
  assert.deepEqual(await sipInvites(), []);

  await popup.click(button);
  await popup.waitForSelector(confirm + ':not(:disabled)', { visible: true });
  const callbacksBefore = (await matches(customer, 'dialStatus')).length;
  await popup.click(confirm);
  const invite = await until(async () => (await sipInvites())[0], 'authorized WhatsApp SIP call');
  assert.match(invite, /^INVITE sip:12025550388@/i);
  assert.match(invite, /^X-NXCC-Out-Caller-Number: 12025550177\r?$/mi);
  assert.match(invite, /^X-Callee-Country-Code: ''\r?$/mi);
  assert.match(invite, /^X-Omni-Call-Conversation-ID: wa-calling\r?$/mi);
  assert.equal((await sipInvites()).length, 1);
  assert.equal((await inviteFrames()).length, 1);
  const callback = await until(async () => (await matches(customer, 'dialStatus')).slice(callbacksBefore)
    .find(row => row.data.content?.code === 0), 'WhatsApp outbound callback');
  assert.equal(callback.data.content.callee, '1202555****');
  assert.equal(callback.data.content.desensitization, 1);
  console.log('Omni WhatsApp invitation window, transcript replies, CDP privacy, confirmation, revalidation and SIP headers passed.');
}

async function checkWhatsappTranscript(popup) {
  const now = Date.now();
  const requests = [];
  const active = { conversation_id: 'wa-quote-active', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'WhatsApp transcript fixture', channel: 'digital', sub_channel: 'whatsapp,webchat',
    service_account: '12025550177', user_channel_id: '12025550178' };
  const archived = { ...active, conversation_id: 'wa-quote-history', customer_name: 'Archived WhatsApp transcript' };
  const message = (id, text, values = {}) => ({ method: 'send', message_type: 'text', role: 'visitor',
    channel: 'whatsapp', tenant_id: 'synthetic', conversation_id: active.conversation_id,
    message_id: id, to: 'digital-omni', create_time: now, message: { text }, ...values });
  const first = [message('first-cursor', 'Oldest loaded message', { create_time: now - 100 }),
    ...Array.from({ length: 13 }, (_, index) => message('filler-' + index, 'Filler ' + index)),
    message('waiting-for-older', 'Quote from older page', { context: { message_id: 'original-channel-id' } }),
    message('image-quote', 'Image quote body', { context: { message_id: 'image-source', replyingMessageItem: {
      message_id: 'image-source', message_type: 'image', from_name: 'Picture sender',
      message: { media_id: 'quote-thumb', text: 'Photo caption' },
    } }, cus_emoji: '👍', user_emoji: '❤️' }),
    message('foreign-quote', 'Invalid quote body', { context: { message_id: 'foreign-source', replyingMessageItem: {
      message_id: 'foreign-source', tenant_id: 'other-tenant', message: { text: 'Other tenant private text' },
    } } }),
    message('other-channel-quote', 'Other channel snapshot', { context: { message_id: 'other-channel', replyingMessageItem: {
      message_id: 'other-channel', channel: 'webchat', message_type: 'image', message: { media_id: 'other-channel-media' },
    } } }),
    message('fallback-quote', 'Fallback quote body', { context: { message_id: 'matching-source', replyingMessageItem: {
      id: 'wrong-source', message: { text: 'Wrong message text' },
    } }, contextChatRecord: { id: 'matching-source', content: 'Valid legacy snapshot' } }),
    message('webchat-quote', 'WebChat quote body', { channel: 'webchat', cus_emoji: '🧪',
      context: { message_id: 'image-source' } }),
  ];
  const older = [message('original-local-id', 'Older original text', {
    channel_message_id: 'original-channel-id', create_time: now - 1000, from_name: 'Older sender',
  })];
  const history = [message('legacy-quote', 'Archived quote body', { conversation_id: archived.conversation_id,
    user_emoji: '✅', contextChatRecord: { id: 'archived-file', message_type: 'file',
      from_id: 'digital-omni', role: 'agent', filename: 'shipping.pdf' } })];
  await mockPlatform(popup, requests, { digital: { history: archived, whatsappTranscript: { first, older, history } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
    row.method === 'get-current-conversations')), 'WhatsApp transcript account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  const click = selector => popup.$eval(selector, node => node.click());
  const read = body => popup.$$eval('.transcript-row', (rows, body) => {
    const row = rows.find(item => item.querySelector('.bubble')?.textContent.includes(body));
    if (!row) return null;
    const quote = row.querySelector('.message-quote');
    return { content: quote?.querySelector('.reply-excerpt')?.textContent?.trim() ?? null,
      sender: quote?.querySelector('.reply-meta strong')?.textContent?.trim() ?? null,
      reactions: [...row.querySelectorAll('.reaction')].map(item => [item.textContent.trim(), item.title]) };
  }, body);
  await emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations: [active] } });
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await until(() => read('Image quote body'), 'WhatsApp transcript first page');
  assert.deepEqual(await read('Image quote body'), { content: 'Photo caption', sender: 'Picture sender',
    reactions: [['👍', 'Customer'], ['❤️', 'Agent']] });
  assert.equal((await read('Quote from older page')).content, 'Quoted message unavailable');
  assert.equal((await read('Invalid quote body')).content, 'Quoted message unavailable');
  assert.equal((await read('Other channel snapshot')).content, 'Quoted message unavailable');
  assert.equal((await read('Fallback quote body')).content, 'Valid legacy snapshot');
  assert.deepEqual(await read('WebChat quote body'), { content: null, sender: null, reactions: [] });
  await popup.waitForSelector('.message-quote img');
  await popup.$eval('.message-quote img', image => image.scrollIntoView({ block: 'center' }));
  await popup.waitForFunction(() => document.querySelector('.message-quote img')?.naturalWidth > 0);
  const mediaRead = requests.find(row => row.path.endsWith('/media/getMediaUrl'));
  assert.equal(mediaRead.token, 'digital-omni');
  assert.deepEqual(Object.fromEntries(new URL(mediaRead.url).searchParams), { media_id: 'quote-thumb', wa_phone: '12025550178' });
  assert.equal(requests.filter(row => row.path.endsWith('/media/getMediaUrl')).length, 1);
  await click('.transcript .older');
  await until(async () => (await read('Quote from older page'))?.content === 'Older original text', 'quote resolved on pagination');
  assert.ok(requests.some(row => row.path.endsWith('/cs/transcripts/wa-quote-active') &&
    new URL(row.url).searchParams.get('message_id') === 'first-cursor'));

  const realtime = message('live-quote', 'Live quote body', { cus_emoji: '👏', contextChatRecord: {
    id: 'live-source', message_type: 'text', content: '<b>Live quoted text</b>',
  } });
  await emit(realtime);
  await until(() => read('Live quote body'), 'realtime quoted message');
  assert.equal((await read('Live quote body')).content, '<b>Live quoted text</b>');
  assert.deepEqual((await read('Live quote body')).reactions, [['👏', 'Customer']]);
  await emit({ ...realtime, cus_emoji: '', user_emoji: '🎉' });
  await until(async () => (await read('Live quote body'))?.reactions[0]?.[0] === '🎉', 'realtime reaction update');
  assert.deepEqual((await read('Live quote body')).reactions, [['🎉', 'Agent']]);
  assert.equal(await popup.$('.message-quote .reply-excerpt b'), null);
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.some(row => row.method === 'send')), false);

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await until(() => popup.$eval('.conversation', row => row.textContent.includes('Archived WhatsApp transcript')).catch(() => false),
    'archived WhatsApp conversation');
  await click('.conversation');
  await until(() => read('Archived quote body'), 'archived quote');
  assert.deepEqual(await read('Archived quote body'), { content: 'shipping.pdf', sender: 'Me', reactions: [['✅', 'Agent']] });
  assert.equal(await popup.$('.compose'), null);
  console.log('Omni WhatsApp read-only quotes, pagination, scoped snapshots, authenticated thumbnails and live/historical reactions passed.');
}

async function checkReadReceipts(popup) {
  const requests = [];
  const conversation = suffix => ({ conversation_id: `read-${suffix}`, customer_id: `customer-${suffix}`,
    tenant_id: 'synthetic', customer_name: `Read ${suffix.toUpperCase()}`, channel: 'digital', sub_channel: 'webchat',
    service_account: 'read-account', user_channel_id: `contact-${suffix}` });
  const a = conversation('a'), b = conversation('b');
  const rows = { 'read-a': [], 'read-b': [] }, gates = {};
  await mockPlatform(popup, requests, { digital: { history: conversation('history'), readReceipts: { rows, gates } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  if (!headful) await popup.evaluateOnNewDocument(() => {
    let state = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    window.setFixtureVisibility = value => {
      state = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await popup.bringToFront();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni?.some(row => row.method === 'get-current-conversations')),
    'read receipt account receives active snapshots');
  const readFrames = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame => frame.method === 'status' &&
    frame.visibility === 'public' && frame.message?.delivery?.length));
  const batch = async count => until(async () => {
    const frames = await readFrames();
    return frames.length >= count && frames[count - 1];
  }, `receipt batch ${count}`);
  const ids = frame => frame.message.delivery.map(entry => entry.ref_message_id);
  const send = (...events) => popup.evaluate(events => {
    const signals = window.voiceSignals;
    for (const event of events) signals.connection.deliver(JSON.stringify(event));
    return signals.omni.filter(frame => frame.method === 'status' && frame.message?.delivery?.length).length;
  }, events);
  const snapshot = (...conversations) => send({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic',
    message: { conversations } });
  const base = Date.now();
  const message = (item, id, offset, status = '') => ({ method: 'send', message_type: 'text', role: 'visitor', channel: 'webchat',
    tenant_id: item.tenant_id, conversation_id: item.conversation_id, customer_id: item.customer_id, to: 'digital-omni',
    message_id: id, create_time: base + offset, status, message: { text: `${item.customer_name} ${id}` } });
  const a1 = message(a, 'a-1', 1), a2 = message(a, 'a-2', 2, 'delivered');
  const a3 = message(a, 'a-3', 3), a4 = message(a, 'a-4', 3), a5 = message(a, 'a-5', 5);
  const b1 = message(b, 'a-2', 5), b2 = message(b, 'b-2', 6), b3 = message(b, 'b-3', 7);
  const activeRow = (item, last, unread) => ({ ...item, unread_count: unread, last_message: last,
    last_active_time: last.create_time });
  const isOpen = name => popup.waitForFunction(name => document.querySelector('.chat-customer strong')?.textContent === name,
    { polling: 50 }, name);
  const open = async name => {
    await until(() => popup.$$eval('.conversation', (cards, label) => {
      const card = cards.find(node => node.querySelector('strong')?.textContent === label);
      card?.click();
      return !!card;
    }, name), `open ${name}`);
    await isOpen(name);
  };
  const back = () => popup.$eval('.chat-heading .workbench-back-button', button => button.click());
  const unread = label => popup.$$eval('.conversation', (cards, name) => {
    const card = cards.find(node => node.querySelector('strong')?.textContent === name);
    return card ? Number(card.querySelector('.unread-count')?.textContent || 0) : null;
  }, label);
  async function setVisible(state) {
    if (headful) {
      await popup.evaluate(async value => {
        const { id } = await chrome.windows.getCurrent();
        await chrome.windows.update(id, value === 'visible' ? { state: 'normal', focused: true } : { state: 'minimized' });
      }, state);
    } else await popup.evaluate(value => window.setFixtureVisibility(value), state);
    await popup.waitForFunction(expected => document.visibilityState === expected, { polling: 50, timeout: 5000 }, state);
  }

  await snapshot(a, activeRow(b, b1, 1));
  await open(a.customer_name);
  await popup.waitForSelector('.transcript .empty', { visible: true });
  assert.equal(await send(a1, a2, a1, { ...a1, tenant_id: 'other-tenant', message_id: 'foreign' },
    { ...a1, role: 'agent', message_id: 'outgoing' }), 0, 'visible burst is not sent immediately');
  const first = await batch(1);
  assert.deepEqual([first.tenant_id, first.from_id, first.conversation_id, first.customer_id, first.primary_contact,
    first.context.service_account], ['synthetic', 'digital-omni', 'read-a', 'customer-a', 'contact-a', 'read-account']);
  assert.deepEqual(first.message.delivery.map(row => [row.ref_message_id, row.status]), [['a-1', 'read'], ['a-2', 'delivered']]);

  await setVisible('hidden');
  await send(a3, a4, a3);
  await snapshot(activeRow(a, a2, 2), activeRow(b, b1, 1));
  await sleep(480);
  assert.equal((await readFrames()).length, 1, 'an open but hidden conversation emits no receipts');
  await back();
  await until(async () => await unread(a.customer_name) === 2, 'hidden unread count survives duplicate delivery and an older snapshot');
  assert.equal(await unread(b.customer_name), 1);
  rows['read-a'] = [a1, a2, a3, a4];
  await open(a.customer_name);
  await until(() => popup.$eval('.transcript', node => node.textContent.includes('Read A a-4')), 'hidden transcript finishes loading');
  await setVisible('visible');
  assert.deepEqual(ids(await batch(2)), ['a-3', 'a-4']);
  await snapshot(activeRow(a, a4, 2), activeRow(b, b1, 1));
  await back();
  await until(async () => await unread(a.customer_name) === 0, 'confirmed local unread state survives a stale snapshot');
  assert.equal(await unread(b.customer_name), 1);

  await open(a.customer_name);
  await popup.waitForSelector('.transcript .bubble', { visible: true });
  await popup.evaluate(event => {
    window.voiceSignals.connection.deliver(JSON.stringify(event));
    document.querySelector('.chat-heading .workbench-back-button').click();
  }, a5);
  rows['read-b'] = [b1];
  await open(b.customer_name);
  const other = await batch(3);
  assert.deepEqual([other.conversation_id, other.customer_id, ...ids(other)], ['read-b', 'customer-b', 'a-2']);

  rows['read-b'] = [b1, b2, b3];
  let release;
  gates['read-b'] = new Promise(resolve => { release = resolve; });
  const previousRequests = requests.filter(row => row.path.endsWith('/cs/transcripts/read-b')).length;
  const logins = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'agent-status' &&
    row.message?.status === 'LOGGED_IN').length);
  const priorLogin = await logins();
  await popup.evaluate(event => {
    const socket = window.voiceSignals.connection;
    socket.deliver(JSON.stringify(event));
    socket.close(1006);
  }, b2);
  await until(async () => await logins() === priorLogin + 1, 'Socket reconnects after canceling its pending timer');
  await snapshot(activeRow(a, a5, 1), activeRow(b, b3, 2));
  await send(b2);
  await until(() => requests.filter(row => row.path.endsWith('/cs/transcripts/read-b')).length === previousRequests + 1,
    'reconnect loads the missed transcript');
  await sleep(400);
  assert.equal((await readFrames()).length, 3, 'the read waits for recovered messages');
  release();
  const recovered = await batch(4);
  assert.equal(recovered.conversation_id, b.conversation_id);
  assert.deepEqual(ids(recovered), ['b-2', 'b-3']);
  await send(b2, b3);
  await snapshot(activeRow(a, a5, 1), activeRow(b, b3, 2));
  await back();
  await until(async () => await unread(b.customer_name) === 0, 'replayed messages do not revive unread count after reconnect');
  assert.equal(await unread(a.customer_name), 1, 'messages in the conversation left before its timer remain unread');
  await sleep(400);
  assert.equal((await readFrames()).length, 4);
  console.log(`Omni read receipts: batching, ${headful ? 'native window' : 'simulated document'} visibility, stale snapshots, switch isolation and reconnect passed.`);
}

async function checkFaqDirect(popup) {
  const requests = [];
  const first = { conversation_id: 'active-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'FAQ first customer', channel: 'digital', sub_channel: 'webchat',
    service_account: 'web', user_channel_id: 'faq-customer-1' };
  const second = { ...first, conversation_id: 'faq-second', customer_id: 'customer-2',
    user_channel_id: 'faq-customer-2', customer_name: 'FAQ second customer' };
  const text = 'Shipping FAQ with two images';
  const gatedText = 'FAQ awaiting sensitive word validation';
  const entries = [
    { id: 101, question: 'Two-image reply', content: text, media_infos: [{ id: 'direct-faq-1' }, { id: 'direct-faq-2' }] },
    { id: 102, question: 'Gated reply', content: gatedText },
    ...Array.from({ length: 6 }, (_, index) => ({ id: 200 + index, content: 'FAQ panel entry ' + index })),
  ];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await mockPlatform(popup, requests, { digital: { history: first }, faqDirect: { entries, gatedText, gate } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni?.some(frame => frame.method === 'get-current-conversations')),
    'FAQ workbench receives snapshots');
  await popup.evaluate(conversations => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations } })), [first, second]);
  const open = name => until(() => popup.$$eval('.conversation', (nodes, label) => {
    const button = nodes.find(node => node.textContent.includes(label));
    button?.click();
    return !!button;
  }, name), `open ${name}`);
  const click = selector => popup.$eval(selector, button => button.click());
  const back = () => click('.chat-heading .workbench-back-button');
  const faqButton = '.compose button[aria-label="FAQ"]';
  const openFaq = async () => {
    await popup.waitForSelector(faqButton + ':enabled');
    await click(faqButton);
    await popup.waitForSelector('.faq-sheet .entry-send:enabled');
  };
  const reject = (type, content) => popup.evaluate(value => { window.voiceSignals.rejectChatWrite = value; }, { type, content });
  const frames = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'send')
    .map(row => [row.conversation_id, row.customer_id, row.message_type, row.message?.media_id || row.message?.text]));
  const firstButton = '.faq-sheet .entry:first-of-type .entry-send';
  const alert = () => popup.waitForFunction(() =>
    document.querySelector('.faq-sheet .draft-issue')?.textContent.includes('remaining content'));
  await popup.setViewport({ width: 320, height: 640 });
  await open('FAQ first customer');
  await openFaq();
  const measurePanel = () => popup.evaluate(() => {
    const sheet = document.querySelector('.faq-sheet').getBoundingClientRect();
    const compose = document.querySelector('.compose').getBoundingClientRect();
    const region = document.querySelector('.transcript-region').getBoundingClientRect();
    return { height: sheet.height, contained: sheet.top >= region.top && sheet.bottom <= compose.top };
  });
  const large = await measurePanel();
  await popup.setViewport({ width: 256, height: 460 });
  await until(async () => {
    const small = await measurePanel();
    return small.contained && small.height < large.height - 70;
  }, 'FAQ resizes above the composer at narrow and short viewport');
  await click('.faq-sheet .entry:first-of-type .entry-content');
  await popup.waitForSelector('.faq-sheet', { hidden: true });
  assert.equal(await popup.$eval('.compose textarea', input => input.value), text);
  assert.equal((await popup.$$('.attachment-list li')).length, 2);
  await popup.locator('.compose textarea').fill('Existing draft');
  assert.deepEqual(await frames(), []);

  await openFaq();
  await reject('image', 'direct-faq-2');
  await click(firstButton);
  await alert();
  const imageOne = [first.conversation_id, first.customer_id, 'image', 'direct-faq-1'];
  const imageTwo = [first.conversation_id, first.customer_id, 'image', 'direct-faq-2'];
  const reply = [first.conversation_id, first.customer_id, 'text', text];
  assert.deepEqual(await frames(), [imageOne]);
  await back();
  await open('FAQ second customer');
  await back();
  await open('FAQ first customer');
  await openFaq();
  await reject('text', text);
  await click(firstButton);
  await alert();
  assert.deepEqual(await frames(), [imageOne, imageTwo]);
  await click(firstButton);
  await popup.waitForSelector('.faq-sheet', { hidden: true });
  assert.deepEqual(await frames(), [imageOne, imageTwo, reply]);
  assert.equal(await popup.$eval('.compose textarea', input => input.value), 'Existing draft');
  assert.equal((await popup.$$('.attachment-list li')).length, 2);

  await openFaq();
  await click('.faq-sheet .entry:nth-of-type(2) .entry-send');
  await until(() => requests.some(row => row.path.endsWith('/toolkit/sensitive-words/check') && row.body?.content === gatedText),
    'FAQ send is awaiting validation');
  await back();
  await open('FAQ second customer');
  release();
  await popup.waitForSelector('.compose textarea:enabled');
  assert.deepEqual(await frames(), [imageOne, imageTwo, reply], 'late validation never sends to the old or new customer');
  assert.equal(await popup.$('.compose [role="alert"]'), null);
  console.log('Omni FAQ direct send, two partial retries, draft preservation, viewport sizing and conversation isolation passed.');
}

async function checkComposerFiles(popup) {
  const requests = [];
  const row = (id, channel, name) => ({ conversation_id: `composer-file-${id}`, tenant_id: 'synthetic',
    customer_id: `customer-${id}`, customer_name: name, channel: 'digital', sub_channel: channel,
    service_account: '12025550177', user_channel_id: '12025550178' });
  const viber = row('viber', 'viber', 'Viber files');
  const zoa = row('zoa', 'zoa', 'ZOA files');
  const wa = row('wa', 'whatsapp', 'WhatsApp files');
  const history = row('history', 'viber', 'Archived files');
  const archiveError = 'Archive provider declined the file';
  const historyRows = [{ method: 'send', role: 'agent', chat_type: 0, message_type: 'text', message_id: 'stored-failure',
    status: 'failed', error_reason: archiveError, conversation_id: history.conversation_id, message: { text: 'Archived error' } }];
  const files = { uploads: 0, historyRows };
  const whatsappWindow = { open: true };
  await mockPlatform(popup, requests, { digital: { history, composerFiles: files, whatsappVoice: whatsappWindow } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni?.some(frame => frame.method === 'get-current-conversations')),
    'attachment workbench receives snapshots');
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  await emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations: [viber, zoa, wa] } });
  const writes = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame => frame.method === 'send'));
  const fileInput = '.compose input[type=file]';
  async function open(name) {
    await popup.waitForSelector('.conversation', { visible: true });
    assert.ok(await popup.$$eval('.conversation', (nodes, text) => {
      const target = nodes.find(node => node.textContent.includes(text));
      target?.click();
      return !!target;
    }, name));
  }
  const back = async () => {
    await popup.click('.chat-heading .workbench-back-button');
    await popup.waitForSelector('.conversation', { visible: true });
  };
  const accept = () => popup.$eval(fileInput, input => input.accept.split(','));
  const select = (name, type, size = 10) => popup.$eval(fileInput, (input, spec) => {
    const files = new DataTransfer();
    files.items.add(new File([new Uint8Array(spec.size)], spec.name, { type: spec.type }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, { name, type, size });
  const issue = text => popup.waitForFunction(expected =>
    document.querySelector('.compose [role=alert]')?.textContent.includes(expected), {}, text);
  await open('Viber files');
  assert.ok((await accept()).includes('image/gif'));
  assert.equal(await popup.$eval(fileInput, input => input.multiple), false);
  await popup.locator('.compose textarea').fill('Keep text and FAQ draft');
  await select('unexpected.exe', 'application/octet-stream');
  await issue('This file type is not supported.');
  await select('x'.repeat(101) + '.pdf', 'application/pdf');
  await issue('File names cannot exceed 100 characters.');
  await select('broken.mp4', 'video/mp4');
  await issue('This video cannot be measured or previewed');
  assert.equal(files.uploads, 0);

  await select('invoice.pdf', 'application/pdf');
  await issue('Could not upload the attachment.');
  assert.equal((await writes()).length, 0);
  await select('invoice.pdf', 'application/pdf');
  const sentFile = await until(async () => (await writes())[0], 'selecting a valid attachment sends it directly');
  assert.equal(sentFile.message_type, 'file');
  assert.equal(sentFile.message.filename, 'invoice.pdf');
  assert.equal(sentFile.conversation_id, viber.conversation_id);
  assert.equal(await popup.$eval('.compose textarea', input => input.value), 'Keep text and FAQ draft');

  const deliveryError = '<img src=x> Provider refused media';
  await emit({ method: 'status', message_type: 'event', conversation_id: viber.conversation_id,
    tenant_id: 'synthetic', to: 'digital-omni', message: { delivery: [
      { ref_message_id: sentFile.message_id, status: 'failed', delivery_error: deliveryError },
    ] } });
  await popup.waitForSelector('.delivery-failed .delivery-error-icon');
  assert.equal(await popup.$eval('.delivery-error-icon', node => node.getAttribute('aria-label')), deliveryError);
  await popup.focus('.delivery-error-icon');
  await popup.waitForSelector('.ant-tooltip-inner', { visible: true });
  assert.equal(await popup.$eval('.ant-tooltip-inner', node => node.textContent), deliveryError);
  assert.equal(await popup.$('.ant-tooltip-inner img'), null);

  const videoPath = join(__dirname, 'composer-video.mp4');
  await (await popup.$(fileInput)).uploadFile(videoPath);
  const video = await until(async () => (await writes())[1], 'Viber video thumbnail and original have been uploaded');
  assert.equal(video.channel, 'viber');
  assert.equal(video.message_type, 'video');
  assert.equal(video.message.thumbnail, 'https://nxlink.nxcloud.com/fixture-upload-3');
  assert.equal(video.message.media_id, 'composer-upload-4');
  assert.equal(video.message.video_size, String(readFileSync(videoPath).length));
  assert.equal(video.message.duration, '2');

  let release;
  files.gate = new Promise(resolve => { release = resolve; });
  await select('late.pdf', 'application/pdf');
  await until(() => files.uploads === 5, 'attachment is uploading with original conversation selected');
  await back();
  await open('ZOA files');
  files.gate = null;
  release();
  await popup.waitForSelector('.compose textarea:enabled');
  assert.equal((await accept()).includes('video/mp4'), false);
  await select('large.png', 'image/png', 1024 * 1024 + 1);
  await issue('JPG and PNG images on ZOA cannot exceed 1 MB.');
  assert.equal(files.uploads, 5);
  assert.equal((await writes()).length, 2, 'pending upload cannot send in either conversation after switching');

  await back();
  await open('WhatsApp files');
  assert.ok((await accept()).includes('image/webp'));
  whatsappWindow.open = false;
  await select('window-closed.pdf', 'application/pdf');
  await issue('WhatsApp messaging window is closed');
  assert.equal(files.uploads, 5, 'closed window is checked before upload');
  await back();
  await popup.click('.workbench-tabs button:nth-child(2)');
  await open('Archived files');
  await popup.waitForSelector('.delivery-error-icon');
  assert.equal(await popup.$eval('.delivery-error-icon', node => node.getAttribute('aria-label')), archiveError);
  assert.equal(await popup.$(fileInput), null);
  assert.equal((await writes()).length, 2);
  console.log('Omni attachment channel limits, direct upload, draft preservation, Viber video metadata, stale upload isolation and delivery reasons passed.');
}

async function checkRichMessages(popup) {
  const requests = [];
  const conversation = { conversation_id: 'rich-message-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Rich message fixture', channel: 'digital', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178' };
  const history = { ...conversation, conversation_id: 'rich-message-history', customer_name: 'Rich message archive' };
  const row = (id, message_type, message) => ({ method: 'send', message_id: id, message_type, message,
    role: 'visitor', channel: 'whatsapp', conversation_id: conversation.conversation_id, tenant_id: 'synthetic',
    to: 'digital-omni', create_time: Date.now(), service_account: conversation.service_account,
    user_channel_id: conversation.user_channel_id });
  const raw = (type, value) => ({ original: { messages: [{ type, [type]: value }] } });
  const location = row('map', 'text', raw('location', { name: 'Zero meridian fixture', address: 'Fixture address',
    latitude: '0', longitude: 0 }));
  const invalid = row('invalid-map', 'location', { location: { name: 'Out of bounds fixture', latitude: 91, longitude: -4 } });
  const contact = row('contact', 'contacts', { contacts: [{ name: { formatted_name: 'Fixture Contact', first_name: 'Fixture' },
    org: { company: 'Fixture Company' }, phones: [{ phone: '+12025550199' }, { wa_id: '12025550188' }],
    emails: [{ email: 'fixture@example.invalid' }], addresses: [{ street: '10 Fixture Street', zip: '12345' }] }] });
  const options = row('list', 'text', raw('interactive', { type: 'list', header: { type: 'text', text: 'Fixture header' },
    body: { text: 'Fixture list body' }, footer: { text: 'Fixture footer' }, action: { button: 'Open options', sections: [
      { title: 'Group 1', rows: [null, { id: 'private-option', title: 'First option', description: 'Option detail' }] },
    ] } }));
  const buttons = row('buttons', 'interactive', { interactive: { type: 'button',
    header: { type: 'image', image: { id: 'structured-header' } }, body: { text: 'Button card' },
    action: { buttons: [{ type: 'reply', reply: { id: 'option', title: 'Confirm fixture' } }] } } });
  const form = row('form', 'text', raw('interactive', { type: 'nfm_reply', nfm_reply: { response_json: JSON.stringify({
    case: 'Fixture case', confirmed: true, flow_token: 'do-not-render', details: { city: 'Fixture city', FLOW_TOKEN: 'also-private' },
  }) } }));
  const malformed = row('form-bad', 'interactive', { interactive: { type: 'nfm_reply',
    nfm_reply: { response_json: '{flow_token: hidden-bad-json' } } });
  const cta = row('cta', 'interactive', { interactive: { type: 'cta_url',
    action: { parameters: { display_text: 'Fixture action', url: 'javascript:void(0)' } } } });
  const reply = row('list-reply', 'text', raw('interactive', { type: 'list_reply', list_reply: { title: 'Picked fixture option' } }));
  const ordinaryText = row('ordinary-text', 'text', { text: 'Ordinary text fixture', interactive: {} });
  const legacyTemplate = { ...row('legacy-template', 'text', { text: 'Fallback template text' }),
    role: 'agent', user_id: -1, whatsAppTemplate: { components: [
      { type: 'HEADER', format: 'IMAGE', mediaId: 'legacy-template-header' },
      { type: 'BODY', text: 'Stored WhatsApp template body' },
      { type: 'FOOTER', text: 'Stored template footer' },
      { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: 'Template option' }] },
    ] } };
  const legacyVideo = { ...row('legacy-video', 'video', { caption: 'Video caption' }),
    media_link: 'https://nxlink.nxcloud.com/fixture-history-video.webm?sig=one%2Btwo' };
  const legacyFile = { ...row('legacy-file', 'document', {}), filename: 'Historical invoice.pdf',
    media_link: 'https://nxlink.nxcloud.com/fixture-invoice.pdf' };
  const records = [contact, location, invalid, options, buttons, form, malformed, cta, reply, ordinaryText,
    legacyTemplate, legacyVideo, legacyFile];
  await mockPlatform(popup, requests, { digital: { history, richMessages: records } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(item => item.method === 'get-current-conversations')),
    'rich message account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), conversation);
  const click = selector => popup.$eval(selector, element => element.click());
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await popup.waitForSelector('.transcript .interactive-form');
  await click('.transcript .contact-message summary');
  const contactText = await popup.$eval('.transcript .contact-message details[open]', node => node.textContent);
  for (const detail of ['Fixture Contact', 'Fixture Company', '+12025550199', '12025550188', 'fixture@example.invalid', '12345'])
    assert.ok(contactText.includes(detail), detail);
  const maps = await popup.$$eval('.transcript .location-message', nodes => nodes.map(node => ({
    text: node.textContent, link: node.querySelector('a')?.href, rel: node.querySelector('a')?.rel,
  })));
  assert.equal(maps.length, 2);
  const valid = maps.find(map => map.text.includes('Zero meridian fixture'));
  assert.equal(new URL(valid.link).searchParams.get('query'), '0,0');
  assert.equal(valid.rel, 'noopener noreferrer');
  assert.equal(maps.find(map => map.text.includes('Out of bounds fixture')).link, undefined);
  await click('.transcript .interactive-list summary');
  const list = await popup.$eval('.transcript .interactive-list[open]', node => node.textContent);
  assert.match(list, /Group 1/);
  assert.match(list, /First option/);
  assert.match(list, /Option detail/);
  assert.ok(!list.includes('private-option'));
  await click('.transcript .interactive-form summary');
  const formText = await popup.$eval('.transcript .interactive-form[open]', node => node.textContent);
  for (const value of ['Fixture case', 'Yes', 'Fixture city']) assert.ok(formText.includes(value), value);
  const transcriptText = await popup.$eval('.transcript', node => node.textContent);
  for (const value of ['No form responses to display', 'Picked fixture option', 'Fixture action', 'Confirm fixture', 'Ordinary text fixture'])
    assert.ok(transcriptText.includes(value), value);
  for (const value of ['do-not-render', 'also-private', 'hidden-bad-json']) assert.ok(!transcriptText.includes(value), value);
  assert.equal(await popup.$('.interactive-message a[href^="javascript:"]'), null);
  assert.equal(await popup.$('.interactive-action button'), null);
  await popup.waitForFunction(() => document.querySelector('.transcript .interactive-message img')?.naturalWidth > 0);
  const mediaLookups = id => requests.filter(item =>
    item.path.endsWith('/media/getMediaUrl') && new URL(item.url).searchParams.get('media_id') === id);
  const checkLegacyMedia = async () => {
    const template = '.transcript .template-message';
    await until(() => popup.$eval(template, node => node.textContent.includes('Stored WhatsApp template body')).catch(() => false),
      'legacy text envelope uses its WhatsApp template');
    const templateText = await popup.$eval(template, node => node.textContent);
    assert.match(templateText, /Stored template footer/);
    assert.match(templateText, /Template option/);
    assert.doesNotMatch(templateText, /Fallback template text/);
    await popup.waitForFunction(() => document.querySelector('.transcript .template-message img')?.naturalWidth > 0);
    const video = '.transcript .attachment video';
    await popup.waitForSelector(video);
    assert.deepEqual(await popup.$eval(video, player => [
      new URL(player.src).search, player.playsInline, player.parentElement.querySelector('a') === null,
    ]), ['?sig=one%2Btwo', true, true]);
    await popup.$eval(video, player => { player.preload = 'auto'; player.load(); });
    await popup.waitForFunction(selector => document.querySelector(selector)?.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA,
      {}, video);
    assert.equal(await popup.$eval('.transcript .file-card[title="Historical invoice.pdf"] .file-extension',
      node => node.textContent.trim()), 'PDF');
  };
  await checkLegacyMedia();
  assert.ok(mediaLookups('structured-header').some(item => item.token === 'digital-omni' &&
    new URL(item.url).searchParams.get('wa_phone') === conversation.user_channel_id));
  assert.ok(mediaLookups('legacy-template-header').some(item => item.token === 'digital-omni' &&
    new URL(item.url).searchParams.get('wa_phone') === conversation.service_account));

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await until(() => popup.$$eval('.conversation', (nodes, name) => {
    const match = nodes.find(node => node.textContent.includes(name));
    match?.click();
    return !!match;
  }, history.customer_name), 'open archived mixed messages');
  await checkLegacyMedia();
  await click('.transcript .interactive-list summary');
  assert.match(await popup.$eval('.transcript .interactive-list[open]', node => node.textContent), /First option/);
  assert.equal(await popup.$('.compose'), null);
  if (process.env.NXLINK_SMOKE_MEDIA_SCREENSHOT) {
    await popup.setViewport({ width: 320, height: 640 });
    await popup.$eval('.transcript', node => { node.scrollTop = node.scrollHeight; });
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_MEDIA_SCREENSHOT });
  }

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await popup.waitForSelector('.history .contact-message summary');
  assert.ok(await popup.$('.history .location-message a'));
  await click('.history .interactive-list summary');
  assert.match(await popup.$eval('.history .interactive-list[open]', node => node.textContent), /First option/);
  await until(() => mediaLookups('structured-header').length >= 3,
    'customer history resolves its interactive header');
  assert.ok(mediaLookups('structured-header').every(item =>
    item.token === 'digital-omni' && new URL(item.url).searchParams.get('wa_phone') === conversation.user_channel_id));
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.some(item => item.method === 'send')), false);
  console.log('Omni legacy WhatsApp templates, inline video, file cards, and interactive records passed in active, archived, and customer views.');
}

async function checkViberMessages(popup) {
  const requests = [];
  const current = { conversation_id: 'viber-rich-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Viber mixed transcript', channel: 'digital', sub_channel: 'viber,whatsapp' };
  const archived = { ...current, conversation_id: 'viber-rich-history', customer_name: 'Archived Viber transcript', sub_channel: 'viber' };
  const row = (id, message_type, message, extra = {}) => ({ method: 'send', message_id: id, message_type, message,
    role: 'visitor', channel: 'viber', conversation_id: current.conversation_id, tenant_id: 'synthetic',
    to: 'digital-omni', create_time: Date.now(), ...extra });
  const rows = [
    row('rich-image', 'text_image_button', { text: 'Viber image caption', media_id: 'viber-image' }, { channel: 5,
      viber_video_button_info: { button_text: 'Open sample', button_link: 'https://example.invalid/catalog' } }),
    row('rich-video', 'video_text_button', { text: 'Viber video caption', media_id: 'viber-video',
      viber_video_button_info: { button_text: 'Watch sample', button_link: 'https://example.invalid/video' } }),
    row('image-file', 'file', { caption: 'Viber image attachment', media_id: 'viber-image-file', filename: 'receipt.jpg',
      mime_type: 'application/octet-stream' }, { channel: 'digital', sub_channel: 'viber', user_id: -1 }),
    row('document', 'file', { caption: 'Viber ordinary document', mime_type: 'application/pdf' },
      { media_id: 'viber-document', filename: 'receipt.pdf', channel: 5 }),
    row('blocked-action', 'text_button', { text: 'Viber action fallback',
      viber_video_button_info: { button_text: 'Unsafe destination', button_link: 'javascript:void(0)' } }),
    row('template-preview', 'template', { text: 'Ready Viber template content', templateId: 'hide-template-id' }, { role: 'agent' }),
    row('template-parameters', 'template', { templateId: 'viber-order-fixture', language: 'en',
      parameters: [{ name: 'order', value: 0 }, { name: 'delivered', value: false }, { name: 'malformed', value: { unexpected: true } }] },
      { role: 'agent' }),
    row('whatsapp-template', 'template', { text: 'WhatsApp template stays separate' }, { channel: 'whatsapp' }),
    row('ambiguous-template', 'template', { text: 'Untagged template in mixed conversation' }, { channel: 'digital' }),
  ];
  const historyRows = [row('nested-template', 'template', { template: { template_id: 'viber-legacy-history',
    language: 'en', variables: { status: 'Ready for pickup' } } }, { channel: 'digital', conversation_id: archived.conversation_id })];
  await mockPlatform(popup, requests, { digital: { history: archived, viberMessages: { rows, historyRows } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(item => item.method === 'get-current-conversations')),
    'Viber account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), current);
  const click = selector => popup.$eval(selector, node => node.click());
  const getCard = (scope, text) => popup.$$eval(scope + ' .viber-message', (cards, wanted) => {
    const card = cards.find(node => node.textContent.includes(wanted));
    if (!card) return null;
    const action = card.querySelector('a.viber-action');
    return { text: card.innerText, image: card.querySelector('img')?.naturalWidth || 0,
      first: card.firstElementChild?.className, video: Boolean(card.querySelector('video')),
      url: action?.href || '', linkRel: action?.rel || '',
      overflows: card.scrollWidth > card.clientWidth + 1 };
  }, text);
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await until(async () => (await getCard('.transcript', 'Viber image caption'))?.image > 0, 'Viber image loaded');
  const image = await getCard('.transcript', 'Viber image caption');
  assert.equal(image.first, 'viber-body');
  assert.equal(image.url, 'https://example.invalid/catalog');
  assert.equal(image.linkRel, 'noopener noreferrer');
  assert.equal(image.overflows, false);
  await popup.waitForSelector('.transcript .viber-message video');
  await popup.$eval('.transcript .viber-message video', player => {
    player.preload = 'auto';
    player.load();
  });
  await popup.waitForFunction(() => {
    const player = document.querySelector('.transcript .viber-message video');
    return player?.videoWidth === 16 && player.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
  });
  const video = await getCard('.transcript', 'Viber video caption');
  assert.equal(video.video, true);
  assert.equal(video.first, 'attachment');
  assert.equal(video.url, 'https://example.invalid/video');
  await until(async () => (await getCard('.transcript', 'Viber image attachment'))?.image > 0, 'Viber image file loaded');
  assert.equal(await getCard('.transcript', 'Viber ordinary document'), null);
  assert.equal((await getCard('.transcript', 'Unsafe destination')).url, '');
  assert.doesNotMatch((await getCard('.transcript', 'Ready Viber template content')).text, /hide-template-id/);
  const template = (await getCard('.transcript', 'viber-order-fixture')).text;
  assert.match(template, /Viber Template/);
  assert.match(template, /order\s+0/);
  assert.match(template, /delivered\s+false/);
  assert.doesNotMatch(template, /malformed|unexpected/);
  assert.equal(await getCard('.transcript', 'Untagged template in mixed conversation'), null);
  assert.ok(await popup.$$eval('.transcript .template-message', messages =>
    messages.some(node => node.textContent.includes('WhatsApp template stays separate'))));
  const mediaRequests = requests.filter(item => item.path.endsWith('/media/getUrlByMediaId'));
  assert.ok(mediaRequests.every(item => item.token === 'digital-omni'));
  assert.deepEqual([...new Set(mediaRequests.map(item => new URL(item.url).searchParams.get('media_id')))].sort(),
    ['viber-image', 'viber-image-file', 'viber-video']);
  assert.ok(!requests.some(item => item.path === '/admin/saas_plat/file' && new URL(item.url).searchParams.get('id') === 'viber-image-file'));
  const downloadPath = join(profile, 'viber-downloads');
  mkdirSync(downloadPath);
  const downloadSession = await popup.createCDPSession();
  await downloadSession.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath });
  await popup.waitForSelector('.transcript .attachment .file-download-link[title="receipt.pdf"]');
  await popup.$$eval('.transcript .bubble', nodes => nodes.find(node => node.textContent.includes('Viber ordinary document'))
    .querySelector('.file-download-link').click());
  const downloaded = await until(() => {
    try { return readFileSync(join(downloadPath, 'receipt.pdf'), 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }, 'Viber PDF downloaded with its message filename');
  assert.equal(downloaded, 'Viber document fixture');
  await downloadSession.detach();
  assert.ok(requests.some(item => item.token === 'digital-omni' && item.path.endsWith('/media/getUrlByMediaId') &&
    new URL(item.url).searchParams.get('media_id') === 'viber-document'));

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await until(() => popup.$eval('.conversation', node => node.textContent.includes('Archived Viber transcript')).catch(() => false),
    'Viber history list');
  await click('.conversation');
  const archivedTemplate = await until(() => getCard('.transcript', 'viber-legacy-history'), 'single-channel archived Viber template');
  assert.match(archivedTemplate.text, /status\s+Ready for pickup/);
  assert.equal(await popup.$('.compose'), null);
  await click('.chat-heading button:first-child');
  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await until(async () => (await getCard('.history', 'Viber image attachment'))?.image > 0, 'customer history Viber image');
  assert.match((await getCard('.history', 'viber-order-fixture')).text, /delivered\s+false/);
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.some(item => item.method === 'send')), false);
  console.log('Omni Viber image and decoded video, template compatibility, image-file display and customer history passed.');
}

async function checkCarouselMessages(popup, site) {
  const requests = [];
  const current = { conversation_id: 'carousel-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Carousel fixture', channel: 'digital', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178' };
  const archived = { ...current, conversation_id: 'carousel-history', customer_name: 'Archived carousel fixture' };
  const card = (text, format, mediaId, button) => ({ components: [
    ...(mediaId ? [{ type: 'HEADER', format, media_id: mediaId }] : []),
    { type: 'BODY', text },
    { type: 'BUTTONS', buttons: [button] },
  ] });
  const cards = [card('Carousel image card', 'IMAGE', 'carousel-image', { type: 'QUICK_REPLY', text: 'Read only label' }),
    card('Carousel video card', 'VIDEO', 'carousel-video', { type: 'FLOW', flow_id: 'carousel-two', text: 'Preview second card' }),
    card('Carousel text card', '', '', { type: 'FLOW', flow_id: 'carousel-three', text: 'Preview third card' })];
  const frame = { method: 'send', message_type: 'template', message_id: 'carousel-message', role: 'agent',
    channel: 'whatsapp', conversation_id: current.conversation_id, tenant_id: 'synthetic',
    service_account: current.service_account, user_channel_id: current.user_channel_id, from_id: -1,
    create_time: Date.now() - 100, message: { text: 'Carousel content', carousel_cards: cards } };
  const withoutFlow = { ...frame, message_type: 'text', message_id: 'carousel-without-flow', create_time: Date.now(),
    message: { carousel_cards: [card('Standalone card without Flow', '', '', { type: 'QUICK_REPLY', text: 'View label' })] } };
  const standaloneFlow = { ...frame, message_type: 'interactive', message_id: 'standalone-flow', create_time: Date.now() + 1,
    message: { interactive: { type: 'flow', action: { parameters: { flow_id: 'standalone-flow', flow_cta: 'Standalone Flow' } } } } };
  const settings = { rows: [frame, withoutFlow, standaloneFlow], historyRows: [{ ...frame, conversation_id: archived.conversation_id }],
    previewUrl: `${site}/flow-preview` };
  await mockPlatform(popup, requests, { digital: { history: archived, carouselMessages: settings } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(item => item.method === 'get-current-conversations')),
    'carousel account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const showConversation = value => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), value);
  await showConversation(current);
  const click = selector => popup.$eval(selector, node => node.click());
  const flowReads = () => requests.filter(item => item.path.includes('/flows/carousel-'));
  const track = '.transcript .template-carousel';
  const position = (scope, number) => popup.waitForFunction((selector, value) => {
    const progress = document.querySelector(selector + ' .carousel-progress');
    const viewport = progress?.previousElementSibling;
    const card = viewport?.children[value - 1];
    const target = card ? Math.min(card.offsetLeft, viewport.scrollWidth - viewport.clientWidth) : null;
    return progress?.getAttribute('aria-label') === `Carousel message ${value} / 3` &&
      progress.children[value - 1]?.classList.contains('active') && target != null && Math.abs(viewport.scrollLeft - target) < 2;
  }, {}, scope, number);
  const modalFrame = '.iframe-flow-preview-modal .flow-preview-frame iframe';
  const openPreview = async (selector, flowId, domClick = false) => {
    const before = flowReads().length;
    if (domClick) await click(selector); else await popup.click(selector);
    await until(() => flowReads().length === before + 1, 'Flow request for ' + flowId);
    assert.equal(flowReads().at(-1).path, '/home/api/flows/' + flowId + '/preview');
    assert.equal(flowReads().at(-1).token, 'digital-omni');
  };
  const closePreview = async () => {
    await popup.$$eval('.flow-preview-actions button', buttons => buttons.find(button => button.getClientRects().length)?.click());
    await popup.waitForSelector(modalFrame, { hidden: true });
  };

  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await position('.transcript', 1);
  assert.ok(await popup.$$eval(track, lists => lists.some(list => list.children.length === 1 &&
    list.textContent.includes('Standalone card without Flow'))));
  await popup.waitForFunction(() => document.querySelector('.transcript .carousel-card img')?.naturalWidth > 0);
  await popup.waitForSelector('.transcript .carousel-card video');
  await popup.$eval('.transcript .carousel-card video', node => { node.preload = 'auto'; node.load(); });
  await popup.waitForFunction(() => document.querySelector('.transcript .carousel-card video')?.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);
  const media = requests.filter(item => item.path.endsWith('/media/getMediaUrl'));
  assert.deepEqual(media.map(item => new URL(item.url).searchParams.get('media_id')).sort(), ['carousel-image', 'carousel-video']);
  assert.ok(media.every(item => item.token === 'digital-omni' && new URL(item.url).searchParams.get('wa_phone') === current.user_channel_id));
  assert.ok(!requests.some(item => item.path === '/admin/saas_plat/file' && item.url.includes('carousel-')));

  await popup.focus(track);
  await popup.keyboard.press('ArrowRight');
  await position('.transcript', 2);
  await popup.keyboard.press('End');
  await position('.transcript', 3);
  await popup.keyboard.press('Home');
  await position('.transcript', 1);
  const point = await popup.$eval(track, node => {
    node.scrollIntoView({ block: 'center' });
    const rect = node.getBoundingClientRect();
    const start = rect.right - 28, end = rect.left + 12;
    for (let y = Math.max(1, rect.top + 5); y < Math.min(innerHeight, rect.bottom - 5); y += 2) {
      const hit = document.elementFromPoint(start, y);
      if (node.contains(hit) && node.contains(document.elementFromPoint(end, y)) &&
          !hit.closest('a, button, input, textarea, select, audio, video')) {
        return { start, end, y, fits: rect.left >= 0 && rect.right <= innerWidth + 1 };
      }
    }
    return null;
  });
  assert.ok(point?.fits, 'drag starts on an inert and visible portion of the carousel');
  await popup.mouse.move(point.start, point.y);
  await popup.mouse.down();
  await popup.mouse.move(point.end, point.y, { steps: 8 });
  await popup.waitForSelector(track + '.is-dragging');
  await popup.mouse.up();
  await position('.transcript', 2);
  assert.equal(flowReads().length, 0);
  const newAccount = '12025550179';
  await showConversation({ ...current, user_channel_id: newAccount });
  await until(() => requests.filter(item => item.path.endsWith('/media/getMediaUrl') &&
    new URL(item.url).searchParams.get('wa_phone') === newAccount).length === 2,
  'unchanged carousel media IDs are resolved for the current account');
  await position('.transcript', 2);
  await openPreview(track + ' .carousel-card:nth-child(2) .flow-preview-entry', 'carousel-two');
  await popup.waitForSelector(modalFrame);
  await closePreview();

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await until(() => popup.$eval('.conversation', node => node.textContent.includes('Archived carousel fixture')).catch(() => false),
    'archived carousel conversation');
  await click('.conversation');
  await position('.transcript', 1);
  await popup.focus(track);
  await popup.keyboard.press('End');
  await position('.transcript', 3);
  assert.equal(await popup.$('.compose'), null);
  await openPreview(track + ' .carousel-card:nth-child(3) .flow-preview-entry', 'carousel-three', true);
  await popup.waitForSelector(modalFrame);
  await closePreview();

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await position('.history', 1);
  assert.equal(await popup.$eval('.history .flow-message .flow-preview-entry', button => button.disabled), true);
  await popup.focus('.history .template-carousel');
  await popup.keyboard.press('End');
  await position('.history', 3);
  const historyAction = '.history .carousel-card:nth-child(3) .flow-preview-entry';
  await popup.waitForSelector(historyAction + ':not(:disabled)');
  await openPreview(historyAction, 'carousel-three', true);
  await popup.waitForSelector(modalFrame);
  await closePreview();
  let resolvePreview;
  settings.previewGate = new Promise(resolve => { resolvePreview = resolve; });
  await openPreview(historyAction, 'carousel-three', true);
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[0].click());
  await popup.waitForSelector('.detail-tabs .ant-tabs-tab:first-child [aria-selected="true"]');
  resolvePreview();
  await popup.waitForSelector('.iframe-flow-preview-modal', { hidden: true });
  assert.equal(await popup.$(modalFrame), null);
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.some(item => item.method === 'send')), false);
  console.log('Omni carousel media, keyboard navigation, drag and dots, and scoped Flow previews passed.');
}

async function checkAudioMessages(popup) {
  const origin = 'https://nxlink.nxcloud.com';
  const requests = [];
  const active = { conversation_id: 'audio-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Audio fixture', channel: 'digital', sub_channel: 'whatsapp', service_account: '12025550177',
    user_channel_id: '12025550178' };
  const archived = { ...active, conversation_id: 'audio-history', customer_name: 'Archived AMR fixture' };
  const row = (id, message_type, message, extra = {}) => ({ method: 'send', message_id: id, message_type, message,
    role: 'visitor', channel: 'whatsapp', conversation_id: active.conversation_id, tenant_id: 'synthetic',
    to: 'digital-omni', create_time: Date.now(), ...extra });
  const archivedAudio = row('history-amr', 'voice', {}, { conversation_id: archived.conversation_id, channel: 2,
    user_channel_id: archived.user_channel_id, media_id: 'historical-amr', filename: 'archived.amr', mime_type: 'audio/amr' });
  const unsupported = row('history-wide', 'voice', { url: origin + '/fixture-wide.awb', filename: 'wide.awb',
    mime_type: 'audio/amr-wb' }, { conversation_id: archived.conversation_id });
  const zalo = row('history-zalo', 'voice', { media_id: 'zalo-archived-audio', filename: 'zalo.amr' },
    { conversation_id: archived.conversation_id, channel: 'zoa', user_id: -1 });
  const samples = 8000 * 4;
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24);
  bytes.writeUInt32LE(16000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) bytes.writeInt16LE(Math.round(1500 * Math.sin(2 * Math.PI * i * 440 / 8000)), 44 + i * 2);
  const settings = { activeRows: [row('ordinary-wav', 'audio', { url: origin + '/fixture-audio.wav', filename: 'ordinary.wav' })],
    historyRows: [archivedAudio, unsupported, zalo], mediaHits: [], files: {
      '/fixture-audio.wav': { type: 'audio/wav', bytes },
      '/fixture-amr': { type: 'audio/amr', bytes: readFileSync(join(__dirname, 'tone.amr')) },
      '/fixture-wide.awb': { type: 'audio/amr-wb', bytes: Buffer.from('#!AMR-WB\n') },
    } };
  await mockPlatform(popup, requests, { digital: { history: archived, audioMessages: settings } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(item => item.method === 'get-current-conversations')),
    'audio account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), active);
  const downloadPath = join(profile, 'fixture-downloads');
  mkdirSync(downloadPath);
  const cdp = await popup.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath });
  const click = selector => popup.$eval(selector, node => node.click());
  const player = '.transcript .audio-player';
  const getAudio = selector => popup.$eval(selector + ' audio', node => ({ src: node.getAttribute('src'),
    paused: node.paused, time: node.currentTime, duration: node.duration,
    seekable: node.seekable.length ? [node.seekable.start(0), node.seekable.end(0)] : [] }));
  const play = async selector => {
    await popup.click(selector + ' .audio-play');
    await until(async () => {
      const state = await getAudio(selector);
      return !state.paused && state.time > 0.1;
    }, 'browser is playing decoded audio');
  };
  const pauseAndSeek = async selector => {
    await popup.click(selector + ' .audio-play');
    assert.equal((await getAudio(selector)).paused, true);
    const slider = selector + ' input[type="range"]';
    await popup.$eval(slider, node => node.scrollIntoView({ block: 'center', inline: 'center' }));
    const handle = await until(() => popup.$eval(slider, node => {
      const rect = node.getBoundingClientRect();
      const start = rect.left + 5 + Number(node.value) / Number(node.max) * (rect.width - 10);
      const end = rect.left + 0.67 * rect.width;
      const y = rect.top + rect.height / 2;
      if (!node.disabled && document.elementFromPoint(start, y) === node && document.elementFromPoint(end, y) === node) {
        return { start, end, y };
      }
      return null;
    }), 'clickable audio slider');
    await popup.mouse.move(handle.start, handle.y);
    await popup.mouse.down();
    await popup.mouse.move(handle.end, handle.y, { steps: 8 });
    await popup.mouse.up();
    const sought = await getAudio(selector);
    const fraction = sought.time / sought.duration;
    assert.ok(sought.paused && fraction > 0.57 && fraction < 0.78, JSON.stringify(sought));
  };
  const download = async name => {
    await popup.click(player + ' .audio-more');
    await popup.waitForSelector('.audio-options .audio-download', { visible: true });
    await popup.click('.audio-options .audio-download');
    const file = await until(() => {
      try { return readFileSync(join(downloadPath, name)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }, 'download ' + name);
    await click(player + ' .audio-more');
    return file;
  };
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await popup.waitForSelector(player + ' .audio-play');
  await play(player);
  assert.equal(await popup.$eval(player + ' .audio-play', node => node.getAttribute('aria-label')), 'Pause Audio');
  await pauseAndSeek(player);
  assert.deepEqual(await download('ordinary.wav'), bytes);

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await until(() => popup.$eval('.conversation', node => node.textContent.includes('Archived AMR fixture')).catch(() => false),
    'archived AMR conversation');
  await click('.conversation');
  await popup.waitForSelector(player + ' audio[src^="blob:"]');
  await play(player);
  const amr = await getAudio(player);
  assert.ok(amr.duration > 2.8 && amr.duration < 3.2, JSON.stringify(amr));
  await pauseAndSeek(player);
  const wave = await download('archived.wav');
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wave.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wave.readUInt32LE(24), 8000);
  assert.ok(Array.from({ length: 800 }, (_, i) => Math.abs(wave.readInt16LE(44 + i * 2))).some(value => value > 50));
  const lookup = requests.find(item => item.path.endsWith('/media/getMediaUrl'));
  assert.equal(lookup.token, 'digital-omni');
  assert.equal(new URL(lookup.url).searchParams.get('wa_phone'), archived.user_channel_id);
  assert.ok(settings.mediaHits.includes(lookup.origin + '/fixture-amr?signature=one%2Btwo&order=b%2Fa'),
    JSON.stringify(settings.mediaHits));
  const zaloLookup = requests.find(item => item.path === '/admin/saas_plat/file' && item.url.includes('zalo-archived-audio'));
  assert.equal(new URL(zaloLookup.url).searchParams.get('wa_phone'), 'zalo_oa');
  await popup.waitForSelector('.transcript .audio-attachment-status[role="alert"]');
  assert.equal(await popup.$$eval(player, nodes => nodes.length), 1);

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  const customerPlayer = '.history .audio-player';
  await popup.waitForSelector(customerPlayer + ' audio[src^="blob:"]');
  await play(customerPlayer);
  const historyBlob = (await getAudio(customerPlayer)).src;
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[0].click());
  await popup.waitForFunction(selector => !document.querySelector(selector), {}, customerPlayer + ' audio');
  assert.equal(await popup.evaluate(url => fetch(url).then(() => false, () => true), historyBlob), true);
  await cdp.detach();
  console.log('Omni audio playback, pause, physical seeking, browser downloads, AMR-NB decoding and history cleanup passed.');
}

async function checkImagePreview(popup) {
  const origin = 'https://nxlink.nxcloud.com';
  const asset = name => origin + '/fixture-preview/' + name + '?signature=one%2Btwo&order=b%2Fa';
  const active = { conversation_id: 'preview-active', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Active image fixture', channel: 'digital', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178' };
  const history = { ...active, conversation_id: 'preview-history', customer_name: 'Historical image fixture' };
  const row = (id, type, conversation, fields) => ({
    method: 'send', message_id: id, message_type: type, message: {}, role: 'visitor', channel: 2,
    tenant_id: conversation.tenant_id, conversation_id: conversation.conversation_id,
    user_channel_id: conversation.user_channel_id, create_time: Date.now(), ...fields,
  });
  const previews = { hits: [], activeUrl: asset('active'), historyUrl: asset('history'),
    activeRows: [row('preview-active-image', 'image', active,
      { media_id: 'preview-active-id', media_link: asset('expired'), filename: 'active snapshot.png' })],
    historyRows: [row('preview-history-image', 'sticker', history,
      { media_id: 'preview-history-id', filename: 'history sticker.png' })],
    customerRows: [row('preview-customer-image', 'image', history,
      { message: { url: asset('customer'), filename: 'customer snapshot.png' } })],
  };
  const requests = [];
  await mockPlatform(popup, requests, { digital: { history, imagePreview: previews } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(item => item.method === 'get-current-conversations')),
    'image preview account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), active);
  const click = selector => popup.$eval(selector, node => node.click());
  const wrap = '.ant-image-preview-wrap';
  const previewImage = wrap + ' .ant-image-preview-img';
  const zoom = action => wrap + ' [aria-label="zoom-' + action + '"]';
  const visibleThumbnail = '.transcript .attachment-image';
  const pages = await popup.browser().pages();

  const open = async (selector, url, keyboard = false) => {
    await popup.waitForFunction(sel => document.querySelector(sel + ' img')?.naturalWidth === 640, {}, selector);
    if (keyboard) {
      await popup.focus(selector);
      await popup.keyboard.press('Enter');
    } else {
      await popup.click(selector + ' img');
    }
    await popup.waitForSelector(previewImage, { visible: true });
    await popup.waitForFunction((sel, url) => Array.from(document.querySelectorAll(sel)).some(image => {
      const rect = image.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && image.naturalWidth === 640 && image.getAttribute('src') === url;
    }), {}, previewImage, url);
    assert.equal((await popup.browser().pages()).length, pages.length, 'preview stays inside the popup');
  };
  const scale = async expected => popup.waitForFunction((sel, expected) =>
    Array.from(document.querySelectorAll(sel)).some(image =>
      image.getBoundingClientRect().width > 0 && new DOMMatrix(getComputedStyle(image).transform).a === expected
    ), {}, previewImage, expected);
  const closed = () => popup.waitForFunction(sel =>
    Array.from(document.querySelectorAll(sel)).every(node => node.getBoundingClientRect().width === 0), {}, wrap);

  await popup.waitForSelector('.conversation', { visible: true });
  await popup.click('.conversation');
  const retry = '.transcript .attachment button:not(.attachment-image)';
  await popup.waitForSelector(retry, { visible: true, timeout: 6000 }).catch(async error => {
    const attachment = await popup.$eval('.transcript .attachment', node => ({
      text: node.textContent, src: node.querySelector('img')?.src, width: node.querySelector('img')?.naturalWidth,
    })).catch(() => null);
    throw new Error('Image retry did not appear: ' + JSON.stringify({ attachment, hits: previews.hits }), { cause: error });
  });
  assert.match(await popup.$eval(retry, node => node.textContent), /Retry/);
  await popup.click(retry);
  await open(visibleThumbnail, previews.activeUrl);
  await scale(1);
  assert.equal(await popup.$eval(previewImage, image => image.offsetWidth <= innerWidth &&
    image.offsetHeight <= innerHeight), true, 'image fits the 256×460 popup before zooming');
  await popup.click(zoom('in'));
  await scale(2);
  await popup.click(zoom('out'));
  await scale(1);
  await popup.keyboard.press('Escape');
  await closed();
  await popup.waitForFunction(sel => document.activeElement === document.querySelector(sel), {}, visibleThumbnail);

  await click('.chat-heading button:first-child');
  const historyTab = '.workbench-tabs > button:nth-of-type(2)';
  await popup.waitForSelector(historyTab, { visible: true });
  await popup.click(historyTab);
  await until(() => popup.$$eval('.conversation', (nodes, name) => nodes.some(node => node.textContent.includes(name)), history.customer_name),
    'archived image conversation');
  await popup.$$eval('.conversation', (nodes, name) => nodes.find(node => node.textContent.includes(name)).click(), history.customer_name);
  await open(visibleThumbnail, previews.historyUrl, true);
  await scale(1);
  await popup.click(zoom('in'));
  await scale(2);
  await popup.click(wrap + ' [aria-label="close"]');
  await closed();
  await open(visibleThumbnail, previews.historyUrl);
  await scale(1);
  await click('.chat-heading button:first-child');
  await closed();

  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await open('.history .attachment-image', asset('customer'));
  await scale(1);
  await popup.click(zoom('in'));
  await scale(2);
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[0].click());
  await closed();

  assert.ok([asset('expired'), previews.activeUrl, previews.historyUrl, asset('customer')]
    .every(url => previews.hits.includes(url)), JSON.stringify(previews.hits));
  const lookups = requests.filter(item => item.path.endsWith('/media/getMediaUrl') && item.url.includes('preview-'));
  assert.deepEqual(lookups.map(item => new URL(item.url).searchParams.get('media_id')),
    ['preview-active-id', 'preview-history-id']);
  assert.ok(lookups.every(item => item.token === 'digital-omni' &&
    new URL(item.url).searchParams.get('wa_phone') === active.user_channel_id));
  console.log('Omni active, archived and customer history previews passed at 256×460, including zoom, retry, focus and view cleanup.');
}

async function checkChatBackground({ popup, customer, inactive, post, site }) {
  const current = { conversation_id: 'active-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Active chat background fixture', channel: 'digital', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178' };
  const history = { ...current, conversation_id: 'history-background', customer_name: 'Archived chat background fixture' };
  const path = name => '/fixture-chat-background/' + name + '.svg?signature=one%2Btwo';
  const responses = [];
  popup.on('response', response => {
    if (response.url().startsWith(site + '/fixture-chat-background/')) {
      responses.push({ url: response.url(), ok: response.ok() });
    }
  });
  const set = (page, callingBgUrl) => post(page, { type: 'userCustomConfig', content: { callingBgUrl } });
  await customer.bringToFront();
  await inactive.reload();
  await set(inactive, site + path('inactive'));
  await set(customer, path('active'));
  await mockPlatform(popup, [], { digital: { history, latestMessage: {
    method: 'send', role: 'agent', message_id: 'background-agent', conversation_id: current.conversation_id,
    message_type: 'text', channel: 'whatsapp', message: { text: 'Synthetic outbound text' }, create_time: Date.now(),
  } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await popup.setViewport({ width: 320, height: 640 });
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(item => item.method === 'get-current-conversations')),
    'chat background account logged in');
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), current);
  const waitBackground = url => popup.waitForFunction(value => {
    const transcript = document.querySelector('.digital-workbench .transcript');
    return transcript && getComputedStyle(transcript).backgroundImage === (value ? 'url("' + value + '")' : 'none');
  }, { timeout: 10000 }, url);
  const assertRendered = url => until(() => responses.some(response => response.url === url && response.ok),
    'download of background image ' + url);
  const bubbleStyles = () => popup.$$eval('.transcript .bubble', bubbles => bubbles.map(node => {
    const style = getComputedStyle(node);
    return [node.textContent, style.backgroundColor, style.color, style.fontSize, style.borderRadius];
  }));
  await popup.waitForSelector('.conversation', { visible: true });
  await popup.click('.conversation');
  await popup.waitForSelector('.transcript .outbound .bubble', { visible: true });
  await waitBackground(site + path('active'));
  await assertRendered(site + path('active'));
  const decoratedActive = await bubbleStyles();
  await set(customer, null);
  await waitBackground('');
  assert.deepEqual(await bubbleStyles(), decoratedActive);
  await set(customer, path('active'));
  await waitBackground(site + path('active'));
  assert.deepEqual(await popup.$eval('.transcript', node => {
    const computed = getComputedStyle(node);
    return [computed.backgroundSize, computed.backgroundPosition, computed.backgroundRepeat,
      getComputedStyle(node.closest('.digital-workbench')).backgroundImage,
      getComputedStyle(node.closest('.digital-workbench').querySelector('.compose')).backgroundImage];
  }), ['cover', '50% 50%', 'no-repeat', 'none', 'none']);
  await post(customer, { type: 'userCustomConfig', content: { dialDisabled: true } });
  await customer.evaluate(url => new Promise(resolve => {
    const frame = document.createElement('iframe');
    const data = { type: 'userCustomConfig', content: { callingBgUrl: url } };
    window.addEventListener('message', function observed(event) {
      if (event.source !== frame.contentWindow) return;
      window.removeEventListener('message', observed);
      frame.remove();
      resolve();
    });
    frame.srcdoc = '<script>parent.postMessage(' + JSON.stringify(data) + ', "*")<' + '/script>';
    document.body.append(frame);
  }), site + path('nested'));
  await set(inactive, path('other-tab'));
  await sleep(250);
  await waitBackground(site + path('active')).catch(async error => {
    const routing = await popup.evaluate(async () => ({
      applied: getComputedStyle(document.querySelector('.digital-workbench .transcript')).backgroundImage,
      appearance: await chrome.runtime.sendMessage({ active: 'getOmniHostAppearance' }),
      windows: (await chrome.windows.getAll({ populate: true })).map(({ type, focused, tabs }) =>
        ({ type, focused, tabs: tabs.map(({ active, url, status }) => ({ active, url, status })) })),
    }));
    throw new Error('Chat background changed after a partial or inactive update ' + JSON.stringify(routing), { cause: error });
  });
  assert.ok(!responses.some(response => response.url === site + path('nested') || response.url === site + path('other-tab')));

  await inactive.bringToFront();
  await waitBackground(site + path('other-tab'));
  await assertRendered(site + path('other-tab'));
  await customer.bringToFront();
  await waitBackground(site + path('active'));
  await set(customer, 'data:image/svg+xml,<svg/>');
  await waitBackground('');
  await set(customer, path('active'));
  await waitBackground(site + path('active'));

  await popup.$eval('.chat-heading button:first-child', node => node.click());
  const historyTab = '.workbench-tabs > button:nth-of-type(2)';
  await popup.waitForSelector(historyTab, { visible: true });
  await popup.click(historyTab);
  await until(() => popup.$$eval('.conversation', (nodes, name) => nodes.some(node => node.textContent.includes(name)), history.customer_name),
    'archived chat background conversation');
  await popup.click('.conversation');
  await popup.waitForSelector('.transcript .bubble', { visible: true });
  await waitBackground(site + path('active'));
  const decoratedHistory = await bubbleStyles();
  await set(customer, path('history'));
  await waitBackground(site + path('history'));
  await assertRendered(site + path('history'));
  assert.deepEqual(await bubbleStyles(), decoratedHistory);
  await customer.reload();
  await waitBackground('');
  assert.deepEqual(await bubbleStyles(), decoratedHistory);
  await set(customer, path('history'));
  await waitBackground(site + path('history'));
  const focusedBrowserWindow = () => popup.evaluate(async () =>
    (await chrome.windows.getLastFocused({ windowTypes: ['normal'] })).id);
  const focusBrowserWindow = async id => {
    await popup.evaluate(windowId => chrome.windows.update(windowId, { focused: true }), id);
    await until(async () => await focusedBrowserWindow() === id, 'browser window focus ' + id);
  };
  const firstWindowId = await focusedBrowserWindow();
  const secondWindowUrl = site + '/other?page=chat-background-second-window';
  const secondWindowId = await popup.evaluate(async url =>
    (await chrome.windows.create({ url, type: 'normal', focused: true })).id, secondWindowUrl);
  try {
    const target = await popup.browser().waitForTarget(item => item.type() === 'page' && item.url() === secondWindowUrl);
    const secondWindow = await target.page();
    await secondWindow.waitForSelector('.NXL_floating_button');
    await waitBackground('');
    await set(secondWindow, path('second-window'));
    await waitBackground(site + path('second-window'));
    if (headful) {
      await focusBrowserWindow(firstWindowId);
      await waitBackground(site + path('history'));
      await focusBrowserWindow(secondWindowId);
      await waitBackground(site + path('second-window'));
    }
  } finally {
    await popup.evaluate(id => chrome.windows.remove(id), secondWindowId);
  }
  await focusBrowserWindow(firstWindowId);
  await waitBackground(site + path('history'));
  const customerUrl = customer.url();
  await customer.goto('about:blank');
  await waitBackground('');
  await customer.goto(customerUrl);
  console.log('Omni chat backgrounds loaded in active and archived transcripts with unchanged bubble styles and tab/document isolation.');
}

async function checkHostButton({ popup, customer, other, post, site }) {
  function recordEvents() {
    window.customButtonEvents = [];
    window.addEventListener('message', event => {
      if (event.source === window && event.data?.type?.startsWith?.('fixture:button:')) {
        window.customButtonEvents.push({ data: event.data, origin: event.origin, trusted: event.isTrusted });
      }
    });
  }
  for (const page of [customer, other]) {
    await page.evaluateOnNewDocument(recordEvents);
    await page.evaluate(recordEvents);
  }
  const events = page => page.evaluate(() => window.customButtonEvents);
  const set = (page, content) => post(page, { type: 'userCustomButton', content });
  const config = (label, suffix, style = {}) => ({ show: true, buttonText: label, eventName: 'fixture:button:' + suffix, style });
  const event = suffix => ({ data: { type: 'fixture:button:' + suffix }, origin: site, trusted: true });
  const selector = '.host-custom-button';
  const waitLabel = label => popup.waitForFunction((selector, label) =>
    document.querySelector(selector)?.textContent.trim() === label, {}, selector, label);
  const click = async () => {
    await popup.waitForSelector(selector + ':enabled', { visible: true });
    await popup.click(selector);
  };

  await customer.bringToFront();
  await set(other, config('Other tab', 'other'));
  const original = config('Open CRM', 'original', {
    backgroundColor: '#2450bd', color: 'white', 'border-radius': '17px', width: '500px', fontWeight: 700,
    position: 'fixed', inset: '0', zIndex: 9999, backgroundImage: 'url(https://example.invalid/ignored)',
  });
  await set(customer, original);
  const requests = [];
  await mockPlatform(popup, requests, { digital: {} });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await popup.setViewport({ width: 256, height: 460 });
  await waitLabel('Open CRM');
  assert.deepEqual(await events(customer), []);
  assert.deepEqual(await events(other), []);
  assert.deepEqual(await popup.$eval(selector, node => {
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
    return [style.backgroundColor, style.color, style.borderRadius, style.fontWeight, style.backgroundImage,
      style.position !== 'fixed', rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= nav.top];
  }), ['rgb(36, 80, 189)', 'rgb(255, 255, 255)', '17px', '700', 'none', true, true]);
  await click();
  await until(async () => (await events(customer)).length === 1, 'first host button event');
  assert.deepEqual(await events(customer), [event('original')]);
  assert.deepEqual(await events(other), []);

  await set(customer, { show: false });
  await popup.waitForSelector(selector, { hidden: true });
  await set(customer, { show: true, buttonText: '<b>Partial update</b>' });
  await waitLabel('<b>Partial update</b>');
  assert.equal(await popup.$(selector + ' b'), null, 'button text is rendered as plain text');
  await customer.evaluate(payload => new Promise(resolve => {
    const frame = document.createElement('iframe');
    window.addEventListener('message', function observed(event) {
      if (event.source !== frame.contentWindow) return;
      window.removeEventListener('message', observed);
      frame.remove();
      resolve();
    });
    frame.srcdoc = '<script>parent.postMessage(' + JSON.stringify(payload) + ', "*")<' + '/script>';
    document.body.append(frame);
  }), { type: 'userCustomButton', content: config('Untrusted frame', 'nested') });
  await sleep(150);
  await waitLabel('<b>Partial update</b>');

  await popup.evaluate(() => {
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (...args) => {
      if (args[0]?.active !== 'clickOmniHostButton' || !window.deferHostButton) return send(...args);
      window.deferHostButton = false;
      window.resumeHostButton = () => {
        window.resumeHostButton = null;
        return new Promise(resolve => send(args[0], result => {
          args[1](result);
          resolve(result ?? null);
        }));
      };
    };
  });
  const deferClick = async () => {
    await popup.evaluate(() => { window.deferHostButton = true; });
    await click();
    await popup.waitForFunction(() => typeof window.resumeHostButton === 'function');
  };
  const deliver = () => popup.evaluate(() => window.resumeHostButton());
  await deferClick();
  await other.bringToFront();
  await waitLabel('Other tab');
  assert.equal(await deliver(), true, 'a click already made in the old tab is delivered to that tab');
  await until(async () => (await events(customer)).length === 2, 'routed to the original customer document');
  assert.deepEqual(await events(customer), [event('original'), event('original')]);
  assert.deepEqual(await events(other), []);
  await popup.focus(selector);
  await popup.keyboard.press('Enter');
  await until(async () => (await events(other)).length === 1, 'keyboard button event in the second tab');
  assert.deepEqual(await events(other), [event('other')]);

  await deferClick();
  await set(other, config('Updated tab', 'updated'));
  await waitLabel('Updated tab');
  assert.equal(await deliver(), false, 'a replaced configuration cannot receive the old click');
  assert.deepEqual(await events(other), [event('other')]);
  await click();
  await until(async () => (await events(other)).length === 2, 'updated button event');
  assert.deepEqual(await events(other), [event('other'), event('updated')]);

  await customer.bringToFront();
  await waitLabel('<b>Partial update</b>');
  await deferClick();
  await customer.reload();
  await popup.waitForSelector(selector, { hidden: true });
  await set(customer, original);
  await waitLabel('Open CRM');
  assert.equal(await deliver(), false, 'a new document cannot receive a click from the previous document');
  assert.deepEqual(await events(customer), []);

  await set(customer, { eventName: 'webCallReceived', buttonText: '' });
  await waitLabel('Text');
  await click();
  await popup.waitForFunction(() => document.body.textContent.includes('Set a valid event name for this button.'));
  assert.deepEqual(await events(customer), []);
  assert.equal(await customer.evaluate(() => window.customerFixture.callbacks.some(item =>
    item.data.nxlinkType === 'dialStatus' && item.data.content?.callId === 'f35a75e0-c824-123d-e7b2-42010a34f811')), false);
  await set(customer, original);
  await waitLabel('Open CRM');
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'button-legacy'));
  await popup.reload();
  await until(() => requests.some(request => request.path === '/cc/api/fs/webCall/register' && request.token === 'button-legacy'),
    'legacy workbench starts after switching from Omni');
  await popup.waitForSelector('[data-workbench="omni"]', { hidden: true });
  assert.equal(await popup.$(selector), null);
  console.log('Omni host button appearance, partial updates, keyboard, exact callback payload, and tab/document/configuration routing passed.');
}

async function checkConversationContext(popup) {
  const base = '/gw/v1/omni';
  const skillset = id => `${base}/admin/skillsets/${id}`;
  const profile = id => `${base}/admin/context-display-configs/${id}`;
  const context = id => `${base}/cs/contexts/${id}`;
  const current = { conversation_id: 'context-active', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Context fixture', channel: 'digital,voice', sub_channel: ['whatsapp', 'voice'], skillset_id: 'ctx-configured',
    skillset_name: 'Support team', context_id: 'configured-active' };
  const restricted = { ...current, conversation_id: 'context-restricted', customer_name: 'Restricted context fixture',
    skillset_id: 'ctx-disabled', context_id: 'restricted' };
  const stale = { ...current, conversation_id: 'context-stale', customer_name: 'Slow context fixture',
    skillset_id: 'ctx-raw', context_id: 'slow' };
  const history = { ...stale, conversation_id: 'context-history', customer_name: 'Archived context fixture',
    channel: 'digital', sub_channel: 'email', skillset_name: 'Email support team', context_id: 'raw-history' };
  const settings = { responses: {
    [skillset('ctx-configured')]: { context_enabled: true, context_display_config_id: ' ', context_display_config: { id: 'ctx-fields' } },
    [skillset('ctx-disabled')]: { context_enabled: false },
    [skillset('ctx-raw')]: { context_enabled: true },
    [profile('ctx-fields')]: { fields: [
      { field_name: 'reference', label: 'Reference', order: 2 },
      { field_name: 'data.count', label: 'Open orders', order: 1 },
      { field_name: 'source', label: 'Origin', display_section: 'channel_context', channels: ['whatsapp'] },
      { field_name: 'next_step', label: 'Next step', display_section: 'customer_intent', empty_value_policy: 1 },
      { field_name: 'private', label: 'Private field', enabled: false },
      { field_name: 'email_only', label: 'Email only', channels: ['email'] },
      { field_name: 'voice_only', label: 'Voice only', channels: ['voice'] },
      { field_name: 'missing', label: 'Hidden when empty' },
    ] },
    [context('configured-active')]: { data: { reference: 'order-123', count: 0, source: ['Website', 'Referral'],
      private: 'private fixture value', email_only: 'wrong channel value', voice_only: 'inactive channel value',
      unlisted: 'unlisted fixture value' } },
    [context('restricted')]: { data: { protected: 'disabled skill group data' } },
    [context('slow')]: { data: { stale: 'previous conversation context' } },
    [context('raw-history')]: { data: { 'Archived source': 'Email form', 'Order count': 3 } },
  }, failures: { [profile('ctx-fields')]: 1, [context('configured-active')]: 1 }, gates: {} };
  const requests = [];
  await mockPlatform(popup, requests, { digital: { history, contextCard: settings } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'context account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  await popup.evaluate(conversations => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations } })), [current, restricted, stale]);
  const openConversation = name => until(() => popup.$$eval('.conversation', (nodes, name) => {
    const row = nodes.find(node => node.textContent.includes(name));
    if (!row) return false;
    row.click();
    return true;
  }, name), 'open ' + name);
  const card = '.omni-context-drawer .context-info';
  const hasText = (selector, value) => popup.$eval(selector, (node, value) => node.textContent.includes(value), value).catch(() => false);
  const readRequests = path => requests.filter(row => row.path === path);
  const show = async () => {
    await popup.waitForSelector('.context-trigger', { visible: true });
    await popup.click('.context-trigger');
    await popup.waitForSelector(card, { visible: true });
    await popup.waitForFunction(() => {
      const panel = document.querySelector('.omni-context-drawer.ant-drawer-open .ant-drawer-content-wrapper');
      return panel && !/\bant-drawer-\S+-(enter|appear|leave)\b/.test(panel.className) &&
        !panel.getAnimations().some(animation => animation.playState === 'running');
    });
  };
  const close = async () => {
    await popup.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, card + ' header button');
    await popup.keyboard.press('Escape');
    await popup.waitForSelector(card, { hidden: true });
    await popup.waitForFunction(() => document.activeElement === document.querySelector('.context-trigger'));
  };
  const back = async () => {
    await popup.$eval('.chat-heading button:first-child', button => button.click());
    await popup.waitForSelector('.workbench-tabs', { visible: true });
  };

  await openConversation(current.customer_name);
  assert.equal(readRequests(skillset('ctx-configured')).length, 0);
  await show();
  assert.ok(await hasText(card + ' .context-overview', 'WhatsApp'));
  assert.ok(await hasText(card + ' .context-overview', 'Support team'));
  assert.ok(await hasText(card + ' .context-overview', 'context-active'));
  await selectOmniInfoTab(popup, 'Context');
  await popup.waitForSelector(card + ' .context-retry', { visible: true });
  assert.equal(readRequests(context('configured-active')).length, 0, 'a failed configured profile does not read raw context');
  await popup.click(card + ' .context-retry');
  await until(() => readRequests(context('configured-active')).length === 1, 'context requested after successful profile retry');
  await popup.waitForSelector(card + ' .context-retry', { visible: true });
  await popup.click(card + ' .context-retry');
  await popup.waitForSelector(card + ' .context-section h3', { visible: true });
  const fields = await popup.$$eval(card + ' .context-section', sections => sections.map(section => [
    section.querySelector('h3')?.textContent, ...[...section.querySelectorAll('dl > div')].map(row => [
      row.querySelector('dt').textContent, row.querySelector('dd').textContent,
    ]),
  ]));
  assert.deepEqual(fields, [['Key Information', ['Open orders', '0'], ['Reference', 'order-123']],
    ['Channel Context', ['Origin', 'Website'], ['Origin', 'Referral']], ['Customer Intent', ['Next step', '—']]]);
  assert.ok(requests.filter(row => row.path.includes('ctx-configured') || row.path.includes('ctx-fields') ||
    row.path.includes('configured-active')).every(row => row.token === 'digital-omni'));
  await popup.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, card + ' header button');
  await popup.waitForFunction(selector => {
    const rect = document.querySelector(selector)?.getBoundingClientRect();
    return rect?.left > 0 && Math.abs(rect.right - innerWidth) <= 1;
  }, { timeout: 4000 }, card).catch(async error => {
    const layout = await popup.$eval(card, node => {
      const metrics = [];
      for (let item = node; item; item = item.parentElement) {
        const rect = item.getBoundingClientRect();
        const style = getComputedStyle(item);
        metrics.push([item.className, rect.x, rect.width, item.scrollLeft, style.position, style.left,
          style.right, style.transform, style.display]);
      }
      return metrics;
    });
    throw Error('Drawer is not aligned to the right side: ' + JSON.stringify(layout), { cause: error });
  });
  if (process.env.NXLINK_SMOKE_CONTEXT_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_CONTEXT_SCREENSHOT });
  await close();
  await back();

  await openConversation(restricted.customer_name);
  await show();
  await until(() => readRequests(skillset('ctx-disabled')).length === 1, 'disabled skill group queried');
  assert.equal(await popup.$$eval(card + ' [role="tab"]', tabs => tabs.some(tab => tab.textContent.trim() === 'Context')), false);
  assert.equal(readRequests(context('restricted')).length, 0);
  await close();
  await back();

  let releaseStale;
  settings.gates[context('slow')] = new Promise(resolve => { releaseStale = resolve; });
  await openConversation(stale.customer_name);
  await show();
  await until(() => readRequests(context('slow')).length === 1, 'old context request is in flight');
  await close();
  await back();
  await popup.$eval('.workbench-tabs button:nth-child(2)', button => button.click());
  await openConversation(history.customer_name);
  await show();
  await selectOmniInfoTab(popup, 'Context');
  await until(() => hasText(card + ' .context-section', 'Email form'), 'archived context with no display profile');
  const oldResponse = popup.waitForResponse(response => response.url().endsWith(context('slow')));
  releaseStale();
  await oldResponse;
  assert.ok(await hasText(card + ' .context-overview', 'Email support team'));
  assert.ok(await hasText(card + ' .context-section', 'Email form'));
  assert.equal(await hasText(card, 'previous conversation context'), false);
  await close();
  console.log('Omni conversation source, configured fields, permissions, retries and active/history context isolation passed.');
}

async function checkWhatsappWindow(popup) {
  const first = { conversation_id: 'window-first', tenant_id: 'synthetic', customer_name: 'WhatsApp window first',
    channel: 'digital', sub_channel: ['webchat', 'whatsapp'], service_account: '12025550177',
    cdpProfile: { id: 'window-customer-a', whats_app_phone: '12025550108' } };
  const second = { ...first, conversation_id: 'window-second', customer_id: 'window-customer-b', cdpProfile: undefined,
    service_account: '12025550188', customer_name: 'WhatsApp window second' };
  const history = { ...first, conversation_id: 'window-history', customer_name: 'Archived WhatsApp window' };
  const firstWindow = { reply: false, remaining: 0 };
  const requests = [];
  await mockPlatform(popup, requests, { digital: { history, whatsappWindow: {
    [first.service_account]: firstWindow, [second.service_account]: { reply: false, remaining: 0 },
  } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'WhatsApp window account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const emit = frame => popup.evaluate(frame => window.voiceSignals.connection.deliver(JSON.stringify(frame)), frame);
  await emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations: [first, second] } });
  const click = selector => popup.$eval(selector, node => node.click());
  const card = '.omni-context-drawer .context-info';
  const button = '.context-wa-window .whatsapp-window';
  const status = name => popup.waitForSelector(`${button}[data-window-status="${name}"]`);
  const label = () => popup.$eval(button, node => node.getAttribute('aria-label'));
  const query = account => requests.filter(row => row.path.endsWith(`/whatsapps/${account}/sessions`));
  const back = async () => {
    await click('.chat-heading .workbench-back-button');
    await popup.waitForSelector('.workbench-tabs', { visible: true });
  };
  const open = async name => {
    await until(() => popup.$$eval('.conversation', (rows, name) => {
      const row = rows.find(node => node.textContent.includes(name));
      row?.click();
      return !!row;
    }, name), 'open ' + name);
    await click('.context-trigger');
    await popup.waitForSelector(card, { visible: true });
    await popup.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, card + ' header button');
  };
  const close = async () => {
    await click(card + ' header button');
    await popup.waitForSelector(card, { hidden: true });
  };
  const message = (id, extra = {}) => ({ method: 'send', message_type: 'text', conversation_id: first.conversation_id,
    tenant_id: 'synthetic', to: 'digital-omni', channel: 'whatsapp', chat_type: '1', message_id: id,
    create_time: Date.now(), message: { text: id }, ...extra });
  await open(first.customer_name);
  await status('closed');
  assert.match(await label(), /expired/);
  const initial = query(first.service_account);
  assert.equal(initial.length, 1, 'the window works without selecting the WhatsApp composer');
  assert.equal(initial[0].token, 'digital-omni');
  assert.deepEqual(Object.fromEntries(new URL(initial[0].url).searchParams),
    { customer_id: first.cdpProfile.id, customer_phone: first.cdpProfile.whats_app_phone });
  await popup.focus(button);
  await popup.waitForSelector('.window-hint .window-status', { visible: true });
  assert.match(await popup.$eval('.window-hint', node => node.textContent), /24 hours/);

  firstWindow.reply = true;
  firstWindow.remaining = 4;
  await emit(message('agent echo', { role: 'agent', chat_type: 0 }));
  await emit(message('webchat inbound', { channel: 'digital', sub_channel: 'webchat' }));
  await emit(message('webchat with mixed metadata', { channel: 'webchat', sub_channel: ['webchat', 'whatsapp'] }));
  await emit(message('mixed digital without a source', { channel: 'digital', sub_channel: ['webchat', 'whatsapp'] }));
  await emit(message('other conversation inbound', { conversation_id: second.conversation_id }));
  await popup.waitForFunction(() => document.querySelector('.transcript')?.textContent.includes('webchat inbound'));
  assert.equal(query(first.service_account).length, 1);
  assert.equal(query(second.service_account).length, 0);
  const incoming = message('the customer renewed the window', { channel: 'digital', sub_channel: ['2'] });
  await emit(incoming);
  await status('open');
  const start = await label();
  assert.match(start, /00:00:0[1-4]/);
  await emit(incoming);
  await emit({ ...incoming, message_id: undefined });
  await until(async () => (await label()) !== start, 'the countdown ticks');
  await status('closed');
  assert.equal(query(first.service_account).length, 2, 'one WhatsApp visitor message triggers exactly one refresh');

  firstWindow.failure = true;
  await emit(message('customer message during a failed refresh'));
  await status('failed');
  await popup.$eval(button, node => { node.blur(); node.focus(); });
  await popup.waitForSelector('.window-retry', { visible: true });
  delete firstWindow.failure;
  firstWindow.remaining = 120;
  await click('.window-retry');
  await status('open');
  assert.equal(query(first.service_account).length, 4);
  assert.match(await label(), /closes in 00:0[12]:/);

  let finish;
  firstWindow.gate = new Promise(resolve => { finish = resolve; });
  await emit(message('late window refresh'));
  await until(() => query(first.service_account).length === 5, 'old conversation request pending');
  await close();
  await back();
  await open(second.customer_name);
  await status('closed');
  const response = popup.waitForResponse(res => res.url().includes(`/whatsapps/${first.service_account}/sessions`));
  finish();
  await response;
  await status('closed');
  assert.equal(query(second.service_account).length, 1);
  assert.equal(new URL(query(second.service_account)[0].url).searchParams.get('customer_id'), second.customer_id);
  await close();
  await back();
  await click('.workbench-tabs button:nth-child(2)');
  await open(history.customer_name);
  assert.equal(await popup.$(button), null);
  assert.equal(query(first.service_account).length, 5);
  console.log('Omni WhatsApp window expiry, countdown, new inbound refresh, deduplication, retry and scoped responses passed.');
}

async function checkComposerShortcuts(popup) {
  const errors = [];
  popup.on('pageerror', error => errors.push(error.message));
  const now = Date.now();
  const web = { conversation_id: 'keys-web', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Keyboard webchat', channel: 'digital', sub_channel: 'webchat', last_active_time: now - 1000 };
  const wa = { ...web, conversation_id: 'keys-wa', customer_name: 'Keyboard WhatsApp', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178', last_active_time: now - 3000 };
  await mockPlatform(popup, [], { digital: {} });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'shortcuts account logged in');
  await popup.setViewport({ width: 320, height: 640 });
  await popup.evaluate(({ web, wa, time }) => window.voiceSignals.connection.deliver(JSON.stringify({
    method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations: [web, wa],
      tasks: [{ task_id: 'shortcut-task', type: 'callback', assigned_at: time, phone: '12025550111' }] },
  })), { web, wa, time: now - 2000 });
  await popup.waitForSelector('.callback-task');
  assert.deepEqual(await popup.$$eval('.conversation', cards => cards.map(card => card.querySelector('strong').textContent.trim())),
    ['Keyboard webchat', 'Scheduled Callback', 'Keyboard WhatsApp']);
  await popup.$eval('.conversation:first-child', card => card.click());

  const textarea = '.compose-input textarea';
  const formatted = '.compose-input .whatsapp-format-content';
  const client = await popup.createCDPSession();
  const writes = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'send' && row.message_type === 'text'));
  const value = selector => popup.$eval(selector, node => (node.value ?? node.innerText).replace(/\u200b/g, ''));
  const focused = selector => popup.waitForFunction(sel => document.activeElement === document.querySelector(sel), {}, selector);
  const ime = async (selector, preedit, text) => {
    const sentBefore = (await writes()).length;
    await popup.$eval(selector, (node, selector) => {
      window.composerImeEvents = [];
      const controller = new AbortController();
      node.ownerDocument.addEventListener('focusout', event => {
        if (event.target === node) controller.abort();
      }, { signal: controller.signal });
      for (const type of ['compositionstart', 'compositionupdate', 'compositionend', 'keydown', 'beforeinput', 'input']) {
        node.ownerDocument.addEventListener(type, e => {
          if (e.target.matches?.(selector)) {
            const entry = { type, key: e.key, keyCode: e.keyCode, shift: e.shiftKey, data: e.data, composing: e.isComposing,
              targetComposing: e.target.composing, trusted: e.isTrusted };
            window.composerImeEvents.push(entry);
            setTimeout(() => { entry.prevented = e.defaultPrevented; }, 0);
          }
        }, { capture: true, signal: controller.signal });
      }
    }, selector);
    await client.send('Input.imeSetComposition', { text: preedit, selectionStart: preedit.length, selectionEnd: preedit.length });
    await popup.keyboard.down('Shift');
    await popup.keyboard.press('ArrowDown');
    await popup.keyboard.up('Shift');
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 });
    await client.send('Input.insertText', { text });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.ok((await value(selector)).includes(text), 'candidate was inserted in the original editor');
    const events = await popup.evaluate(() => window.composerImeEvents);
    assert.ok(events.some(event => event.type === 'compositionstart' && event.trusted), JSON.stringify(events));
    assert.ok(events.some(event => event.type === 'compositionend' && event.data === text), JSON.stringify(events));
    assert.ok(events.some(event => event.key === 'Enter' && event.composing && event.trusted && !event.prevented), JSON.stringify(events));
    assert.ok(events.some(event => event.key === 'ArrowDown' && event.shift && event.composing && !event.prevented), JSON.stringify(events));
    assert.equal((await writes()).length, sentBefore, 'IME confirmation did not send');
  };
  const move = async (direction, destination, editor) => {
    await popup.keyboard.down('Shift');
    await popup.keyboard.press(direction);
    await popup.keyboard.up('Shift');
    await popup.waitForFunction(name => document.querySelector('.chat-customer strong')?.textContent === name, { timeout: 5000 },
      destination).catch(async error => {
      const state = await popup.evaluate(() => ({ heading: document.querySelector('.chat-customer strong')?.textContent,
        focus: document.activeElement?.outerHTML.slice(0, 200), events: window.composerImeEvents?.slice(-20) }));
      throw Error('Could not switch to ' + destination + ': ' + JSON.stringify({ state, errors }), { cause: error });
    });
    await focused(editor);
  };
  const send = async (count, id, message) => {
    await popup.keyboard.press('Enter');
    const messages = await until(async () => {
      const result = await writes();
      return result.length === count ? result : undefined;
    }, 'Enter sends the expected draft');
    assert.equal(messages.at(-1).conversation_id, id);
    assert.equal(messages.at(-1).message.text, message);
  };

  await popup.waitForSelector(textarea);
  await popup.focus(textarea);
  await ime(textarea, 'zhongwen', '中文');
  await popup.keyboard.down('Shift');
  await popup.keyboard.press('Enter');
  await popup.keyboard.up('Shift');
  await popup.keyboard.type('Web draft');
  assert.equal(await value(textarea), '中文\nWeb draft');
  assert.equal((await writes()).length, 0);
  await move('ArrowUp', web.customer_name, textarea);
  await move('ArrowDown', wa.customer_name, formatted);
  await ime(formatted, 'huifu', '回复');
  await popup.keyboard.down('Shift');
  await popup.keyboard.press('Enter');
  await popup.keyboard.up('Shift');
  await popup.keyboard.type('WA draft');
  assert.equal((await writes()).length, 0);
  await move('ArrowDown', wa.customer_name, formatted);
  await move('ArrowUp', web.customer_name, textarea);
  assert.equal(await value(textarea), '中文\nWeb draft');
  await popup.focus('.context-trigger');
  await popup.keyboard.down('Shift');
  await popup.keyboard.press('ArrowDown');
  await popup.keyboard.up('Shift');
  assert.equal(await popup.$eval('.chat-customer strong', node => node.textContent), web.customer_name);
  await popup.focus(textarea);
  await send(1, web.conversation_id, '中文\nWeb draft');
  await popup.waitForSelector(textarea + ':not(:disabled)');
  await popup.focus(textarea);
  await move('ArrowDown', wa.customer_name, formatted);
  await send(2, wa.conversation_id, '回复\nWA draft');
  await client.detach();
  console.log('Omni Enter sends, Shift+Enter line breaks, ordered conversation switching and Chromium IME commits passed in both editors.');
}

async function checkComposerChords(popup) {
  const now = Date.now();
  const web = { conversation_id: 'active-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Chords webchat', channel: 'digital', sub_channel: 'webchat', service_account: 'web',
    user_channel_id: 'chord-visitor', last_active_time: now - 1000,
    parameters: { assist: true, assist_name: 'Fixture assistant', routing: { dnis: 'chord-ai', mode: 'auto-push' } } };
  const wa = { ...web, conversation_id: 'chords-wa', customer_name: 'Chords WhatsApp', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178', last_active_time: now - 2000 };
  const requests = [];
  let finishCheck;
  const fixture = { pendingCheck: new Promise(resolve => { finishCheck = resolve; }) };
  await mockPlatform(popup, requests, { digital: {}, composerChords: fixture,
    translation: { automatic: true, agentLanguage: 'en', customerLanguage: 'es' } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'chords account logged in');
  await popup.setViewport({ width: 320, height: 640 });
  const emit = frame => popup.evaluate(frame => window.voiceSignals.connection.deliver(JSON.stringify(frame)), frame);
  await emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations: [web, wa] } });
  const openWeb = () => until(() => popup.$$eval('.conversation', (cards, name) => {
    const card = cards.find(node => node.textContent.includes(name));
    card?.click();
    return !!card;
  }, web.customer_name), 'open Webchat chord conversation');
  await openWeb();

  const webInput = '.compose-input textarea', waInput = '.compose-input .whatsapp-format-content';
  const client = await popup.createCDPSession();
  const writes = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'send' && row.message_type === 'text'));
  const inputValue = selector => popup.$eval(selector, node => (node.value ?? node.innerText).replace(/\u200b/g, ''));
  const focused = selector => popup.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, selector);
  const heading = name => popup.waitForFunction(name => document.querySelector('.chat-customer strong')?.textContent === name, {}, name);
  const originalAndNext = async () => {
    await popup.keyboard.down('Control');
    await popup.keyboard.down('Alt');
    await popup.keyboard.up('Alt');
    await popup.keyboard.up('Control');
  };
  const adopt = async () => {
    await popup.keyboard.down('Shift');
    await popup.keyboard.down('Space');
    await popup.keyboard.press('Enter');
    await popup.keyboard.up('Space');
    await popup.keyboard.up('Shift');
  };
  const imeProtection = async (conversation, selector, text) => {
    const before = (await writes()).length;
    await popup.focus(selector);
    await popup.$eval(selector, node => {
      window.chordIme = [];
      node.addEventListener('keydown', event => window.chordIme.push({ key: event.key, code: event.code,
        composing: event.isComposing, ctrl: event.ctrlKey, alt: event.altKey, shift: event.shiftKey }), { capture: true });
    });
    await client.send('Input.imeSetComposition', { text: 'pinyin', selectionStart: 6, selectionEnd: 6 });
    await originalAndNext();
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: ' ', code: 'Space', modifiers: 8, windowsVirtualKeyCode: 32 });
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', modifiers: 8, windowsVirtualKeyCode: 229 });
    await client.send('Input.insertText', { text });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', modifiers: 8, windowsVirtualKeyCode: 13 });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    const events = await popup.evaluate(() => window.chordIme);
    assert.ok(events.some(event => event.composing && event.ctrl && event.alt), JSON.stringify(events));
    assert.ok(events.some(event => event.composing && event.shift && event.code === 'Space'), JSON.stringify(events));
    assert.ok(events.some(event => event.composing && event.shift && event.code === 'Enter'), JSON.stringify(events));
    assert.equal(await inputValue(selector), text);
    assert.equal((await writes()).length, before, 'Chinese candidate choice sends no message');
    await heading(conversation.customer_name);
  };
  const suggestions = async (conversation, expected) => {
    const received = { conversation_id: conversation.conversation_id, tenant_id: 'synthetic', to: 'digital-omni',
      customer_id: 'customer-1', channel: conversation.sub_channel };
    const visit = (id, offset, role, chatType) => emit({ ...received, method: 'send', message_type: 'text', role,
      message_id: id, chat_type: chatType, create_time: now + offset, message: { text: id } });
    const suggestion = (text, offset) => emit({ ...received, message_type: 'event', method: 'assist-response',
      message_id: conversation.conversation_id + '-' + offset, create_time: now + offset,
      message: { type: 'suggested_response', data: text } });
    await visit('prior visitor text', 1, 'visitor', 1);
    await suggestion('Previous suggestion', 2);
    await visit('recent visitor text', 3, 'visitor', '1');
    await suggestion(expected, 4);
    await visit('agent reply', 5, 'agent', 0);
    await suggestion('Suggestion after agent text', 6);
    await until(() => popup.$$eval('.assistant-suggestion', nodes => nodes.some(node => node.textContent.includes('Suggestion after agent text'))),
      'all AI suggestions rendered');
  };
  const checkSend = async (index, conversation, text) => {
    const sent = await until(async () => (await writes())[index], 'original draft sent').catch(async error => {
      const view = await popup.evaluate(() => ({ focus: document.activeElement?.className,
        issue: document.querySelector('.compose [role="alert"]')?.textContent, keys: window.chordIme?.slice(-8) }));
      throw new Error(error.message + ': ' + JSON.stringify({ view, requests: requests.slice(-10).map(row => row.path) }), { cause: error });
    });
    assert.equal(sent.conversation_id, conversation.conversation_id);
    assert.equal(sent.message.text, text);
  };

  await popup.waitForSelector(webInput);
  await suggestions(web, 'Current Webchat suggestion');
  await imeProtection(web, webInput, '中文');
  await adopt();
  assert.equal(await inputValue(webInput), '中文\n\nCurrent Webchat suggestion');
  assert.equal((await writes()).length, 0, 'using the AI suggestion fills the draft');
  await popup.waitForSelector('.translate-send button:not([disabled])');
  await popup.$eval('.translate-send button', button => button.click());
  await popup.waitForSelector('.translate-send button[aria-checked="true"]');
  await popup.locator(webInput).fill('Blocked draft');
  await originalAndNext();
  await popup.waitForSelector('.compose [role="alert"]');
  assert.equal(await inputValue(webInput), 'Blocked draft');
  assert.equal((await writes()).length, 0);
  await heading(web.customer_name);
  await popup.locator(webInput).fill('Draft from a closed view');
  await originalAndNext();
  await until(() => requests.some(row => row.body?.content === 'Draft from a closed view'), 'pending original send check');
  await popup.$eval('.chat-heading .workbench-back-button', button => button.click());
  await openWeb();
  finishCheck();
  await popup.waitForSelector(webInput + ':not(:disabled)');
  await heading(web.customer_name);
  assert.equal(await inputValue(webInput), 'Draft from a closed view');
  assert.equal((await writes()).length, 0, 'reopening the old source does not revive a pending original send');
  await popup.$eval('.translate-send button', button => button.click());
  await popup.waitForSelector('.translate-send button[aria-checked="true"]');
  await popup.locator(webInput).fill('中文原文');
  await originalAndNext();
  await checkSend(0, web, '中文原文');
  assert.ok(!requests.some(row => row.path.endsWith('/operations/text') && row.body?.purpose === 'translate_and_send'));
  await heading(wa.customer_name);
  await focused(waInput);
  await suggestions(wa, 'Current WhatsApp suggestion');
  await imeProtection(wa, waInput, '回复');
  await adopt();
  await until(() => inputValue(waInput).then(text => text.includes('Current WhatsApp suggestion')), 'WhatsApp adopts the AI suggestion');
  assert.equal((await writes()).length, 1);
  await focused(waInput);
  await originalAndNext();
  await checkSend(1, wa, '回复\n\nCurrent WhatsApp suggestion');
  await heading(wa.customer_name);
  await popup.waitForSelector(waInput + '[contenteditable="true"]');
  await popup.focus(waInput);
  await popup.keyboard.down('Shift');
  await popup.keyboard.press('ArrowUp');
  await popup.keyboard.up('Shift');
  await heading(web.customer_name);
  await focused(webInput);
  assert.equal(await inputValue(webInput), '');
  await originalAndNext();
  await heading(wa.customer_name);
  assert.equal((await writes()).length, 2, 'an empty draft moves without sending');
  await client.detach();
  console.log('Omni original-send/next, AI draft adoption and both chords during Chromium Chinese IME passed.');
}

async function checkAttachmentDownloads(popup) {
  const origin = 'https://nxlink.nxcloud.com';
  const active = { conversation_id: 'download-active', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'File download fixture', channel: 'digital', sub_channel: 'whatsapp',
    service_account: '12025550177', user_channel_id: '12025550178' };
  const history = { ...active, conversation_id: 'download-history', customer_name: 'Attachment email fixture', sub_channel: 'email' };
  const row = (id, message_type, message, extra = {}) => ({ method: 'send', message_id: id, message_type, message,
    role: 'visitor', channel: 'whatsapp', conversation_id: active.conversation_id, tenant_id: 'synthetic',
    to: 'digital-omni', create_time: Date.now(), ...extra });
  const chatName = '客户发票 ①.pdf', customerName = '历史记录.json', mailName = '合同 附件.txt';
  const lateName = 'left-transcript.txt';
  const url = asset => origin + '/fixture-download/' + asset + '?sign=a%2Bb&order=b%2Fa';
  const chat = { bytes: Buffer.from('chat-download-payload'), failures: 1 };
  const customer = { bytes: Buffer.from('{"source":"customer history"}') };
  const email = { bytes: Buffer.from('attachment from incoming email') };
  const late = { bytes: Buffer.from('must not save after leaving') };
  let releaseChat, releaseLate;
  chat.gate = new Promise(resolve => { releaseChat = resolve; });
  late.gate = new Promise(resolve => { releaseLate = resolve; });
  const mailRow = row('download-mail-row', 'email', { id: 'download-incoming-email', subject: 'Fixture with attachments' },
    { conversation_id: history.conversation_id, channel: 'email' });
  const settings = { hits: [], chatLookupCount: 0, assets: {
    '/fixture-download/chat': chat, '/fixture-download/customer': customer, '/fixture-download/late': late, '/fixture-download/email': email,
  }, activeRows: [row('chat-download', 'document', {}, { channel: 2, chat_type: '1',
    fileName: chatName, media_id: 'chat-download-id' })], historyRows: [mailRow], customerRows: [
    row('customer-file', 'file', { url: url('customer'), filename: customerName }),
    row('customer-late', 'template', { template: { components: [
      { type: 'HEADER', format: 'DOCUMENT', url: url('late'), fileName: lateName },
      { type: 'BODY', text: 'Template with attachment' },
    ] } }),
  ], mailDetail: { subject: 'Fixture with attachments', from: { address: 'fixture@example.invalid' },
    text_body: 'Email attachment fixture body', attachments: [
      { attachment: url('email'), fileName: mailName },
      { url: 'javascript:void(0)', file_name: 'Unavailable attachment.txt' },
    ] } };
  const requests = [];
  await mockPlatform(popup, requests, { digital: { history, attachments: settings } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'download account logged in');
  await popup.setViewport({ width: 320, height: 620 });
  await popup.evaluate(conversation => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [conversation] } })), active);
  const downloadPath = join(profile, 'attachment-downloads');
  mkdirSync(downloadPath);
  const cdp = await popup.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath });
  const disk = name => {
    try { return readFileSync(join(downloadPath, name)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  };
  const completedFile = (name, size) => {
    const received = disk(name);
    return received?.length === size && received;
  };
  const button = (container, name) => container + ' .file-download-link[title=' + JSON.stringify(name) + ']';
  const click = selector => popup.$eval(selector, node => node.click());
  const openCard = text => until(() => popup.$$eval('.conversation', (nodes, text) => {
    const node = nodes.find(card => card.textContent.includes(text));
    if (!node) return false;
    node.click();
    return true;
  }, text), 'open ' + text);

  await openCard(active.customer_name);
  const chatButton = button('.transcript', chatName);
  await popup.waitForSelector(chatButton, { visible: true });
  await popup.click(chatButton);
  await popup.waitForSelector('.transcript .file-download-status', { visible: true });
  await until(() => settings.hits.length === 1, 'fetch the signed chat file');
  await click(chatButton);
  assert.equal(settings.chatLookupCount, 1);
  assert.equal(settings.hits.length, 1);
  assert.equal(await popup.$eval(chatButton, node => node.getAttribute('aria-disabled')), 'true');
  releaseChat();
  await popup.waitForSelector('.transcript .file-download-retry', { visible: true });
  assert.equal(disk(chatName), undefined);
  const original = await popup.$eval('.transcript .file-download-original', node => ({ url: node.getAttribute('href'), target: node.target }));
  assert.deepEqual(original, { url: settings.hits[0], target: '_blank' });
  await popup.click('.transcript .file-download-retry');
  assert.deepEqual(await until(() => completedFile(chatName, chat.bytes.length), 'save chat file using message filename'), chat.bytes);
  const lookups = requests.filter(item => item.path.endsWith('/media/getMediaUrl'));
  assert.equal(lookups.length, 2);
  assert.ok(lookups.every(item => {
    const params = new URL(item.url).searchParams;
    return item.token === 'digital-omni' && params.get('media_id') === 'chat-download-id' &&
      params.get('wa_phone') === active.user_channel_id && params.get('file_name') === encodeURIComponent(chatName);
  }));
  assert.deepEqual(settings.hits, [1, 2].map(attempt => `${lookups[0].origin}/fixture-download/chat?signature=one%2Btwo&attempt=${attempt}`));
  await popup.waitForSelector('.transcript .file-download-error', { hidden: true });

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await openCard(history.customer_name);
  await popup.waitForSelector('.transcript .email-summary');
  await click('.transcript .email-summary');
  const mailButton = button('.email-downloads', mailName);
  await popup.waitForSelector(mailButton, { visible: true });
  assert.equal(await popup.$$('.email-downloads .file-download-link').then(nodes => nodes.length), 1);
  await popup.click(mailButton);
  assert.deepEqual(await until(() => completedFile(mailName, email.bytes.length), 'named email attachment download'), email.bytes);
  await click('.ant-modal-close');
  await popup.waitForSelector('.ant-modal-content', { hidden: true });

  await click('.chat-heading button:first-child');
  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  const customerButton = button('.history', customerName);
  await popup.waitForSelector(customerButton, { visible: true });
  await popup.click(customerButton);
  assert.deepEqual(await until(() => completedFile(customerName, customer.bytes.length), 'named customer history download'), customer.bytes);
  const lateButton = button('.history', lateName);
  await popup.click(lateButton);
  await until(() => settings.hits.includes(url('late')), 'in-flight customer history download');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[0].click());
  await popup.waitForSelector(lateButton, { hidden: true });
  releaseLate();
  await until(() => late.responded, 'settled the cancelled template attachment response');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await popup.waitForSelector(lateButton, { visible: true });
  assert.equal(await popup.$eval(lateButton, node => node.getAttribute('aria-disabled')), 'false');
  assert.equal(disk(lateName), undefined);
  assert.ok(settings.hits.includes(url('customer')) && settings.hits.includes(url('email')));
  await cdp.detach();
  console.log('Omni chat, customer history and email attachments saved with original names, status, retry, and stale cancellation passed.');
}

async function checkAssistant({ popup, customer, matches }) {
  const id = 'assistant-c';
  const active = { conversation_id: id, tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Assistant fixture', channel: 'digital', sub_channel: 'webchat',
    skillset_id: '21', service_account: 'web', user_channel_id: 'assistant-visitor',
    enable_conversation_summary: 1, parameters: { assist: true, assist_name: 'Fixture assistant',
      routing: { dnis: 'assistant-100', mode: 'auto-push' } } };
  const restricted = { ...active, conversation_id: 'restricted-assistant', customer_name: 'Without assistant permission',
    parameters: { assist: false, routing: {} }, enable_conversation_summary: 0 };
  const history = { ...active, conversation_id: 'history-assistant-c', customer_name: 'Assistant history' };
  const response = (type, text, details = {}) => ({ message_type: 'event', method: 'assist-response',
    conversation_id: id, tenant_id: 'synthetic', to: 'digital-omni', customer_id: 'customer-1',
    message_id: 'assistant-fixture-' + type, create_time: Date.now(), message: { type, data: text }, ...details });
  const settings = { digital: { history, assistantHistory: response('suggested_response', 'Saved AI reply', {
    conversation_id: history.conversation_id,
  }) } };
  await mockPlatform(popup, [], settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN')), 'AI account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  const snapshot = () => emit({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [active, restricted] } });
  const click = selector => popup.$eval(selector, node => node.click());
  const writes = method => popup.evaluate(name => window.voiceSignals.omni.filter(row => row.method === name), method);
  const hasText = (selector, value) => popup.$$eval(selector, (nodes, text) =>
    nodes.some(node => node.textContent.includes(text)), value);
  const open = label => until(() => popup.$$eval('.conversation', (nodes, text) => {
    const item = nodes.find(node => node.textContent.includes(text));
    item?.click();
    return Boolean(item);
  }, label), 'open ' + label);
  const startPrompt = async (selector, instruction) => {
    await click(selector);
    await popup.locator('.assistant-prompt-form textarea').fill(instruction);
    await click('.assistant-prompt-form button[type="submit"]');
    await popup.waitForSelector('.assistant-prompt-form', { hidden: true });
  };

  await snapshot();
  await open('Without assistant permission');
  assert.equal(await popup.$('.assistant-toolbar'), null);
  await click('.chat-heading .workbench-back-button');
  await open('Assistant fixture');
  await popup.waitForSelector('.assistant-toolbar');
  await popup.waitForFunction(() => document.querySelector('.assistant-toolbar .assistant-generate-icon')?.naturalWidth > 0);
  const generateArtwork = await popup.$eval('.assistant-toolbar .assistant-generate-icon', image => image.src);
  if (process.env.NXLINK_SMOKE_ASSISTANT_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_ASSISTANT_SCREENSHOT });
  await click('.assistant-toolbar button[aria-label="Pause assistant"]');
  assert.deepEqual((await writes('switch-mode'))[0].message, { service: 'assistant', dnis: 'assistant-100', mode: 'on-demand' });
  await click('.assistant-toolbar button[aria-label="Resume assistant"]');
  assert.equal((await writes('switch-mode')).at(-1).message.mode, 'auto-push');

  await startPrompt('.assistant-toolbar button[aria-label="Generate suggestion"]', '  Reply briefly  ');
  const first = (await writes('get-suggestion'))[0];
  assert.equal(first.visibility, 'private');
  assert.equal(first.tenant_id, 'synthetic');
  assert.equal(first.conversation_id, id);
  assert.deepEqual(first.message, { type: 'suggested_response', data: 'Reply briefly' });
  await emit(response('suggested_response', 'Wrong recipient', { to: 'someone-else' }));
  await emit(response('suggested_response', 'Wrong customer', { customer_id: 'someone-else' }));
  assert.equal(await popup.$('.assistant-suggestion'), null);
  await popup.waitForSelector('.assistant-wait');
  assert.ok(await popup.$('.assistant-toolbar button[aria-busy="true"]:disabled'));
  assert.equal(await popup.$('.assistant-toolbar .assistant-generate-icon'), null);
  await emit(response('suggested_response', 'Original AI suggestion'));
  await until(() => hasText('.assistant-suggestion', 'Original AI suggestion'), 'suggestion renders');
  await popup.waitForFunction(() => document.querySelector('.assistant-toolbar .assistant-generate-icon')?.naturalWidth > 0);
  await startPrompt('.assistant-suggestion button[aria-label="Regenerate"]', 'Use plain language');
  assert.equal((await writes('get-suggestion')).at(-1).message.data, 'Use plain language');
  await emit(response('regenerated-response', 'Regenerated AI reply'));
  await until(() => hasText('.assistant-suggestion', 'Regenerated AI reply'), 'regenerated card renders');
  await popup.waitForSelector('.assistant-suggestion:last-of-type .use-suggestion');
  const cards = await popup.$$('.assistant-suggestion');
  await cards.at(-1).$eval('button[aria-label="Edit"]', button => button.click());
  await popup.locator('.assistant-suggestion textarea').fill('Edited AI reply');
  await click('.assistant-suggestion button[aria-label="Save"]');
  await popup.locator('.compose textarea').fill('Existing draft');
  await cards.at(-1).$eval('.use-suggestion', button => button.click());
  assert.equal(await popup.$eval('.compose textarea', input => input.value), 'Existing draft\n\nEdited AI reply');
  assert.equal((await writes('send')).length, 0, 'adopting a suggestion is local only');
  await click('.compose button[type="submit"]');
  assert.equal((await until(async () => (await writes('send'))[0], 'ordinary composer writes after confirmation')).message.text,
    'Existing draft\n\nEdited AI reply');
  await popup.locator('.compose textarea').fill('Keep this draft during a direct AI send');
  await popup.evaluate(() => { window.voiceSignals.rejectChatWrite = { type: 'text', content: 'Edited AI reply' }; });
  await cards.at(-1).$eval('.send-suggestion', button => button.click());
  await popup.waitForSelector('.compose [role="alert"]');
  assert.equal((await writes('send')).length, 1);
  assert.equal((await popup.$$('.assistant-suggestion')).length, 2, 'failed send retains the suggestion cards');
  await cards.at(-1).$eval('.send-suggestion', button => button.click());
  const suggestedWrite = await until(async () => (await writes('send'))[1], 'edited suggestion writes directly');
  assert.equal(suggestedWrite.message.text, 'Edited AI reply');
  assert.equal(suggestedWrite.conversation_id, id);
  await popup.waitForSelector('.assistant-suggestion', { hidden: true });
  assert.equal(await popup.$eval('.compose textarea', input => input.value), 'Keep this draft during a direct AI send');
  const membership = { message_type: 'event', method: 'member-exit', role: 'assistant', conversation_id: id,
    tenant_id: 'synthetic', customer_id: 'customer-1', to: 'digital-omni', message: { role: 'assistant' } };
  await emit(membership);
  await popup.waitForSelector('.assistant-toolbar', { hidden: true });
  await snapshot();
  assert.equal(await popup.$('.assistant-toolbar'), null, 'snapshot does not reactivate a departed assistant');
  await emit({ ...membership, method: 'member-join' });
  await popup.waitForSelector('.assistant-toolbar');

  await pressOmniAction(popup, 'End Conversation');
  await popup.waitForSelector('.end-ai-summary [role="status"]');
  assert.equal(await popup.$eval('.end-ai-summary .assistant-generate-icon', image => image.src), generateArtwork);
  const initialSummary = (await writes('get-summary'))[0];
  assert.equal(initialSummary.visibility, 'private');
  assert.deepEqual(initialSummary.message, { type: 'conversation_summary', data: '' });
  await emit(response('conversation_summary', 'Wrong conversation summary', { conversation_id: restricted.conversation_id }));
  assert.equal(await popup.$('.end-ai-summary .summary-content'), null);
  await emit(response('conversation_summary', 'Initial AI summary'));
  await until(() => hasText('.end-ai-summary .summary-content', 'Initial AI summary'), 'AI summary visible');
  await popup.$eval('.end-ai-summary .summary-actions', node =>
    [...node.querySelectorAll('button')].find(button => button.textContent.trim() === 'Regenerate').click());
  await popup.locator('#iframe-summary-instruction').fill('List the next step');
  await click('.end-ai-summary .regenerate-summary');
  assert.equal((await writes('get-summary')).at(-1).message.data, 'List the next step');
  await emit(response('regenerated_summary', 'Next step is confirmed.'));
  await until(() => hasText('.end-ai-summary .summary-content', 'Next step is confirmed.'), 'regenerated summary visible');
  await popup.$eval('.end-ai-summary .summary-actions', node =>
    [...node.querySelectorAll('button')].find(button => button.textContent.trim() === 'Accept').click());
  assert.equal(await popup.$eval('#iframe-end-remark', node => node.value), 'AI Summary：Next step is confirmed.');
  const summaryCallbacks = async () => (await matches(customer, 'digitalConversation'))
    .filter(item => item.data.content.event === 'summary');
  assert.equal((await summaryCallbacks()).length, 0);
  await popup.evaluate(() => { window.voiceSignals.rejectNextRemark = true; });
  await click('.confirm-panel .confirm');
  await popup.waitForFunction(() => !window.voiceSignals.rejectNextRemark);
  await popup.waitForSelector('#iframe-end-remark:not([disabled])');
  assert.equal(await popup.$eval('#iframe-end-remark', node => node.value), 'AI Summary：Next step is confirmed.');
  assert.equal((await writes('update-agent-cdr')).length, 0);
  assert.equal((await writes('agent-exit')).length, 0, 'a rejected remark write leaves the conversation open');
  assert.equal((await summaryCallbacks()).length, 0);
  await click('.confirm-panel .confirm');
  const frames = await until(async () => {
    const rows = await popup.evaluate(() => window.voiceSignals.omni
      .filter(row => ['update-agent-cdr', 'agent-exit'].includes(row.method)));
    return rows.some(row => row.method === 'agent-exit') && rows;
  }, 'normal end submits AI remark before the exit');
  assert.deepEqual(frames.map(row => row.method), ['update-agent-cdr', 'agent-exit']);
  const [summaryWrite, exit] = frames;
  assert.deepEqual(frames.map(row => [row.tenant_id, row.from_id, row.conversation_id, row.customer_id]),
    Array(2).fill(['synthetic', 'digital-omni', id, 'customer-1']));
  assert.equal(summaryWrite.channel, 'digital');
  assert.deepEqual(summaryWrite.message.cdr.attributes, { remark: 'AI Summary：Next step is confirmed.' });
  assert.equal(exit.message.remark, 'AI Summary：Next step is confirmed.');
  await click('.chat-heading .workbench-back-button');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs > button:nth-child(2)');
  await open('Assistant history');
  await until(() => hasText('.assistant-suggestion', 'Saved AI reply'), 'history suggestion renders');
  assert.equal(await popup.$('.assistant-toolbar, .assistant-suggestion button'), null);
  await emit({ ...summaryWrite, message_type: 'response', status: 'error' });
  await emit(summaryWrite);
  await emit(summaryWrite);
  const endEvent = { method: 'conversation-ended', message_type: 'event', tenant_id: 'synthetic', channel: 'digital',
    conversation_id: id, customer_id: 'customer-1', to: 'digital-omni', message: { reason: 'finished' } };
  await emit(endEvent);
  await emit(endEvent);
  const ends = async () => (await matches(customer, 'digitalConversation'))
    .filter(item => item.data.content.event === 'ended' && item.data.content.conversationId === id);
  await until(async () => (await ends()).length === 1, 'original conversation ends once after switching');
  assert.equal((await summaryCallbacks()).length, 0, 'echoes and end events do not confirm summary persistence');
  assert.ok(await hasText('.chat-customer', 'Assistant history'), 'late events keep the selected conversation');
  console.log('Omni AI assistant direct send, draft preservation, failure retry, end-summary order and no premature host callback passed.');
}

async function checkSmsChannels(popup) {
  const requests = [];
  const values = [['sms-a', 'SMS Alpha', '+12025550101', 'alpha@example.invalid'],
    ['sms-b', 'SMS Beta', '+12025550102', 'beta@example.invalid'],
    ['sms-denied', 'SMS Restricted', '+12025550103', 'restricted@example.invalid'],
    ['sms-viber', 'Viber fixture', '+12025550104', 'viber@example.invalid'],
    ['sms-multi', 'Multi-channel fixture', '+12025550105', 'multi@example.invalid']];
  const conversations = values.map(([id, name, phone]) => ({ conversation_id: id + '-c', tenant_id: 'synthetic',
    customer_id: id, customer_name: name, channel: 'digital',
    sub_channel: id === 'sms-viber' ? 'viber' : id === 'sms-multi' ? ['whatsapp', 'webchat'] : 'whatsapp',
    service_account: '12025550177', user_channel_id: phone.slice(1), skillset_id: id === 'sms-denied' ? '22' : '21',
    skillset_name: 'Fixture team' }));
  const sms = { records: Object.fromEntries(values.map(([id, , phone, email]) => [id, {
    id, tenant_id: 'synthetic', sms_phone: phone, email,
  }])), templates: [{ id: 331, sms_template_name: 'Appointment confirmation', sms_template_content: 'Your appointment is booked.' },
    { id: 332, sms_template_name: 'Delivery notification', sms_template_content: 'Your order is ready.' }],
  sendCount: 0, templateCount: 0 };
  const sends = () => requests.filter(row => row.path.endsWith('/do/sms/messages'));
  const sendBody = phone => ({ phone, sms_template_id: 331, content: 'Your appointment is booked.', channel_type: 'nx' });
  await mockPlatform(popup, requests, { digital: { sms },
    translation: { automatic: false, customerLanguage: 'es', defaultLanguage: 'zh' } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'zh-CN');
  });
  await popup.reload();
  await popup.setViewport({ width: 320, height: 640 });
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'SMS account logged in');
  const emit = data => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), data);
  await emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic', message: { conversations } });
  await popup.waitForSelector('.conversation');

  const click = selector => popup.$eval(selector, node => node.click());
  const openChat = async name => {
    await popup.waitForFunction(text => [...document.querySelectorAll('.conversation')].some(node =>
      node.textContent.includes(text)), {}, name);
    await popup.$$eval('.conversation', (nodes, text) => nodes.find(node => node.textContent.includes(text)).click(), name);
    await popup.waitForSelector('.contact-menu-trigger:enabled', { visible: true });
  };
  const openMenu = () => popup.click('.contact-menu-trigger');
  const closeChat = () => click('.chat-heading .workbench-back-button');
  const input = selector => popup.$eval(selector, node => [node.value, node.readOnly]);
  const openSms = async phone => {
    await openMenu();
    await popup.waitForSelector('.contact-sms', { visible: true });
    await popup.click('.contact-sms');
    await popup.waitForSelector('#omni-sms-recipient', { visible: true });
    assert.deepEqual(await input('#omni-sms-recipient'), [phone, true]);
  };
  const selectTemplate = async () => {
    await popup.waitForSelector('#omni-sms-template:enabled', { visible: true });
    await popup.click('#omni-sms-template');
    await popup.type('#omni-sms-template', 'Appointment');
    await popup.waitForFunction(() => [...document.querySelectorAll('.ant-select-item-option')].some(node =>
      node.getClientRects().length && node.textContent.includes('Appointment confirmation')));
    await popup.keyboard.press('Enter');
    await popup.waitForFunction(() => document.querySelector('#omni-sms-preview')?.value === 'Your appointment is booked.');
    assert.deepEqual(await input('#omni-sms-preview'), ['Your appointment is booked.', true]);
  };

  await openChat('Viber fixture');
  const sendTranslation = '.translate-send button[role="switch"]';
  await popup.waitForSelector(sendTranslation + ':enabled', { visible: true });
  assert.equal(await popup.$eval('.translate-send span', node => node.textContent), '翻译');
  const toolbar = await popup.$eval('.compose-tools', node => {
    const actions = ['.contact-menu-trigger', '.composer-faq', '.emoji-action', '.glyph-folder', '.translate-send'];
    return actions.map(selector => {
      const element = node.querySelector(selector);
      const bounds = element.getBoundingClientRect();
      return { x: bounds.left, center: bounds.top + bounds.height / 2,
        mask: selector === '.glyph-folder' ? getComputedStyle(element).maskImage : null };
    });
  });
  assert.ok(toolbar.every((item, index) => index === 0 || item.x > toolbar[index - 1].x));
  assert.ok(toolbar.every(item => Math.abs(item.center - toolbar[0].center) < 1));
  assert.match(toolbar[3].mask, /^url\(/);
  await popup.waitForSelector('.transcript-row.event', { visible: true });
  await popup.focus('.contact-menu-trigger');
  await popup.keyboard.press('Enter');
  await popup.waitForSelector('.contact-sms', { visible: true });
  await popup.waitForFunction(() => document.activeElement?.matches('.contact-channel.is-selected'), { timeout: 5000 }).catch(async error => {
    const focus = await popup.evaluate(() => ({
      active: document.activeElement?.outerHTML.slice(0, 300),
      selected: document.querySelector('.contact-channel.is-selected')?.getBoundingClientRect().toJSON(),
      documentFocused: document.hasFocus(),
    }));
    throw new Error(error.message + ' ' + JSON.stringify(focus), { cause: error });
  });
  assert.deepEqual(await popup.$$eval('.contact-menu-action', rows => rows.map(row => row.querySelector('span:nth-child(2)').firstChild.textContent.trim())),
    ['当前会话', '拨打电话', '发送短信', '发送邮件']);
  assert.equal(await popup.$eval('.contact-channel', row => row.getAttribute('aria-pressed')), 'true');
  await sleep(400);
  assert.ok(await popup.$eval('.contact-channel.is-selected', node => node === document.activeElement));
  if (process.env.NXLINK_SMOKE_CHANNEL_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_CHANNEL_SCREENSHOT });
  await popup.keyboard.press('Escape');
  await popup.waitForSelector('.contact-menu-trigger[aria-expanded="false"]');
  assert.ok(await popup.$eval('.contact-menu-trigger', node => node === document.activeElement));
  await click(sendTranslation);
  await popup.waitForSelector(sendTranslation + '[aria-checked="true"]');
  assert.ok(await popup.$eval('.translation-summary', node => node.textContent.includes('暂停')));
  assert.equal(requests.filter(row => row.path.endsWith('/session-state')).length, 0);
  await closeChat();

  await popup.setViewport({ width: 256, height: 460 });
  await openChat('Multi-channel fixture');
  assert.equal(await popup.$eval(sendTranslation, button => button.getAttribute('aria-checked')), 'false');
  await popup.waitForSelector('.composer-more-trigger', { visible: true });
  await popup.click('.composer-more-trigger');
  await popup.waitForSelector('.composer-more-tools .format-action', { visible: true });
  await popup.keyboard.press('Escape');
  await popup.waitForSelector('.composer-more-trigger[aria-expanded="false"]');
  await openMenu();
  await popup.waitForSelector('.contact-channel[data-channel="webchat"]', { visible: true });
  await click('.contact-channel[data-channel="webchat"]');
  await popup.waitForSelector('.compose textarea', { visible: true });
  await popup.locator('.compose textarea').fill('A channel fixture draft');
  await openMenu();
  await popup.waitForSelector('.contact-channel[data-channel="webchat"][aria-pressed="true"]');
  await click('.contact-channel[data-channel=""]');
  await popup.waitForSelector('.compose .whatsapp-format-content', { visible: true });
  assert.match(await popup.$eval('.compose .whatsapp-format-content', node => node.textContent), /A channel fixture draft/);
  await openMenu();
  await popup.waitForSelector('.contact-channel[data-channel="webchat"]', { visible: true });
  await click('.contact-channel[data-channel="webchat"]');
  await popup.waitForSelector('.compose-send:enabled', { visible: true });
  await click('.compose-send');
  await popup.waitForFunction(() => window.voiceSignals.omni.some(row => row.method === 'send' &&
    row.conversation_id === 'sms-multi-c' && row.channel === 'webchat' && row.message?.text === 'A channel fixture draft'));
  await closeChat();
  await popup.setViewport({ width: 320, height: 640 });

  await openChat('SMS Restricted');
  await openMenu();
  await popup.waitForSelector('.contact-email', { visible: true });
  assert.equal(await popup.$('.contact-sms, .contact-call'), null);
  assert.ok(!(await popup.$eval('.contact-menu-options', node => node.textContent)).includes('12025550103'));
  assert.equal(sms.templateCount, 0);
  await popup.click('.contact-email');
  await popup.waitForSelector('.email-recipient', { visible: true });
  assert.deepEqual(await input('.email-recipient'), ['restricted@example.invalid', true]);
  await click('.email-composer-header button');
  await click('.chat-heading .workbench-back-button');

  await openChat('SMS Alpha');
  await openSms('+12025550101');
  await popup.waitForSelector('.sms-issue button', { visible: true });
  await click('.sms-issue button');
  await selectTemplate();
  const queries = requests.filter(row => row.path.endsWith('/admin/sms-templates'));
  assert.equal(queries.length, 2);
  for (const query of queries) assert.deepEqual(Object.fromEntries(new URL(query.url).searchParams), { page: '1', size: '9999' });
  await popup.click('.sms-send');
  await popup.waitForSelector('.sms-issue[role="alert"]', { visible: true });
  assert.deepEqual(sends().map(row => row.body), [sendBody('+12025550101')]);
  assert.deepEqual(await input('#omni-sms-preview'), ['Your appointment is booked.', true]);
  assert.deepEqual(await input('#omni-sms-recipient'), ['+12025550101', true]);
  await popup.click('.sms-send');
  await popup.waitForSelector('.sms-composer', { hidden: true });
  assert.deepEqual(sends().map(row => row.body), [sendBody('+12025550101'), sendBody('+12025550101')]);

  await openSms('+12025550101');
  await selectTemplate();
  const profileReads = () => requests.filter(row => row.path === '/admin/cdp/customer/list' &&
    row.body?.customer_ids?.[0] === 'sms-a').length;
  const initialReads = profileReads();
  let release;
  sms.profileGate = { id: 'sms-a', ready: new Promise(resolve => { release = resolve; }) };
  try {
    await popup.click('.sms-send');
    await until(() => profileReads() > initialReads, 'SMS Alpha send is waiting on CDP validation');
    await click('.chat-heading .workbench-back-button');
    await popup.waitForSelector('.sms-composer', { hidden: true });
    await openChat('SMS Beta');
    await openSms('+12025550102');
    release();
    assert.deepEqual(await input('#omni-sms-preview'), ['', true]);
    await selectTemplate();
    if (process.env.NXLINK_SMOKE_SMS_SCREENSHOT) {
      await popup.waitForSelector('.workbench-toast', { hidden: true });
      await popup.waitForFunction(() => document.querySelector('.sms-send:enabled') &&
        document.querySelector('#omni-sms-template')?.getAttribute('aria-expanded') === 'false');
      await sleep(400);
      await popup.screenshot({ path: process.env.NXLINK_SMOKE_SMS_SCREENSHOT });
    }
    await popup.click('.sms-send');
    await popup.waitForSelector('.sms-composer', { hidden: true });
    assert.deepEqual(sends().map(row => row.body), [sendBody('+12025550101'), sendBody('+12025550101'), sendBody('+12025550102')]);
  } finally {
    release();
    sms.profileGate = null;
  }
  console.log('Omni channel keyboard access, channel routing, compact tools and translation, plus SMS permission, retry and conversation isolation passed.');
}

async function checkRichEmail(popup) {
  const conversation = { conversation_id: 'email-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Rich email fixture', channel: 'digital', sub_channel: 'email',
    service_account: 'agent@example.invalid', primary_contact: 'visitor@example.invalid', skillset_id: '21' };
  const history = { ...conversation, conversation_id: 'email-history', customer_name: 'Historical email fixture' };
  const settings = { digital: { richEmail: {}, history } };
  const requests = [];
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN')), 'email account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const click = selector => popup.$eval(selector, node => node.click());
  const requestsAt = suffix => requests.filter(row => row.path.endsWith(suffix));
  const sentEmails = () => popup.evaluate(() => window.voiceSignals.omni.filter(row =>
    row.method === 'send' && row.message_type === 'email'));
  const sendButton = '.email-composer button[type="submit"]';
  await popup.evaluate(row => window.voiceSignals.connection.deliver(JSON.stringify({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [row] },
  })), conversation);
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await popup.waitForSelector('.email-summary');
  await click('.email-summary');
  await popup.waitForSelector('.email-detail-reply:not(:disabled)');
  assert.ok(requestsAt('/email/messages/incoming-email-1').some(row =>
    new URL(row.url).searchParams.get('tenant_id') === 'synthetic'));
  await click('.email-detail-reply');
  await popup.waitForSelector(sendButton + ':not(:disabled)');
  assert.equal(await popup.$eval('.email-recipient', input => input.value), 'visitor@example.invalid');
  assert.equal(await popup.$eval('.email-subject', input => input.value), 'Re: Incoming email');
  assert.equal(await popup.$eval('.email-sender', node => node.classList.contains('ant-select-disabled')), true);
  assert.deepEqual(await popup.$eval('.email-contenteditable', node => {
    const quote = node.querySelector('blockquote');
    return { formatted: quote.querySelector('p strong').textContent, hasAttachmentName: quote.textContent.includes('original-file.txt'),
      unsafe: !!quote.querySelector('script,[onclick],[href^="javascript:"]') };
  }), { formatted: 'Original formatted body', hasAttachmentName: true, unsafe: false });
  await focusEmailReplyStart(popup);
  await click('.email-format-toolbar button[aria-label="Bold"]');
  await popup.keyboard.type('Formatted reply');
  await click('.email-format-toolbar button[aria-label="Bold"]');
  assert.ok(await popup.$eval('.email-contenteditable', node =>
    [...node.querySelectorAll('b,strong,[style*="font-weight"]')].some(item => item.textContent === 'Formatted reply')));

  const first = join(profile, 'keep.txt'), second = join(profile, 'remove.txt'), cancelled = join(profile, 'cancel.txt');
  const image = join(profile, 'inline.png');
  writeFileSync(first, 'first fixture');
  writeFileSync(second, 'second fixture');
  writeFileSync(cancelled, 'cancel fixture');
  writeFileSync(image, emailFixtureImage);
  await (await popup.$('.email-inline-file')).uploadFile(image);
  await popup.waitForSelector('.email-contenteditable img[alt="inline.png"]');
  assert.ok(requestsAt('/media/upload').some(row => row.multipart));

  await (await popup.$('.email-attachment-input')).uploadFile(first);
  await popup.waitForSelector('.email-attachment button[aria-label="Remove attachment: keep.txt"]:not(:disabled)');
  await (await popup.$('.email-attachment-input')).uploadFile(second);
  await popup.waitForSelector('.email-attachment button[aria-label="Remove attachment: remove.txt"]:not(:disabled)');
  assert.equal(requestsAt('/ag/upload').filter(row => row.multipart).length, 2);
  await click('button[aria-label="Remove attachment: remove.txt"]');
  await popup.waitForSelector('button[aria-label="Remove attachment: remove.txt"]', { hidden: true });
  assert.deepEqual(requestsAt('/email/attachments').at(-1).body, { storage_keys: ['email-attachment-2'] });
  if (process.env.NXLINK_SMOKE_EMAIL_SCREENSHOT) {
    await popup.waitForSelector(sendButton + ':not(:disabled)');
    await popup.waitForFunction(() => {
      const modal = document.querySelector('.omni-email-modal');
      return modal && !modal.getAnimations().some(animation => animation.playState === 'running') &&
        Number(getComputedStyle(modal).opacity) === 1;
    });
    await popup.$eval('.email-composer-body', node => {
      const editor = node.querySelector('.email-body-field');
      node.scrollTop += editor.getBoundingClientRect().top - node.getBoundingClientRect().top - 6;
    });
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_EMAIL_SCREENSHOT });
  }
  await popup.evaluate(() => { window.voiceSignals.rejectNextEmail = true; });
  await click(sendButton);
  await until(() => popup.$eval('.email-composer [role="alert"]', node => node.textContent.includes('content has been kept'))
    .catch(() => false), 'composer stays open after Socket rejection');
  assert.equal((await sentEmails()).length, 0);
  const initialRecord = requestsAt('/email/messages').at(-1).body;
  assert.equal(initialRecord.tenant_id, 'synthetic');
  assert.match(initialRecord.html_body, /<(?:b|strong)>Formatted reply<\/(?:b|strong)>/);
  assert.match(initialRecord.html_body, /<blockquote[^>]*>[\s\S]*<strong>Original formatted body<\/strong>/);
  assert.match(initialRecord.html_body, /<img[^>]+fixture-inline\.png/);
  assert.match(initialRecord.text_body, /Formatted reply[\s\S]*Original formatted body/);
  assert.deepEqual(initialRecord.attachments, [{ file_name: 'keep.txt', storage_key: 'email-attachment-1' }]);
  assert.doesNotMatch(initialRecord.html_body, /<script|onclick=|href="javascript:/i);
  await click(sendButton);
  await popup.waitForSelector('.email-composer', { hidden: true });
  assert.equal(requestsAt('/email/messages').length, 1);
  const writes = await sentEmails();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].conversation_id, 'email-c');
  assert.equal(writes[0].message.id, 'fixture-email-1');
  assert.deepEqual(writes[0].message.to, [{ name: null, address: 'visitor@example.invalid' }]);
  assert.equal(requestsAt('/email/attachments').length, 1, 'committed attachment is not deleted');

  await click('.open-email-composer');
  await popup.waitForSelector(sendButton + ':not(:disabled)');
  await (await popup.$('.email-attachment-input')).uploadFile(cancelled);
  await popup.waitForSelector('button[aria-label="Remove attachment: cancel.txt"]:not(:disabled)');
  await click('.email-composer-header button');
  await popup.waitForSelector('.email-composer', { hidden: true });
  await until(() => requestsAt('/email/attachments').some(row => row.body?.storage_keys.includes('email-attachment-3')),
    'closing an unsent draft clears its unused upload');
  await click('.chat-heading .workbench-back-button');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs > button:nth-child(2)');
  await until(() => popup.$$eval('.conversation strong', rows => rows.some(row => row.textContent.includes('Historical email fixture'))),
    'historical email listed');
  await click('.conversation');
  await popup.waitForSelector('.email-summary');
  await click('.email-summary');
  await popup.waitForSelector('iframe[title="Email body"]', { visible: true });
  assert.equal(await popup.$('.email-detail-reply'), null, 'historical mail remains read-only');
  console.log('Omni rich email reply, safe quoting, inline image, attachments, cleanup, and Socket retry passed.');
}

async function checkConversationTranslation(popup) {
  const active = { conversation_id: 'active-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Translation fixture', channel: 'digital', sub_channel: 'webchat',
    service_account: 'web', user_channel_id: 'translation-visitor', skillset_id: '21' };
  const history = { ...active, conversation_id: 'history-c', customer_name: 'Translation history' };
  const settings = { digital: { history }, translation: { automatic: true, customerLanguage: 'es',
    failNextSend: true, failNextExplicit: true } };
  const requests = [];
  const runtimeErrors = [];
  popup.on('pageerror', error => runtimeErrors.push(error.message));
  popup.on('console', entry => { if (entry.type() === 'error' && entry.text().includes('RangeError')) runtimeErrors.push(entry.text()); });
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN')), 'translation account logged in');
  await popup.setViewport({ width: 256, height: 460 });
  const sendEvent = frame => popup.evaluate(event => window.voiceSignals.connection.deliver(JSON.stringify(event)), frame);
  const click = selector => popup.$eval(selector, node => node.click());
  const operation = purpose => requests.filter(row => row.path.endsWith('/operations/text') && row.body?.purpose === purpose);
  const hasText = (selector, content) => popup.$$eval(selector, (nodes, expected) =>
    nodes.some(node => node.textContent.includes(expected)), content);
  await sendEvent({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [active] } });
  await popup.waitForSelector('.conversation');
  await click('.conversation');
  await until(() => hasText('.translation-summary', 'English'), 'tenant language overrides the runtime fallback');
  await until(() => hasText('.translated-content', 'Recovered stored-active-c'), 'saved inbound translation recovery');
  assert.ok(requests.some(row => row.path.endsWith('/runtime-state') && new URL(row.url).searchParams.get('customer_id') === 'customer-1'));
  assert.ok(requests.some(row => row.path.endsWith('/inbound-results/batch') &&
    row.body?.conversation_id === 'active-c' && row.body.items.some(item => item.message_id === 'stored-active-c')));
  await click('.translation-summary');
  await popup.waitForSelector('.translation-switch-row button:not([disabled])');
  await click('.translation-switch-row button');
  await until(() => hasText('.translation-summary', 'paused'), 'automatic translation state reflects save response');
  assert.deepEqual(requests.find(row => row.path.endsWith('/session-state')).body, { enabled: false });
  const chooseLanguage = async (index, name) => {
    const control = '.translation-field:nth-child(' + index + ') .ant-select';
    const target = control + ':not(.ant-select-disabled)';
    await popup.waitForSelector(target);
    await popup.click(target);
    await popup.waitForFunction(selector => document.querySelector(selector + ' input')?.getAttribute('aria-expanded') === 'true',
      {}, target);
    await until(() => popup.$eval(target + ' input', (input, label) => {
      const list = document.getElementById(input.getAttribute('aria-controls'));
      const dropdown = list?.closest('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');
      if (!dropdown) return false;
      const option = [...dropdown.querySelectorAll('.ant-select-item-option')].find(item => item.textContent.trim() === label);
      if (!option) return false;
      option.click();
      return true;
    }, name), 'choose ' + name);
    try {
      await until(() => hasText(control + ' .ant-select-selection-item', name), 'language save updates the selected value to ' + name);
    } catch (error) {
      const recent = requests.filter(row => row.path.includes('/toolkit/translation/')).slice(-12)
        .map(({ path, body }) => ({ path, body }));
      const visibleSettings = await popup.$eval('.translation-bar', node => node.textContent);
      throw new Error(error.message + ': ' + JSON.stringify({ recent, visibleSettings }), { cause: error });
    }
  };
  await chooseLanguage(2, 'Spanish');
  await until(() => settings.translation.agentLanguage === 'es', 'agent language save');
  await chooseLanguage(1, 'English');
  await until(() => settings.translation.customerLanguage === 'en', 'customer language save');
  await click('.translation-summary');
  await popup.waitForSelector('.message-translation button:not([disabled])');
  const action = '.message-translation button';
  const placement = () => popup.$eval(action, button => {
    const toggle = button.closest('.message-translation');
    const bubble = toggle.previousElementSibling;
    return { above: button.getBoundingClientRect().bottom <= bubble.getBoundingClientRect().top,
      opacity: +getComputedStyle(toggle).opacity, fine: matchMedia('(hover: hover) and (pointer: fine)').matches };
  });
  await popup.mouse.move(2, 2);
  const initial = await placement();
  assert.equal(initial.above, true);
  if (initial.fine) {
    await until(async () => (await placement()).opacity === 0, 'translation entry fades after pointer leaves');
    await popup.hover('.message-content .bubble');
    await until(async () => (await placement()).opacity === 1, 'hover reveals translation');
    await popup.mouse.move(2, 2);
  }
  await popup.focus(action);
  await until(async () => (await placement()).opacity === 1, 'keyboard focus reveals translation');
  await popup.keyboard.press('Enter');
  await popup.waitForSelector('.message-translation.is-active .translation-error');
  await popup.focus('.chat-heading .workbench-back-button');
  await popup.mouse.move(2, 2);
  assert.equal((await placement()).opacity, 1, 'translation retry stays visible without hover or focus');
  await click(action);
  await until(() => hasText('.translated-content', 'Translated Stored conversation text'), 'manual translation rendered');
  assert.deepEqual(Object.keys(operation('explicit')[0].body).sort(), ['content', 'operation_id', 'purpose', 'target_language']);
  assert.equal(operation('explicit')[0].body.target_language, 'es');

  const original = { message_id: 'net-text', method: 'send', message_type: 'text', role: 'visitor', channel: 'webchat',
    tenant_id: 'synthetic', conversation_id: 'active-c', to: 'digital-omni', create_time: Date.now(), message: { text: 'Incoming text' } };
  const patch = { message_type: 'event', method: 'translation-result', tenant_id: 'synthetic', to: 'digital-omni',
    conversation_id: 'active-c', message_id: 'translation-patch', create_time: String(Date.now()), channel: 'webchat',
    visibility: 'private', role: 'server', from_id: 'toolkit-service', message: { schema_version: 1,
      ref_message_id: original.message_id, source_language: 'en', target_language: 'es',
      translated_content: 'Live translated result', completed_at: Date.now() } };
  await sendEvent({ ...patch, to: 'other-agent', message: { ...patch.message, translated_content: 'Wrong recipient' } });
  await sendEvent(patch);
  await sendEvent(original);
  await until(() => hasText('.translated-content', 'Live translated result'), 'live inbound translation binds to its source message');
  assert.equal(await hasText('.transcript', 'Wrong recipient'), false);
  await until(() => popup.$eval('.translate-send', node => node.title.includes('English') && node.textContent.trim() === 'Translate')
    .catch(() => false), 'compact composer switch exposes the customer language');
  await click('.translate-send button');
  await popup.locator('.compose textarea').fill('Check the pickup time');
  await click('.compose button[type="submit"]');
  await until(() => hasText('.compose [role="alert"]', 'quota'), 'translation failure surfaced');
  assert.equal(await popup.$eval('.compose textarea', input => input.value), 'Check the pickup time');
  const sent = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'send'));
  assert.equal((await sent()).length, 0, 'translation failure sends no original message');
  await click('.compose button[type="submit"]');
  await until(async () => (await sent()).some(row => row.message?.text === 'Translated Check the pickup time'),
    'translated draft sent through Omni Socket');
  const attempts = operation('translate_and_send');
  assert.equal(attempts.length, 2);
  assert.equal(attempts[1].body.operation_id, attempts[0].body.operation_id);
  assert.equal(attempts[1].body.target_language, 'en');
  assert.equal(await popup.$eval('.compose textarea', input => input.value), '');

  await click('.chat-heading .workbench-back-button');
  await popup.waitForSelector('.workbench-tabs');
  await popup.$eval('.workbench-tabs', header => {
    [...header.querySelectorAll(':scope > button')].find(button => button.textContent.includes('History')).click();
  });
  await until(() => requests.some(row => row.path.endsWith('/conversation/history')), 'history list request');
  try {
    await until(() => hasText('.conversation', 'Translation history'), 'history list');
  } catch (error) {
    const view = await popup.evaluate(() => ({
      tab: document.querySelector('.workbench-tabs .chosen')?.textContent.trim(),
      list: document.querySelector('.conversation-list-scroll')?.textContent,
    }));
    throw new Error(error.message + ': ' + JSON.stringify({ view, runtimeErrors: runtimeErrors.slice(-15) }), { cause: error });
  }
  await click('.conversation');
  await until(() => hasText('.translated-content', 'Recovered stored-history-c'), 'history inbound translation recovery');
  assert.equal(await popup.$('.translation-bar'), null);
  assert.equal(await popup.$('.message-translation'), null);
  assert.equal(await popup.$('.compose'), null);
  assert.deepEqual(runtimeErrors, []);
  console.log('Omni translation settings, manual translation, live and recovered inbound translation, and translated send with safe retry passed.');
}

async function checkHostAcknowledgements({ popup, customer, nonRecipient, post, matches }) {
  const settings = { voice: true, hostAcknowledgements: { status: 200, code: 0 } };
  const requests = [];
  const logPath = '/gw/v1/omni/admin/log-reports';
  const reports = () => requests.filter(request => request.path === logPath);
  const ack = (page, content) => post(page, { type: 'ackMessage', content });
  const callbackUid = 'synthetic-outbound-callback';
  const firstReceipt = { manualCallUid: callbackUid, code: 0 };
  const lastReceipt = { manualCallUid: callbackUid, code: 5 };
  await ack(customer, firstReceipt);
  await customer.bringToFront();
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  const setToken = value => popup.evaluate(token => localStorage.setItem('iframe_token', token), value);
  await setToken('voice-omni');
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  const registered = '[data-workbench="omni"][data-phone-status="registered"]';
  await popup.waitForSelector(registered);
  await until(async () => (await matches(customer, 'dialStatus')).some(row => row.data.content?.code === 4),
    'Omni callback recipient');
  await popup.evaluate(() => {
    window.voiceSignals.holdOmniInvite = true;
    const url = new URL(location.href);
    url.search = '?token=fixture-query-token';
    url.hash += '?token=fixture-fragment-token';
    window.history.replaceState(window.history.state, '', url);
  });
  const status = async code => (await matches(customer, 'dialStatus')).find(row =>
    row.data.content?.code === code && row.data.content?.orderId === 'ack-omni-order');
  const sipFrames = () => popup.evaluate(() => window.voiceSignals.sip.map(frame => frame.split('\r\n')[0]));
  const callbacks = () => customer.evaluate(() => window.customerFixture.callbacks.length);
  await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    caller: '', callee: '2025550100', countryCode: '1', orderId: 'ack-omni-order', params: JSON.stringify({
      manualCallUid: callbackUid,
    }),
  } } });
  await popup.waitForSelector('.call-sheet', { visible: true });
  const started = await until(() => status(0), 'outbound start callback');
  const beforeReceipt = await callbacks();
  const framesBefore = await sipFrames();
  await ack(nonRecipient, firstReceipt);
  await ack(customer, []);
  await ack(customer, { tooLarge: 'x'.repeat(16384) });
  await customer.evaluate(payload => new Promise(resolve => {
    const frame = document.createElement('iframe');
    window.addEventListener('message', function observed(event) {
      if (event.source !== frame.contentWindow) return;
      window.removeEventListener('message', observed);
      frame.remove();
      resolve();
    });
    frame.srcdoc = '<script>parent.postMessage(' + JSON.stringify(payload) + ', "*")<' + '/script>';
    document.body.append(frame);
  }), { type: 'ackMessage', content: firstReceipt });
  await sleep(200);
  assert.equal(reports().length, 0, 'only the actual recipient document can forward valid acknowledgements');

  await nonRecipient.bringToFront();
  await ack(customer, firstReceipt);
  await until(() => reports().length === 1, 'report start acknowledgement after leaving its recipient tab');
  await customer.bringToFront();
  const verify = async (index, receipt) => {
    const request = reports()[index];
    assert.equal(request.method, 'POST');
    assert.equal(request.token, 'voice-omni');
    assert.equal(request.body.length, 1);
    const [record] = request.body;
    assert.equal(record.from, 'saas-frontend-iframe');
    assert.equal(record.type, 'ackMessage');
    assert.equal(record.user_agent, await popup.evaluate(() => navigator.userAgent));
    const { message } = record;
    assert.match(message.url, /^chrome-extension:\/\/[^/]+\/popup\.html#\/nxcc$/);
    assert.match(message.local_time, /^\d{4}\/\d{1,2}\/\d{1,2}/);
    assert.equal(message.message, JSON.stringify(receipt));
    assert.equal(message.tenant_nick_name, 'Synthetic team');
    assert.equal(message.tenant_id, 'synthetic');
    assert.equal(message.user_id, 'voice-omni');
    assert.equal(message.sip_num, '1001');
  };
  await verify(0, firstReceipt);

  settings.hostAcknowledgements.status = 401;
  settings.hostAcknowledgements.code = 401;
  const failure = popup.waitForResponse(response => new URL(response.url()).pathname === logPath && response.status() === 401);
  const lateReceipt = { manualCallUid: 'earlier-outbound-callback', code: 5 };
  await ack(customer, lateReceipt);
  await failure;
  await verify(1, lateReceipt);
  await sleep(200);
  assert.equal(await popup.evaluate(() => localStorage.getItem('iframe_token')), 'voice-omni');
  assert.ok(await popup.$('.call-sheet'));
  assert.equal(await status(5), undefined);
  assert.equal(await callbacks(), beforeReceipt);
  assert.deepEqual(await sipFrames(), framesBefore);

  settings.hostAcknowledgements.status = 200;
  settings.hostAcknowledgements.code = 12109;
  await post(customer, { type: 'hangupConfig', content: { callId: started.data.content.callId, hangupType: 1 } });
  await until(() => status(5), 'ordinary hangup produces the end callback');
  assert.equal((await sipFrames()).filter(frame => frame.startsWith('CANCEL ')).length, 1);
  const endCallbacks = await callbacks();
  await ack(customer, lastReceipt);
  await until(() => reports().length === 3, 'report end acknowledgement');
  await verify(2, lastReceipt);
  await sleep(200);
  assert.equal(await popup.evaluate(() => localStorage.getItem('iframe_token')), 'voice-omni');
  assert.ok(await popup.$(registered));
  assert.equal(await popup.$('.call-sheet'), null);
  assert.equal(await callbacks(), endCallbacks);

  await setToken('ack-legacy');
  await popup.reload();
  await until(() => requests.some(request => request.path === '/cc/api/fs/webCall/register' && request.token === 'ack-legacy'),
    'legacy workbench registers after switching from Omni');
  await ack(customer, lastReceipt);
  await sleep(250);
  assert.equal(reports().length, 3, 'a document carrying the old Omni scope cannot report with the legacy session');
  assert.equal(await popup.$('[data-workbench="omni"]'), null);
  console.log('Omni host acknowledgements reported both dial phases, preserved SIP/callback state on log errors, and excluded non-recipient pages and legacy CC.');
}

async function checkHostAgentStatus({ popup, customer, other, options, post, matches }) {
  let releaseDirectory;
  const fixture = {
    directoryGate: new Promise(resolve => { releaseDirectory = resolve; }),
    directoryHttpStatus: 503,
    directory: [
      { status: 'READY', name: 'Ready', status_reason_codes: [{ code: 67, name: 'Ready' }, { code: 72, name: 'Different READY' }] },
      { status: 'NOT_READY', name: 'Not ready', status_reason_codes: [
        { code: 0, name: 'System reason' }, { code: 66, name: 'Meeting' }, { code: 71, name: 'Training' },
      ] },
    ],
  };
  const requests = [];
  await customer.bringToFront();
  await mockPlatform(popup, requests, { voice: true, hostAgentStatus: fixture });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  const socketWrites = () => popup.evaluate(() => window.voiceSignals.omni
    .filter(frame => frame.method === 'agent-status' && ['READY', 'NOT_READY'].includes(frame.message?.status))
    .map(frame => ({ status: frame.message.status, code: frame.message.status_reason_code })));
  const syncWrites = () => requests.filter(request => request.path.endsWith('/user/switch_online_status'));
  const directoryReads = () => requests.filter(request => request.path.endsWith('/not-ready-codes/bundle'));
  const retryDirectory = '.status-options-retry';
  const loadingDirectory = '.seat-status .workbench-loading';
  const statusMain = '.omni-agent-status-menu .status-main';
  const statusReasons = '.omni-agent-status-menu .status-reasons';
  const notReady = statusMain + ' button[data-status="NOT_READY"]';
  const ready = statusMain + ' button[data-status="READY"]';
  const currentStatus = () => popup.$eval('.agent-status-label', node => node.textContent.trim());
  const focusedStatus = () => popup.evaluate(() => document.activeElement?.textContent.trim());
  const send = (page, code) => post(page, { type: 'changeAgentStatus', content: { code } });
  const callbacks = async page => (await matches(page, 'agentStatus')).map(({ data }) => data);
  const callback = code => ({ nxlinkType: 'agentStatus', content: { code } });
  const confirm = (status, code, { tenant = 'synthetic', agent = 'voice-omni', to = 'voice-omni', channel = 'voice', result } = {}) =>
    popup.evaluate(event => window.voiceSignals.connection.deliver(JSON.stringify(event)), {
      method: 'agent-status', message_type: 'event', tenant_id: tenant, to, channel, status: result,
      message: { status, status_reason_code: code, agent_id: agent },
    });
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await until(() => directoryReads().length === 1, 'catalogue read in progress');
  await popup.waitForSelector(loadingDirectory, { visible: true });
  const initialCustomer = await callbacks(customer);
  const initialOther = await callbacks(other);
  await send(customer, 67);
  await confirm('READY', 0);
  await confirm(undefined);
  await sleep(150);
  assert.deepEqual(await socketWrites(), [], 'hosts cannot submit before the directory is available');
  assert.deepEqual(await callbacks(customer), initialCustomer, 'pre-catalogue status waits for the current directory');
  releaseDirectory();
  await popup.waitForSelector(retryDirectory, { visible: true });
  assert.match(await popup.$eval('.status-options-unavailable', node => node.textContent), /Status unavailable\s*·\s*Retry/);
  assert.equal(await popup.$('.agent-picker'), null, 'the failed catalogue cannot expose local default reasons');
  assert.deepEqual(await callbacks(customer), initialCustomer, 'a failed catalogue cannot confirm an unavailable reason code');

  fixture.directoryHttpStatus = 200;
  fixture.directoryReply = { code: 0, data: [] };
  fixture.directoryGate = undefined;
  await popup.$eval(retryDirectory, button => button.click());
  await until(() => directoryReads().length === 2, 'manual retry reads the replacement catalogue');
  await popup.waitForSelector(retryDirectory, { visible: true });
  assert.equal(await popup.$('.agent-picker'), null, 'an empty catalogue remains retryable');

  fixture.directoryReply = undefined;
  fixture.directoryGate = new Promise(resolve => { releaseDirectory = resolve; });
  await popup.$eval(retryDirectory, button => { button.click(); button.click(); });
  await popup.waitForSelector(loadingDirectory, { visible: true });
  await until(() => directoryReads().length === 3, 'second retry fetches one catalogue');
  assert.equal(await popup.$(retryDirectory), null, 'no retry is offered while the catalogue is loading');
  assert.deepEqual(await socketWrites(), [], 'catalogue retry does not request an agent state change');
  releaseDirectory();
  await popup.waitForSelector('.agent-picker', { visible: true });
  assert.equal(await popup.$(retryDirectory), null);
  await popup.bringToFront();
  await popup.click('.agent-picker');
  await popup.waitForSelector(statusMain, { visible: true });
  assert.deepEqual(await popup.$$eval(statusMain + ' button', nodes => nodes.map(node => node.textContent.trim())),
    ['Ready', 'Not ready']);
  assert.equal(await popup.$(statusReasons), null, 'reasons stay behind their status group');
  await popup.hover(notReady);
  await popup.waitForSelector(statusReasons, { visible: true });
  assert.deepEqual(await popup.$$eval(statusReasons + ' button', nodes => nodes.map(node => node.textContent.trim())),
    ['Meeting', 'Training']);
  await popup.click(notReady);
  await until(async () => await focusedStatus() === 'Meeting', 'mouse opens the reason group');
  await popup.hover(ready);
  assert.equal(await focusedStatus(), 'Ready', 'hovering another group keeps focus in the menu');
  await popup.click(notReady);
  await until(async () => await focusedStatus() === 'Meeting', 'mouse returns to not-ready reasons');
  assert.deepEqual(await socketWrites(), [], 'hovering and clicking the group do not submit a reason');
  await popup.keyboard.press('Escape');
  await popup.waitForSelector(statusReasons, { hidden: true });
  assert.equal(await focusedStatus(), 'Not ready');
  await popup.keyboard.press('Escape');
  await popup.waitForSelector(statusMain, { hidden: true });
  assert.equal(await popup.evaluate(() => document.activeElement.matches('.agent-picker')), true);
  assert.equal(directoryReads().length, 3);
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'agent-status' && frame.message?.status === 'LOGGED_IN').length), 1,
  'retry does not reconnect the Socket');
  await customer.bringToFront();
  await until(async () => (await callbacks(customer)).length === initialCustomer.length + 1, 'initial confirmed READY');
  assert.deepEqual((await callbacks(customer)).at(-1), callback(67));
  const before = await callbacks(customer);

  for (const invalid of [true, -1, 0, 61, 72, 1.5, {}, '']) await send(customer, invalid);
  await send(other, 71);
  await customer.evaluate(payload => new Promise(resolve => {
    const frame = document.createElement('iframe');
    window.addEventListener('message', function observed(event) {
      if (event.source !== frame.contentWindow) return;
      window.removeEventListener('message', observed);
      frame.remove();
      resolve();
    });
    frame.srcdoc = '<script>parent.postMessage(' + JSON.stringify(payload) + ', "*")<' + '/script>';
    document.body.append(frame);
  }), { type: 'changeAgentStatus', content: { code: 71 } });
  await sleep(200);
  assert.deepEqual(await socketWrites(), []);
  assert.equal(syncWrites().length, 0);

  await send(customer, '71');
  await until(() => syncWrites().length === 1, 'one status sync for the selected reason');
  assert.deepEqual(await socketWrites(), [{ status: 'NOT_READY', code: 71 }]);
  assert.deepEqual(syncWrites().map(request => [request.method, request.body.online_status]), [['PUT', 0]]);
  await send(customer, 66);
  await confirm('NOT_READY', 0);
  for (const foreign of [{ tenant: 'other-team' }, { agent: 'another-agent' }, { to: 'another-agent' },
    { channel: 'digital' }, { result: 'error' }]) {
    await confirm('NOT_READY', 71, foreign);
  }
  await sleep(200);
  assert.equal((await socketWrites()).length, 1, 'another status waits for confirmation');
  assert.deepEqual(await callbacks(customer), before, 'HTTP success and unrelated events do not confirm');

  await other.bringToFront();
  await confirm('NOT_READY', '71');
  await until(async () => (await callbacks(customer)).length === before.length + 1, 'exact confirmation reaches requesting host');
  assert.deepEqual((await callbacks(customer)).at(-1), callback(71));
  await confirm('NOT_READY', 71);
  await sleep(200);
  assert.deepEqual(await callbacks(customer), [...before, callback(71)]);
  assert.deepEqual(await callbacks(other), initialOther, 'focus changes cannot reroute or duplicate the confirmation');
  await customer.bringToFront();

  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    callee: '2025550100', countryCode: '1', orderId: 'status-regression-call',
  } } });
  await popup.waitForSelector('.call-sheet', { visible: true });
  await send(customer, 67);
  await sleep(200);
  assert.equal((await socketWrites()).length, 1);
  assert.equal(syncWrites().length, 1);
  assert.ok(await popup.$('.call-sheet'), 'a rejected status cannot end the call');
  await popup.click('.call-sheet .hangup');
  await popup.waitForSelector('.call-sheet', { hidden: true });

  await options.evaluate(async () => {
    const { extendedOption } = await chrome.storage.local.get('extendedOption');
    extendedOption.extendedConfig.domainFlagUrl = '/other';
    await chrome.storage.local.set({ extendedOption });
  });
  await other.bringToFront();
  await customer.bringToFront();
  await other.bringToFront();
  await send(customer, 67);
  await until(() => syncWrites().length === 2, 'configured CRM can send while another tab is active');
  assert.deepEqual((await socketWrites()).at(-1), { status: 'READY', code: 67 });
  assert.equal(syncWrites()[1].body.online_status, 1);
  const otherBefore = await callbacks(other);
  const lateBefore = await callbacks(customer);
  await sleep(10200);
  await confirm('READY', 0);
  await until(async () => (await callbacks(customer)).length === lateBefore.length + 1, 'late confirmation stays with original host');
  assert.deepEqual((await callbacks(customer)).at(-1), callback(67));
  assert.deepEqual(await callbacks(other), otherBefore);

  await send(customer, 71);
  await until(() => syncWrites().length === 3, 'confirmation can be outstanding while a customer document is replaced');
  await customer.reload();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(() => popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'agent-status' && frame.message?.status === 'LOGGED_IN').length >= 2), 'Omni Socket reconnects');
  await send(customer, 71);
  await sleep(200);
  assert.equal(syncWrites().length, 3, 'a replacement document cannot acquire an outstanding confirmation for the same reason');
  await confirm('NOT_READY', 71);
  await sleep(200);
  assert.deepEqual(await callbacks(customer), [], 'a replacement document cannot receive the old confirmation');
  assert.deepEqual(await callbacks(other), otherBefore);

  await popup.bringToFront();
  await popup.focus('.agent-picker');
  await popup.keyboard.down('Enter');
  await until(async () => await focusedStatus() === 'Ready', 'Enter opens the status menu');
  await popup.keyboard.down('Enter');
  await popup.keyboard.up('Enter');
  assert.equal(await popup.$(statusReasons), null, 'holding Enter does not immediately activate the focused item');
  await popup.keyboard.press('ArrowDown');
  assert.equal(await focusedStatus(), 'Not ready');
  await popup.keyboard.press('ArrowRight');
  await until(async () => await focusedStatus() === 'Meeting', 'Right arrow opens the reasons');
  await popup.keyboard.press('ArrowDown');
  assert.equal(await focusedStatus(), 'Training');
  await popup.keyboard.press('ArrowLeft');
  await popup.waitForSelector(statusReasons, { hidden: true });
  assert.equal(await focusedStatus(), 'Not ready');
  await popup.keyboard.press('Space');
  await until(async () => await focusedStatus() === 'Meeting', 'Space opens the reason group');
  assert.equal(syncWrites().length, 3, 'keyboard navigation does not submit a reason');
  await popup.keyboard.press('Enter');
  await until(() => syncWrites().length === 4, 'keyboard submits the chosen platform reason');
  assert.deepEqual((await socketWrites()).at(-1), { status: 'NOT_READY', code: 66 });
  assert.equal(await currentStatus(), 'Training', 'the last confirmed reason remains visible while pending');
  assert.match(await popup.$eval('.agent-picker', node => node.getAttribute('aria-label')), /^Training/);
  assert.equal(await popup.$('.workbench-toast--success'), null);
  await popup.waitForSelector('.agent-picker[aria-disabled="true"]');
  assert.equal(await popup.evaluate(() => document.activeElement.matches('.agent-picker')), true);
  await popup.keyboard.press('Enter');
  assert.equal(await popup.$(statusMain), null, 'a pending request blocks reopening even by keyboard');
  await confirm('NOT_READY', 66, { channel: 'digital' });
  assert.equal(await currentStatus(), 'Training');
  assert.equal(await popup.$('.workbench-toast--success'), null, 'a digital event cannot confirm a voice reason');
  await confirm('NOT_READY', 66);
  await until(async () => await currentStatus() === 'Meeting', 'the matching platform event updates the status');
  assert.match(await popup.$eval('.agent-picker', node => node.getAttribute('aria-label')), /^Meeting/);
  assert.match(await popup.$eval('.workbench-toast--success', node => node.textContent), /Switched to Meeting/);

  await popup.waitForSelector('.agent-picker[aria-disabled="false"]');
  await popup.click('.agent-picker');
  await popup.click(notReady);
  await popup.waitForSelector(statusReasons + ' button:nth-child(2)', { visible: true });
  assert.equal(await popup.$eval(statusReasons + ' button', button => button.getAttribute('aria-checked')), 'true');
  await popup.click(statusReasons + ' button:nth-child(2)');
  await until(() => syncWrites().length === 5, 'mouse submits a different platform reason');
  assert.deepEqual((await socketWrites()).at(-1), { status: 'NOT_READY', code: 71 });
  assert.equal(await currentStatus(), 'Meeting');
  await confirm('NOT_READY', 71);
  await until(async () => await currentStatus() === 'Training', 'mouse selection also waits for confirmation');

  await popup.waitForSelector('.agent-picker[aria-disabled="false"]');
  await popup.click('.agent-picker');
  await popup.click(ready);
  await popup.click(statusReasons + ' button:nth-child(2)');
  await until(() => syncWrites().length === 6, 'a platform-provided manual Ready option is submitted');
  assert.deepEqual((await socketWrites()).at(-1), { status: 'READY', code: 72 });
  assert.equal(await currentStatus(), 'Training');
  await confirm('READY', 0);
  await until(async () => await currentStatus() === 'Ready', 'platform READY confirms the manual switch');
  assert.match(await popup.$eval('.workbench-toast--success', node => node.textContent), /Switched to Different READY/);
  const readyColor = await popup.$eval('.seat-status', node => getComputedStyle(node).color);
  await confirm('ACTIVE');
  assert.equal(await currentStatus(), 'Ready', 'an unmapped ACTIVE event retains the platform status label');
  assert.equal(await popup.$eval('.seat-status', node => getComputedStyle(node).color), readyColor);

  await customer.bringToFront();
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'status-legacy'));
  await popup.reload();
  await until(() => requests.some(request => request.path === '/cc/api/fs/webCall/register' && request.token === 'status-legacy'),
    'legacy workbench starts');
  await send(customer, 67);
  await sleep(200);
  assert.equal(syncWrites().length, 6);
  assert.equal(await popup.$('[data-workbench="omni"]'), null);
  console.log('Omni agent status verified catalogue recovery, two-level mouse and keyboard navigation, confirmed platform reason codes, host callbacks, call guard and legacy isolation.');
}

async function checkHostLogout({ popup, customer, other, post, matches, ordinary }) {
  const policy = { code: 500, status: 503 };
  const requests = [];
  const settings = { voice: true, digital: {}, hostLogout: policy };
  const command = ordinary ? 'loginOut' : 'toEmailLogin';
  const requestExit = page => post(page, { type: command });
  const requestsFor = suffix => requests.filter(item => item.path.endsWith(suffix));
  const exits = () => requestsFor('/user/logout');
  const notices = () => requestsFor('/ccAgent/logout/notice');
  const callbacks = type => matches(customer, type);
  const signedOutFrames = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'agent-status' && frame.message?.status === 'LOGGED_OUT').length);
  const token = () => popup.evaluate(() => localStorage.getItem('iframe_token'));
  const signedIn = '[data-workbench="omni"][data-phone-status="registered"]';
  const checkpointKey = 'nxlink-omni-host-logout';
  await customer.bringToFront();
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  async function startOmni(method = 'sso') {
    await popup.evaluate(method => {
      const region = localStorage.getItem('serviceAddress');
      const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
      localStorage.setItem('iframe_token', 'voice-omni');
      localStorage.setItem('extension_login_method', method);
      localStorage.setItem('omniUiLocale', 'en-US');
      localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
        JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
      window.history.replaceState(window.history.state, '', '#/nxcc');
    }, method);
    await popup.reload();
    await popup.waitForSelector(signedIn);
    await until(() => popup.evaluate(() => window.voiceSignals.omni.some(frame =>
      frame.method === 'agent-status' && frame.message?.status === 'LOGGED_IN')), 'Omni SSO session becomes ready');
  }
  const waitRoute = route => popup.waitForFunction(path => location.hash === '#/' + path, {}, route);
  await startOmni();
  const previousLogout = (await callbacks('logout')).length;
  const previousInvalid = (await callbacks('tokenInvalid')).length;
  const previousNotices = notices().length;
  await requestExit(other);
  await customer.evaluate(command => new Promise(resolve => {
    const frame = document.createElement('iframe');
    window.addEventListener('message', function observed(event) {
      if (event.source !== frame.contentWindow) return;
      window.removeEventListener('message', observed);
      frame.remove();
      resolve();
    });
    frame.srcdoc = '<script>parent.postMessage({ type: ' + JSON.stringify(command) + ' }, "*")<' + '/script>';
    document.body.append(frame);
  }), command);
  await sleep(180);
  assert.equal(exits().length, 0, 'another tab or nested frame cannot end the session');

  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    caller: '', callee: '2025550100', countryCode: '1', orderId: 'blocked-email-logout',
  } } });
  await popup.waitForSelector('.call-sheet', { visible: true });
  await requestExit(customer);
  await popup.waitForFunction(() => document.querySelector('.workbench-toast')?.textContent.includes('In a call'));
  assert.equal(exits().length, 0);
  assert.equal(await token(), 'voice-omni');
  await popup.click('.call-sheet .hangup');
  await popup.waitForSelector('.call-sheet', { hidden: true });

  const active = { conversation_id: 'active-c', channel: 'digital', sub_channel: 'webchat', customer_id: 'customer-1',
    customer_name: 'Host logout fixture', tenant_id: 'synthetic' };
  await popup.evaluate(conversation => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [conversation] } })), active);
  await popup.waitForSelector('.conversation', { visible: true });
  await popup.click('.conversation');
  const draft = '.compose-input textarea';
  await popup.waitForSelector(draft + ':enabled', { visible: true });
  await popup.type(draft, 'Keep this draft');
  await popup.waitForSelector('.compose-input button[type="submit"]:enabled', { visible: true });
  assert.equal(await popup.$eval(draft, field => field.value), 'Keep this draft');
  let releaseFailure;
  policy.gate = new Promise(resolve => { releaseFailure = resolve; });
  await requestExit(customer);
  await until(() => exits().length === 1, 'host logout begins');
  await requestExit(customer);
  await sleep(150);
  assert.equal(exits().length, 1, 'duplicate host request is ignored in flight');
  assert.equal(await popup.$eval(draft, field => field.value), 'Keep this draft');
  releaseFailure();
  policy.gate = null;
  await popup.waitForFunction(() => document.querySelector('.workbench-toast')?.textContent.includes('Could not sign out.'));
  assert.equal(await token(), 'voice-omni');
  assert.equal(await popup.$eval(draft, field => field.value), 'Keep this draft');
  assert.equal(await signedOutFrames(), 0);
  assert.equal(notices().length, previousNotices);
  assert.equal((await callbacks('logout')).length, previousLogout);
  assert.equal(await popup.evaluate(key => localStorage.getItem(key), checkpointKey), null);

  policy.status = 200;
  if (ordinary) {
    const failedAttempts = exits().length;
    await popup.waitForFunction(() => !document.querySelector('.workbench-toast')?.textContent.includes('Could not sign out.'));
    await requestExit(customer);
    await until(() => exits().length === failedAttempts + 1, 'host retries after an HTTP error');
    await popup.waitForFunction(() => document.querySelector('.workbench-toast')?.textContent.includes('Could not sign out.'));
    assert.equal(await token(), 'voice-omni');
    assert.equal(await popup.$eval(draft, field => field.value), 'Keep this draft');
    assert.equal((await callbacks('logout')).length, previousLogout);
  }
  const failedAttempts = exits().length;
  policy.code = 0;
  await popup.$eval('.chat-heading button:first-child', button => button.click());
  await popup.waitForSelector('[data-navigation="settings"]', { visible: true });
  await popup.click('[data-navigation="settings"]');
  await popup.click('.settings-page .sign-out');
  await popup.waitForSelector('.settings-page .ant-modal .ant-btn-primary', { visible: true });
  await popup.click('.settings-page .ant-modal .ant-btn-primary');
  await waitRoute('iframe_google');
  assert.equal(await token(), null, 'ordinary logout from SSO still returns to Google');
  assert.equal(exits().length, failedAttempts + 1);

  await startOmni();
  let releaseSuccess;
  policy.gate = new Promise(resolve => { releaseSuccess = resolve; });
  policy.code = '12001';
  await requestExit(customer);
  await until(() => exits().length === failedAttempts + 2, 'second SSO account session begins host logout');
  await popup.evaluate(() => window.voiceSignals.connection.deliver(JSON.stringify({
    method: 'agent-status', message_type: 'event', tenant_id: 'synthetic',
    message: { status: 'LOGGED_OUT', agent_id: 'voice-omni' },
  })));
  await sleep(150);
  assert.equal(await token(), 'voice-omni', 'socket logout does not interrupt the host destination before the API responds');
  const otherLogout = (await matches(other, 'logout')).length;
  if (ordinary) await other.bringToFront();
  releaseSuccess();
  policy.gate = null;
  await popup.waitForFunction(key => localStorage.getItem(key) && localStorage.getItem('iframe_token'), {}, checkpointKey);
  await popup.reload();
  await waitRoute(ordinary ? 'iframe_google' : 'iframe_login');
  const emailLogin = '.mobile-box-login input[type="password"]';
  await popup.waitForSelector(ordinary ? '.iframe_google_content input' : emailLogin, { visible: true });
  assert.equal(await token(), null);
  assert.equal(await popup.evaluate(key => localStorage.getItem(key), checkpointKey), null);
  await until(async () => (await callbacks('logout')).length === previousLogout + 2, 'ordinary and recovered host logout callbacks');
  assert.equal((await callbacks('tokenInvalid')).length, previousInvalid);
  assert.equal(exits().length, failedAttempts + 2, 'confirmed checkpoint recovery does not submit a second logout request');
  assert.deepEqual((await callbacks('logout')).at(-1).data, { nxlinkType: 'logout' });
  assert.equal((await matches(other, 'logout')).length, otherLogout, 'a different active tab never receives logout');

  await customer.bringToFront();
  await startOmni(ordinary ? 'password' : 'sso');
  policy.code = 0;
  if (ordinary) {
    await popup.evaluate(() => {
      const send = chrome.runtime.sendMessage;
      chrome.runtime.sendMessage = function (message, ...args) {
        if (message.active === 'omniHostLogoutConfirmed') {
          return send.call(this, message, () => { void chrome.runtime.lastError; });
        }
        return send.call(this, message, ...args);
      };
      window.restoreLogoutMessaging = () => { chrome.runtime.sendMessage = send; };
    });
  }
  await requestExit(customer);
  await waitRoute('iframe_login');
  await popup.waitForSelector(emailLogin, { visible: true });
  assert.equal(await token(), null);
  assert.equal(exits().length, failedAttempts + 3);
  await until(async () => (await callbacks('logout')).length === previousLogout + 3, 'direct host logout callback');

  if (ordinary) {
    await popup.evaluate(() => window.restoreLogoutMessaging());
    await startOmni('password');
    let confirmLogout;
    policy.gate = new Promise(resolve => { confirmLogout = resolve; });
    await requestExit(customer);
    await until(() => exits().length === failedAttempts + 4, 'third host request begins before CRM document reload');
    await customer.reload();
    confirmLogout();
    policy.gate = null;
    await waitRoute('iframe_login');
    assert.equal((await callbacks('logout')).length, 0, 'replacement CRM document never receives an old callback');
    assert.equal((await matches(other, 'logout')).length, otherLogout);
  }
  const completedAttempts = exits().length;
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'email-login-legacy'));
  await popup.reload();
  await until(() => requests.some(item => item.path === '/cc/api/fs/webCall/register' && item.token === 'email-login-legacy'),
    'legacy workbench is active');
  await requestExit(customer);
  await sleep(200);
  assert.equal(exits().length, completedAttempts);
  assert.equal(await token(), 'email-login-legacy');
  console.log(command + ' verified call/source guards, failed logout draft preservation, login routing, recovery and legacy isolation.');
}

async function checkHostCallAck({ popup, customer, other, post, matches }) {
  const policy = {};
  const requests = [];
  const privacyCalls = () => requests.filter(row => row.path === '/cc/api/fs/ccConfig/v1/queryDesensitization').length;
  const inviteCount = () => popup.evaluate(() => window.voiceSignals.sip.filter(frame => frame.startsWith('INVITE ')).length);
  const receipts = () => matches(customer, 'callAck');
  const send = (orderId, params) => post(customer, {
    type: 'callOut', message: { type: 'callOut', content: {
      callee: '2025550100', countryCode: '1', orderId, ...(params === undefined ? {} : { params }),
    } }
  });
  const progress = async (orderId, code) => (await matches(customer, 'dialStatus')).find(
    row => row.data.content?.orderId === orderId && row.data.content?.code === code);
  const holdPrivacy = () => {
    let release;
    policy.gate = new Promise(resolve => { release = resolve; });
    return () => { policy.gate = undefined; release(); };
  };
  const registered = '[data-workbench="omni"][data-phone-status="registered"]';
  const callSheet = '.call-sheet';
  await customer.bringToFront();
  await mockPlatform(popup, requests, { voice: true, hostCallAck: policy });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
    window.history.replaceState(window.history.state, '', '#/nxcc');
  });
  await popup.reload();
  await popup.waitForSelector(registered);
  await until(async () => (await matches(customer, 'dialStatus')).some(row => row.data.content?.code === 4),
    'voice registration published');
  await popup.evaluate(() => {
    const signals = window.voiceSignals;
    signals.holdOmniInvite = true;
    signals.invitesAtCallAck = [];
    const send = chrome.runtime.sendMessage;
    chrome.runtime.sendMessage = function (message, ...args) {
      if (message.active === 'omniHostCallAck') {
        signals.invitesAtCallAck.push(signals.sip.filter(frame => frame.startsWith('INVITE ')).length);
      }
      return send.call(this, message, ...args);
    };
  });
  await send('call-ack-object', { manualCallUid: 'not-a-string-parameter' });
  await send('call-ack-boolean', true);
  await sleep(180);
  assert.equal(privacyCalls(), 0, 'an unsupported params type is rejected before the dial preflight');
  assert.deepEqual(await receipts(), []);
  const originalOrder = 'call-ack-original';
  const originalParams = '{"manualCallUid":"synthetic-crm-01","privateField":"do not echo"}';
  const releaseFirst = holdPrivacy();
  await send(originalOrder, originalParams);
  await until(() => privacyCalls() === 1, 'host request reaches privacy check');
  await send(originalOrder, originalParams);
  await sleep(180);
  assert.equal((await receipts()).length, 0, 'no receipt before preflight completes');
  assert.equal(await inviteCount(), 0);
  releaseFirst();
  const first = await until(async () => (await receipts())[0], 'first callAck');
  assert.deepEqual(first.data, { nxlinkType: 'callAck', content: { manualCallUid: 'synthetic-crm-01' } });
  const started = await until(() => progress(originalOrder, 0), 'SDK publishes outbound progress');
  assert.ok(first.sequence < started.sequence, 'callAck precedes outbound progress');
  assert.deepEqual(await popup.evaluate(() => window.voiceSignals.invitesAtCallAck), [0],
    'callAck is scheduled before handing the call to the SDK');
  assert.equal(await progress(originalOrder, 2), undefined);
  await popup.waitForSelector(callSheet, { visible: true });
  await send(originalOrder, originalParams);
  await sleep(180);
  assert.equal((await receipts()).length, 1);
  assert.equal(privacyCalls(), 1, 'duplicates during preparation and the call are ignored');
  assert.equal(await inviteCount(), 1);
  await popup.click(callSheet + ' .hangup');
  await popup.waitForSelector(callSheet, { hidden: true });
  await until(() => progress(originalOrder, 5), 'first call finishes');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = false; });

  for (const [name, params] of [['absent', undefined], ['blank', '   '], ['malformed', '{broken'], ['missing', '{}']]) {
    const orderId = 'call-ack-' + name;
    const count = (await receipts()).length;
    await send(orderId, params);
    await until(() => progress(orderId, 5), 'accepted call finishes for ' + name);
    const expected = ['malformed', 'missing'].includes(name) ? count + 1 : count;
    assert.equal((await receipts()).length, expected);
    if (expected > count) assert.deepEqual((await receipts()).at(-1).data.content, { manualCallUid: '' });
  }

  policy.reject = true;
  await send('call-ack-denied', '{"manualCallUid":"never-accepted"}');
  await popup.waitForFunction(() => document.querySelector('.workbench-toast')?.textContent.includes('Unable to dial.'));
  assert.equal((await receipts()).length, 3);
  assert.equal(await inviteCount(), 5, 'privacy rejection emits neither receipt nor invite');
  policy.reject = false;

  const releaseOther = holdPrivacy();
  await send('call-ack-focus', '{"manualCallUid":0}');
  await until(() => privacyCalls() === 7, 'second guarded request begins');
  await other.bringToFront();
  releaseOther();
  const focused = await until(async () => (await receipts())[3], 'receipt reaches the source despite focus change');
  assert.deepEqual(focused.data, { nxlinkType: 'callAck', content: { manualCallUid: 0 } });
  assert.deepEqual(await matches(other, 'callAck'), []);
  await until(async () => await inviteCount() === 6, 'focus change leaves outbound submission intact');
  await popup.waitForSelector(callSheet, { hidden: true });

  await customer.bringToFront();
  const releaseReload = holdPrivacy();
  await send('call-ack-replaced', '{"manualCallUid":"old-document"}');
  await until(() => privacyCalls() === 8, 'request waits for privacy in original document');
  await customer.reload();
  releaseReload();
  await sleep(300);
  assert.deepEqual(await receipts(), []);
  assert.deepEqual(await matches(other, 'callAck'), []);
  assert.equal(await inviteCount(), 6, 'a reloaded source cancels the unsubmitted call');

  await send(originalOrder, originalParams);
  await until(() => progress(originalOrder, 5), 'a later call may reuse the earlier correlation ID');
  assert.equal((await receipts()).length, 1);
  console.log('Omni callAck verified preflight timing, payloads, duplicate suppression, retry and exact document routing.');
}

async function checkHostDialStatus({ popup, customer, post, matches }) {
  const registered = '[data-workbench="omni"][data-phone-status="registered"]';
  const orderId = 'dial-status-phases';
  const progress = async code => (await matches(customer, 'dialStatus')).filter(({ data }) =>
    data.content?.orderId === orderId && data.content.code === code);
  const platform = (callId, message, envelope) => popup.evaluate(frame =>
    window.voiceSignals.connection.deliver(JSON.stringify(frame)), {
    message_type: 'event', method: 'agent-status', tenant_id: 'synthetic', to: 'voice-omni', channel: 'voice',
    conversation_id: 'dial-status-conversation',
    message: { status: 'ACTIVE', agent_id: 'voice-omni', direction: 'outbound', call_id: callId, ...message },
    ...envelope,
  });
  const sdkEvent = name => popup.evaluate(event => window.nxwcall.myEvents.emit(event), name);
  const holdAction = '.active-call .call-controls button[aria-busy]';
  const waitHoldButton = (text, busy = false) => popup.waitForFunction((selector, label, busy) => {
    const button = document.querySelector(selector);
    return button?.textContent.trim() === label && button.disabled === busy &&
      button.getAttribute('aria-busy') === String(busy);
  }, { timeout: 5000 }, holdAction, text, busy).catch(async error => {
    const observed = await popup.evaluate(selector => {
      const button = document.querySelector(selector);
      return { label: button?.textContent.trim(), busy: button?.getAttribute('aria-busy'), disabled: button?.disabled,
        toast: document.querySelector('.workbench-toast')?.textContent.trim(),
        callId: window.nxwcall?.lastCallId, commands: window.voiceSignals?.holdCommands };
    }, holdAction);
    throw new Error(`Expected ${text} with busy=${busy}, observed ${JSON.stringify(observed)}`, { cause: error });
  });
  const clickHold = () => popup.$eval(holdAction, button => button.click());
  const toast = (level, text) => popup.waitForFunction((level, text) =>
    document.querySelector('.workbench-toast--' + level)?.textContent.trim() === text, {}, level, text);
  const holdCommands = () => popup.evaluate(() => window.voiceSignals.holdCommands);
  const muteButton = '.active-call .mute-control';
  const clickMute = () => popup.$eval(muteButton, button => button.click());
  const mutePressed = () => popup.$eval(muteButton, button => button.getAttribute('aria-pressed'));
  await customer.bringToFront();
  await mockPlatform(popup, [], { voice: true });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
    window.history.replaceState(window.history.state, '', '#/nxcc');
  });
  await popup.reload();
  await popup.waitForSelector(registered);
  await until(async () => (await matches(customer, 'dialStatus')).some(({ data }) => data.content?.code === 4),
    'Omni phone registration callback');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    callee: '2025550100', countryCode: '1', orderId,
  } } });
  const [{ data: { content: started } }] = await until(async () => {
    const rows = await progress(0);
    return rows.length && rows;
  }, 'outbound start publishes its host call ID');
  const sipId = await popup.evaluate(() => window.nxwcall.lastCallId);
  assert.ok(sipId);

  await sdkEvent('onCallAnswering');
  await sdkEvent('onCallAnswering');
  const [{ data: { content: answering } }] = await until(async () => {
    const rows = await progress(2);
    return rows.length && rows;
  }, 'SDK answering callback');
  assert.deepEqual(answering, { ...started, code: 2, connected: 0, callConnectedTimestamp: null });
  await sdkEvent('onCallAnswered');
  await popup.waitForSelector('.active-call', { visible: true });
  await platform('different-leg');
  await platform(sipId, { agent_id: 'different-agent' });
  await platform(sipId, {}, { channel: 'digital' });
  await platform(sipId, {}, { status: 'error' });
  await sleep(180);
  assert.equal((await progress(2)).length, 1, 'SDK answer and unrelated platform events do not confirm connection');

  const backendCallId = 'fixture-backend-voice-leg';
  assert.notEqual(backendCallId, sipId);
  const backendIdentity = { sip_number: '1001', customer_number: '+12025550100' };
  await platform(backendCallId, { ...backendIdentity, status: 'OFFERED', status_version: 1 });
  await platform(backendCallId, { ...backendIdentity, status: 'RINGING', status_version: 2 });
  await platform(backendCallId, { ...backendIdentity, status_version: 3 });
  const connected = await until(async () => (await progress(2))[1]?.data.content, 'platform confirms current call');
  assert.equal(typeof connected.callConnectedTimestamp, 'number');
  assert.ok(connected.callConnectedTimestamp >= started.callStartTimestamp);
  assert.deepEqual(connected, { ...started, code: 2, connected: 1,
    callConnectedTimestamp: connected.callConnectedTimestamp });
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    const signals = window.voiceSignals;
    const phone = sdk.mySimpleUser;
    if (!phone?.activeSession) throw new Error('Mute fixture requires an active SDK session');
    signals.sdkMuted = false;
    signals.ignoreMute = true;
    phone.isMuted = () => signals.sdkMuted;
    sdk.muteCall = muted => {
      if (!signals.ignoreMute) signals.sdkMuted = muted;
    };
    signals.holdCommands = [];
    signals.rejectHold = true;
    sdk.holdCall = held => {
      signals.holdCommands.push(held);
      if (signals.rejectHold) { signals.rejectHold = false; return false; }
      sdk.myEvents.emit('onCallHold', held);
      return true;
    };
  });
  assert.equal(await mutePressed(), 'false');
  await clickMute();
  await toast('error', 'Could not change mute. Please try again.');
  assert.equal(await mutePressed(), 'false', 'an SDK no-op cannot make the mute button appear pressed');
  await popup.evaluate(() => { window.voiceSignals.ignoreMute = false; });
  await clickMute();
  await toast('success', 'Muted');
  assert.equal(await mutePressed(), 'true');
  await popup.evaluate(() => { window.voiceSignals.ignoreMute = true; });
  await clickMute();
  await toast('error', 'Could not change mute. Please try again.');
  assert.equal(await mutePressed(), 'true', 'failed unmute keeps the button pressed');
  await popup.evaluate(() => { window.voiceSignals.ignoreMute = false; });
  await clickMute();
  await toast('success', 'Unmuted');
  assert.equal(await mutePressed(), 'false');
  await clickHold();
  await toast('error', 'Could not hold or resume the call. Please try again.');
  await waitHoldButton('Hold');
  await clickHold();
  await waitHoldButton('Hold', true);
  await platform(sipId);
  await platform(undefined, { status: 'HOLD' });
  await platform('different-leg', { status: 'HOLD' });
  await waitHoldButton('Hold', true);
  assert.deepEqual(await holdCommands(), [true, true], 'SDK feedback and unscoped events cannot confirm hold');
  await toast('warning', 'No hold or resume confirmation received. Check the call status.');
  await waitHoldButton('Hold');
  await clickHold();
  await waitHoldButton('Hold', true);
  await platform(backendCallId, { status: 'HOLD', status_version: 12 });
  await waitHoldButton('Resume');
  await toast('success', 'Call placed on hold');
  await clickHold();
  await waitHoldButton('Resume', true);
  await platform(backendCallId, { status_reason_code: 'CHANNEL_UNHOLD', status_version: 11 });
  await waitHoldButton('Resume', true);
  await toast('warning', 'No hold or resume confirmation received. Check the call status.');
  await waitHoldButton('Resume');
  await clickHold();
  await waitHoldButton('Resume', true);
  await platform(backendCallId, { status_reason_code: 'CHANNEL_UNHOLD', status_version: 13 });
  await waitHoldButton('Hold');
  await toast('success', 'Call resumed');
  assert.deepEqual(await holdCommands(), [true, true, true, false, false]);
  await clickMute();
  await toast('success', 'Muted');
  await clickHold();
  await waitHoldButton('Hold', true);
  await platform(sipId, { satisfaction_ivr_mode: 'manual' });
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    const hangup = sdk.hangupCall;
    window.voiceSignals.hostHangups = 0;
    window.voiceSignals.restoreHostHangup = () => { sdk.hangupCall = hangup; };
    sdk.hangupCall = function (...args) {
      if (++window.voiceSignals.hostHangups > 1) return hangup.apply(this, args);
    };
  });
  const hostHangups = () => popup.evaluate(() => window.voiceSignals.hostHangups);
  const requestHangup = () => post(customer, { type: 'hangupConfig', content: { callId: started.callId, hangupType: 1 } });
  await requestHangup();
  await until(async () => await hostHangups() === 1, 'SDK accepts the first host hangup without sending an end event');
  await requestHangup();
  await sleep(250);
  assert.equal(await hostHangups(), 1, 'duplicate hangup is blocked during confirmation');
  await sleep(8000);
  assert.equal(await hostHangups(), 1, 'timeout itself does not retry the SDK');
  assert.equal((await progress(5)).length, 0, 'timeout alone does not produce a hangup callback');
  await requestHangup();
  const ended = await until(async () => (await progress(5))[0]?.data.content, 'hangup callback after hold and resume');
  assert.equal(await hostHangups(), 2, 'host can retry once the 8-second confirmation window expires');
  assert.equal((await progress(5)).length, 1);
  await popup.evaluate(() => window.voiceSignals.restoreHostHangup());
  console.log('Omni host hangup timeout unlock, explicit retry and one SDK-confirmed end callback passed.');
  assert.equal(ended.callConnectedTimestamp, connected.callConnectedTimestamp);
  assert.deepEqual((await progress(2)).map(({ data }) => data.content.connected), [0, 1]);

  const incomingCcId = 'dial-status-inbound-cc';
  await popup.evaluate(id => {
    const sdk = window.nxwcall;
    sdk.callId = 'dial-status-inbound-sip';
    sdk.ccCallId = id;
    sdk.fsUUID = 'dial-status-inbound-fs';
    sdk.myEvents.emit('onCallReceived', '12025550100@voice.local.invalid');
  }, incomingCcId);
  const incomingPhases = async () => (await matches(customer, 'dialStatus')).map(({ data }) => data.content)
    .filter(content => content?.callId === incomingCcId);
  await until(async () => (await incomingPhases()).some(content => content.code === 1), 'inbound callback uses the CC call ID');
  await sdkEvent('onCallAnswering');
  await until(async () => (await incomingPhases()).some(content => content.connected === 0), 'inbound answering callback');
  await platform(incomingCcId, { direction: 'inbound' });
  await until(async () => (await incomingPhases()).some(content => content.connected === 1), 'inbound ACTIVE matches the CC call ID');
  await sdkEvent('onCallAnswered');
  await waitHoldButton('Hold');
  assert.equal(await mutePressed(), 'false', 'the next call does not inherit mute');
  await clickHold();
  await waitHoldButton('Hold', true);
  await popup.evaluate(() => window.nxwcall.myEvents.emit('onCallHold', true));
  await waitHoldButton('Hold', true);
  await platform(sipId, { status: 'HOLD', status_version: 14 });
  await platform(backendCallId, { status: 'HOLD', status_version: 16 });
  await waitHoldButton('Hold', true);
  await platform(undefined, { status: 'HOLD', direction: 'inbound' });
  await waitHoldButton('Hold', true);
  // FreeSWITCH describes the leg to the browser as outbound. Its UUID still
  // identifies the same call that the browser handles as inbound.
  await platform(undefined, { status: 'HOLD', call_uuid: 'dial-status-inbound-fs', direction: 'outbound', status_version: 15 });
  await waitHoldButton('Resume');
  await toast('success', 'Call placed on hold');
  await sdkEvent('onCallHangup');
  await until(async () => (await incomingPhases()).some(content => content.code === 5), 'inbound hangup callback');
  assert.deepEqual((await incomingPhases()).map(content => [content.code, content.connected]),
    [[1, undefined], [2, 0], [2, 1], [5, undefined]]);
  console.log('Omni mute and unmute confirm SDK session state, report success and rejection, and reset between calls.');
  console.log('Omni platform-confirmed hold and retrieve, SDK rejection, timeout retry, status ordering and stale previous-leg isolation passed.');
  console.log('Omni dialStatus answering, scoped inbound/outbound ACTIVE, hold/resume deduplication, and hangup timestamp passed.');
}

async function checkHostWorkerResume({ browser, popup, popupUrl, options, customer, other, post, matches }) {
  await customer.bringToFront();
  await mockPlatform(popup, [], { voice: true });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await until(async () => (await matches(customer, 'dialStatus')).some(row => row.data.content?.code === 4),
    'Omni registration completes before Worker suspension');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });

  const workerUrl = popupUrl.replace(/popup\.html$/, 'js/background.js');
  const isWorker = target => target.type() === 'service_worker' && target.url() === workerUrl;
  const stopWorker = async () => {
    const original = await browser.waitForTarget(isWorker);
    const devtools = await options.createCDPSession();
    try {
      await devtools.send('ServiceWorker.enable');
      await devtools.send('ServiceWorker.stopAllWorkers');
      await until(() => !browser.targets().includes(original), 'the extension Worker actually stops');
      assert.equal(browser.targets().some(isWorker), false, 'the next action starts with the Worker stopped');
    } finally {
      await devtools.detach();
    }
  };
  const inviteCount = () => popup.evaluate(() => window.voiceSignals.sip.filter(frame => frame.startsWith('INVITE ')).length);
  const callOut = orderId => post(customer, { type: 'callOut', message: { type: 'callOut', content: {
    callee: '2025550100', countryCode: '1', orderId,
  } } });
  const progress = async (page, orderId) => (await matches(page, 'dialStatus'))
    .map(row => row.data.content).filter(content => content?.orderId === orderId);
  const phase = async (orderId, code, connected) => {
    const find = rows => rows.find(row => row.code === code && row.connected === connected);
    const original = find(await progress(customer, orderId));
    assert.equal(find(await progress(other, orderId)), undefined, 'dialStatus must never go to the other CRM tab');
    return original;
  };
  const confirmConnection = (callId, orderId) => popup.evaluate(({ callId, orderId }) => {
    window.voiceSignals.connection.deliver(JSON.stringify({
      message_type: 'event', method: 'agent-status', tenant_id: 'synthetic', to: 'voice-omni', channel: 'voice',
      conversation_id: orderId,
      message: { status: 'ACTIVE', agent_id: 'voice-omni', direction: 'outbound', call_id: callId, satisfaction_ivr_mode: 'manual' },
    }));
  }, { callId, orderId });
  const sipEvent = name => popup.evaluate(event => window.nxwcall.myEvents.emit(event), name);
  const cancelCount = () => popup.evaluate(() => window.voiceSignals.sip.filter(frame => frame.startsWith('CANCEL ')).length);

  const orderId = 'worker-resume-host-call';
  await stopWorker();
  await callOut(orderId);
  await browser.waitForTarget(isWorker);
  const started = await until(() => phase(orderId, 0), 'cold Worker dispatches a single callOut');
  const sipId = await popup.evaluate(() => window.nxwcall.lastCallId);
  assert.ok(sipId);
  assert.equal(await inviteCount(), 1);

  await options.evaluate(async () => {
    const { extendedOption } = await chrome.storage.local.get('extendedOption');
    extendedOption.extendedConfig.domainFlagUrl = '/crm';
    await chrome.storage.local.set({ extendedOption });
  });
  await other.bringToFront();
  await options.waitForFunction(async url => {
    const { tabRouting } = await chrome.storage.session.get('tabRouting');
    if (!tabRouting?.matching) return false;
    const tab = await chrome.tabs.get(tabRouting.matching);
    return tab?.url === url;
  }, {}, other.url());
  await stopWorker();
  await sipEvent('onCallAnswering');
  await browser.waitForTarget(isWorker);
  await until(() => phase(orderId, 2, 0), 'answering wakes the Worker and reaches the originating page');
  await callOut(orderId);
  await sipEvent('onCallAnswered');
  await confirmConnection(sipId, orderId);
  await confirmConnection(sipId, orderId);
  const connected = await until(() => phase(orderId, 2, 1), 'confirmed connection reaches the original page');
  assert.equal(await inviteCount(), 1, 'the duplicate request during a call does not create another INVITE');

  await stopWorker();
  await post(customer, { type: 'hangupConfig', content: { callId: started.callId, hangupType: 1 } });
  await browser.waitForTarget(isWorker);
  const ended = await until(() => phase(orderId, 5), 'hangup reaches the originating page after a cold Worker wake');
  await sipEvent('onCallHangup');
  await sleep(150);
  assert.ok(ended.callConnectedTimestamp >= started.callStartTimestamp);
  assert.equal(ended.callConnectedTimestamp, connected.callConnectedTimestamp);
  const phases = await progress(customer, orderId);
  assert.deepEqual(phases.map(row => [row.code, row.connected, row.callId]),
    [[0, undefined, started.callId], [2, 0, started.callId], [2, 1, started.callId], [5, undefined, started.callId]]);
  assert.deepEqual(await progress(other, orderId), []);
  assert.equal(await inviteCount(), 1);

  for (const documentIdAvailable of [true, false]) {
    if (!documentIdAvailable) {
      await popup.evaluate(() => {
        const send = chrome.runtime.sendMessage;
        chrome.runtime.sendMessage = function (data, ...args) {
          if (['verifyCallSource', 'omniHostDialProgress'].includes(data?.active)) {
            data = { ...data, source: { ...data.source, documentId: undefined } };
          }
          return send.call(this, data, ...args);
        };
      });
    }
    const replacedOrder = 'worker-resume-replaced-' + (documentIdAvailable ? 'document-id' : 'document-key');
    const cancels = await cancelCount();
    await callOut(replacedOrder);
    const beforeReload = await until(() => phase(replacedOrder, 0), 'new call is associated with the current document');
    await customer.reload();
    await customer.waitForSelector('.NXL_floating_button');
    await stopWorker();
    await post(customer, { type: 'hangupConfig', content: { callId: beforeReload.callId, hangupType: 1 } });
    await popup.waitForSelector('.call-sheet', { hidden: true });
    await until(async () => await cancelCount() > cancels, 'the old SIP leg really ended');
    await sleep(250);
    assert.deepEqual(await progress(customer, replacedOrder), []);
    assert.deepEqual(await progress(other, replacedOrder), []);
  }
  assert.equal(await inviteCount(), 3);
  console.log('Omni Worker wake verified one SIP INVITE per call, original document start/answer/connect/end, no cross-tab or duplicate progress, and no delivery to a replaced document with or without documentId.');
}

async function checkWorkMode({ browser, popup, popupUrl, options, customer }) {
  const requests = [];
  const modes = { saved: 'auto-in' };
  const settings = { voice: true, workMode: modes };
  const picker = '.mode-picker';
  const pickerValue = picker + ' .ant-select-selection-item';
  const automatic = 'Auto Ready';
  const manual = 'Manual Ready';
  const writes = () => requests.filter(request => request.path.endsWith('/agents/me') && request.method === 'PATCH');
  const reads = () => requests.filter(request => request.path.endsWith('/agents/me') && request.method === 'GET');
  const waitForMode = label => until(() => popup.$$eval(pickerValue, (nodes, expected) =>
    nodes.some(node => node.textContent.trim() === expected), label), `work mode shows ${label}`);
  const checkModeFont = () => popup.$eval(pickerValue, node => {
    const status = document.querySelector('.seat-status .agent-status-label, .seat-status [role="status"]');
    return [getComputedStyle(node).fontSize, getComputedStyle(status).fontSize];
  }).then(sizes => assert.deepEqual(sizes, ['13px', '13px']));
  const waitForToast = (type, label) => until(() => popup.$$eval(`.workbench-toast--${type}`, (nodes, expected) =>
    nodes.some(node => node.textContent.trim() === expected), label), label);
  const attachPlatform = async page => {
    await mockPlatform(page, requests, settings);
    await page.evaluateOnNewDocument(installTestVoiceTransport);
  };
  async function select(label) {
    await popup.waitForSelector(`${picker}:not(.ant-select-disabled)`, { visible: true });
    await popup.click(`${picker} .ant-select-selector`);
    const option = '.omni-work-mode-menu .ant-select-item-option-content';
    await popup.waitForSelector(option, { visible: true });
    await popup.waitForFunction(selector => {
      const nodes = [...document.querySelectorAll(selector)];
      return nodes.length === 2 && nodes.every(node =>
        node.clientWidth > 0 && node.scrollWidth <= node.clientWidth && getComputedStyle(node).fontSize === '13px');
    }, {}, option);
    await popup.$$eval(option, (nodes, expected) => {
      nodes.find(node => node.textContent.trim() === expected).click();
    }, label);
  }
  async function reopen() {
    const previous = popup.target();
    const windowId = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
    const reopened = browser.waitForTarget(target => target !== previous && target.url().startsWith(popupUrl));
    await options.evaluate(id => chrome.windows.remove(id), windowId);
    await customer.bringToFront();
    await customer.click('.NXL_floating_button');
    popup = await (await reopened).page();
    await attachPlatform(popup);
    await popup.reload();
    await popup.bringToFront();
  }
  await attachPlatform(popup);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await popup.bringToFront();
  await popup.setViewport({ width: 256, height: 460 });
  await waitForMode(automatic);
  await checkModeFont();

  modes.nextSave = { response: { code: 500 } };
  await select(manual);
  await waitForToast('error', 'Could not update the work mode');
  await waitForMode(automatic);
  assert.equal(modes.saved, 'auto-in');
  assert.equal(writes().length, 1);
  assert.match(await popup.$eval('.agent-card', node => node.textContent), /Could not update the work mode/);

  let finishSave;
  modes.nextSave = { gate: new Promise(resolve => { finishSave = resolve; }) };
  await select(manual);
  await until(() => writes().length === 2, 'retry for the same mode');
  await popup.waitForSelector(`${picker}.ant-select-disabled`, { visible: true });
  await waitForMode(automatic);
  assert.equal(modes.saved, 'auto-in');
  assert.equal(await popup.$('.workbench-toast--success'), null, 'the mode is unchanged while the save is pending');
  finishSave();
  await waitForMode(manual);
  await checkModeFont();
  await waitForToast('success', `Switched to ${manual}`);
  await select(manual);
  assert.equal(writes().length, 2, 'reselecting the confirmed mode does not write it again');

  let readCount = reads().length;
  await reopen();
  await waitForMode(manual);
  assert.ok(reads().length > readCount, 'a reopened popup reloads the platform profile');
  assert.equal(await popup.$('.workbench-toast--success'), null);
  assert.equal(writes().length, 2);

  modes.nextSave = { response: { code: 0, data: {} } };
  await select(automatic);
  await waitForToast('error', 'Could not update the work mode');
  await waitForMode(manual);
  assert.equal(modes.saved, 'manual-in', 'an incomplete save reply leaves the confirmed mode intact');
  await select(automatic);
  await waitForMode(automatic);
  await waitForToast('success', `Switched to ${automatic}`);
  assert.deepEqual(writes().map(request => request.body), [
    { work_mode: 'manual-in' }, { work_mode: 'manual-in' }, { work_mode: 'auto-in' }, { work_mode: 'auto-in' },
  ]);

  readCount = reads().length;
  modes.saved = 'manual-in';
  await reopen();
  await waitForMode(manual);
  assert.ok(reads().length > readCount);
  assert.equal(writes().length, 4, 'the platform value replaces the last locally shown mode without a write');
  assert.ok(requests.every(request => !request.path.endsWith('/user/switch_online_status')),
    'work mode switches are separate from agent availability changes');
  console.log('Omni work mode pending state, confirmed updates and toasts, same-option retry, and platform restore after actual popup reopening passed.');
}

async function checkVoiceAcw(popup) {
  const requests = [];
  const settings = { voice: true, voiceAcw: { voiceOnly: false } };
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  const logins = () => popup.evaluate(() => window.voiceSignals?.omni.filter(frame =>
    frame.method === 'agent-status' && frame.message?.status === 'LOGGED_IN').length || 0);
  async function reload() {
    await popup.reload();
    await until(logins, 'voice account Socket login');
  }
  const row = suffix => ({ tenant_id: 'synthetic', conversation_id: `acw-fixture-${suffix}`,
    channel: 'voice', sub_channel: 'voice', customer_id: `acw-customer-${suffix}`, customer_name: `ACW ${suffix}` });
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  const snapshot = conversations => emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic',
    message: { conversations } });
  const event = (item, method, message, extra) => emit({ method, message_type: 'event', tenant_id: 'synthetic',
    channel: 'voice', to: 'voice-omni', conversation_id: item?.conversation_id, customer_id: item?.customer_id,
    message, ...extra });
  const status = (item, value, extra, envelope) => event(item, 'agent-status',
    { agent_id: 'voice-omni', status: value, ...extra }, envelope);
  const exit = item => event(item, 'member-exit', { role: 'agent', id: 'voice-omni' });
  const card = '.active-list .conversation:has(time.voice-acw-countdown)';
  const detail = '.voice-acw-note time';
  const deadline = () => popup.evaluate(() => {
    const key = Object.keys(sessionStorage).find(name => name.startsWith('iframe_voice_acw_v1:'));
    return key ? JSON.parse(sessionStorage.getItem(key))[0]?.expireAt : null;
  });
  const seconds = selector => popup.$$eval(selector, ([time]) => time?.textContent.trim().split(':')
    .reduce((total, part) => total * 60 + Number(part), 0) ?? null);
  const readyWrites = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'agent-status' && frame.message?.status === 'READY'));
  const statusPicker = '.agent-picker:not([aria-disabled="true"])';
  const toast = (kind, text) => until(() => popup.$$eval(`.workbench-toast--${kind}`, (nodes, label) =>
    nodes.some(node => node.textContent.trim() === label), text), text, 14000);
  async function selectReady() {
    await popup.waitForSelector(statusPicker, { visible: true });
    await popup.click(statusPicker);
    const option = '.omni-agent-status-menu .status-main button[data-status="READY"]';
    await popup.waitForSelector(option, { visible: true });
    await popup.click(option);
  }
  async function open(item) {
    await popup.waitForSelector(card, { visible: true });
    await popup.click(card);
    await popup.waitForSelector(detail, { visible: true });
    assert.equal(await popup.$eval('.chat-customer strong', node => node.textContent.trim()), item.customer_name || 'Unknown customer');
    assert.equal(await popup.$('.voice-controls, .compose'), null, 'ACW has no live-call controls or composer');
  }
  await reload();
  const item = row('restored');
  await snapshot([item]);
  const start = Date.now() - 5000;
  await status(item, 'ACW', { acw_enabled: true, acw_timeout: 40, status_start_time_ms: start, status_version: 10 });
  assert.equal(await popup.$(card), null, 'the card waits for the agent to leave the conversation');
  await exit(item);
  await popup.waitForSelector(card, { visible: true });
  const first = await seconds(`${card} time`);
  assert.ok(first <= 35 && first >= 30, 'list countdown uses the platform start time');
  await open(item);
  await until(async () => (await seconds(detail)) < first, 'chat countdown decreases');
  await until(() => requests.some(request => request.path.endsWith('/cs/transcripts/acw-fixture-restored')),
    'opening the ACW card loads the original transcript');
  await status(null, 'READY', {}, { channel: 'webchat' });
  assert.ok(await popup.$(detail), 'digital READY does not clear the voice ACW');

  const beforeReconnect = await seconds(detail);
  const originalDeadline = await deadline();
  assert.equal(originalDeadline, start + 40000);
  const loggedIn = await logins();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await logins() === loggedIn + 1, 'ACW Socket reconnects');
  await snapshot([]);
  assert.ok(await popup.$(detail), 'an empty reconnect snapshot keeps the ACW in view');
  assert.ok((await seconds(detail)) <= beforeReconnect);
  assert.equal(await deadline(), originalDeadline);
  await until(() => requests.filter(request => request.path.endsWith('/cs/transcripts/acw-fixture-restored')).length >= 2,
    'the opened ACW catches up on its transcript after reconnect');

  await reload();
  await popup.waitForSelector(card, { visible: true });
  assert.equal(await deadline(), originalDeadline, 'refresh restores the card without restarting its countdown');
  await snapshot([]);
  await open(item);
  await popup.click('.chat-heading .workbench-back-button');
  await popup.waitForSelector(card, { visible: true });
  await popup.evaluate(() => { window.voiceSignals.rejectNextAgentStatus = true; });
  await selectReady();
  await toast('warning', 'Status unavailable');
  assert.equal((await readyWrites()).length, 0);
  assert.equal(await deadline(), originalDeadline, 'write rejection leaves ACW in place');
  assert.notEqual(await popup.$eval('.agent-status-label', node => node.textContent.trim()), 'Ready',
    'the picker does not preselect unconfirmed READY');
  await popup.waitForSelector('.workbench-toast--warning', { hidden: true });

  await selectReady();
  await until(() => requests.some(request => request.path.endsWith('/user/switch_online_status') &&
    request.body?.online_status === 1), 'digital availability sync was submitted');
  assert.equal((await readyWrites()).length, 1);
  assert.equal(await popup.$('.workbench-toast--success'), null, 'HTTP alone cannot confirm ready');
  await status(null, 'READY', { status_start_time_ms: start - 1000 }, { channel: undefined });
  assert.equal(await deadline(), originalDeadline, 'a stale, unscoped READY cannot remove restored ACW');
  assert.equal(await popup.$(statusPicker), null, 'a stale READY leaves the current request pending');
  await toast('warning', 'Status unavailable');
  await popup.waitForSelector(statusPicker, { visible: true });
  assert.equal(await deadline(), originalDeadline, 'a confirmation timeout leaves ACW in place');

  let releaseSync;
  settings.voiceAcw.syncGate = new Promise(resolve => { releaseSync = resolve; });
  await selectReady();
  await until(async () => (await readyWrites()).length === 2, 'the ready request can be retried after timeout');
  const confirmed = { status_start_time_ms: Date.now(), status_version: 11 };
  await status(null, 'READY', confirmed, { channel: undefined });
  await toast('success', 'Switched to Ready');
  await popup.waitForSelector('.workbench-tabs', { visible: true });
  await popup.waitForSelector(card, { hidden: true });
  assert.equal(await deadline(), null, 'READY removes the active card and persisted deadline');
  assert.equal(await popup.$(statusPicker), null, 'an in-flight digital write prevents out-of-order status writes');
  const beforeSyncReconnect = await logins();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await logins() === beforeSyncReconnect + 1, 'socket reconnects during the digital state write');
  await popup.waitForSelector('.agent-picker[aria-disabled="true"]', { visible: true });
  releaseSync();
  await popup.waitForSelector(statusPicker, { visible: true });
  await popup.waitForSelector('.workbench-toast--success', { hidden: true });
  await status(null, 'READY', confirmed, { channel: undefined });
  assert.equal(await popup.$('.workbench-toast--success'), null, 'duplicate READY does not show another success');

  const next = row('next');
  await snapshot([next]);
  await status(next, 'ACW', { acw_enabled: true, acw_timeout: 30, status_start_time_ms: Date.now(), status_version: 13 });
  await exit(next);
  await reload();
  await popup.waitForSelector(card, { visible: true });
  const nextDeadline = await deadline();
  await status(item, 'ACTIVE', { status_version: 12 });
  assert.equal(await deadline(), nextDeadline, 'an old call event cannot interrupt the current ACW');
  await status(next, 'ACW', { acw_enabled: true, acw_timeout: 10, status_version: 10 });
  assert.equal(await deadline(), nextDeadline, 'a replayed ACW cannot overwrite the current deadline or version');
  await status(null, 'READY', { status_version: 11, status_start_time_ms: Date.now() });
  assert.equal(await deadline(), nextDeadline, 'an older status version cannot clear the next ACW after refresh');
  await status(null, 'READY', { status_version: 14 });
  await popup.waitForSelector(card, { hidden: true });
  assert.equal(await popup.$('.workbench-toast--success'), null, 'an unsolicited READY does not show a success toast');

  settings.voiceAcw.voiceOnly = true;
  await reload();
  await popup.waitForSelector('.voice-panel .dial-trigger', { visible: true });
  const anonymous = { ...row('anonymous'), customer_name: '', anonymous: true, caller_number: '2025550104' };
  await snapshot([anonymous]);
  await status(anonymous, 'ACW', { acw_enabled: true, acw_timeout: 30 });
  await exit(anonymous);
  await popup.waitForSelector(card, { visible: true });
  assert.equal(await popup.$eval(`${card} strong`, node => node.textContent.trim()), 'Unknown customer');
  const filter = '.workbench-tabs button[aria-label="Filter Conversations"]';
  const name = '.filter-sheet input[placeholder="Enter customer name"]';
  await popup.click(filter);
  await popup.waitForSelector(name, { visible: true });
  await popup.type(name, 'Does not match');
  await popup.$eval('.filter-sheet .apply-filter', button => button.click());
  await until(() => popup.$eval('.active-list', node => node.textContent.trim() === 'No active conversations'),
    'a filtered voice-only ACW list shows its empty state');
  await popup.click(filter);
  await popup.waitForSelector(name, { visible: true });
  await popup.$eval('.filter-sheet footer button:first-child', button => button.click());
  await popup.$eval('.filter-sheet .apply-filter', button => button.click());
  await status(null, 'READY');
  await popup.waitForSelector('.voice-panel .dial-trigger', { visible: true });

  const expiring = row('expires');
  await snapshot([expiring]);
  await status(expiring, 'ACTIVE', { acw_enabled: true, acw_timeout: 5 });
  await exit(expiring);
  await status(expiring, 'ACW', { status_start_time_ms: Date.now() });
  await open(expiring);
  await popup.evaluate(() => window.voiceSignals.connection.close(1000));
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="failed"]');
  await popup.waitForSelector(detail, { hidden: true });
  await popup.waitForSelector('.voice-panel .dial-trigger', { visible: true });
  assert.equal(await popup.$(card), null);
  assert.equal(await deadline(), null, 'expiry removes the voice-only card and its deadline');
  console.log('Omni ACW entry, countdown, reconnect, manual READY confirmation and retry, stale and duplicate events, and voice-only expiry passed.');
}

async function checkAgentDirectory(popup) {
  const requests = [];
  const directory = { enabled: 0, fail: true };
  await mockPlatform(popup, requests, { voice: true, agentDirectory: directory });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const origin = localStorage.getItem('serviceAddress');
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin && origin !== 'all' ? origin : 'https://nxlink.nxcloud.com'}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  const registered = '[data-workbench="omni"][data-phone-status="registered"]';
  const tab = '[data-navigation="directory"]';
  await popup.reload();
  await popup.waitForSelector(registered);
  assert.equal(await popup.$(tab), null);
  assert.equal(requests.some(row => new URL(row.url).searchParams.has('size') && row.path.endsWith('/agents')), false);

  directory.enabled = '1';
  await popup.reload();
  await popup.waitForSelector(registered);
  await popup.setViewport({ width: 256, height: 460 });
  await popup.waitForSelector(tab, { visible: true });
  await popup.click(tab);
  await popup.waitForSelector('.agent-directory [role="alert"]');
  directory.fail = false;
  await popup.click('.agent-directory [role="alert"] button');
  await popup.waitForSelector('.directory-list .agent-row');
  assert.deepEqual(await popup.$$eval('.agent-row strong', names => names.map(node => node.textContent)),
    ['Online seat', 'Offline seat']);
  assert.equal(await popup.$eval('.bottom-nav', nav => nav.scrollWidth <= nav.clientWidth), true);
  await popup.click('.agent-row:has(.offline)');
  await popup.waitForSelector('.directory-actions .call-button:disabled');
  assert.match(await popup.$eval('.directory-detail', detail => detail.textContent), /Offline/);
  await popup.click('.detail-header button');
  await popup.type('#agent-directory-search', 'Finance');
  await popup.waitForFunction(() => document.querySelectorAll('.agent-row').length === 1);
  await popup.click('.agent-row');
  await popup.waitForSelector('.directory-actions .call-button:not(:disabled)');
  assert.match(await popup.$eval('.directory-detail', detail => detail.textContent), /602.*SIP_602.*Finance/s);
  await popup.click('.detail-header button');
  assert.equal(await popup.$eval('#agent-directory-search', input => input.value), 'Finance');
  await popup.click('.agent-row');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await popup.$eval('.directory-actions .call-button', button => { button.click(); button.click(); });
  const invite = await until(() => popup.evaluate(() =>
    window.voiceSignals.sip.find(frame => frame.startsWith('INVITE '))), 'directory sends SIP invite');
  assert.match(invite, /^INVITE sip:SIP_602@/i);
  assert.match(invite, /X-NXCC-Router-ID: 31/i);
  assert.match(invite, /X-NXCC-Skillset-ID: 21/i);
  assert.equal(await popup.evaluate(() =>
    window.voiceSignals.sip.filter(frame => frame.startsWith('INVITE ')).length), 1);
  await popup.waitForFunction(() => document.querySelector('.call-sheet .caller')?.textContent.trim() === '602');
  const platformStatus = (status, version, reason) => popup.evaluate(frame =>
    window.voiceSignals.connection.deliver(JSON.stringify(frame)), {
    message_type: 'event', method: 'agent-status', tenant_id: 'synthetic', to: 'voice-omni',
    channel: 'voice', conversation_id: 'directory-conversation',
    message: { status, status_version: version, status_reason_code: reason, direction: 'outbound',
      agent_id: 'voice-omni', sip_number: '1001', call_id: 'directory-backend-leg', callee_number: 'SIP_602' },
  });
  await platformStatus('OFFERED', 1);
  await platformStatus('RINGING', 2);
  await platformStatus('ACTIVE', 3);
  await popup.evaluate(() => window.nxwcall.myEvents.emit('onCallAnswered'));
  await popup.waitForSelector('.active-call', { visible: true });
  const hold = '.active-call .call-controls button[aria-busy]';
  const waitForHoldLabel = label => popup.waitForFunction((selector, expected) =>
    document.querySelector(selector)?.textContent.trim() === expected, {}, hold, label);
  await platformStatus('HOLD', 4);
  await waitForHoldLabel('Resume');
  await platformStatus('ACTIVE', 5, 'CHANNEL_UNHOLD');
  await waitForHoldLabel('Hold');
  await popup.click('.active-call .end-call');
  await popup.waitForSelector('.active-call', { hidden: true });
  assert.equal(requests.filter(row => row.path.endsWith('/agents') &&
    new URL(row.url).searchParams.get('size') === '9999').length, 2);
  console.log('Omni agent directory feature flag, retry, search and back, offline guard, SIP destination and hold passed.');
}

async function checkVoiceLifecycle({ browser, popup, popupUrl, options, customer, post, matches }) {
  const requests = [];
  const echoTranscript = { failed: true };
  await mockPlatform(popup, requests, { voice: true, voiceLifecycle: true, callbacks: [], echoTranscript });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem('iframe_token', 'voice-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await customer.bringToFront();
  const emit = frame => popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify(value)), frame);
  const snapshot = conversations => emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic',
    message: { conversations } });
  const event = (row, method, channel, message, extra = {}) => emit({ method, message_type: 'event',
    tenant_id: 'synthetic', to: 'voice-omni', conversation_id: row.conversation_id, customer_id: row.customer_id,
    channel, message, ...extra });
  const status = (row, status, extra = {}, envelope = {}) => event(row, 'agent-status', 'voice',
    { status, agent_id: 'voice-omni', ...extra }, envelope);
  const dialCallbacks = async (order, code) => (await matches(customer, 'dialStatus')).filter(row =>
    row.data.content.orderId === order && row.data.content.code === code);
  const ended = async () => (await matches(customer, 'digitalConversation')).filter(row =>
    row.data.content.event === 'ended' && row.data.content.conversationId === 'lifecycle-fused');
  const commands = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'contact-control'));
  const surveyWrites = async () => (await commands()).filter(frame => frame.message.destination_type === 'IVR');
  const consultButtonDisabled = () => popup.$$eval('.active-call .call-controls button', buttons =>
    buttons.find(node => node.textContent.trim() === 'Consult')?.disabled);
  const click = selector => popup.$eval(selector, button => button.click());
  async function press(selector, label) {
    await until(() => popup.$$eval(selector, (items, text) => {
      const item = items.find(node => node.getClientRects().length && !node.disabled && node.textContent.trim() === text);
      item?.click();
      return !!item;
    }, label), `enabled ${label} in ${selector}`);
  }
  async function choose(selector, label) {
    await popup.waitForSelector(`${selector}:not([disabled])`);
    await popup.focus(selector);
    await popup.keyboard.press('ArrowDown');
    await press('.ant-select-item-option-content', label);
  }
  const seatLabel = '.seat-status .agent-status-label';
  const waitSeatLabel = label => popup.waitForFunction((selector, text) =>
    document.querySelector(selector)?.textContent.trim() === text, { timeout: 5000 }, seatLabel, label);
  async function begin(row, orderId, { mode, linkBySnapshot = false, checkRinging = false } = {}) {
    await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
      callee: '2025550100', countryCode: '1', orderId,
    } } });
    await until(async () => (await dialCallbacks(orderId, 0)).length === 1, `${orderId} reaches the SDK`);
    if (checkRinging) {
      await waitSeatLabel('Dialing');
      await popup.evaluate(() => window.nxwcall.myEvents.emit('onProgress', { message: { statusCode: 183 } }));
      assert.equal(await popup.$eval(seatLabel, node => node.textContent.trim()), 'Dialing');
      await popup.evaluate(() => window.nxwcall.myEvents.emit('onProgress', { message: { statusCode: 180 } }));
      await waitSeatLabel('Ringing');
    }
    const sipId = await popup.evaluate(() => {
      const sdk = window.nxwcall;
      sdk.myEvents.emit('onCallAnswered');
      return sdk.lastCallId;
    });
    assert.ok(sipId);
    if (linkBySnapshot) await snapshot([{ ...row, call_id: sipId }]);
    else await status(row, 'ACTIVE', { direction: 'outbound', call_id: sipId, satisfaction_ivr_mode: mode });
    await popup.waitForSelector('.active-call', { visible: true });
  }
  async function assertSurveyAction(disabled, label) {
    await openOmniActions(popup);
    const state = await popup.$$eval('.omni-actions-drawer.ant-drawer-open .session-action', buttons => {
      const button = buttons.find(item => item.textContent.trim() === 'Satisfaction Survey');
      if (!button?.getClientRects().length) return null;
      if (button.disabled) button.click();
      return button.disabled;
    });
    assert.equal(state, disabled, label);
    await popup.keyboard.press('Escape');
    await popup.waitForSelector('.omni-actions-drawer.ant-drawer-open', { hidden: true });
  }
  async function startConsult(row, sequence) {
    await press('.active-call .call-controls button', 'Consult');
    await popup.waitForFunction(() => {
      const fields = document.querySelector('.voice-target-sheet .transfer-fields');
      const selects = fields?.querySelectorAll('.ant-select');
      return selects?.length === 3 && [...selects].every(field => field.clientWidth > 180 &&
        field.clientWidth === selects[0].clientWidth);
    });
    await choose('#iframe-transfer-skillset', 'Synthetic skill');
    await choose('#iframe-transfer-agent', 'Consult Fixture');
    await popup.waitForSelector('.transfer-panel .confirm:not([disabled])');
    await click('.transfer-panel .confirm');
    await until(async () => (await commands()).filter(frame => frame.message.command === 'CONSULT').length === sequence,
      `consult ${sequence} is submitted`);
    await status(row, 'CONSULT_BRIDGE', { call_id: `consult-leg-${sequence}` });
    await popup.waitForFunction(() => [...document.querySelectorAll('.consult-summary button')]
      .some(button => button.textContent.trim() === 'Merge'));
  }

  const screenshotDir = process.env.NXLINK_CALL_UI_SCREENSHOTS;
  if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });
  const capture = name => screenshotDir && popup.screenshot({ path: join(screenshotDir, name + '.png') });
  await popup.setViewport({ width: 256, height: 460 });
  await popup.waitForSelector('.quick-action:not(.notification-action):enabled', { visible: true });
  await click('.quick-action:not(.notification-action)');
  await popup.waitForSelector('.dial-sheet .dial-config button', { visible: true });
  await click('.dial-sheet .dial-config button');
  const config = '.dial-sheet.configuring';
  await popup.waitForSelector(config + ' .config-actions button:last-child:enabled', { visible: true });
  await popup.waitForFunction(selector => {
    const sheet = document.querySelector(selector);
    const controls = [...sheet.querySelectorAll('header button, .config-actions button')];
    return controls.length === 3 && controls.every(button => {
      const box = button.getBoundingClientRect();
      return box.x >= 0 && box.y >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
    });
  }, {}, config);
  assert.ok(await popup.$eval(config, sheet => {
    const options = [...sheet.querySelectorAll('.outbound-selection .ant-select')];
    const save = sheet.querySelector('.config-actions button:last-child');
    const range = document.createRange();
    range.selectNodeContents(save);
    const box = save.getBoundingClientRect();
    return options.length === 2 && Math.abs(options[0].clientWidth - options[1].clientWidth) <= 1 &&
      options[0].clientWidth > 150 && sheet.scrollWidth <= sheet.clientWidth &&
      [...range.getClientRects()].every(line => line.left >= box.left && line.right <= box.right);
  }), 'route selectors align across the compact panel');
  await capture('route-config-256');
  await choose('#callback-outbound-route', 'Backup route');
  await click('.config-actions button:first-child');
  assert.match(await popup.$eval('.dial-config', node => node.textContent), /Synthetic route/);
  await click('.dial-config button');
  await choose('#callback-outbound-route', 'Backup route');
  await click('.config-actions button:last-child');
  assert.match(await popup.$eval('.dial-config', node => node.textContent), /Backup route/);
  await click('.dial-sheet header button');
  await popup.waitForSelector('.dial-sheet', { hidden: true });
  await popup.setViewport({ width: 320, height: 640 });

  const voice = { tenant_id: 'synthetic', conversation_id: 'lifecycle-main', channel: ['voice'],
    sub_channel: ['voice'], agent_id: 'voice-omni', has_active_voice_channel: true,
    customer_id: 'fixture-main-customer', customer_name: 'Voice Fixture' };
  await status(voice, 'READY', { status_reason_code: 67 });
  await waitSeatLabel('Ready');
  await begin(voice, 'consult-main', { mode: 'manual', checkRinging: true });
  await popup.waitForSelector('.digital-workbench .transcript .voice-status', { visible: true });
  assert.equal(await popup.$('.chat-heading .context-trigger'), null, 'awaiting linkage cannot open customer details');
  assert.equal(await consultButtonDisabled(), true, 'a call CID without its active snapshot cannot start consultation');
  await snapshot([voice]);
  await popup.waitForSelector('.digital-workbench .transcript .voice-status', { visible: true });
  await popup.waitForSelector('.digital-workbench .message-avatar, .digital-workbench .event-copy', { visible: true });
  assert.equal(await popup.$('.entry-tabs'), null, 'connected call opens its conversation without the main view tabs');
  assert.equal(await popup.$eval('.chat-customer strong', node => node.textContent), 'Voice Fixture');
  await openOmniInfo(popup, 'Summary');
  await popup.waitForSelector('#conversation-summary-input:not([disabled])', { visible: true });
  await popup.locator('#conversation-summary-input').fill('Voice summary during the call');
  await popup.focus(infoClose);
  const voiceSummary = await until(() => popup.evaluate(() => window.voiceSignals.omni.find(frame =>
    frame.method === 'update-agent-cdr' && frame.message.cdr.attributes.remark === 'Voice summary during the call')),
  'the currently connected voice call saves its summary on blur');
  assert.equal(voiceSummary.conversation_id, voice.conversation_id);
  await closeOmniInfo(popup);
  await click('.chat-heading .workbench-back-button');
  await popup.waitForSelector('.active-list .conversation', { visible: true });
  assert.deepEqual(await popup.$$eval('.active-list .conversation strong', rows => rows.map(row => row.textContent.trim())),
    ['Voice Fixture']);
  const seatPicker = '.seat-status .agent-picker[aria-disabled="false"]';
  await popup.waitForSelector(seatPicker, { visible: true });
  await waitSeatLabel('In a call');
  await popup.click(seatPicker);
  const readyOption = '.omni-agent-status-menu [data-status="READY"]';
  await popup.waitForSelector(readyOption, { visible: true });
  await popup.click(readyOption);
  await popup.waitForFunction(() => [...document.querySelectorAll('.workbench-toast--warning')]
    .some(node => node.textContent.trim() === 'In a call'));
  assert.ok(await popup.$(readyOption), 'blocked selection leaves the menu open as in the iframe');
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.some(frame =>
    frame.method === 'agent-status' && frame.message.status === 'READY')), false);
  assert.equal(requests.some(request => request.path.endsWith('/user/switch_online_status')), false);
  await popup.keyboard.press('Escape');
  await popup.waitForSelector(readyOption, { hidden: true });
  await click('.active-list .conversation');
  await popup.waitForSelector('.active-call', { visible: true });
  console.log('Current pure voice snapshot returns to the active list, reopens its call, and submits its summary on blur.');
  await popup.click('.keypad-control');
  await popup.waitForSelector('.call-keypad', { visible: true });
  await popup.mouse.move(3, 3);
  await popup.waitForFunction(() => {
    const panel = document.querySelector('.call-keypad');
    const button = panel?.querySelector('header button');
    const icon = button?.querySelector('svg');
    if (!icon || panel.parentElement.classList.contains('iframe-keypad-enter-active')) return false;
    const bounds = button.getBoundingClientRect(), glyph = icon.getBoundingClientRect();
    return Math.abs((bounds.left + bounds.right - glyph.left - glyph.right) / 2) <= 1 &&
      Math.abs((bounds.top + bounds.bottom - glyph.top - glyph.bottom) / 2) <= 1;
  });
  await capture('in-call-keypad-320');
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    const signals = window.voiceSignals;
    signals.dtmf = [];
    signals.rejectDtmf = true;
    sdk.mySimpleUser.sendDTMF = async digit => {
      signals.dtmf.push({ digit, at: performance.now() });
      if (digit === '8' && signals.rejectDtmf) {
        signals.rejectDtmf = false;
        throw new Error('Fixture RTP sender rejected the digit');
      }
      if (digit === '5') await new Promise((_, reject) => { signals.failPendingDtmf = reject; });
    };
    sdk.sendDTMF = () => { throw new Error('The outer SDK cannot confirm a sent tone'); };
  });
  const keypadKeys = '.call-keypad .keys button';
  const dtmf = () => popup.evaluate(() => window.voiceSignals.dtmf);
  const displayedDigits = () => popup.$eval('.call-keypad .digits', node => node.textContent);
  await popup.$eval('.call-keypad', panel => {
    panel.querySelector('.keys button').click();
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true }));
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: '2', repeat: true, bubbles: true, cancelable: true }));
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: '3', isComposing: true, bubbles: true }));
  });
  await popup.focus(keypadKeys + ':last-child');
  await popup.keyboard.press('Enter');
  assert.equal(await popup.$eval(keypadKeys + ':last-child', button => !button.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Enter', repeat: true, bubbles: true, cancelable: true,
  }))), true, 'holding Enter cannot activate the focused key repeatedly');
  await until(async () => await displayedDigits() === '12#', 'mouse, digit key and focused Enter each send once');
  const burst = await dtmf();
  assert.deepEqual(burst.map(row => row.digit), ['1', '2', '#']);
  assert.ok(burst.slice(1).every((row, index) => row.at - burst[index].at >= 230), 'rapid presses leave space for each RTP tone');
  await popup.keyboard.press('8');
  await popup.waitForSelector('.call-keypad [role="alert"]', { visible: true });
  await popup.waitForFunction(() => document.querySelector('.workbench-toast--error')?.textContent.includes('Could not send the key tone'));
  assert.equal(await displayedDigits(), '12#', 'a rejected tone is not appended');
  await popup.keyboard.press('8');
  await until(async () => await displayedDigits() === '12#8', 'explicit key retry succeeds');
  await popup.waitForSelector('.call-keypad [role="alert"]', { hidden: true });
  assert.deepEqual((await dtmf()).map(row => row.digit), ['1', '2', '#', '8', '8']);
  await click('.call-keypad header button');
  await popup.waitForSelector('.call-keypad', { hidden: true });
  await popup.$eval('.keypad-control', button => button.click());
  await popup.waitForSelector('.call-keypad', { visible: true });
  await popup.keyboard.press('Escape');
  await popup.waitForSelector('.call-keypad', { hidden: true });
  if (screenshotDir) {
    await popup.evaluate(async () => {
      const player = document.querySelector('#remoteAudio');
      const context = new AudioContext();
      const tone = context.createOscillator();
      const stream = context.createMediaStreamDestination();
      tone.connect(stream);
      player.muted = true;
      player.srcObject = stream.stream;
      tone.start();
      await context.resume();
      window.voiceSignals.stopPreviewWaveform = () => {
        tone.stop();
        player.srcObject = null;
        player.muted = false;
        return context.close();
      };
    });
    await popup.waitForSelector('.voice-status .remote-waveform:not(.unavailable)', { visible: true });
  }
  await capture('linked-call-320');
  if (screenshotDir) await popup.evaluate(() => window.voiceSignals.stopPreviewWaveform());
  await openOmniActions(popup);
  await popup.click('.omni-actions-drawer.ant-drawer-open .supervised-transfer-action');
  await popup.waitForSelector('.transfer-panel[aria-label="Transfer on Answer"]', { visible: true });
  assert.equal(await popup.$('#iframe-transfer-target'), null);
  assert.match(await popup.$eval('.supervised-transfer-hint', node => node.textContent), /automatically/);
  await choose('#iframe-transfer-skillset', 'Synthetic skill');
  await choose('#iframe-transfer-agent', 'Consult Fixture');
  assert.equal(await popup.$$eval('.ant-select-item-option-content', items =>
    items.some(item => item.textContent.trim() === 'Current Fixture')), false);
  await popup.waitForSelector('.transfer-panel .confirm:not([disabled])');
  await popup.$eval('.transfer-panel .confirm', button => { button.click(); button.click(); });
  const supervisedCommands = async () => (await commands()).filter(row =>
    ['SUPERVISED_TRANSFER', 'CONSULT_CANCEL'].includes(row.message.command));
  await until(async () => (await supervisedCommands()).length === 1, 'one supervised transfer reaches Socket');
  const [supervisedRequest] = await supervisedCommands();
  assert.equal(supervisedRequest.conversation_id, voice.conversation_id);
  assert.deepEqual(supervisedRequest.message, {
    command: 'SUPERVISED_TRANSFER', agent_id: 'voice-omni', destination_type: 'AGENT', destination: 'consult-agent',
  });
  await status(voice, 'CONSULT_BRIDGE');
  await popup.waitForSelector('.consult-summary[aria-label="Transfer on Answer"]', { visible: true });
  assert.equal(await consultButtonDisabled(), true);
  assert.equal(await popup.$$eval('.consult-summary button', buttons =>
    buttons.some(button => /Merge|Complete Transfer/.test(button.textContent))), false);
  await press('.consult-summary button', 'Cancel Transfer');
  await until(async () => (await supervisedCommands()).length === 2, 'supervised cancellation reaches Socket');
  assert.deepEqual((await supervisedCommands())[1].message, { ...supervisedRequest.message, command: 'CONSULT_CANCEL' });
  await status(voice, 'CONSULT_CANCELED', {}, { conversation_id: 'unrelated-transfer' });
  assert.ok(await popup.$('.consult-summary'));
  await status(voice, 'CONSULT_CANCELED');
  await popup.waitForSelector('.consult-summary', { hidden: true });
  console.log('Omni supervised transfer candidate filtering, single Socket submission, automatic handoff mode and scoped cancellation passed.');
  await assertSurveyAction(false, 'idle manual voice survey is visible and enabled');
  await startConsult(voice, 1);
  await assertSurveyAction(true, 'manual voice survey stays visible but is disabled during consultation');
  assert.equal((await surveyWrites()).length, 0);
  await status(voice, 'CONSULT_CANCELED', { call_id: 'other-leg' }, { conversation_id: 'different-conversation' });
  assert.ok(await popup.$('.consult-summary'));
  await status(voice, 'CONSULT_CANCELED', { call_id: 'consult-leg-1' });
  await popup.waitForSelector('.consult-summary', { hidden: true });
  await popup.waitForSelector('.active-call', { visible: true });
  await assertSurveyAction(false, 'manual voice survey becomes usable when the consultation ends');
  assert.equal((await dialCallbacks('consult-main', 5)).length, 0);

  await startConsult(voice, 2);
  await press('.consult-summary button', 'Merge');
  await popup.waitForSelector('.conference-status', { visible: true });
  await click('.conference-status');
  await popup.waitForFunction(() => [...document.querySelectorAll('.ant-tooltip-inner')].some(node =>
    node.textContent.includes('Consult Fixture') && node.textContent.includes('Voice Fixture')));
  await status(voice, 'CONSULT_CANCELED', { call_id: 'consult-leg-2' });
  await popup.waitForSelector('.consult-summary', { hidden: true });
  await popup.waitForSelector('.active-call', { visible: true });

  await startConsult(voice, 3);
  await press('.consult-summary button', 'Complete Transfer');
  await popup.waitForSelector('.consult-summary', { hidden: true });
  await status(voice, 'READY');
  await event(voice, 'agent-disconnected', 'voice', { role: 'agent', id: 'voice-omni' });
  assert.equal(await consultButtonDisabled(), true, 'consult transfer stays locked until the source SDK leg ends');
  const logins = () => popup.evaluate(() => window.voiceSignals.omni.filter(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN').length);
  const loggedIn = await logins();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await logins() === loggedIn + 1, 'socket reconnects while the source SIP leg still exists');
  await snapshot([voice]);
  assert.equal(await consultButtonDisabled(), true, 'reconnecting does not unlock a submitted consult transfer');
  assert.equal((await dialCallbacks('consult-main', 5)).length, 0, 'status changes do not fabricate a hangup callback');
  await click('.keypad-control');
  await popup.waitForSelector('.call-keypad', { visible: true });
  assert.equal(await displayedDigits(), '', 'a reopened keypad starts with no digits');
  await popup.$$eval(`${keypadKeys}:nth-child(5), ${keypadKeys}:nth-child(6)`, buttons => buttons.forEach(button => button.click()));
  await until(async () => (await dtmf()).at(-1)?.digit === '5', 'a key is in flight when the SIP leg ends');
  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await popup.waitForSelector('.call-keypad', { hidden: true });
  await popup.evaluate(() => window.voiceSignals.failPendingDtmf(new Error('Old SIP leg ended')));
  assert.deepEqual((await dtmf()).map(row => row.digit), ['1', '2', '#', '8', '8', '5'], 'hangup cancels the queued tone');
  assert.equal(await popup.$eval('body', root => root.querySelector('.workbench-toast--error')?.textContent
    .includes('Could not send the key tone') || false), false, 'a late reject cannot show a toast after closing');
  console.log('Omni DTMF mouse and keyboard send once, ordered rapid keys, asynchronous rejection and retry, and hangup cleanup passed.');
  await popup.waitForSelector('.digital-workbench .workbench-tabs', { visible: true });
  await until(async () => (await dialCallbacks('consult-main', 5)).length === 1, 'one local hangup after consult transfer');
  await waitSeatLabel('Ready');
  assert.deepEqual((await commands()).filter(row => !['SUPERVISED_TRANSFER', 'CONSULT_CANCEL'].includes(row.message.command))
    .map(row => [row.message.command, row.conversation_id, row.message.destination]), [
    ['CONSULT', voice.conversation_id, 'consult-agent'], ['CONSULT', voice.conversation_id, 'consult-agent'],
    ['CONSULT_CONFERENCE', voice.conversation_id, 'consult-agent'], ['CONSULT', voice.conversation_id, 'consult-agent'],
    ['CONSULT_TRANSFER', voice.conversation_id, 'consult-agent'],
  ]);
  assert.ok(requests.some(row => row.path.endsWith('/agents') && new URL(row.url).searchParams.get('state') === 'available'));
  await status(voice, 'ACW', { acw_enabled: true, acw_timeout: 60 });
  const firstSeatCountdown = await popup.waitForFunction(selector => {
    const match = document.querySelector(selector)?.textContent.trim().match(/^In ACW (\d+)s$/);
    return match && Number(match[1]);
  }, {}, seatLabel).then(result => result.jsonValue());
  await popup.waitForFunction((selector, first) => {
    const match = document.querySelector(selector)?.textContent.trim().match(/^In ACW (\d+)s$/);
    return match && Number(match[1]) < first;
  }, { timeout: 5000 }, seatLabel, firstSeatCountdown);
  await event(voice, 'member-exit', 'voice', { role: 'agent', id: 'voice-omni' });
  await popup.waitForSelector('.conversation time.voice-acw-countdown', { visible: true });
  await status(voice, 'READY');
  await popup.waitForSelector('.conversation time.voice-acw-countdown', { hidden: true });
  await waitSeatLabel('Ready');

  const fused = { ...voice, conversation_id: 'lifecycle-fused', sub_channel: ['voice', 'webchat'],
    has_active_voice_channel: true, customer_id: 'fixture-fused-customer', customer_name: 'Fusion Fixture',
    service_account: 'web', user_channel_id: 'fixture-web-contact' };
  await snapshot([fused]);
  await until(() => popup.$$eval('.conversation strong', rows => rows.some(row => row.textContent === 'Fusion Fixture')),
    'a voice envelope with a digital subchannel stays in the digital list');
  await begin(fused, 'fused-main', { mode: 'manual' });
  await click('.keypad-control');
  await popup.waitForSelector('.call-keypad', { visible: true });
  assert.equal(await displayedDigits(), '', 'the next SIP leg starts with an empty keypad');
  await click('.call-keypad header button');
  await popup.waitForSelector('.call-keypad', { hidden: true });
  assert.equal(await consultButtonDisabled(), true, 'active fusion obeys the iframe voice control gate');
  await assertSurveyAction(null, 'manual voice survey is hidden for a fused call');
  await snapshot([]);
  await assertSurveyAction(null, 'an incomplete snapshot cannot offer IVR on the fused call');
  await snapshot([fused]);
  await popup.waitForSelector('.voice-controls .channel-switch', { visible: true });
  await click('.voice-controls .channel-switch');
  await popup.waitForSelector('.compose textarea', { visible: true });
  await popup.waitForSelector('.compose .channel-switch', { visible: true });
  await click('.compose .channel-switch');
  await popup.waitForSelector('.voice-controls .end-call', { visible: true });
  if (screenshotDir) {
    await popup.waitForFunction(() => ![...document.querySelectorAll('.workbench-toast')]
      .some(node => node.getClientRects().length), { timeout: 10000 });
  }
  await capture('fused-call-320');
  await event(fused, 'member-exit', 'voice', { role: 'visitor', id: 'fixture-web-contact' });
  await event(fused, 'conversation-ended', 'voice', { reason: 'voice-leg-ended' });
  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await popup.waitForSelector('.voice-controls', { hidden: true });
  assert.equal(await popup.$eval('.chat-customer strong', node => node.textContent), 'Fusion Fixture');
  await popup.waitForSelector('.compose textarea:not([disabled])', { visible: true });
  await popup.locator('.compose textarea').fill('Digital leg still active');
  await click('.compose button[type="submit"]');
  await until(() => popup.evaluate(() => window.voiceSignals.omni.some(row => row.method === 'send' &&
    row.channel === 'webchat' && row.conversation_id === 'lifecycle-fused' && row.message.text === 'Digital leg still active')),
  'digital sending survives a voice-only termination');
  assert.equal((await ended()).length, 0);
  await event(fused, 'member-exit', 'voice', { role: 'agent', id: 'voice-omni' });
  await popup.waitForSelector('.digital-workbench .workbench-tabs', { visible: true });
  await snapshot([]);
  assert.equal((await ended()).length, 0);
  await event(fused, 'conversation-ended', 'digital', { reason: 'fused-conversation-ended' });
  await event(fused, 'conversation-ended', 'digital', { reason: 'fused-conversation-ended' });
  await until(async () => (await ended()).length === 1, 'one late host callback after the full conversation ends');
  await sleep(250);
  assert.equal((await ended()).length, 1, 'duplicate terminal frames produce no later host callback');
  assert.deepEqual((await ended())[0].data.content.data, { reason: 'fused-conversation-ended' });

  const echo = { tenant_id: 'synthetic', agent_id: 'voice-omni', conversation_id: 'echo:9196-fixture',
    channel: 'voice', sub_channel: 'telephony', skillset_name: 'Synthetic skill', anonymous: false };
  const pageErrors = [];
  popup.on('pageerror', error => pageErrors.push(error.message));
  const stale = { ...echo, conversation_id: 'prior-call' };
  await snapshot([stale]);
  await click('.quick-action:not(.notification-action)');
  await popup.waitForSelector('.dial-sheet .dial-number', { visible: true });
  await popup.locator('.dial-sheet .dial-number').fill('+9196');
  await popup.waitForSelector('.dial-actions .call:enabled');
  await click('.dial-actions .call');
  await popup.waitForSelector('.call-sheet', { visible: true });
  await until(() => popup.evaluate(() => /^INVITE sip:9196@/.test(window.voiceSignals.ringingOmniInvite || '')),
    'manual 9196 rings on the usual Omni line');
  const echoSipId = await popup.evaluate(() => {
    const sdk = window.nxwcall;
    sdk.myEvents.emit('onCallAnswered');
    return sdk.lastCallId;
  });
  await popup.waitForSelector('.voice-controls .end-call', { visible: true, timeout: 8000 }).catch(async error => {
    throw new Error(JSON.stringify({ pageErrors, view: await popup.evaluate(() => ({
      heading: document.querySelector('.chat-heading')?.textContent,
      dialing: document.querySelector('.call-sheet')?.textContent,
      tabs: document.querySelector('.workbench-tabs')?.textContent,
      active: document.querySelector('.voice-status')?.textContent,
    })) }), { cause: error });
  });
  assert.equal(await popup.$('.chat-heading .context-trigger'), null);
  await status({}, 'ACTIVE', { direction: 'outbound', call_id: echoSipId });
  await snapshot([stale, { ...echo, conversation_id: 'unrelated-call', agent_id: 'other-agent' }, echo]);
  await popup.waitForSelector('.chat-heading .session-more', { visible: true });
  assert.equal(await popup.$eval('.chat-customer strong', node => node.textContent), '9196');
  assert.match(await popup.$eval('.chat-customer', node => node.textContent), /Synthetic skill/);
  await popup.waitForSelector('.transcript-error .transcript-retry', { visible: true });
  await popup.waitForFunction(() => [...document.querySelectorAll('.voice-tools button')]
    .filter(button => ['Transfer', 'Consult'].includes(button.textContent.trim()))
    .filter(button => !button.disabled && getComputedStyle(button).opacity === '1').length === 2, { timeout: 8000 });
  await capture('echo-9196-320');
  const transcriptPath = '/gw/v1/omni/cs/transcripts/echo:9196-fixture';
  const echoRequests = () => requests.filter(row => row.path === transcriptPath ||
    row.path === transcriptPath.replace(':', '%3A'));
  assert.equal(echoRequests().length, 1);
  assert.ok(!requests.some(row => /\/cs\/transcripts\/(prior-call|unrelated-call)$/.test(row.path)));

  await click('.session-more');
  await popup.waitForSelector('.actions-panel .session-action', { visible: true });
  assert.deepEqual(await popup.$$eval('.actions-panel .session-action', buttons =>
    buttons.map(button => [button.textContent.trim(), button.disabled])), [
    ['Transfer', true], ['Transfer on Answer', false], ['Mark', true],
    ['Scheduled Callback', false], ['End Conversation', true],
  ]);
  if (screenshotDir) await popup.waitForFunction(() =>
    Math.abs(document.querySelector('.actions-panel').getBoundingClientRect().bottom -
      document.querySelector('.omni-phone').getBoundingClientRect().bottom) < 1);
  await capture('echo-actions-320');
  await press('.actions-panel .session-action', 'Scheduled Callback');
  await popup.waitForSelector('.callback-create', { visible: true });
  await click('.callback-create header button');
  await popup.waitForSelector('.callback-create', { hidden: true });
  await click('.context-trigger');
  await popup.waitForSelector('.context-info .customer-profile', { visible: true });
  assert.equal(await popup.$eval('.context-info .context-id dd', node => node.textContent), echo.conversation_id);
  assert.match(await popup.$eval('.context-info .context-source', node => node.textContent), /Voice.*Synthetic skill/);
  assert.match(await popup.$eval('.context-info .customer-profile', node => node.textContent), /no customer is linked/i);
  assert.equal((await popup.$$('.context-info [role="tab"]')).length, 2);
  if (screenshotDir) await popup.waitForFunction(() =>
    Math.abs(document.querySelector('.context-info').getBoundingClientRect().right -
      document.querySelector('.omni-phone').getBoundingClientRect().right) < 1);
  await capture('echo-info-320');
  await click('.context-info header button');
  await popup.waitForSelector('.context-info', { hidden: true });

  echoTranscript.failed = false;
  await click('.transcript-retry');
  await popup.waitForSelector('.transcript .empty', { visible: true });
  assert.equal(echoRequests().length, 2);
  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await popup.waitForSelector('.voice-controls', { hidden: true });
  console.log('Omni consult peer exit, merge, transfer and SDK cleanup, fusion voice-only exit, retained digital chat and one host end callback passed.');
  console.log('Omni in-call keypad and manual 9196 linked transcript retry, conversation actions and information panel passed.');

  const direct = { ...voice, conversation_id: 'direct-transfer-fixture', customer_name: 'Direct transfer fixture' };
  const directWrites = async () => (await commands()).filter(row => row.message.command === 'TRANSFER');
  async function connectDirect(order, [callId, remoteTag]) {
    await popup.evaluate((order, callId, remoteTag) => {
      // Recreate the same platform voice leg across popup contexts in the fixture.
      window.voiceSignals.resumeFixtureDialog = { order, dialog: { callId, remoteTag } };
    }, order, callId, remoteTag);
    await post(customer, { type: 'callOut', message: { type: 'callOut', content: {
      callee: '2025550100', countryCode: '1', orderId: order,
    } } });
    await until(async () => (await dialCallbacks(order, 0)).length === 1, order + ' reaches the SDK');
    await popup.waitForFunction(order => window.voiceSignals.ringingFixtureOrder === order, {}, order);
    assert.equal(await popup.evaluate(() => {
      const sdk = window.nxwcall;
      sdk.myEvents.emit('onAccept');
      sdk.myEvents.emit('onCallAnswered');
      return sdk.lastCallUUID;
    }), `${callId}_TAG_${remoteTag}`);
    await status(direct, 'ACTIVE', { direction: 'outbound', call_id: callId, satisfaction_ivr_mode: 'manual' });
    await snapshot([{ ...direct, call_id: callId }]);
    await popup.waitForSelector('.active-call', { visible: true });
  }
  async function selectDirectTarget() {
    await press('.voice-tools button', 'Transfer');
    await choose('#iframe-transfer-skillset', 'Synthetic skill');
    await popup.waitForSelector('.transfer-panel .confirm:enabled');
  }
  async function assertDirectLocked(label) {
    await popup.waitForSelector('.voice-controls .transfer-pending', { visible: true });
    await popup.waitForSelector('.transfer-panel', { hidden: true });
    assert.deepEqual(await popup.$$eval('.voice-tools button', nodes => nodes
      .filter(node => ['Transfer', 'Consult'].includes(node.textContent.trim()))
      .map(node => { node.click(); return node.disabled; })), [true, true], label);
    assert.equal(await popup.$('.transfer-panel'), null, label);
    assert.equal((await commands()).filter(row => row.conversation_id === direct.conversation_id &&
      row.message.command === 'CONSULT').length, 0, label);
  }

  const firstDialog = ['direct-call-one', 'remote-one'];
  await connectDirect('direct-transfer-first', firstDialog);
  await selectDirectTarget();
  await popup.$eval('.transfer-panel .confirm', node => {
    // The app still sees its connected state, but the local write reports false.
    const socket = window.voiceSignals.connection;
    socket.readyState = WebSocket.CLOSING;
    node.click();
    socket.readyState = WebSocket.OPEN;
  });
  assert.equal((await directWrites()).length, 0);
  await popup.waitForSelector('.transfer-panel .confirm:enabled');
  await click('.transfer-panel .confirm');
  await until(async () => (await directWrites()).length === 1, 'one direct transfer after a confirmed local rejection');
  await assertDirectLocked('first write locks both actions');
  await assertSurveyAction(true, 'manual survey stays visible and disabled while a direct transfer is pending');
  assert.equal((await surveyWrites()).length, 0);
  const savedDialog = () => popup.evaluate(conversationId => {
    const key = Object.keys(localStorage).find(key => key.startsWith('omni-voice-direct-transfer:v1:'));
    return key ? JSON.parse(localStorage.getItem(key)).find(row => row.conversationId === conversationId) : null;
  }, direct.conversation_id);
  const firstTransfer = { conversationId: direct.conversation_id, dialogId: firstDialog.join('_TAG_') };
  assert.deepEqual(await savedDialog(), { ...firstTransfer, ended: false });
  await sleep(10500);
  await assertDirectLocked('delayed platform confirmation outlives the old timer');
  await status(direct, 'READY');
  await event(direct, 'error', 'voice', {}, { conversation_id: 'unrelated-voice' });
  await assertDirectLocked('unrelated status and error events do not release a live SIP leg');
  const beforeReconnect = await logins();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await logins() === beforeReconnect + 1, 'reconnect during direct transfer');
  await snapshot([direct]);
  await assertDirectLocked('Socket reconnection does not unlock transfer or consultation');
  assert.deepEqual((await directWrites()).map(row => [row.conversation_id, row.message.destination_type]),
    [[direct.conversation_id, 'SKILLSET']]);

  const oldTarget = popup.target();
  const windowId = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
  const newTarget = browser.waitForTarget(target => target !== oldTarget && target.url().startsWith(popupUrl));
  await options.evaluate(id => chrome.windows.remove(id), windowId);
  await customer.bringToFront();
  await customer.click('.NXL_floating_button');
  popup = await (await newTarget).page();
  await mockPlatform(popup, requests, { voice: true, voiceLifecycle: true, callbacks: [] });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await popup.evaluate(() => { window.voiceSignals.holdOmniInvite = true; });
  await connectDirect('direct-transfer-restored', firstDialog);
  await assertDirectLocked('new popup restores the outstanding transfer for the replayed SIP leg');
  await assertSurveyAction(true, 'restored direct transfer still blocks the visible survey action');
  assert.equal((await directWrites()).length, 0, 'restoring the lock never replays the transfer');

  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await popup.waitForSelector('.voice-controls', { hidden: true });
  assert.deepEqual(await savedDialog(), { ...firstTransfer, ended: true });
  await snapshot([]);
  await connectDirect('direct-transfer-new-leg', ['direct-call-two', 'remote-two']);
  await selectDirectTarget();
  await popup.evaluate(() => { window.voiceSignals.unknownNextTransfer = true; });
  await click('.transfer-panel .confirm');
  await until(async () => (await directWrites()).length === 1, 'new SIP leg may send an independent transfer');
  await assertDirectLocked('an unknown write outcome remains locked');
  console.log('Omni direct voice transfer: confirmed local rejection, delayed platform confirmation, Socket reconnect, new popup, same-leg deduplication, consultation lock and a new SIP leg passed.');

  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await popup.waitForSelector('.voice-controls', { hidden: true });
  await snapshot([]);
  await popup.evaluate(() => {
    const sdk = window.nxwcall;
    window.voiceSignals.nativeHangups = 0;
    sdk.hangupCall = () => { window.voiceSignals.nativeHangups++; };
  });
  const surveyToast = (type, text) => popup.waitForFunction((type, text) =>
    document.querySelector('.workbench-toast--' + type)?.textContent.trim() === text, {}, type, text);
  const surveyError = 'Could not transfer to the satisfaction survey. Please try again.';
  const hangupButton = '.voice-controls .end-call';
  const nativeHangups = () => popup.evaluate(() => window.voiceSignals.nativeHangups);
  const manual = { ...voice, conversation_id: 'manual-voice-survey', customer_name: 'Manual survey fixture' };
  await begin(manual, 'survey-manual', { mode: 'manual' });
  await snapshot([manual]);
  await popup.evaluate(() => { window.voiceSignals.rejectNextVoiceSurvey = true; });
  await pressOmniAction(popup, 'Satisfaction Survey');
  await surveyToast('error', surveyError);
  assert.equal((await surveyWrites()).length, 0, 'failed manual transfer can be retried');
  assert.equal(await nativeHangups(), 0);
  await pressOmniAction(popup, 'Satisfaction Survey');
  await surveyToast('success', 'Satisfaction survey transfer requested');
  await assertSurveyAction(true, 'a submitted manual IVR handoff is temporarily disabled');
  assert.equal((await surveyWrites()).length, 1);
  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await until(async () => (await dialCallbacks('survey-manual', 5)).length === 1, 'manual IVR leg ends once');

  await snapshot([]);
  const automatic = { ...voice, conversation_id: 'auto-voice-survey', customer_name: 'Automatic survey fixture' };
  await begin(automatic, 'survey-auto', { linkBySnapshot: true });
  await status(automatic, 'ACTIVE', { direction: 'outbound', satisfaction_ivr_mode: 'auto' });
  await status(automatic, 'ACTIVE', { direction: 'outbound', conversation_id: automatic.conversation_id,
    satisfaction_ivr_mode: 'disabled' }, { conversation_id: 'other-survey-conversation' });
  await assertSurveyAction(null, 'automatic mode hides the manual action');
  await popup.$eval(hangupButton, button => {
    const socket = window.voiceSignals.connection;
    socket.readyState = WebSocket.CLOSING;
    button.click();
    socket.readyState = WebSocket.OPEN;
  });
  await surveyToast('error', surveyError);
  assert.equal((await surveyWrites()).length, 1, 'automatic failure leaves the voice call available for retry');
  await click(hangupButton);
  await status(automatic, 'READY', {}, { conversation_id: 'other-survey-conversation' });
  await event(automatic, 'error', 'voice', {}, { conversation_id: 'other-survey-conversation' });
  const beforeSurveyReconnect = await logins();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await logins() === beforeSurveyReconnect + 1, 'Socket reconnects during automatic IVR transfer');
  await snapshot([automatic]);
  await click(hangupButton);
  assert.equal(await nativeHangups(), 0, 'the hangup action hands off to IVR without ending the SDK leg early');
  assert.deepEqual((await surveyWrites()).map(frame => [frame.message_type, frame.channel, frame.message.command]), [
    ['request', 'voice', 'TRANSFER'], ['request', 'voice', 'TRANSFER'],
  ], 'one IVR request per successful manual or automatic action');
  assert.equal((await dialCallbacks('survey-auto', 5)).length, 0);
  await popup.evaluate(() => window.voiceSignals.endOmniInvite());
  await until(async () => (await dialCallbacks('survey-auto', 5)).length === 1, 'automatic IVR leg ends once');
  console.log('Omni voice survey remains visible and disabled during consultation and direct transfer; manual and automatic IVR requests, failure retry and SDK hangup deduplication passed.');
}

async function checkOmniVoice({ browser, popup, options, customer, post, matches, site }) {
  const requests = [];
  const settings = {
    voice: true, ticketFailures: 1, context: {
      url: site + '/voice-incoming?phone={{callerNumber}}',
      ivrWebCallbackUrl: site + '/voice-ivr?call={{callId}}',
    }
  };
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'voice-omni');
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]', { timeout: 12000 })
    .catch(async error => {
      const diagnostic = await popup.evaluate(() => ({
        status: document.querySelector('[data-phone-status]')?.dataset.phoneStatus,
        omni: window.voiceSignals?.omni?.map(frame => frame.method),
        sip: window.voiceSignals?.sip?.map(frame => frame.split('\r\n')[0]),
      }));
      throw new Error('Omni voice fixture failed: ' + JSON.stringify(diagnostic), { cause: error });
    });
  const methods = await popup.evaluate(() => window.voiceSignals.omni.map(frame => frame.method));
  assert.deepEqual(methods.slice(0, 2), ['agent-status', 'get-current-conversations']);
  const ticketRequests = () => requests.filter(row => row.path === '/gw/v1/omni/ag/chat/ticket');
  const handshakes = () => popup.evaluate(() => window.voiceSignals.chatHandshakes);
  assert.equal(ticketRequests().length, 2, 'first connection retries a failed ticket');
  assert.equal((await handshakes()).length, 1, 'no Socket opens before a ticket is issued');
  settings.ticketFailures = 1;
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'get-current-conversations').length) === 2, 'reconnect gets a new ticket and sends one snapshot');
  const tickets = ticketRequests();
  const negotiated = await handshakes();
  assert.equal(tickets.length, 4, 'reconnect requests its own ticket, including its retry');
  assert.equal(negotiated.length, 2);
  assert.equal(new Set(tickets.map(row => new URL(row.url).searchParams.get('wind_unique_id'))).size, 1);
  for (const row of tickets) {
    const url = new URL(row.url);
    assert.equal(row.method, 'POST');
    assert.equal(row.token, 'voice-omni');
    assert.deepEqual([...url.searchParams.keys()].sort(), ['lang', 'wind_unique_id']);
    assert.ok(url.searchParams.get('wind_unique_id'));
  }
  for (const [index, handshake] of negotiated.entries()) {
    assert.equal(new URL(handshake.url).search, '');
    assert.deepEqual(handshake.protocols, ['omni.chat.v1', 'ticket.' + (2 * (index + 1)).toString(16).padStart(64, '0')]);
  }
  console.log('Omni initial and reconnect ticket retries, fresh subprotocols and credential-free Socket URLs passed.');
  await until(async () => (await matches(customer, 'dialStatus')).some(row => row.data.content?.code === 4),
    'Omni SDK registered customer callback');
  const login = (await matches(customer, 'login')).at(-1);
  const exists = (await matches(customer, 'agentExists')).at(-1);
  const registered = (await matches(customer, 'dialStatus')).find(row => row.data.content?.code === 4);
  assert.ok(login.sequence < exists.sequence && exists.sequence < registered.sequence);
  assert.equal(login.data.content.numbers, '12025550101');
  assert.ok(requests.some(request => request.path === '/gw/v1/omni/admin/agents/register'));
  assert.ok(requests.every(request => !request.path.includes('/webCall/register')));
  await until(() => requests.some(request => request.path === '/gw/v1/omni/admin/skillsets/21'),
    'Omni skill selection loaded');
  await popup.waitForSelector('.agent-picker');
  const viewport = await popup.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  await popup.setViewport({ width: 256, height: 460 });
  await popup.click('.agent-picker');
  await popup.hover('.omni-agent-status-menu .status-main button[data-status="NOT_READY"]');
  const statusOption = '.omni-agent-status-menu .status-reasons .status-name';
  await popup.waitForSelector(statusOption, { visible: true });
  assert.ok(await popup.$eval(statusOption, row => {
    const { left, right } = row.getBoundingClientRect();
    return row.textContent === 'Meeting with the support team' && left >= 0 && right <= innerWidth &&
      row.scrollWidth <= row.clientWidth + 1 && getComputedStyle(row).textOverflow === 'clip';
  }), 'both menu levels fit the compact width and the long reason wraps without ellipsis');
  assert.ok(await popup.$eval('.status-main button[data-status="NOT_READY"] .status-name', node => {
    const word = document.createRange();
    word.setStart(node.firstChild, 4);
    word.setEnd(node.firstChild, 9);
    return word.getClientRects().length === 1;
  }), 'the short status label does not break inside a word at the compact width');
  if (process.env.NXLINK_SMOKE_STATUS_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_STATUS_SCREENSHOT });
  await popup.keyboard.press('Escape');
  await popup.waitForSelector(statusOption, { hidden: true });
  await popup.setViewport(viewport);
  await popup.click('.phone-header .quick-action');
  await until(() => popup.$eval('.dial-sheet', sheet => sheet.textContent.includes('Synthetic route'))
    .catch(() => false), 'compact Omni dial pad shows the selected route');
  await until(() => popup.evaluate(() => {
    const keys = [...document.querySelectorAll('.dial-sheet .keypad button')];
    const country = document.querySelector('.dial-sheet .country-select .ant-select-selector');
    return keys.length === 12 && !!country && keys.every(key => key.offsetHeight >= 54) &&
      country.offsetHeight >= 40;
  }), 'dial keys and country selector preserve iframe sizing');
  if (process.env.NXLINK_SMOKE_SCREENSHOT) {
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_SCREENSHOT });
  }
  await popup.click('.dial-sheet header button');

  await post(customer, {
    type: 'callOut', message: {
      type: 'callOut', content: {
        caller: '', callee: '2025550100', countryCode: '1', orderId: 'omni-crm-001', params: '{"customer":1}',
      }
    }
  });
  const invite = await until(() => popup.evaluate(() =>
    window.voiceSignals.sip.find(frame => frame.startsWith('INVITE '))), 'outbound SIP INVITE', 12000);
  assert.match(invite, /^INVITE sip:12025550100@/i);
  assert.match(invite, /^X-NXCC-Router-ID:\s*31\s*$/im);
  assert.match(invite, /^X-NXCC-Skillset-ID:\s*21\s*$/im);
  assert.ok(requests.some(request => request.path === '/cc/api/fs/ccConfig/v1/queryDesensitization'));

  await until(async () => (await matches(customer, 'dialStatus')).some(row =>
    row.data.content?.code === 5 && row.data.content?.orderId === 'omni-crm-001'),
    'synthetic outbound released');
  const workerTarget = await browser.waitForTarget(target =>
    target.type() === 'service_worker' && target.url().endsWith('/js/background.js'));
  const worker = await workerTarget.worker();
  await worker.evaluate(() => {
    const network = self.fetch;
    self.fetch = (input, init) => {
      const url = new URL(input);
      if (url.pathname.endsWith('/webCall/getCountryCode')) {
        if (url.searchParams.get('phoneNumber') !== '5550100') throw new Error('Unexpected lookup');
        return Promise.resolve(Response.json({ code: 1 }));
      }
      if (url.pathname.endsWith('/queryCallOutDefaultCountry')) {
        if (init?.headers?.authorization !== 'voice-omni') throw new Error('Unscoped lookup');
        return Promise.resolve(Response.json({ code: 0, data: { code: '1' } }));
      }
      return network(input, init);
    };
  });
  await options.evaluate(async () => {
    const { extendedOption } = await chrome.storage.local.get('extendedOption');
    extendedOption.callConfig.isNumberMatch = true;
    await chrome.storage.local.set({ extendedOption });
  });
  const clickPage = await browser.newPage();
  await clickPage.goto(site + '/dial-click?page=C');
  await clickPage.evaluate(() => {
    const number = document.createElement('span');
    number.id = 'synthetic-phone';
    number.textContent = '5550100';
    document.body.append(number);
  });
  await clickPage.waitForSelector('#synthetic-phone.telephone');
  await clickPage.click('#synthetic-phone');
  const clickedInvite = await until(() => popup.evaluate(() => window.voiceSignals.sip.find(frame =>
    /^INVITE sip:15550100@/.test(frame))), 'background normalization from a real webpage number click', 12000);
  assert.match(clickedInvite, /^X-NXCC-Router-ID:\s*31\s*$/im);
  assert.ok(requests.some(request => request.path === '/cc/api/ccConfig/v1/queryDesensitization'));
  await clickPage.close();
  await customer.bringToFront();

  const configure = patch => options.evaluate(async patch => {
    const { extendedOption } = await chrome.storage.local.get('extendedOption');
    extendedOption.callbackConfig = patch;
    await chrome.storage.local.set({ extendedOption });
  }, patch);
  const ring = (id, extra = {}, messageId = id + '-event') => popup.evaluate(event => {
    window.voiceSignals.connection.deliver(JSON.stringify(event));
  }, {
    message_type: 'event', method: 'agent-status', tenant_id: 'synthetic',
    to: 'voice-omni', message_id: messageId, channel: 'voice',
    message: {
      agent_id: 'voice-omni', call_id: id, status: 'RINGING', direction: 'inbound',
      caller_number: '+1 2025550100', screen_popup_enabled: true,
      screen_popup_url: site + '/voice-platform?call={{call_id}}', context_id: 'browser-fixture',
      ...extra
    },
  });
  const waitTab = url => browser.waitForTarget(target => target.url() === site + url, { timeout: 9000 });
  const first = waitTab('/voice-platform?call=call-A');
  await configure({ enable: true, drUrl: site + '/voice-local?phone={{callerNumber}}' });
  await ring('call-A');
  const platformFirst = await first;
  await ring('call-A', {}, 'duplicate-call-A');
  await sleep(650);
  assert.equal(browser.targets().filter(target => target.url() === platformFirst.url()).length, 1);
  assert.ok(!browser.targets().some(target => target.url().startsWith(site + '/voice-local?')));

  const platform = waitTab('/voice-platform?call=call-B');
  await configure({ enable: false, drUrl: site + '/voice-local' });
  await ring('call-B');
  await platform;

  await configure({ enable: true, drUrl: site + '/voice-local-disabled' });
  await ring('call-C', { screen_popup_enabled: false });
  await sleep(500);
  assert.ok(!browser.targets().some(target => /voice-(local-disabled|incoming|ivr)/.test(target.url())));

  let releaseContext;
  settings.contextGate = new Promise(resolve => { releaseContext = resolve; });
  const before = requests.filter(request => request.path.endsWith('/contexts/browser-fixture')).length;
  await ring('call-E');
  await until(() => requests.filter(request => request.path.endsWith('/contexts/browser-fixture')).length > before,
    'incoming popup context held');
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  releaseContext();
  await sleep(650);
  assert.ok(!browser.targets().some(target => target.url().endsWith('/voice-platform?call=call-E')));
  settings.otherDevice = true;
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="other-device"]');
  assert.equal(await popup.$('.phone-header .quick-action:not(.notification-action)'), null);
  assert.equal(await popup.$('.dial-sheet'), null);
  settings.otherDevice = false;
  await popup.$eval('.agent-card .warning .retry-link', button => button.click());
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await popup.$eval('.phone-header .quick-action:not(.notification-action)', button => button.click());
  await popup.waitForSelector('.dial-sheet', { visible: true });
  const clearCountry = '.dial-sheet .country-select .ant-select-clear';
  await popup.waitForSelector(clearCountry);
  await popup.click('.dial-sheet .country-select input');
  await popup.mouse.move(2, 2);
  await popup.waitForFunction(selector => getComputedStyle(document.querySelector(selector)).opacity === '1', {}, clearCountry);
  await popup.click(clearCountry);
  await popup.waitForSelector('.dial-sheet .country-select .ant-select-selection-placeholder', { visible: true });
  console.log('Omni Chrome registration, SIP route headers, webpage number click and browser CRM selection passed.');
}

async function checkLegacyVoice({ browser, popup, popupUrl, options, customer, post, matches, site }) {
  const requests = [];
  const tickets = { failures: 1, issued: [] };
  const settings = { legacyVoice: true, legacyAsmTickets: tickets, legacyTeams: [
    { tenant_id: 'synthetic', tenant_name: 'Current CC team', company_name: 'Current company', role_name: 'Administrator' },
    { tenant_id: 'next-cc', tenant_name: 'Next CC team', company_name: 'Next CC company', role_name: 'Agent' },
    { tenant_id: 'omni-team', tenant_name: 'Omni team', company_name: 'Omni company', role_name: 'Administrator' },
  ] };
  const pageErrors = [];
  popup.on('pageerror', error => pageErrors.push(error.message));
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluateOnNewDocument(() => {
    window.queuedLegacyCalls = [];
    chrome.runtime.onMessage.addListener(message => {
      if (message.active === 'BackToPop_Call') window.queuedLegacyCalls.push(message.info.content.orderId);
    });
  });
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'fixture-legacy-voice'));
  await popup.reload();
  const registered = async () => (await matches(customer, 'dialStatus')).filter(row => row.data.content?.code === 4);
  await until(() => popup.evaluate(() => !!window.voiceSignals?.releaseLegacyRegister), 'legacy SIP registration starts')
    .catch(async error => {
      const signals = await popup.evaluate(() => ({
        paths: window.voiceSignals?.socketPaths,
        sip: window.voiceSignals?.sip.map(frame => frame.split('\r\n')[0])
      }));
      throw new Error(JSON.stringify({ signals, requests: requests.map(request => request.path), pageErrors }), { cause: error });
    });
  assert.equal(await popup.$('[data-workbench="omni"]'), null);
  assert.ok(requests.every(request => !request.path.startsWith('/gw/v1/omni/')));
  const asmPath = '/cc/asm/websocket';
  const ticketPath = '/cc/api/fs/asm/ws/ticket';
  const endpointPath = '/cc/api/fs/asm/ws/getEndpoint';
  const asmRequests = () => requests.filter(request => [endpointPath, ticketPath].includes(request.path));
  const assertAsmHandshake = async (page, index, ticket) => {
    const connection = await page.evaluate(position => {
      const socket = window.voiceSignals.asmConnections[position];
      return { url: socket.url, protocols: socket.protocol };
    }, index);
    const url = new URL(connection.url);
    assert.equal(url.protocol, 'wss:');
    assert.equal(url.pathname, asmPath);
    assert.deepEqual([...url.searchParams], [['sipNumber', '1001'], ['asmIp', '127.0.0.1']]);
    assert.deepEqual(connection.protocols, ['nxlink.asm.v1', 'ticket.' + ticket]);
  };
  assert.deepEqual(asmRequests().map(request => request.path), [endpointPath, ticketPath, endpointPath, ticketPath]);
  for (const request of asmRequests().filter(request => request.path === ticketPath)) {
    assert.equal(request.method, 'POST');
    assert.equal(request.token, 'fixture-legacy-voice');
    assert.equal(new URL(request.url).search, '');
    assert.deepEqual(request.body, {});
  }
  assert.equal(await popup.evaluate(() => window.voiceSignals.asmConnections.length), 1);
  await assertAsmHandshake(popup, 0, tickets.issued[0]);

  await post(customer, {
    type: 'callOut', message: {
      type: 'callOut', content: {
        caller: '', callee: 2025550100, countryCode: '1', orderId: 'legacy-voice-001', params: '{"manualCallUid":"legacy-fixture"}',
      }
    }
  });
  await until(() => popup.evaluate(() => window.queuedLegacyCalls.includes('legacy-voice-001')),
    'legacy workbench has the queued call');
  await sleep(20300);
  assert.equal((await registered()).length, 0, 'SIP registration must remain pending until the fixture releases it');
  await popup.evaluate(() => window.voiceSignals.releaseLegacyRegister());
  await until(async () => (await registered()).length === 1, 'legacy SIP registers');
  const invite = await until(() => popup.evaluate(() =>
    window.voiceSignals.sip.find(frame => frame.startsWith('INVITE '))), 'legacy outbound SIP INVITE');
  assert.match(invite, /^INVITE sip:12025550100@/i);
  const dialing = await until(async () => (await matches(customer, 'dialStatus')).find(row => row.data.content?.code === 0 &&
    row.data.content?.orderId === 'legacy-voice-001'), 'legacy outbound callback with call ID');
  const selectTeam = async (page, name) => {
    await page.$eval('.mobile-tab .mobile-list:last-child', node => node.click());
    await page.$eval('.setting_team_button', node => node.click());
    await page.waitForSelector('.iframe-team-drawer .team.current:disabled');
    await page.$$eval('.iframe-team-drawer .team', (rows, name) =>
      rows.find(row => row.querySelector('strong')?.textContent === name).click(), name);
  };
  const confirmTeam = '.iframe-team-drawer .confirm:enabled';
  const teamWrites = () => requests.filter(request => request.path.endsWith('/user/switch_tenant'));
  await selectTeam(popup, 'Next CC company');
  assert.equal(await popup.$eval('.setting_tenant', node => node.textContent.trim()), 'Current CC team');
  assert.equal(await popup.$eval('.setting_role', node => node.textContent.trim()), 'Administrator');
  assert.match(await popup.$eval('.iframe-team-drawer .team.current', node => node.textContent), /Current CC team/);
  await popup.$eval(confirmTeam, node => node.click());
  await popup.waitForSelector('.iframe-team-drawer .error');
  assert.equal(teamWrites().length, 0, 'ringing prevents team changes before the platform request');
  await popup.$eval('.iframe-team-drawer .ant-drawer-close', node => node.click());
  await popup.waitForSelector('.iframe-team-drawer', { hidden: true });
  await post(customer, { type: 'hangupConfig', content: { callId: dialing.data.content.callId, hangupType: 1 } });
  await until(() => popup.evaluate(() => window.voiceSignals.sip.some(frame => frame.startsWith('CANCEL '))),
    'legacy webpage hangup cancels SIP call');
  await until(async () => (await matches(customer, 'dialStatus')).some(row => row.data.content?.code === 5 &&
    row.data.content?.orderId === 'legacy-voice-001'), 'legacy call end callback');
  assert.deepEqual(await matches(customer, 'callAck'), [], 'legacy CC does not emit Omni callAck');
  const hangupCount = async page => (await matches(page, 'customizedHangupCode')).length;
  const hangups = await hangupCount(customer);
  const sendFinishedHangup = () => post(customer, {
    type: 'hangupConfig', content: { callId: 'finished-call', hangupType: 1 },
  });
  await options.evaluate(async () => {
    const { extendedOption } = await chrome.storage.local.get('extendedOption');
    extendedOption.extendedConfig.domainFlagUrl = '/legacy-callback';
    await chrome.storage.local.set({ extendedOption });
  });
  const matching = await browser.newPage();
  await matching.goto(site + '/legacy-callback?page=legacy');
  await matching.waitForSelector('.NXL_floating_button');
  await customer.bringToFront();
  await matching.bringToFront();
  await options.waitForFunction(async () => {
    const { tabRouting } = await chrome.storage.session.get('tabRouting');
    const tab = tabRouting?.matching == null ? null : await chrome.tabs.get(tabRouting.matching).catch(() => null);
    return tab?.url.includes('/legacy-callback');
  });
  await customer.bringToFront();
  await sendFinishedHangup();
  await until(async () => await hangupCount(matching) === 1, 'legacy hangup callback prefers the matching page');
  assert.equal(await hangupCount(customer), hangups);
  assert.deepEqual((await matches(matching, 'customizedHangupCode'))[0].data,
    { nxlinkType: 'customizedHangupCode', content: { code: 1 } });
  const workerUrl = popupUrl.replace(/popup\.html$/, 'js/background.js');
  const worker = await browser.waitForTarget(target => target.type() === 'service_worker' && target.url() === workerUrl);
  const devtools = await options.createCDPSession();
  try {
    await devtools.send('ServiceWorker.enable');
    await devtools.send('ServiceWorker.stopAllWorkers');
    await until(() => !browser.targets().includes(worker), 'extension background worker stops');
  } finally {
    await devtools.detach();
  }
  await sendFinishedHangup();
  await until(async () => await hangupCount(matching) === 2, 'legacy callback restores the matching page after worker restart');
  assert.equal(await hangupCount(customer), hangups);
  await matching.close();
  await customer.bringToFront();
  await options.waitForFunction(async () => {
    const { tabRouting } = await chrome.storage.session.get('tabRouting');
    const tab = tabRouting?.page == null ? null : await chrome.tabs.get(tabRouting.page).catch(() => null);
    return tabRouting?.matching == null && tab?.url.includes('page=B');
  });
  await sendFinishedHangup();
  await until(async () => await hangupCount(customer) === hangups + 1,
    'legacy hangup callback falls back after the matching page closes');
  await sleep(150);
  assert.equal(await hangupCount(customer), hangups + 1);

  tickets.failures = 4;
  await popup.evaluate(() => window.voiceSignals.asmConnections[0].close(1006));
  await until(() => tickets.failures === 0, 'legacy ASM consumes the bounded ticket retry budget');
  assert.equal(await popup.evaluate(() => window.voiceSignals.asmConnections.length), 1,
    'transient ticket failures do not open an unsigned socket');
  await until(async () => {
    await popup.evaluate(() => window.dispatchEvent(new Event('online')));
    return popup.evaluate(() => window.voiceSignals.asmConnections[1]?.readyState === WebSocket.OPEN);
  }, 'legacy ASM reconnects with a fresh ticket after network recovery');
  assert.deepEqual(asmRequests().map(request => request.path),
    Array.from({ length: 7 }, () => [endpointPath, ticketPath]).flat());
  assert.notEqual(tickets.issued[1], tickets.issued[0]);
  await assertAsmHandshake(popup, 1, tickets.issued[1]);
  await popup.evaluate(() => window.voiceSignals.asmConnections[1].close(4001));
  await sleep(250);
  assert.equal(await popup.evaluate(() => window.voiceSignals.asmConnections.length), 2);
  assert.equal(tickets.issued.length, 2, 'authentication close does not fetch another ticket');

  await options.evaluate(async url => {
    const { extendedOption } = await chrome.storage.local.get('extendedOption');
    Object.assign(extendedOption.callbackConfig, { enable: true, drUrl: url });
    await chrome.storage.local.set({ extendedOption });
  }, site + '/legacy-active?campaign={{CampaignID}}&caller={{callerNumber}}');
  const crm = browser.waitForTarget(target => target.url() ===
    site + '/legacy-active?campaign=fixture-campaign&caller=%2B12025550100');
  await popup.evaluate(() => chrome.runtime.sendMessage({
    active: 'openUserCMR', info: {
      CampaignID: 'fixture-campaign', callerNumber: '+12025550100', callId: 'legacy-inbound',
    }
  }).catch(() => { }));
  await (await (await crm).page()).close();
  await customer.bringToFront();
  const before = (await matches(customer, 'extensionClose')).length;
  const closedTarget = popup.target();
  const windowId = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
  await options.evaluate(id => chrome.windows.remove(id), windowId);
  await until(async () => (await matches(customer, 'extensionClose')).length === before + 1, 'legacy account closes');
  const reopen = browser.waitForTarget(target => target !== closedTarget && target.url().startsWith(popupUrl));
  await customer.click('.NXL_floating_button');
  const restored = await (await reopen).page();
  await mockPlatform(restored, requests, settings);
  await restored.evaluateOnNewDocument(installTestVoiceTransport);
  await restored.reload();
  await until(() => restored.evaluate(() => !!window.voiceSignals?.releaseLegacyRegister), 'restored legacy SIP starts');
  await restored.evaluate(() => window.voiceSignals.releaseLegacyRegister());
  await until(async () => (await registered()).length === 2, 'legacy account restores and re-registers');
  await assertAsmHandshake(restored, 0, tickets.issued[2]);
  assert.equal(await restored.evaluate(() => localStorage.getItem('iframe_token')), 'fixture-legacy-voice');
  console.log('Legacy SIP registration, web dial, hangup callback, ticket retries, signed ASM reconnect and restore, and CRM popup passed.');

  await selectTeam(restored, 'Next CC company');
  const teamRequests = () => requests.filter(row => /\/(switch_tenant|auth\/refresh|is_login)$/.test(row.path))
    .map(row => row.path.split('/').at(-1));
  settings.rejectTeamSwitch = true;
  await restored.$eval(confirmTeam, node => node.click());
  await restored.waitForSelector('.iframe-team-drawer .error');
  assert.deepEqual(teamRequests().slice(-1), ['switch_tenant']);
  assert.equal(await restored.evaluate(() => window.voiceSignals.asmConnections[0].readyState), 1,
    'a rejected switch keeps the current CC connection');

  settings.rejectTeamSwitch = false;
  settings.rejectTeamRefresh = true;
  await restored.$eval(confirmTeam, node => node.click());
  await restored.waitForSelector('.ant-alert-error');
  assert.equal(await restored.$('.mobile-box'), null);
  assert.equal(await restored.evaluate(() => window.voiceSignals.asmConnections[0].readyState), 3,
    'the old ASM connection closes after the server accepts the switch');
  assert.deepEqual(teamRequests().slice(-2), ['switch_tenant', 'refresh']);
  settings.rejectTeamRefresh = false;
  await restored.click('.ant-alert-error button');
  await restored.waitForSelector('.mobile-box');
  await until(() => restored.evaluate(() => window.voiceSignals.asmConnections.length === 2 &&
    window.voiceSignals.asmConnections[1].readyState === WebSocket.OPEN), 'the selected CC team opens a new ASM connection');
  await until(async () => (await registered()).length === 3, 'the selected CC team registers SIP');
  assert.deepEqual(teamRequests().slice(-4), ['switch_tenant', 'refresh', 'refresh', 'is_login']);
  assert.equal(teamWrites().length, 2, 'retry verification does not submit a duplicate team switch');

  await selectTeam(restored, 'Omni company');
  assert.equal(await restored.$eval('.setting_tenant', node => node.textContent.trim()), 'Next CC team');
  assert.match(await restored.$eval('.iframe-team-drawer .team.current', node => node.textContent), /Next CC team/);
  await restored.$eval(confirmTeam, node => node.click());
  await restored.waitForSelector('[data-workbench="omni"]');
  assert.deepEqual(teamRequests().slice(-3), ['switch_tenant', 'refresh', 'is_login']);
  assert.deepEqual(teamWrites().map(row => row.body.tenant_id), ['next-cc', 'next-cc', 'omni-team']);
  console.log('Legacy team drawer, call guard, rejected switch, recoverable team verification, and CC/Omni team routing passed.');
}

async function checkCustomerActions(popup) {
  const active = { conversation_id: 'active-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Customer actions', channel: 'digital', sub_channel: 'webchat', skillset_id: '21' };
  const archived = { ...active, conversation_id: 'history-c', customer_name: 'Archived customer actions' };
  const custom = (name, permissions) => ({
    id: name, name, label: name, field_type: 11, is_display: true, effective_permissions: permissions,
  });
  const fields = [
    { id: 'full_name', name: 'full_name', label: 'Full name', is_preset: true, is_display: true },
    { id: 'sms_phone', name: 'sms_phone', label: 'System phone', is_preset: true, is_display: true,
      effective_permissions: { visible: true, readable: true, writable: false } },
    { id: 'belong_seat_user', name: 'belong_seat_user', display_name: 'Customer owner', is_preset: true, is_display: true },
    custom('secondary_phone'), custom('masked_phone'), custom('hidden_phone', { visible: false }),
    custom('not_readable', { readable: false }),
  ];
  const record = { id: 'customer-1', tenant_id: 'synthetic', full_name: 'Synthetic Customer', desensitize: 0,
    seat_user_id: '101', belong_seat_user: 'Current Owner',
    sms_phone: '+12025550100', smsCallPhone: '2025550100', sms_phone_home: 'US',
    customize_field: JSON.stringify({ secondary_phone: '+12025550102', masked_phone: '1202****103',
      hidden_phone: '+12025550104', not_readable: '+12025550105' }) };
  const row = (id, message_type, message, extra = {}) => ({
    method: 'send', role: 'visitor', message_id: id, message_type, message, channel: 'whatsapp',
    user_channel_id: '12025550109', ...extra,
  });
  const documentPart = (id, name) => ({ type: 'HEADER', format: 'DOCUMENT', media_id: id, file_name: name });
  const fixture = {
    mediaHits: [],
    ownerOptions: { failures: 1, records: [
      { id: 'omni-record-101', user_id: 101, nick_name: 'Current Owner' },
      { id: 'omni-record-102', user_id: 102, nick_name: 'New Owner' },
      { id: 'omni-record-103', nick_name: 'Unassignable Record' },
    ] },
    url: (origin, name) => `${origin}/customer-action-file/${name}?signature=fixture%2Bunmodified%2F`,
    rows: [
      row('customer-fixture-email', 'email', { id: 'customer-fixture-email', subject: 'Customer fixture mail' }, { channel: 'email' }),
      row('customer-template-doc', 'template', {}, { whatsAppTemplate: { components: [
        documentPart('template', 'Original template.txt'), { type: 'BODY', text: 'Template with a file' },
      ] } }),
      row('customer-interactive-doc', 'interactive', { original: { interactive: { type: 'button',
        header: { type: 'document', document: { id: 'interactive', fileName: 'Original interactive.txt' } },
        body: { text: 'Interactive message with a file' }, action: { buttons: [] },
      } } }),
      row('customer-carousel-doc', 'template', {}, { whatsAppTemplate: { components: [
        { type: 'CAROUSEL', cards: [{ components: [documentPart('carousel', 'Original carousel.txt')] }] },
      ] } }),
    ],
  };
  const requests = [];
  await mockPlatform(popup, requests, { voice: true, customerActions: fixture,
    digital: { history: archived, customerRoles: { 'voice-omni': { fields, record } } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'voice-omni');
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.setItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`,
      JSON.stringify({ skillsetId: '21', routeId: '31', numberId: '' }));
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await popup.setViewport({ width: 256, height: 460 });
  const click = selector => popup.$eval(selector, node => node.click());
  const calls = () => popup.evaluate(() => window.voiceSignals.sip.filter(frame => frame.startsWith('INVITE ')));
  const dialField = name => `.customer-profile [data-field="${name}"] .field-call`;
  const openCustomer = async () => {
    await popup.waitForSelector('.conversation');
    await click('.conversation');
    await openOmniInfo(popup);
    await popup.waitForSelector(dialField('sms_phone') + ':not([disabled])');
    assert.equal(await popup.$(dialField('masked_phone')), null);
    assert.equal(await popup.$(dialField('not_readable')), null);
    assert.equal(await popup.$('.customer-profile [data-field="hidden_phone"]'), null);
    assert.equal(await popup.$('.customer-profile [data-field="sms_phone"] [aria-label^="Edit"]'), null);
  };
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), active);
  await openCustomer();
  const ownerField = '.customer-profile [data-field="belong_seat_user"]';
  const ownerSelect = '.create-customer .ant-select[aria-label="Customer owner"]';
  const ownerInput = ownerSelect + ' input[role="combobox"]';
  const ownerReads = () => requests.filter(row => row.path === '/gw/v1/omni/admin/agents')
    .map(row => new URL(row.url).searchParams).filter(params => params.has('keyword'));
  const chooseOwner = (name) => until(() => popup.$$eval(
    '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option', (items, label) => {
      const option = items.find(item => item.textContent.trim() === label);
      option?.click();
      return !!option;
    }, name), 'customer owner option ' + name);
  await click(ownerField + ' .field-edit-value');
  await until(() => ownerReads().length === 1, 'owner options use the Omni agent directory');
  await popup.waitForSelector(ownerField + ' .option-error button:enabled');
  assert.equal(await popup.$eval(ownerField + ' .ant-select-selection-item', item => item.textContent), 'Current Owner');
  await click(ownerField + ' .option-error button');
  await until(() => ownerReads().length === 2, 'retry repeats the owner directory lookup');
  await popup.click(ownerSelect);
  await popup.locator(ownerInput).fill('New');
  await until(() => ownerReads().some(params => params.get('keyword') === 'New' &&
    params.get('page') === '1' && params.get('size') === '1000'), 'owner search sends the keyword');
  await chooseOwner('New Owner');
  await popup.focus(infoClose);
  await popup.waitForSelector(ownerField + ' .field-editor', { hidden: true });
  assert.equal(await popup.$eval(ownerField + ' .field-value', item => item.textContent.trim()), 'New Owner');
  assert.deepEqual(requests.filter(row => row.path.endsWith('/updateCustomerForChat')).at(-1).body,
    { id: 'customer-1', seat_user_id: '102' });
  assert.ok(!requests.some(row => row.path.endsWith('/user/getSeatUser')));
  const verifyCall = async (name, number, history, country) => {
    const before = (await calls()).length;
    await click(dialField(name));
    const invite = await until(async () => (await calls())[before], 'customer phone SIP INVITE for ' + name)
      .catch(async error => {
        const detail = await popup.evaluate(() => ({
          routePicker: !!document.querySelector('.dial-sheet'),
          phoneError: document.querySelector('.customer-profile [role="alert"]')?.innerText,
        }));
        throw new Error(error.message + ' ' + JSON.stringify(detail), { cause: error });
      });
    assert.ok(invite.startsWith(`INVITE sip:${number}@`));
    assert.equal(/^X-Omni-Call-Conversation-ID: active-c\s*$/im.test(invite), !history);
    assert.equal(/^X-Omni-Call-Conversation-ID:/im.test(invite), !history);
    if (country) assert.match(invite, /^X-Callee-Country-Code: US\s*$/im);
    await popup.waitForSelector(dialField(name) + ':not([disabled])');
  };
  await verifyCall('sms_phone', '2025550100', false, true);
  await verifyCall('secondary_phone', '12025550102', false, false);
  await closeOmniInfo(popup);
  await popup.waitForSelector('.contact-menu-trigger:enabled', { visible: true });
  await click('.contact-menu-trigger');
  await popup.waitForSelector('.contact-call:enabled', { visible: true, timeout: 8000 }).catch(async error => {
    const menu = await popup.evaluate(() => ({
      open: document.querySelector('.contact-menu-trigger')?.getAttribute('aria-expanded'),
      notice: document.querySelector('.contact-menu-notice')?.textContent,
      phoneDisabled: document.querySelector('.contact-call')?.disabled,
    }));
    throw new Error(error.message + ' ' + JSON.stringify(menu), { cause: error });
  });
  await click('.contact-call');
  const contactCall = await until(async () => (await calls())[2], 'composer channel call uses the existing Omni dial path');
  assert.match(contactCall, /^INVITE sip:2025550100@/);
  assert.match(contactCall, /^X-Omni-Call-Conversation-ID: active-c\s*$/im);
  await click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');
  await click('.workbench-tabs button:nth-child(2)');
  await openCustomer();
  await verifyCall('sms_phone', '2025550100', true, true);
  await verifyCall('secondary_phone', '12025550102', true, false);
  assert.equal(requests.filter(request => request.path === '/cc/api/ccConfig/v1/queryDesensitization').length, 5);
  await click('.chat-heading button:first-child');
  await popup.waitForSelector('[data-navigation="customers"]');
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  await click('.add-customer');
  await popup.waitForSelector(ownerInput);
  await popup.locator('.create-customer input[aria-label="Full name"]').fill('New customer');
  await popup.click(ownerSelect);
  await until(() => popup.$$eval('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option',
    options => options.length === 2), 'only assignable Omni accounts appear in the dropdown');
  await chooseOwner('Current Owner');
  await click('.create-customer button[type="submit"]');
  await popup.waitForSelector('.customer-card');
  const created = requests.find(row => row.path === '/admin/cdp/customer' && row.method === 'POST');
  assert.equal(created.body.full_name, 'New customer');
  assert.equal(created.body.seat_user_id, '101');
  await click('.customer-card');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await click('.customer-header button:last-child');
  await popup.waitForSelector(ownerInput);
  assert.equal(await popup.$eval('.create-customer .ant-select-selection-item', item => item.textContent), 'New Owner');
  await popup.hover(ownerSelect);
  await popup.click(ownerSelect + ' .ant-select-clear');
  await popup.waitForSelector(ownerSelect + ' .ant-select-selection-item', { hidden: true });
  await click('.create-customer button[type="submit"]:enabled');
  await popup.waitForSelector('.detail-tabs [role="tab"]');
  await popup.waitForSelector('.customer-detail dt');
  assert.deepEqual(requests.filter(row => row.path.endsWith('/updateCustomerForChat')).at(-1).body,
    { id: 'customer-1', seat_user_id: 0 });
  assert.equal(await popup.$$eval('.customer-detail dt', labels =>
    labels.find(label => label.textContent.trim() === 'Customer owner')?.nextElementSibling.textContent.trim()), '—');
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await popup.waitForSelector('.history .email-summary');
  await click('.history .email-summary');
  await popup.waitForSelector('.ant-modal .file-download-link');
  const downloadPath = join(profile, 'customer-action-downloads');
  mkdirSync(downloadPath);
  const cdp = await popup.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath });
  const download = async (selector, name, id) => {
    await until(() => popup.$$eval(selector, (buttons, name) => {
      const button = buttons.find(node => node.title === name || node.textContent.trim() === name);
      button?.click();
      return !!button;
    }, name), 'download control for ' + name);
    await until(() => {
      try { return readFileSync(join(downloadPath, name), 'utf8') === 'Fixture bytes: /customer-action-file/' + id; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }, 'bytes downloaded with original filename ' + name);
  };
  await download('.ant-modal .file-download-link', 'Original mail.txt', 'email');
  await click('.ant-modal-close');
  await popup.waitForSelector('.ant-modal', { hidden: true });
  await download('.history .file-download-link', 'Original template.txt', 'template');
  await download('.history .file-download-link', 'Original interactive.txt', 'interactive');
  await download('.history .file-download-link', 'Original carousel.txt', 'carousel');
  assert.equal(fixture.mediaHits.length, 4);
  assert.ok(fixture.mediaHits.every(url => url.endsWith('?signature=fixture%2Bunmodified%2F')));
  Object.assign(record, { sms_phone: '1202555010109', desensitize: 1, isEncrypt: true });
  await popup.evaluate(() => {
    const region = localStorage.getItem('serviceAddress');
    const origin = region && region !== 'all' ? region : 'https://nxlink.nxcloud.com';
    localStorage.removeItem(`omni-outbound-selection:${origin}:synthetic:voice-omni`);
  });
  await popup.reload();
  await popup.waitForSelector('[data-workbench="omni"][data-phone-status="registered"]');
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [value] } })), active);
  await openCustomer();
  await click(dialField('sms_phone'));
  await popup.waitForSelector('.dial-sheet .dial-number', { visible: true });
  assert.equal(await popup.$eval('.dial-sheet .dial-number', input => input.value), '***');
  await click('.dial-config button');
  const choose = async (field, value) => {
    await popup.click('.outbound-selection .ant-select:nth-of-type(' + field + ')');
    await until(() => popup.$$eval('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option', (nodes, name) => {
      const option = nodes.find(item => item.textContent.trim() === name);
      option?.click();
      return !!option;
    }, value), 'outbound option ' + value);
  };
  await choose(1, 'Synthetic skill');
  await choose(2, 'Synthetic route');
  await click('.dial-sheet .config-actions .primary');
  await popup.waitForSelector('.dial-sheet .dial-actions .call:not([disabled])');
  let releasePrivacy;
  fixture.privacyGate = new Promise(resolve => { releasePrivacy = resolve; });
  await click('.dial-sheet .dial-actions .call');
  await until(() => requests.filter(request => request.path === '/cc/api/ccConfig/v1/queryDesensitization').length === 6,
    'dial pad submit reaches the privacy API');
  await click('.dial-sheet header button');
  await popup.waitForSelector('.dial-sheet', { hidden: true });
  releasePrivacy();
  await sleep(250);
  assert.deepEqual(await calls(), [], 'closing the dial pad cancels the pending call');
  let releaseAnonymous;
  fixture.privacyGate = new Promise(resolve => { releaseAnonymous = resolve; });
  await popup.waitForSelector(dialField('sms_phone') + ':not([disabled])');
  await click(dialField('sms_phone'));
  await until(() => requests.filter(request => request.path === '/cc/api/ccConfig/v1/queryDesensitization').length === 7,
    'customer call pending privacy check');
  await popup.evaluate(value => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: [{ ...value, anonymous: 'true' }] } })), active);
  await popup.waitForSelector(dialField('sms_phone'), { hidden: true });
  releaseAnonymous();
  await sleep(250);
  assert.deepEqual(await calls(), [], 'anonymizing the selected conversation blocks the pending call');
  const snapshot = conversations => popup.evaluate(items => window.voiceSignals.connection.deliver(JSON.stringify({ method: 'pumpup',
    message_type: 'event', tenant_id: 'synthetic', message: { conversations: items } })), conversations);
  await snapshot([active]);
  let releaseRestore;
  fixture.privacyGate = new Promise(resolve => { releaseRestore = resolve; });
  await popup.waitForSelector(dialField('sms_phone') + ':not([disabled])');
  await click(dialField('sms_phone'));
  await until(() => requests.filter(request => request.path === '/cc/api/ccConfig/v1/queryDesensitization').length === 8,
    'customer call pending before the active conversation is removed');
  await snapshot([]);
  await snapshot([active]);
  releaseRestore();
  await sleep(250);
  assert.deepEqual(await calls(), [], 'restoring the same active conversation does not revive the pending call');
  await cdp.detach();
  console.log('Customer actions in Chrome popup passed: customer owner lookup, retry, selection and clearing; composer menu, active/history field dialing and attachment downloads.');
}

async function checkConversationCustomerPermissions(popup) {
  const choices = [{ id: 1, name: 'Standard' }, { id: 2, name: 'Priority' }, { id: 3, name: 'Renewal' }];
  const record = { id: 'customer-1', tenant_id: 'synthetic', full_name: 'Test customer', desensitize: 0,
    birthday: '***', age: 41, sms_phone: '12025550101',
    customize_field: JSON.stringify({ level: 1, interests: [1], legacy_private: 'Unmasked fixture secret',
      object_field: [[{ id: 'note', value: 'Original' }, { id: 'old', value: 'Kept child' }]],
      date_field: new Date(2020, 0, 1).getTime(), unrelated: 'Keep unselected value', masked: ['***'] }),
  };
  const definitions = [
    { name: 'full_name', label: 'Full name', is_preset: true },
    { name: 'level', label: 'Level', field_type: '3', field_type_info: choices },
    { name: 'interests', label: 'Interests', field_type: 4, field_type_info: JSON.stringify(choices), required: true },
    { name: 'legacy_private', label: 'Legacy private', field_type: 1 },
    { name: 'masked', label: 'Masked values', field_type: 4, field_type_info: choices },
    { name: 'birthday', label: 'Birthday', is_preset: true },
    { name: 'age', label: 'Age', is_preset: true },
    { name: 'sms_phone', label: 'Phone', is_preset: true },
    { name: 'object_field', label: 'Object', field_type: 10, field_type_info: [{ id: 'note', name: 'Note', type: 'String' }] },
    { name: 'date_field', label: 'Date', field_type: 5 },
    { name: 'unrelated', label: 'Unselected', field_type: 1 },
  ];
  const roles = Object.fromEntries(['editor', 'viewer', 'masked'].map(role => {
    const fields = definitions.map(definition => ({
      id: definition.name, is_display: definition.name !== 'level' && definition.name !== 'unrelated', ...definition,
      effective_permissions: { visible: !(role === 'masked' && definition.name === 'level'),
        readable: definition.name !== 'legacy_private' && !(role === 'masked' && definition.name === 'level'),
        writable: role !== 'viewer' },
    }));
    const profile = { source: 'profile', fields: fields.filter(field => field.name !== 'unrelated')
      .map(({ effective_permissions: _, ...definition }) => ({
        definition: { ...definition, effective_permissions: { visible: true, readable: true, writable: true } },
      })) };
    return ['customer-test-' + role + '-omni', {
      fields, profile, record: { ...record, desensitize: role === 'masked' ? 1 : 0,
        sms_phone: role === 'masked' ? '1202****101' : record.sms_phone },
    }];
  }));
  const active = {
    conversation_id: 'active-c', tenant_id: 'synthetic', cdpProfile: { id: 'customer-1' },
    customer_name: 'Active Customer', channel: 'digital', sub_channel: 'webchat', skillset_id: '21',
    service_account: 'web', user_channel_id: 'fixture-user',
  };
  const requests = [];
  await mockPlatform(popup, requests, { digital: { customerRoles: roles, history: { ...active, conversation_id: 'history-c' } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  const field = name => `.customer-profile [data-field="${name}"]`;
  const edit = async name => {
    await popup.$eval(field(name) + ' button', button => button.click());
    await popup.waitForSelector(field(name) + ' .field-editor', { visible: true });
  };
  const value = name => popup.$eval(field(name) + ' dd > .field-value', node => node.textContent.trim());
  const select = async (name, option) => {
    const control = field(name) + ' .ant-select';
    await popup.click(control);
    await until(() => popup.$eval(control + ' input', (input, text) => {
      const dropdown = document.getElementById(input.getAttribute('aria-controls'))?.closest('.ant-select-dropdown');
      if (!dropdown || input.getAttribute('aria-expanded') !== 'true') return false;
      const item = [...dropdown.querySelectorAll('.ant-select-item-option')]
        .find(node => node.textContent.trim() === text);
      item?.click();
      return !!item;
    }, option), 'customer select option ' + option);
  };
  const writes = () => requests.filter(row => row.path.endsWith('/updateCustomerForChat'));
  for (const token of Object.keys(roles)) {
    await popup.evaluate(token => localStorage.setItem('iframe_token', token), token);
    await popup.reload();
    await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
      row.method === 'agent-status' && row.message?.status === 'LOGGED_IN')), 'customer role socket');
    await popup.setViewport({ width: 256, height: 460 });
    await popup.evaluate(payload => window.voiceSignals.connection.deliver(JSON.stringify(payload)), {
      message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [active] },
    });
    await popup.waitForSelector('.conversation');
    await popup.click('.conversation');
    await openOmniInfo(popup);
    await popup.waitForSelector(field('full_name'));
    assert.equal(await value('legacy_private'), '***');
    assert.equal(await value('masked'), '***');
    assert.equal(await value('age'), '***');
    for (const name of ['legacy_private', 'masked', 'age', 'birthday']) assert.equal(await popup.$(field(name) + ' button'), null);
    assert.equal(await popup.$(field('unrelated')), null);
    if (token.includes('masked')) {
      assert.equal(await popup.$(field('level')), null);
      assert.equal(await value('sms_phone'), '1202****101');
      assert.equal(await popup.$('.customer-profile .field dd button'), null);
    } else if (token.includes('viewer')) {
      assert.equal(await value('level'), 'Standard');
      assert.equal(await popup.$('.customer-profile .field dd button'), null);
    } else {
      assert.equal(await value('level'), 'Standard');
      await edit('level');
      await select('level', 'Priority');
      await popup.$eval(field('level') + ' input', node => node.blur());
      await until(() => writes().length === 1, 'single select saves on blur');
      await popup.waitForSelector(field('level') + ' .field-editor', { hidden: true });
      assert.equal(await value('level'), 'Priority');
      await edit('interests');
      await select('interests', 'Renewal');
      await popup.keyboard.press('Escape');
      await popup.focus(infoClose);
      await until(() => writes().length === 2, 'multi-select saves on blur');
      await popup.waitForSelector(field('interests') + ' .field-editor', { hidden: true });
      assert.equal(await value('interests'), 'Standard, Renewal');
      assert.deepEqual(writes().map(request => [request.token, request.body.id]), [[token, 'customer-1'], [token, 'customer-1']]);
      const saved = JSON.parse(writes()[1].body.customize_field);
      assert.deepEqual(saved.interests, [1, 3]);
      assert.equal(saved.level, 2);
      assert.equal(saved.unrelated, 'Keep unselected value');
      assert.equal(saved.legacy_private, undefined);
      assert.equal(saved.masked, undefined);
      assert.equal(await value('masked'), '***');
      assert.equal(await popup.$(field('masked') + ' button'), null);
      await edit('object_field');
      await popup.locator(field('object_field') + ' input').fill('Updated object');
      assert.equal(await popup.$(field('object_field') + ' .field-editor button[type=submit]'), null);
      await popup.focus(infoClose);
      await until(() => writes().length === 3, 'object field writes');
      assert.deepEqual(JSON.parse(writes()[2].body.customize_field).object_field,
        [[{ id: 'old', value: 'Kept child' }, { id: 'note', value: 'Updated object' }]]);
      await edit('date_field');
      await popup.waitForSelector(field('date_field') + ' .ant-picker');
      await popup.focus(infoClose);
      assert.equal(writes().length, 3);
      await edit('full_name');
      await popup.locator(field('full_name') + ' input').fill('Draft from the previous customer');
      roles[token].record = { ...roles[token].record, id: 'customer-2', full_name: 'Corrected customer' };
      await popup.evaluate(payload => window.voiceSignals.connection.deliver(JSON.stringify(payload)), {
        message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
        message: { conversations: [{ ...active, cdpProfile: { id: 'customer-2' } }] },
      });
      await until(() => value('full_name').then(name => name === 'Corrected customer').catch(() => false),
        'same conversation reloads when the fallback customer identity changes');
      assert.equal(await popup.$('.customer-profile .field-editor'), null);
      assert.equal(writes().length, 3, 'changing the fallback identity must not write the previous customer');
    }
    const layout = await popup.$eval('[data-workbench="omni"]', root => ({ width: root.scrollWidth, viewport: innerWidth,
      overflow: [...root.querySelectorAll('*')].map(node => [node.className, node.getBoundingClientRect().right])
        .filter(([, right]) => right > innerWidth + 1).slice(0, 20) }));
    assert.ok(layout.width <= layout.viewport, JSON.stringify(layout));
    assert.ok(requests.some(request => request.token === token && request.path.endsWith('/customer-fields')));
  }
  assert.equal(writes().length, 3, 'viewer and masked sessions never write');
  console.log('Omni conversation customer fields passed in the actual Chrome popup for editor, viewer and masked fixture roles.');
}

async function checkOmniLocales({ browser, popup: initial, options, customer, popupUrl }) {
  const expected = [
    { code: 'id-ID', language: 'Bahasa Indonesia', navigation: ['Ruang kerja', 'Pelanggan', 'Pengaturan'],
      tabs: ['Aktif', 'Riwayat'], automatic: 'Siap otomatis', filter: 'Filter percakapan',
      dates: ['Tanggal mulai', 'Tanggal akhir'],
      customers: ['Semua pelanggan', 'Pelanggan saya', 'Cari nama pelanggan', 'Detail pelanggan', 'Riwayat percakapan'],
      center: ['Pusat Pesan', 'Pilih kategori pesan', 'Pilih sumber pesan', 'Ekspor semua'], next: 'Halaman Berikutnya' },
    { code: 'pt-BR', language: 'Português (Brasil)', navigation: ['Área de trabalho', 'Clientes', 'Configurações'],
      tabs: ['Ativas', 'Histórico'], automatic: 'Pronto automaticamente', filter: 'Filtrar conversas',
      dates: ['Data inicial', 'Data final'],
      customers: ['Todos os clientes', 'Meus clientes', 'Buscar nome do cliente', 'Detalhes do cliente', 'Histórico de conversas'],
      center: ['Centro de mensagens', 'Selecione a categoria da mensagem', 'Selecione a origem da mensagem', 'Exportar tudo'],
      next: 'Próxima página' },
  ];
  let popup = initial;
  const requests = [];
  const workbench = '[data-workbench="omni"]';
  const installMocks = async () => {
    await mockPlatform(popup, requests, { digital: {} });
    await popup.evaluateOnNewDocument(installTestVoiceTransport);
  };
  const text = selector => popup.$$eval(selector, nodes => nodes.map(node => node.textContent.trim()));
  const attribute = (selector, name) => popup.$eval(selector, (node, key) => node.getAttribute(key), name);
  const socketLocale = () => popup.evaluate(() => {
    const connected = window.voiceSignals?.omni.some(frame => frame.method === 'get-current-conversations');
    return connected && new URL(window.voiceSignals.connection.url).searchParams.get('lang');
  });
  const navigation = () => text('.bottom-nav [data-navigation]');
  const click = selector => popup.$eval(selector, node => node.click());
  async function verifyUi(labels) {
    await click('[data-navigation="workbench"]');
    assert.deepEqual(await navigation(), labels.navigation);
    assert.deepEqual(await text('.workbench-tabs > button'), labels.tabs);
    assert.equal((await text('.mode-picker .ant-select-selection-item'))[0], labels.automatic);
    await click('.workbench-tabs .tab-actions button:last-child');
    await popup.waitForSelector('.filter-sheet', { visible: true });
    assert.equal((await text('.filter-sheet header strong'))[0], labels.filter);
    assert.deepEqual(await popup.$$eval('.filter-sheet .ant-picker input', nodes => nodes.map(node => node.placeholder)),
      labels.dates);
    await popup.click('.filter-sheet .ant-picker input');
    const monthButton = '.omni-filter-dates .ant-picker-month-btn';
    await popup.waitForSelector(monthButton, { visible: true });
    const normalized = value => value.toLocaleLowerCase(labels.code).replace(/\./g, '');
    const currentMonth = new Intl.DateTimeFormat(labels.code, { month: 'short' }).format(new Date());
    const months = (await text(monthButton)).map(normalized);
    assert.ok(months.some(month => month.includes(normalized(currentMonth))), JSON.stringify(months));
    await click('.filter-close');
    await popup.waitForSelector('.filter-sheet', { hidden: true });

    await click('[data-navigation="customers"]');
    await popup.waitForSelector('.customer-card', { visible: true });
    assert.deepEqual(await text('.customer-tabs [role="tab"]'), labels.customers.slice(0, 2));
    assert.equal(await attribute('.customer-search input', 'placeholder'), labels.customers[2]);
    await click('.customer-card');
    await popup.waitForSelector('.detail-tabs [role="tab"]');
    assert.deepEqual(await text('.detail-tabs [role="tab"]'), labels.customers.slice(3));
    await click('.customer-header .workbench-back-button');
    await click('[data-navigation="workbench"]');
    await popup.evaluate(() => {
      for (let index = 0; index < 11; index++) {
        window.voiceSignals.connection.deliver(JSON.stringify({
          message_type: 'notification', method: 'alert', tenant_id: 'synthetic', to: 'digital-omni',
          message_id: 'locale-notice-' + index, message: { content: '◆ ' + index },
        }));
      }
    });
    await click('.notification-action');
    await popup.waitForSelector('.message-center .ant-pagination-next');
    assert.equal((await text('.message-center header strong'))[0], labels.center[0]);
    assert.equal((await text('.notice-category .ant-select-selection-placeholder'))[0], labels.center[1]);
    assert.equal((await text('.notice-source .ant-select-selection-placeholder'))[0], labels.center[2]);
    assert.equal(await attribute('.notice-export', 'aria-label'), labels.center[3]);
    assert.equal(await attribute('.message-center .ant-pagination-next', 'title'), labels.next);
    await click('.message-center .workbench-back-button');
  }
  async function reopen(labels) {
    const previous = popup.target();
    const windowId = await popup.evaluate(async () => (await chrome.windows.getCurrent()).id);
    await options.evaluate(id => chrome.windows.remove(id), windowId);
    const next = browser.waitForTarget(target => target !== previous && target.url().startsWith(popupUrl));
    await customer.click('.NXL_floating_button');
    popup = await (await next).page();
    await installMocks();
    assert.deepEqual(await popup.evaluate(() => [localStorage.getItem('omniUiLocale'), localStorage.getItem('locale')]),
      [labels.code, 'en-US']);
    // The new popup can start before Puppeteer attaches its offline transport.
    await popup.reload();
    await popup.waitForSelector(workbench, { visible: true });
    assert.deepEqual(await navigation(), labels.navigation);
    await until(async () => await socketLocale() === labels.code.replace('-', '_'), 'reopened Socket uses ' + labels.code);
  }
  await installMocks();
  await popup.evaluate(() => {
    localStorage.setItem('locale', 'en-US');
    localStorage.removeItem('omniUiLocale');
    localStorage.setItem('iframe_token', 'digital-omni');
    window.history.replaceState(window.history.state, '', '#/nxcc');
  });
  await popup.reload();
  await popup.waitForSelector(workbench, { visible: true });
  await until(async () => await socketLocale() === 'en_US', 'initial workbench Socket ready');
  const radioGeometry = () => popup.$$eval('.language-options .ant-radio-inner', nodes => nodes.map(node => {
    const dot = getComputedStyle(node, '::after');
    return [dot.inset, dot.width, dot.height, dot.margin, dot.transform];
  }));
  for (const labels of expected) {
    await click('[data-navigation="settings"]');
    await popup.waitForSelector('[data-settings="language"]');
    await click('[data-settings="language"]');
    await popup.waitForSelector('.language-options .ant-radio-inner');
    const dotGeometry = await radioGeometry();
    await until(() => popup.$$eval('.language-options label', (nodes, language) => {
      const choice = nodes.find(node => node.textContent.trim() === language);
      choice?.click();
      return !!choice;
    }, labels.language), 'select ' + labels.language);
    await popup.waitForSelector('.languages .save:not(:disabled)');
    assert.deepEqual(await radioGeometry(), dotGeometry, 'selection keeps the radio dots in place');
    await click('.languages .save');
    const serviceLocale = labels.code.replace('-', '_');
    await until(async () => await socketLocale() === serviceLocale, 'confirmed locale ' + serviceLocale);
    assert.ok(requests.some(row => row.path.endsWith('/user/switch_language') && row.body?.lang === serviceLocale));
    await verifyUi(labels);
    assert.ok(requests.some(row => row.path.includes('/cdp/customer/list') && row.language === serviceLocale));
    await reopen(labels);
  }
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'locale-legacy'));
  await popup.reload();
  await until(() => requests.some(row => row.path.endsWith('/webCall/register') && row.token === 'locale-legacy'),
    'legacy CC restores after the Omni locale selection');
  assert.equal(await popup.$(workbench), null);
  assert.deepEqual(await popup.evaluate(() => [localStorage.getItem('locale'), localStorage.getItem('omniUiLocale')]),
    ['en-US', 'pt-BR']);
  console.log('Omni Indonesian and Brazilian Portuguese workbench, customer, message center and component locale, HTTP/Socket language, and both popup reopens passed.');
}

async function checkNotificationCenter({ popup, profile }) {
  const fixtureTime = Date.UTC(2026, 11, 2, 2);
  const seeded = [
    ...Array.from({ length: 13 }, (_, index) => ({
      id: 'socket-alert-' + index, method: 'alert', source: 'websocket', content: 'Socket alert ' + (index + 1),
    })),
    { id: 'browser-alert', method: 'alert', source: 'js', content: 'Browser alert' },
    { id: 'browser-client', method: 'client', source: 'js', content: 'Browser status' },
    { id: 'phone-client', method: 'client', source: 'webrtc', content: 'Phone status' },
    { id: 'system', method: 'system', source: 'websocket', content: 'System notice' },
  ].map(item => ({ time: fixtureTime - 60000, level: 'info', count: 1, ...item }));
  await mockPlatform(popup, [], { digital: {} });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(({ seeded, fixtureTime }) => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
    const selected = localStorage.getItem('serviceAddress');
    const origin = selected && selected !== 'all' ? selected : 'https://nxlink.nxcloud.com';
    localStorage.setItem(`nxlink-omni-general:${JSON.stringify([origin, 'synthetic', 'digital-omni', 'nx-utc'])}`, 'UTC-03:30');
    const cache = (origin, userId) => 'iframe-omni-message-center:v2:' + encodeURIComponent(origin) + ':synthetic:' + userId;
    sessionStorage.setItem(cache(origin, 'digital-omni'), JSON.stringify({ messages: seeded }));
    sessionStorage.setItem(cache(origin, 'other-agent'), JSON.stringify({ messages: [
      { id: 'foreign', content: 'Foreign account record', time: fixtureTime },
    ] }));
    sessionStorage.setItem(cache('https://alternate.example.invalid', 'digital-omni'), JSON.stringify({ messages: [
      { id: 'foreign-region', content: 'Foreign region record', time: fixtureTime },
    ] }));
    sessionStorage.setItem('iframe-omni-message-center:v1:synthetic:digital-omni', JSON.stringify({ messages: [
      { id: 'old-cache', content: 'Unscoped cache record', time: fixtureTime },
    ] }));
    window.history.replaceState(window.history.state, '', '#/nxcc');
  }, { seeded, fixtureTime });
  await popup.reload();
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(frame =>
    frame.method === 'get-current-conversations')), 'message center Socket ready');
  await popup.evaluate(value => {
    const base = { method: 'alert', message_type: 'notification', tenant_id: 'synthetic', to: 'digital-omni',
      create_time: value, message: { level: 'warn', content: '=1+1', trace_id: 'live-trace',
        authorization: 'fixture-auth', nested: { password: 'fixture-password' } } };
    for (const event of [
      { ...base, message_id: 'formula-a' },
      { ...base, message_id: 'formula-b' },
      { ...base, message_id: 'other', to: 'other-agent', message: { content: 'Foreign socket record' } },
    ]) window.voiceSignals.connection.deliver(JSON.stringify(event));
  }, fixtureTime);
  const panel = '.message-center';
  const exportButton = panel + ' .notice-export';
  const pageInput = panel + ' .ant-pagination-simple-pager input';
  const cards = () => popup.$$eval(panel + ' .notice-content', rows => rows.map(row => row.textContent.trim()));
  await popup.waitForSelector('.notification-action .notification-dot');
  await popup.click('.notification-action');
  await popup.waitForSelector(panel + ' .notice-card', { visible: true });
  await popup.setViewport({ width: 256, height: 460 });
  assert.ok(await popup.$eval(panel, root => root.scrollWidth <= root.clientWidth));
  await popup.click(panel + ' details summary');
  assert.ok(await popup.$eval(panel + ' details[open] pre', value => {
    const style = getComputedStyle(value);
    return parseFloat(style.fontSize) === 11 && parseFloat(style.lineHeight) >= 17 &&
      value.scrollWidth <= value.clientWidth;
  }), 'notification details are readable and wrap at the compact width');
  assert.equal(await popup.$('.notification-action .notification-dot'), null);
  assert.equal((await cards()).length, 10);
  assert.ok((await cards()).includes('=1+1'));
  await popup.click(panel + ' .ant-pagination-next button');
  await popup.waitForFunction(selector => document.querySelector(selector)?.value === '2', {}, pageInput);
  assert.equal((await cards()).length, 8);
  assert.ok((await cards()).includes('System notice'));

  async function selectOption(filter, label) {
    const select = panel + ' .notice-' + filter;
    const input = select + ' [role="combobox"]';
    const open = select + '.ant-select-open';
    await popup.waitForSelector(open, { hidden: true, timeout: 5000 });
    await popup.focus(input);
    await popup.keyboard.press('ArrowDown');
    await popup.waitForSelector(open, { timeout: 5000 });
    const activeLabel = () => popup.$eval(input, node =>
      document.getElementById(node.getAttribute('aria-activedescendant'))?.getAttribute('aria-label'));
    // Follow the actual focused option to avoid clicking during the popup's transition at compact widths.
    for (let attempt = 0; attempt < 4 && await activeLabel() !== label; attempt++) await popup.keyboard.press('ArrowDown');
    assert.equal(await activeLabel(), label);
    await popup.keyboard.press('Enter');
    await popup.$eval(input, node => node.blur());
    await popup.waitForSelector(open, { hidden: true, timeout: 5000 });
    assert.ok(await popup.$(panel), 'closing a filter keeps its dialog open');
  }
  await selectOption('category', 'Alert / Alarm');
  await popup.waitForFunction(selector => document.querySelector(selector)?.value === '1', {}, pageInput);
  assert.equal((await cards()).length, 10);
  await selectOption('source', 'JS');
  assert.deepEqual(await cards(), ['Browser alert']);
  await selectOption('category', 'Client Status');
  assert.deepEqual(await cards(), ['Browser alert', 'Browser status']);
  await selectOption('source', 'WebRTC');
  assert.deepEqual(await cards(), ['Browser alert', 'Browser status', 'Phone status']);
  await selectOption('category', 'Alert / Alarm');
  await selectOption('source', 'JS');
  assert.deepEqual(await cards(), ['Phone status']);

  await selectOption('source', 'WebRTC');
  await selectOption('source', 'WebSocket');
  assert.deepEqual(await cards(), [], 'both filters can produce an empty result');
  assert.equal(await popup.$eval(exportButton, button => button.disabled), false);
  const downloadPath = join(profile, 'message-center-downloads');
  mkdirSync(downloadPath);
  const cdp = await popup.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath });
  await popup.click(exportButton);
  const filename = await until(() => readdirSync(downloadPath).find(name => /^message-center-\d+\.xlsx$/.test(name)),
    'actual Excel download');
  const { read, utils } = require('xlsx');
  const book = read(readFileSync(join(downloadPath, filename)), { type: 'buffer' });
  assert.deepEqual(book.SheetNames, ['MessageCenter']);
  const sheet = book.Sheets.MessageCenter;
  const [headers, ...rows] = utils.sheet_to_json(sheet, { header: 1 });
  assert.deepEqual(headers, ['Time', 'Level', 'Source', 'Content', 'TraceID', 'Count', 'Message details']);
  assert.equal(rows.length, 18, 'export includes all retained records, even while filters show none');
  assert.deepEqual(rows.map(row => row[3]), ['=1+1', ...seeded.map(item => item.content)]);
  assert.deepEqual(rows[0].slice(0, 6), ['2026-12-01 22:30:00', 'Warning', 'WebSocket', '=1+1', 'live-trace', 2]);
  assert.equal(sheet.D2.t, 's');
  assert.equal(sheet.D2.f, undefined);
  assert.equal(JSON.parse(rows[0][6]).message.authorization, '[redacted]');
  assert.equal(JSON.parse(rows[0][6]).message.nested.password, '[redacted]');
  assert.doesNotMatch(JSON.stringify(rows), /fixture-auth|fixture-password|Foreign (account|socket|region)|Unscoped cache/);
  await popup.click(panel + ' .workbench-back-button');
  await popup.waitForSelector(panel, { hidden: true });
  await popup.click('.notification-action');
  await popup.waitForSelector(panel + ' .notice-card', { visible: true });
  assert.equal((await cards()).length, 10, 'reopening resets filters and the current page');
  console.log('Omni message center combined filters, pagination, and actual XLSX download verified with all retained rows, time zone, types and redaction.');
}

async function checkConversationMarks(popup) {
  const row = { tenant_id: 'synthetic', conversation_id: 'active-c', customer_id: 'mark-customer',
    customer_name: 'Mark fixture', channel: 'digital', sub_channel: 'webchat', last_active_time: Date.now() };
  await mockPlatform(popup, [], { digital: { history: { ...row, marked: true } } });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  const snapshots = () => popup.evaluate(() => window.voiceSignals?.omni.filter(row =>
    row.method === 'get-current-conversations').length || 0);
  await until(() => snapshots(), 'mark fixture requested the initial snapshot');
  const snapshot = mark => popup.evaluate(item => window.voiceSignals.connection.deliver(JSON.stringify({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [item] },
  })), { ...row, ...mark });
  const writes = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'update-agent-cdr').map(frame => [frame.conversation_id, frame.message.cdr.attributes]));
  const click = selector => popup.$eval(selector, button => button.click());
  const card = '.conversation-list-scroll .conversation';
  const star = card + ' .mark-icon';
  const back = () => click('.chat-heading .workbench-back-button');
  const toast = (level, text) => popup.waitForFunction((level, text) =>
    document.querySelector('.workbench-toast--' + level)?.textContent.trim() === text, {}, level, text);

  await snapshot({ marked: false });
  await popup.waitForSelector(card, { visible: true });
  await click(card);
  await popup.evaluate(() => { window.voiceSignals.rejectNextMark = true; });
  await pressOmniAction(popup, 'Mark');
  await toast('warning', 'Disconnected');
  assert.deepEqual(await writes(), [], 'throwing from the Socket submits no mark');
  await back();
  await popup.waitForSelector(card, { visible: true });
  assert.equal(await popup.$(star), null, 'failed mark leaves the card unmarked');

  await click(card);
  await pressOmniAction(popup, 'Mark');
  await toast('success', 'Conversation marked');
  const beforeRefresh = await snapshots();
  await back();
  await popup.waitForSelector(star, { visible: true });
  await until(async () => await snapshots() === beforeRefresh + 1, 'returning from chat requests a fresh snapshot');
  await snapshot({ mark_type: 0 });
  await popup.waitForSelector(star, { hidden: true });

  await click(card);
  await openOmniActions(popup);
  const markLabel = '.omni-actions-drawer.ant-drawer-open .action-grid .session-action:nth-child(2)';
  assert.equal(await popup.$eval(markLabel, button => button.textContent.trim()), 'Mark');
  assert.equal(await popup.$eval(markLabel + ' img', icon => getComputedStyle(icon).filter), 'none');
  await snapshot({ mark_type: 1 });
  await popup.waitForFunction(selector => document.querySelector(selector)?.textContent.trim() === 'Remove mark', {}, markLabel);
  assert.equal(await popup.$eval(markLabel + ' img', icon => getComputedStyle(icon).filter), 'grayscale(1)');
  await popup.waitForSelector('.workbench-toast--warning', { hidden: true });
  await popup.$eval(markLabel, button => {
    // The app still considers the Socket connected until its close event.
    const connection = window.voiceSignals.connection;
    connection.readyState = WebSocket.CLOSING;
    button.click();
    connection.readyState = WebSocket.OPEN;
  });
  await toast('warning', 'Disconnected');
  assert.deepEqual(await writes(), [[row.conversation_id, { marked: true }]], 'a false write does not submit an unmark');
  await pressOmniAction(popup, 'Remove mark');
  await toast('success', 'Conversation unmarked');
  await openOmniActions(popup);
  assert.equal(await popup.$eval(markLabel, button => button.textContent.trim()), 'Mark');
  await popup.keyboard.press('Escape');

  const beforeReconnect = await snapshots();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await until(async () => await snapshots() === beforeReconnect + 1, 'Socket reconnection requests the active snapshot');
  await snapshot({ marked: true });
  await openOmniActions(popup);
  assert.equal(await popup.$eval(markLabel, button => button.textContent.trim()), 'Remove mark');
  await popup.keyboard.press('Escape');
  await back();
  await popup.waitForSelector(star, { visible: true });
  await click('.workbench-tabs > button:nth-child(2)');
  await popup.waitForSelector('.conversation-list-scroll:not(.active-list) .conversation .mark-icon', { visible: true });
  assert.deepEqual(await writes(), [[row.conversation_id, { marked: true }], [row.conversation_id, { marked: false }]],
    'snapshots, reconnect and history do not replay either mark');
  console.log('Omni mark/unmark success and failure notices, snapshot authority in the card and chat, reconnect and independent history marks passed.');

  await popup.setViewport({ width: 256, height: 460 });
  await click('.notification-action');
  await popup.waitForSelector('.message-center', { visible: true });
  const sendNotice = (message, to = 'digital-omni', tenant = 'synthetic') => popup.evaluate(frame =>
    window.voiceSignals.connection.deliver(JSON.stringify(frame)), {
    message_type: 'notification', method: 'alert', to, tenant_id: tenant, message,
  });
  const sticky = { content: 'The platform needs your attention. Please review this notice before continuing.',
    level: 'warn', display: { targets: ['TOAST'], sticky: true } };
  await sendNotice(sticky);
  await toast('warning', sticky.content);
  assert.ok(await popup.$eval('.workbench-toast', node => {
    const bounds = node.getBoundingClientRect();
    const root = node.parentElement.getBoundingClientRect();
    const close = node.querySelector('button');
    const button = close.getBoundingClientRect();
    return Math.abs(bounds.top - root.top - 16) <= 1 && Math.abs(bounds.left + bounds.right - root.left - root.right) <= 1 &&
      bounds.left >= root.left + 15 && bounds.right <= root.right - 15 &&
      getComputedStyle(node).pointerEvents === 'none' &&
      close.contains(document.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2));
  }), 'toast is centered within the compact popup, wraps and leaves its dismiss button above the message center');
  if (process.env.NXLINK_TOAST_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_TOAST_SCREENSHOT });
  await sendNotice({ ...sticky, content: 'Other seat' }, 'other-agent');
  await sendNotice({ ...sticky, content: 'Other tenant' }, 'digital-omni', 'other-tenant');
  await sendNotice({ ...sticky, content: 'Center only', display: { targets: ['message_center'] } });
  await popup.waitForFunction(() => [...document.querySelectorAll('.message-center .notice-content')]
    .some(node => node.textContent.trim() === 'Center only'));
  await toast('warning', sticky.content);
  await popup.click('.workbench-toast button');
  await popup.waitForSelector('.workbench-toast', { hidden: true });
  await sendNotice({ message: 'Temporary platform alert', level: 'error', display: { targets: ['toast'], auto_close_seconds: 1 } });
  await toast('error', 'Temporary platform alert');
  assert.equal(await popup.$eval('.workbench-toast', node => node.getAttribute('role')), 'alert');
  assert.equal(await popup.$('.workbench-toast button'), null);
  await popup.waitForSelector('.workbench-toast', { hidden: true });
  await popup.evaluate(() => window.voiceSignals.connection.deliver(JSON.stringify({
    message_type: 'event', method: 'error', tenant_id: 'synthetic', to: 'digital-omni',
  })));
  await toast('error', 'The service is currently unavailable.');
  console.log('Omni global toast matches the compact layout, notification scope, severity, targeted routing, sticky dismissal and auto-close.');
}

async function checkConversationScroll(popup) {
  const requests = [];
  const rows = (kind, size) => Array.from({ length: size }, (_, index) => ({
    tenant_id: 'synthetic', conversation_id: `scroll-${kind}-${index}`, customer_id: `scroll-customer-${index}`,
    customer_name: `${kind} scroll fixture ${index + 1}`, channel: 'digital', sub_channel: 'webchat',
    skillset_id: '21', service_account: 'web', user_channel_id: `visitor-${index}`, last_active_time: Date.now() - index * 1000,
  }));
  const active = rows('Active', 18);
  const history = rows('History', 36);
  const digital = { conversationScroll: history };
  await mockPlatform(popup, requests, { digital });
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => {
    localStorage.setItem('iframe_token', 'digital-omni');
    localStorage.setItem('omniUiLocale', 'en-US');
  });
  await popup.reload();
  await popup.setViewport({ width: 320, height: 460 });
  await until(() => popup.evaluate(() => window.voiceSignals?.omni.some(row => row.method === 'get-current-conversations')),
    'scroll fixture socket logged in');

  const viewport = '.conversation-list-scroll';
  const emit = value => popup.evaluate(frame => window.voiceSignals.connection.deliver(JSON.stringify(frame)), value);
  const snapshot = conversations => emit({ method: 'pumpup', message_type: 'event', tenant_id: 'synthetic',
    message: { conversations } });
  const click = selector => popup.$eval(selector, button => button.click());
  const count = size => popup.waitForFunction((selector, size) =>
    document.querySelectorAll(selector + ' .conversation').length === size, {}, viewport, size);
  const setScroll = position => popup.$eval(viewport, (node, position) => {
    node.scrollTop = position;
    return node.scrollTop;
  }, position);
  const restore = position => popup.waitForFunction((selector, position) => {
    const node = document.querySelector(selector);
    return node && Math.abs(node.scrollTop - position) <= 1;
  }, { timeout: 5000 }, viewport, position).catch(async error => {
    const current = await popup.$eval(viewport, node => ({ top: node.scrollTop,
      max: node.scrollHeight - node.clientHeight })).catch(() => null);
    throw new Error(`Expected scroll position ${position}, observed ${JSON.stringify(current)}`, { cause: error });
  });
  const selectTab = tab => click('.workbench-tabs > button:nth-child(' + (tab === 'active' ? '1' : '2') + ')');
  async function openVisibleChat() {
    const name = await popup.$eval(viewport, node => {
      const frame = node.getBoundingClientRect();
      const row = [...node.querySelectorAll('.conversation')].find(button => {
        const bounds = button.getBoundingClientRect();
        return bounds.top >= frame.top && bounds.bottom <= frame.bottom;
      });
      if (!row) throw Error('Expected a fully visible conversation');
      const name = row.querySelector('strong').textContent.trim();
      row.click();
      return name;
    });
    await popup.waitForFunction(name => document.querySelector('.chat-customer strong')?.textContent.trim() === name, {}, name);
    return name;
  }
  const back = () => click('.chat-heading .workbench-back-button');
  const snapshotRequests = () => popup.evaluate(() => window.voiceSignals.omni
    .filter(frame => frame.method === 'get-current-conversations').length);
  const waitForReturnSnapshot = (before, action = 'returning to the active list') =>
    until(async () => await snapshotRequests() === before + 1, `${action} requests one snapshot`);
  const topRow = name => popup.waitForFunction(name => document.querySelector('.conversation-list-scroll .conversation strong')
    ?.textContent.trim() === name, {}, name);
  const historyPages = () => requests.filter(row => row.path.endsWith('/rq/conversation/history'))
    .map(row => Number(new URL(row.url).searchParams.get('page')));

  async function verifyActiveEntry(before, action, position, conversations, firstName) {
    await restore(position);
    await waitForReturnSnapshot(before, action);
    await snapshot(conversations);
    await topRow(firstName);
    await restore(position);
    assert.equal(await snapshotRequests(), before + 1, `${action} and its delayed response request only once`);
  }

  async function returnFromPage(page, root, position, conversations, firstName) {
    const before = await snapshotRequests();
    await click(`[data-navigation="${page}"]`);
    await popup.waitForSelector(root, { visible: true });
    assert.equal(await snapshotRequests(), before, `opening ${page} does not refresh active`);
    await popup.$eval('[data-navigation="workbench"]', button => { button.click(); button.click(); });
    await verifyActiveEntry(before, `returning from ${page}`, position, conversations, firstName);
  }

  await snapshot(active);
  await count(18);
  assert.equal(await popup.$(viewport + ' .load-more'), null, 'active snapshot has no pagination button');
  const historyTab = '.workbench-tabs > button:nth-child(2)';
  await popup.hover(historyTab);
  await popup.waitForFunction(selector =>
    getComputedStyle(document.querySelector(selector)).backgroundColor === 'rgba(0, 0, 0, 0)', {}, historyTab);
  const activeTop = await setScroll(365);
  assert.equal(activeTop, 365);
  await openVisibleChat();
  let before = await snapshotRequests();
  await popup.$eval('.chat-heading .workbench-back-button', button => { button.click(); button.click(); });
  await restore(activeTop);
  await waitForReturnSnapshot(before);
  const reordered = active.map((row, index) => ({ ...row, last_active_time: Date.now() + index * 1000 }));
  await snapshot(reordered);
  await topRow(active.at(-1).customer_name);
  await restore(activeTop);
  assert.equal(await snapshotRequests(), before + 1, 'a double click and the response do not add more requests');

  await openVisibleChat();
  before = await snapshotRequests();
  await back();
  await waitForReturnSnapshot(before);
  await restore(activeTop);
  const userTop = await setScroll(280);
  await snapshot(active);
  await topRow(active[0].customer_name);
  await restore(userTop);
  await setScroll(activeTop);

  const platformEvent = (method, fields = {}) => ({ method, message_type: 'event', tenant_id: 'synthetic',
    channel: 'digital', conversation_id: active[0].conversation_id, message: { role: 'visitor' }, ...fields });
  before = await snapshotRequests();
  await emit(platformEvent('contact-established', { tenant_id: 'other-tenant' }));
  await emit(platformEvent('member-join', { to: 'other-agent' }));
  await emit(platformEvent('member-exit', { message_type: 'response' }));
  await sleep(325);
  assert.equal(await snapshotRequests(), before, 'events outside the current tenant, recipient and event scope do not refresh');

  await emit(platformEvent('contact-established'));
  await sleep(85);
  await emit(platformEvent('member-join'));
  await sleep(85);
  await emit(platformEvent('member-exit'));
  await sleep(110);
  assert.equal(await snapshotRequests(), before, 'the refresh waits for the event burst to settle');
  await waitForReturnSnapshot(before, 'contact and membership event burst');
  await snapshot(reordered);
  await topRow(active.at(-1).customer_name);
  await restore(activeTop);
  await sleep(325);
  assert.equal(await snapshotRequests(), before + 1, 'the burst and its delayed snapshot yield one request');

  before = await snapshotRequests();
  await emit(platformEvent('agent-disconnected', { message: { role: 'agent', id: 'other-agent' } }));
  await emit(platformEvent('task-close', { conversation_id: undefined, message: { task_id: 'fixture-task' } }));
  await waitForReturnSnapshot(before, 'agent disconnect and callback close burst');
  await snapshot(active);
  await topRow(active[0].customer_name);
  await restore(activeTop);
  await sleep(325);
  assert.equal(await snapshotRequests(), before + 1, 'callback close shares the active snapshot scheduler');

  const snapshotFailure = viewport + ' .notice:first-child';
  const waitForSnapshotFailure = () => popup.waitForFunction(selector =>
    document.querySelector(selector)?.textContent.includes('Could not load active conversations'),
  { timeout: 11000 }, snapshotFailure);
  before = await snapshotRequests();
  const queuedRefresh = await popup.evaluate(async ({ queued, stale }) => {
    const { connection } = window.voiceSignals;
    const { setTimeout, clearTimeout } = window;
    const scheduled = new Set();
    const cleared = new Set();
    window.setTimeout = (callback, delay, ...args) => {
      const timer = setTimeout(callback, delay, ...args);
      if (delay === 250) scheduled.add(timer);
      return timer;
    };
    window.clearTimeout = timer => {
      if (scheduled.has(timer)) cleared.add(timer);
      clearTimeout(timer);
    };
    try {
      connection.deliver(JSON.stringify(queued));
      connection.close(1006);
      connection.deliver(JSON.stringify(stale));
      await Promise.resolve();
      return { scheduled: scheduled.size, cleared: cleared.size };
    } finally {
      Object.assign(window, { setTimeout, clearTimeout });
    }
  }, { queued: platformEvent('member-join'), stale: { method: 'pumpup', message_type: 'event',
    tenant_id: 'synthetic', message: { conversations: rows('Closed connection', 1) } } });
  assert.deepEqual(queuedRefresh, { scheduled: 1, cleared: 1 }, 'disconnect cancels the queued event refresh');
  await count(0);
  assert.equal(await snapshotRequests(), before, 'disconnect does not request a snapshot on the closed socket');
  await waitForReturnSnapshot(before, 'socket reconnect');
  await snapshot(reordered);
  await topRow(active.at(-1).customer_name);
  await restore(activeTop);
  await sleep(325);
  assert.equal(await snapshotRequests(), before + 1, 'only the new socket login requests a snapshot');

  before = await snapshotRequests();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  await count(0);
  await waitForReturnSnapshot(before, 'reconnect before a snapshot timeout');
  const requestedAt = await popup.evaluate(() => window.voiceSignals.omni
    .findLast(frame => frame.method === 'get-current-conversations').create_time);
  await waitForSnapshotFailure();
  assert.ok(Date.now() - requestedAt >= 7900, 'the snapshot failure is shown after the 8 second deadline');
  assert.equal(await snapshotRequests(), before + 1, 'a snapshot timeout waits for manual retry');

  await popup.evaluate(() => { window.voiceSignals.rejectNextSnapshot = true; });
  await click(snapshotFailure + ' .link');
  await waitForSnapshotFailure();
  assert.equal(await snapshotRequests(), before + 1, 'a failed socket write leaves the retry available');
  await popup.$eval(snapshotFailure + ' .link', button => { button.click(); button.click(); });
  await waitForReturnSnapshot(before + 1, 'manual retry');
  await popup.waitForFunction(selector => !document.querySelector(selector)?.textContent.includes('Could not load active conversations'),
    {}, snapshotFailure);
  await snapshot(active);
  await topRow(active[0].customer_name);
  await restore(activeTop);
  assert.equal(await snapshotRequests(), before + 2, 'the retry and successful response add only one request');
  console.log('Omni reconnect cancellation, one snapshot per new socket, 8-second timeout, manual retry and scroll restoration passed.');

  await selectTab('history');
  await count(20);
  const firstPageMax = await popup.$eval(viewport, node => node.scrollHeight - node.clientHeight);
  await click(viewport + ' .load-more');
  await count(36);
  const historyTop = await setScroll(firstPageMax + 500);
  assert.ok(historyTop > firstPageMax, 'history position needs the second page');
  await openVisibleChat();
  before = await snapshotRequests();
  await back();
  await restore(historyTop);
  assert.equal(await snapshotRequests(), before, 'returning to history requests no active snapshot');

  before = await snapshotRequests();
  await popup.$eval('.workbench-tabs > button:first-child', button => { button.click(); button.click(); });
  await verifyActiveEntry(before, 'switching from history to active', activeTop, reordered, active.at(-1).customer_name);
  await returnFromPage('customers', '.customers-page', activeTop, active, active[0].customer_name);
  await returnFromPage('settings', '.settings-page', activeTop, reordered, active.at(-1).customer_name);
  const bottom = await setScroll(await popup.$eval(viewport, node => node.scrollHeight - node.clientHeight));
  const endedName = await openVisibleChat();
  const ended = active.find(row => row.customer_name === endedName);
  before = await snapshotRequests();
  await emit({ method: 'conversation-ended', message_type: 'event', tenant_id: 'synthetic', channel: 'digital',
    conversation_id: ended.conversation_id, customer_id: ended.customer_id, message: { reason: 'finished' } });
  await emit(platformEvent('member-exit'));
  await count(17);
  await waitForReturnSnapshot(before);
  const temporaryPosition = await popup.$eval(viewport, node => ({ top: node.scrollTop,
    max: node.scrollHeight - node.clientHeight }));
  assert.ok(temporaryPosition.top <= temporaryPosition.max && temporaryPosition.max < bottom);
  const remaining = active.filter(row => row !== ended).concat(rows('Replacement', 1));
  await snapshot(remaining);
  await count(18);
  await restore(bottom).catch(error => {
    throw new Error(`${error.message}; before snapshot: ${JSON.stringify(temporaryPosition)}`, { cause: error });
  });
  assert.equal(await snapshotRequests(), before + 1, 'an automatic return and adjacent membership event share one request');
  await setScroll(activeTop);

  await selectTab('history');
  await count(36);
  await restore(historyTop);
  assert.deepEqual(historyPages(), [1, 2, 1, 2], 'reentering history reloads the pages needed to restore its position');
  before = await snapshotRequests();
  await click('[data-navigation="customers"]');
  await popup.waitForSelector('.customers-page', { visible: true });
  await click('[data-navigation="workbench"]');
  await popup.waitForSelector('.workbench-tabs > button:nth-child(2).chosen', { visible: true });
  await restore(historyTop);
  assert.equal(await snapshotRequests(), before, 'reopening the workbench on history does not request active');
  await selectTab('active');
  await restore(activeTop);
  await openVisibleChat();
  before = await snapshotRequests();
  await back();
  await waitForReturnSnapshot(before);
  await restore(activeTop);
  await snapshot(remaining.slice(0, 3));
  await count(3);
  assert.equal(await popup.$(viewport + ' .load-more'), null, 'three active rows still use the unpaginated snapshot');
  const shorterMax = await popup.$eval(viewport, node => node.scrollHeight - node.clientHeight);
  assert.ok(shorterMax < activeTop);
  await restore(shorterMax);

  await selectTab('history');
  await restore(historyTop);
  await click('.workbench-tabs .tab-actions button:first-child');
  await count(20);
  await restore(0);
  assert.deepEqual(historyPages(), [1, 2, 1, 2, 1, 2, 1], 'a new history sort starts on the first page');
  digital.shortHistoryPage = 3;
  await click('.workbench-tabs .tab-actions button:first-child');
  await count(23);
  assert.deepEqual(historyPages().slice(-2), [1, 2], 'a short first history page pulls the next page automatically');
  await click(viewport + ' .load-more');
  await count(36);
  assert.equal(historyPages().at(-1), 3, 'manual pagination continues from the last automatically loaded page');

  digital.shortHistoryPage = 0;
  digital.conversationScroll = history.map((item, index) => index >= 3 && index < 20
    ? { ...item, channel: 'voice', sub_channel: 'voice', direction: 'outbound' } : item);
  await click('.workbench-tabs .tab-actions button:first-child');
  await count(20);
  assert.equal(await popup.$$eval(viewport + ' .conversation-body > span', entries =>
    entries.filter(entry => entry.textContent.trim() === 'Outbound').length), 17);
  assert.equal(historyPages().at(-1), 1, 'the full mixed history page is displayed before offering the next page');
  console.log('Omni scoped platform event bursts, active navigation refresh, delayed snapshot and scroll restoration passed.');
}

async function checkDigitalWorkbench({ browser, popup, options, customer, matches, site }) {
  const conversation = {
    conversation_id: 'active-c', tenant_id: 'synthetic', customer_id: 'customer-1',
    customer_name: 'Active Customer', channel: 'digital,voice', sub_channel: 'webchat,voice',
    skillset_id: '21', service_account: 'web', user_channel_id: 'visitor-001'
  };
  const past = { ...conversation, conversation_id: 'history-c', customer_name: 'History Customer', channel: 'digital' };
  const requests = [];
  const archivedAt = Date.UTC(2026, 10, 27, 10, 26);
  const archived = { method: 'send', conversation_id: past.conversation_id, create_time: archivedAt };
  const settings = { digital: { history: past, preview: `${site}/flow-preview`, historyLayoutRows: [
    { ...archived, message_id: 'layout-event', method: 'member-join', message_type: 'event',
      message: { name: 'History Customer' } },
    { ...archived, create_time: archivedAt + 1000, message_id: 'layout-visitor', chat_type: '1',
      message_type: 'text', message: { text: 'Archived message' } },
    { ...archived, create_time: archivedAt + 2000, message_id: 'layout-survey', chat_type: '0',
      from_id: 'digital-omni', status: 'sent', message_type: 'text',
      message: { message_type: 'survey', survey_template_name: 'Customer support survey' } },
    { ...archived, create_time: archivedAt + 3000, message_id: 'layout-call', message_type: 'call-summary',
      message: { duration: 65 } },
    { ...archived, create_time: archivedAt + 4000, message_id: 'layout-unknown', chat_type: '1',
      message_type: 'unhandled-type', message: { text: 'Do not display as ordinary text' } },
  ] } };
  await mockPlatform(popup, requests, settings);
  await popup.evaluateOnNewDocument(installTestVoiceTransport);
  await popup.evaluate(() => localStorage.setItem('iframe_token', 'digital-omni'));
  await popup.reload();
  const socket = () => popup.evaluate(() => window.voiceSignals?.omni.some(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN'));
  await until(socket, 'digital-only logged in via Omni Socket');
  assert.ok(!requests.some(request => request.path.endsWith('/agents/register')));
  assert.equal(await popup.evaluate(() => window.voiceSignals.sip.length), 0);
  const fitsPopup = () => popup.evaluate(() => {
    const root = document.querySelector('[data-workbench="omni"]');
    return root.scrollWidth <= innerWidth && root.getBoundingClientRect().bottom <= innerHeight + 1;
  });
  await popup.setViewport({ width: 256, height: 460 });
  await popup.click('[data-navigation="customers"]');
  await popup.waitForSelector('.customer-card');
  assert.ok(await fitsPopup(), 'customer directory fits the supported compact viewport');
  await popup.locator('.customer-search input').fill('Synthetic');
  assert.deepEqual(await popup.$$eval('.customer-search button', buttons => buttons.map(button => getComputedStyle(button).color)),
    ['rgb(83, 109, 96)', 'rgb(8, 123, 82)']);
  if (process.env.NXLINK_SMOKE_CUSTOMER_SEARCH_SCREENSHOT) {
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_CUSTOMER_SEARCH_SCREENSHOT });
  }
  await popup.click('.customer-search button[type=submit]');
  await until(() => requests.some(row => row.path.endsWith('/customer/list') && row.body?.name === 'Synthetic'),
    'customer search submits the entered name');
  const searches = requests.filter(row => row.path.endsWith('/customer/list')).length;
  await popup.click('.customer-search .search-clear');
  await until(() => requests.filter(row => row.path.endsWith('/customer/list')).slice(searches)
    .some(row => row.body?.name === ''), 'clearing the search reloads the directory');
  await popup.waitForSelector('.customer-card');
  await popup.click('.customer-card');
  await popup.waitForSelector('.customer-detail dt');
  assert.equal(await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs.length), 2);
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[1].click());
  await popup.waitForSelector('.history .event');
  assert.equal(await popup.$eval('.history .event', node => node.textContent.trim()), 'Customer started the conversation');
  assert.ok(requests.some(row => row.path === '/gw/v1/omni/cs/transcripts' &&
    new URL(row.url).searchParams.get('customer_id') === 'customer-1'));
  assert.ok(await fitsPopup(), 'customer history fits the supported compact viewport');
  await until(() => popup.$eval('.detail-tabs', tabs => {
    const bounds = tabs.querySelector('.ant-tabs-nav-wrap').getBoundingClientRect();
    const labels = [...tabs.querySelectorAll('.ant-tabs-tab-btn')];
    const more = tabs.querySelector('.ant-tabs-nav-more');
    const selected = labels[1]?.getAttribute('aria-selected') === 'true' ? labels[1].getBoundingClientRect() : null;
    const ink = tabs.querySelector('.ant-tabs-ink-bar')?.getBoundingClientRect();
    return labels.length === 2 && selected && ink?.width > 0 &&
      Math.abs((ink.left + ink.right - selected.left - selected.right) / 2) <= 3 && labels.every(label => {
      const rect = label.getBoundingClientRect();
      return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && label.scrollWidth <= label.clientWidth + 1;
    }) && (!more || !more.getClientRects().length || getComputedStyle(more).visibility === 'hidden');
  }), 'both customer tabs and the active indicator are aligned at 256 px');
  if (process.env.NXLINK_SMOKE_CUSTOMER_COMPACT_SCREENSHOT) {
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_CUSTOMER_COMPACT_SCREENSHOT });
  }
  if (process.env.NXLINK_SMOKE_CUSTOMER_HISTORY_SCREENSHOT) {
    await popup.setViewport({ width: 320, height: 640 });
    await popup.$eval('.history .messages', node => { node.scrollTop = node.scrollHeight; });
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_CUSTOMER_HISTORY_SCREENSHOT });
    await popup.setViewport({ width: 256, height: 460 });
  }
  const customerHistoryLayout = await popup.$eval('.history', history => {
    const event = history.querySelector('.event');
    const timestamp = getComputedStyle(history.querySelector('.history-time'));
    const incoming = [...history.querySelectorAll('.message-row:not(.self)')].at(-1);
    const outbound = history.querySelector('.message-row.self');
    const leftAvatar = incoming.querySelector('.avatar').getBoundingClientRect();
    const rightAvatar = outbound.querySelector('.avatar').getBoundingClientRect();
    const left = incoming.querySelector('.bubble').getBoundingClientRect();
    const right = outbound.querySelector('.bubble').getBoundingClientRect();
    const box = history.querySelector('.messages > div').getBoundingClientRect();
    const tag = event.getBoundingClientRect();
    return { top: timestamp.paddingTop, bottom: timestamp.paddingBottom,
      centerOffset: Math.abs((box.left + box.right - tag.left - tag.right) / 2),
      leftAligned: Math.abs(leftAvatar.left - box.left) < 2 && left.left >= leftAvatar.right,
      rightAligned: Math.abs(rightAvatar.right - box.right) < 2 && right.right <= rightAvatar.left,
      direction: getComputedStyle(outbound).flexDirection };
  });
  assert.ok(customerHistoryLayout.top === '10px' && customerHistoryLayout.bottom === '10px' &&
    customerHistoryLayout.centerOffset < 2 && customerHistoryLayout.leftAligned && customerHistoryLayout.rightAligned &&
    customerHistoryLayout.direction === 'row-reverse', JSON.stringify(customerHistoryLayout));
  await popup.$eval('.history .messages', node => { node.scrollTop = 0; });
  await until(() => popup.$eval('.history', element => element.textContent.includes('Earlier customer transcript')),
    'customer history loads page two when scrolled to the top');
  assert.ok(requests.some(row => row.path === '/gw/v1/omni/cs/transcripts' &&
    new URL(row.url).searchParams.get('message_id') === 'customer-first-0'));
  assert.equal(await popup.$$eval('.history .history-item', rows => rows.length), 31);
  await popup.$$eval('.detail-tabs [role="tab"]', tabs => tabs[0].click());
  if (process.env.NXLINK_SMOKE_CUSTOMER_SCREENSHOT) {
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_CUSTOMER_SCREENSHOT });
  }
  await popup.click('.customer-header .workbench-back-button');
  await popup.waitForSelector('.customer-tabs [role="tab"]');
  await popup.$$eval('.customer-tabs [role="tab"]', tabs => tabs[1].click());
  await until(() => requests.some(row => row.path.endsWith('/customer/my_list')), 'My Customers uses its own scope');
  await popup.click('[data-navigation="settings"]');
  assert.ok(await fitsPopup(), 'settings fit the supported compact viewport');
  await popup.waitForSelector('[data-settings="general"]:not([disabled])');
  const optionsTarget = browser.waitForTarget(target => target !== options.target() && target.url() === options.url());
  await popup.click('[data-settings="extension"]');
  const launchedOptions = (await optionsTarget).page();
  await (await launchedOptions).close();
  await popup.bringToFront();

  if (process.env.NXLINK_SMOKE_SETTINGS_SCREENSHOT) {
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_SETTINGS_SCREENSHOT });
  }
  await popup.click('[data-settings="language"]');
  await popup.waitForSelector('.language-options input');
  let sessionCount = await popup.evaluate(() => window.voiceSignals.omni.filter(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN').length);
  await popup.click('.language-options label:nth-child(1)');
  await popup.click('.languages .save');
  await until(() => popup.evaluate(() => localStorage.getItem('omniUiLocale') === 'zh-CN'), 'Omni UI language is saved');
  await until(() => popup.evaluate(count => window.voiceSignals.omni.filter(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN').length > count, sessionCount), 'socket restarts in Chinese');
  sessionCount++;
  await popup.click('.language-options label:nth-child(2)');
  await popup.click('.languages .save');
  await until(() => popup.evaluate(count => localStorage.getItem('omniUiLocale') === 'en-US' &&
    window.voiceSignals.omni.filter(row => row.method === 'agent-status' &&
      row.message?.status === 'LOGGED_IN').length > count, sessionCount), 'socket restarts in English');
  await popup.click('[data-navigation="workbench"]');
  await popup.setViewport({ width: 320, height: 640 });

  const event = payload => popup.evaluate(frame => {
    window.voiceSignals.connection.deliver(JSON.stringify(frame));
  }, payload);
  await event({
    message_type: 'event', method: 'agent-status', tenant_id: 'synthetic',
    message: { agent_id: 'digital-omni', current_conversation: 1, max_conversation: 100 }
  });
  await until(() => popup.$eval('.capacity', el => el.textContent.includes('1 / 100')), 'capacity from agent status');
  await until(() => popup.$eval('.agent-card', el => el.textContent.includes('Digital skill')), 'agent skill group on the card');
  await popup.click('.mode-picker');
  await until(() => popup.evaluate(() => {
    const option = [...document.querySelectorAll('.ant-select-item-option')].find(row => row.textContent.trim() === 'Manual Ready');
    if (!option) return false;
    option.click();
    return true;
  }), 'manual-ready option');
  await until(() => requests.some(row => row.path.endsWith('/agents/me') && row.body?.work_mode === 'manual-in'),
    'work mode uses the iframe endpoint');
  await event({
    message_type: 'notification', method: 'alert', tenant_id: 'synthetic', to: 'another-agent',
    message_id: 'other-agent-notice', message: { content: 'Another agent notice' }
  });
  assert.equal(await popup.$('.notification-dot'), null);
  await event({
    message_type: 'notification', method: 'alert', tenant_id: 'synthetic',
    message_id: 'fixture-notice', message: { content: 'Synthetic workbench notice' }
  });
  await popup.waitForSelector('.notification-dot');
  await popup.click('.notification-action');
  await until(() => popup.$eval('.message-center', el => el.textContent.includes('Synthetic workbench notice')),
    'workbench message center renders the Socket notification');
  await popup.click('.message-center header button');
  await popup.waitForSelector('.message-center', { hidden: true });
  assert.equal(await popup.$('.notification-dot'), null);
  const newest = { ...conversation, conversation_id: 'sort-c', customer_name: 'Newer Customer', last_active_time: 2000 };
  const oldest = { ...conversation, last_active_time: 1000 };
  const activeNames = () => popup.$$eval('.conversation strong', rows => rows.map(row => row.textContent.trim()));
  await event({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [oldest, newest] }
  });
  await until(async () => (await activeNames()).join(',') === 'Newer Customer,Active Customer',
    'active conversations default to newest first');
  assert.ok(await popup.$$eval('.conversation', rows => rows.every(row => row.offsetHeight >= 67)),
    'list rows keep their iframe height with Ant Design Vue loaded');
  assert.equal(await popup.$('.entry-tabs'), null, 'idle workbench has no separate voice tab row');
  await popup.$eval('.tab-actions button:last-child', button => button.click());
  await popup.waitForSelector('.filter-sheet', { visible: true });
  const nameInput = '.filter-sheet input[placeholder="Enter customer name"]';
  await popup.focus(nameInput);
  const filterMetrics = () => popup.$eval(nameInput, input => {
    const style = getComputedStyle(input);
    const sheet = input.closest('.filter-sheet').getBoundingClientRect();
    const actions = input.closest('.filter-sheet').querySelector('footer').getBoundingClientRect();
    const buttons = input.closest('.filter-sheet').querySelectorAll('footer button');
    const center = input.getBoundingClientRect();
    return { outline: style.outlineStyle, border: style.borderTopColor, shadow: style.boxShadow,
      bottomGap: sheet.bottom - actions.bottom, footerInViewport: actions.bottom <= innerHeight,
      clickable: document.elementFromPoint(center.x + center.width / 2, center.y + center.height / 2) === input,
      widths: Array.from(buttons, button => button.offsetWidth) };
  });
  await until(async () => {
    const { outline, border, shadow, bottomGap, footerInViewport, clickable, widths } = await filterMetrics();
    return outline === 'none' && border === 'rgb(16, 169, 112)' && shadow.includes('16, 184, 121') &&
      bottomGap >= 14 && bottomGap <= 22 && footerInViewport && clickable && Math.abs(widths[0] - widths[1]) <= 1;
  }, 'filter uses green focus and two equal actions at the bottom', 3000).catch(async error => {
    if (process.env.NXLINK_SMOKE_FILTER_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_FILTER_SCREENSHOT });
    throw new Error(`${error.message} ${JSON.stringify(await filterMetrics())}`);
  });
  if (process.env.NXLINK_SMOKE_FILTER_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_FILTER_SCREENSHOT });
  await popup.click('.filter-sheet input[placeholder="Start date"]');
  await popup.waitForSelector('.omni-filter-dates .ant-picker-presets', { visible: true });
  await popup.$$eval('.omni-filter-dates .ant-picker-presets li', items =>
    items.find(item => item.textContent.trim() === 'Today').click());
  assert.match(await popup.$eval('.filter-sheet input[placeholder="Start date"]', input => input.value), /^\d{4}-\d{2}-\d{2}$/);
  await popup.$eval('.filter-sheet footer button:first-child', button => button.click());
  assert.equal(await popup.$eval('.filter-sheet input[placeholder="Start date"]', input => input.value), '');
  await popup.locator(nameInput).fill('Active Customer');
  await popup.$eval('.filter-sheet .apply-filter', button => button.click());
  await popup.waitForSelector('.filter-sheet', { hidden: true });
  assert.deepEqual(await activeNames(), ['Active Customer']);
  await popup.$eval('.tab-actions button:last-child', button => button.click());
  await popup.waitForSelector('.filter-sheet', { visible: true });
  await popup.$eval('.filter-sheet footer button:first-child', button => button.click());
  await popup.$eval('.filter-sheet .apply-filter', button => button.click());
  await popup.waitForSelector('.filter-sheet', { hidden: true });
  if (process.env.NXLINK_SMOKE_WORKBENCH_SCREENSHOT) {
    await popup.setViewport({ width: 320, height: 640 });
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_WORKBENCH_SCREENSHOT });
    await popup.setViewport({ width: 320, height: 640 });
  }
  const sortButton = '.workbench-tabs button[aria-pressed="false"]';
  await popup.waitForFunction(selector => {
    const button = document.querySelector(selector);
    if (!button) return false;
    const { x, y, width, height } = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  }, {}, sortButton);
  await popup.click(sortButton);
  await until(async () => (await activeNames()).join(',') === 'Active Customer,Newer Customer',
    'active sort flips the snapshot order');
  await event({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [conversation] }
  });
  await until(() => popup.$eval('.conversation strong', el => el.textContent.includes('Active Customer'))
    .catch(() => false), 'live active conversation');
  const callback = (name, predicate = () => true, page = customer) => matches(page, 'digitalConversation')
    .then(rows => rows.filter(row => row.data.content.event === name && predicate(row.data.content)));

  await customer.bringToFront();
  const message = {
    method: 'send', message_type: 'text', role: 'visitor', tenant_id: 'synthetic',
    conversation_id: 'active-c', customer_id: 'customer-1', channel: 'webchat', message_id: 'incoming-live',
    create_time: Date.now(), message: { text: 'Incoming message' }
  };
  await event(message);
  await until(async () => (await callback('titleAttention', body => body.data.active)).length === 1,
    'customer page title starts once');
  const other = await browser.newPage();
  await other.goto(site + '/workbench-other?page=D');
  await other.waitForSelector('.NXL_floating_button');
  await popup.click('.conversation');
  await popup.waitForSelector('.transcript .bubble');
  await until(async () => (await callback('titleAttention', body => !body.data.active)).length === 1,
    'title stop delivered to the original customer page');
  assert.equal((await callback('titleAttention', body => !body.data.active, other)).length, 0);
  await other.close();
  await customer.bringToFront();

  await event({ ...message, message_id: 'incoming-next', message: { text: 'Receive in transcript' } });
  await until(() => popup.$eval('.transcript', el => el.textContent.includes('Receive in transcript')),
    'live transcript receives message');

  const faqQueries = () => requests.filter(row => row.path === '/home/api/faq').map(row => new URL(row.url).searchParams);
  await popup.$eval('.compose button[aria-label="FAQ"]', button => button.click());
  await popup.waitForSelector('.faq-sheet .autocomplete-switch:not([disabled])');
  assert.equal(await popup.$eval('.faq-sheet .autocomplete-switch', button => button.getAttribute('aria-checked')), 'false');
  await popup.$eval('.faq-sheet .autocomplete-switch', button => button.click());
  await until(() => requests.some(row => row.path.endsWith('/digital/user-settings') &&
    row.body?.id === 'fixture-faq-settings' && row.body?.enable_faq_autocomplete === true), 'save FAQ smart input preference');
  await popup.locator('.faq-search-row input').fill('order');
  await popup.waitForSelector('.faq-sheet .entry-content');
  assert.ok(faqQueries().some(query => query.get('page_size') === '10' && query.get('content') === 'order' &&
    query.get('faq_status') === 'true'));
  await popup.$eval('.faq-sheet .filter-toggle', button => button.click());
  const selectFaqFilter = async (field, label) => {
    const select = `.faq-sheet .faq-field:nth-child(${field})`;
    const input = `${select} input[role="combobox"]`;
    if (field === 1) {
      await popup.focus(input);
      await popup.keyboard.press('ArrowDown');
    } else await popup.click(`${select} .ant-select-selector`);
    await popup.waitForSelector(`${select} input[aria-expanded="true"]`, { timeout: 5000 });
    await popup.waitForFunction(label => [...document.querySelectorAll('.ant-select-item-option-content')]
      .some(option => option.getClientRects().length && option.textContent.trim() === label), { timeout: 5000 }, label);
    assert.equal(await popup.$$eval('.ant-select-item-option-content', (options, label) => {
      const option = options.find(element => element.getClientRects().length && element.textContent.trim() === label);
      option?.click();
      return !!option;
    }, label), true);
    await popup.waitForSelector('.ant-select-item-option-content', { hidden: true });
  };
  await selectFaqFilter(1, 'English');
  await popup.waitForSelector('.faq-sheet .category-tabs');
  await popup.$eval('.faq-sheet .category-tabs label:last-child', label => label.click());
  await until(() => faqQueries().some(query => query.get('language_id') === '1' && query.get('group_id') === '2'),
    'FAQ group selection issues its own query');
  await popup.waitForSelector('.faq-sheet .entry-content');
  await selectFaqFilter(2, 'Common phrases');
  await until(() => faqQueries().some(query => query.get('language_id') === '1' && query.get('group_id') === '2' &&
    query.get('type') === '1' && query.get('content') === 'order'), 'FAQ search combines language, category, and type');
  await popup.$eval('.faq-sheet header button', button => button.click());
  await popup.locator('.compose textarea').fill('shipping');
  await popup.waitForSelector('.faq-suggestions .view');
  assert.ok(faqQueries().some(query => query.get('page_size') === '3' && query.get('content') === 'shipping'));
  await popup.$eval('.faq-suggestions .view', button => button.click());
  assert.equal(await popup.$eval('.faq-search-row input', input => input.value), 'shipping');
  await popup.waitForSelector('.faq-sheet .entry-content');
  const sentCount = () => popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'send').length);
  const sendsBeforeFaq = await sentCount();
  await popup.$eval('.faq-sheet .entry-content', button => button.click());
  await popup.waitForSelector('.faq-sheet', { hidden: true });
  assert.deepEqual(await popup.$eval('.compose textarea', input => [input.value, input === document.activeElement]),
    ['Your order ships tomorrow.', true]);
  assert.equal(await popup.$$eval('.attachment-list li', rows => rows.length), 1);
  assert.equal(await sentCount(), sendsBeforeFaq, 'selecting a FAQ populates a draft');
  await popup.$eval('.compose button[type="submit"]', button => button.click());
  await until(() => popup.evaluate(() => window.voiceSignals.omni.some(row => row.method === 'send' &&
    row.message?.text === 'Your order ships tomorrow.')), 'FAQ draft uses the normal composer');
  assert.deepEqual(await popup.evaluate(() => window.voiceSignals.omni.filter(row => row.method === 'send').slice(-2)
    .map(row => [row.message_type, row.message.media_id || row.message.text])), [
    ['image', 'faq-image-1'], ['text', 'Your order ships tomorrow.'],
  ]);
  await until(() => popup.$eval('.compose textarea', input => !input.value), 'FAQ draft is cleared after sending');
  console.log('Omni FAQ manual filters, personal suggestions, draft focus, and image-before-text send passed.');

  await popup.type('.compose textarea', 'Reply to visitor');
  await popup.click('.compose button[type="submit"]');
  const sent = await until(() => popup.evaluate(() => window.voiceSignals.omni.find(row =>
    row.method === 'send' && row.message?.text === 'Reply to visitor')), 'agent chat write');
  assert.equal(sent.channel, 'webchat');
  assert.equal(sent.message_id, sent.client_message_id);
  await event({ ...sent, status: 'sent' });
  await until(() => popup.$eval('.transcript', el => [...el.querySelectorAll('.bubble')]
    .filter(row => row.textContent.includes('Reply to visitor')).length === 1), 'echo is deduplicated');

  const sessions = () => popup.evaluate(() => window.voiceSignals.omni.filter(row =>
    row.method === 'agent-status' && row.message?.status === 'LOGGED_IN').length);
  const messageWrites = text => popup.evaluate(value => window.voiceSignals.omni.filter(row =>
    row.method === 'send' && row.message?.text === value), text);
  const messageBubbles = text => popup.$$eval('.transcript-row .bubble', (rows, value) => rows.filter(row =>
    row.textContent.trim() === value).map(row => row.closest('.transcript-row').querySelector('.delivery')?.textContent.trim()), text);
  const transcriptRequests = () => requests.filter(row => row.path.endsWith('/cs/transcripts/active-c'));
  const acceptedText = 'Submitted just before disconnect';
  const draftText = 'Unsent draft ready for retry';
  const input = '.compose textarea';
  const sendButton = '.compose button[type="submit"]';
  await popup.locator(input).fill(acceptedText);
  await popup.click(sendButton);
  const [accepted] = await until(async () => {
    const writes = await messageWrites(acceptedText);
    return writes.length === 1 && writes;
  }, 'one Socket write before disconnect with no echo');
  await until(async () => (await messageBubbles(acceptedText))[0] === 'Sending', 'pending outbound bubble');

  let releaseDraft;
  const draftGate = new Promise(resolve => { releaseDraft = resolve; });
  const realtime = { ...message, message_id: 'reconnect-realtime', create_time: Date.now() + 5000,
    message: { text: 'Realtime duplicate from catch-up' } };
  const stored = { ...accepted, message_id: 'persisted-before-disconnect', status: 'failed' };
  const gap = { ...message, message_id: 'reconnect-gap', create_time: Date.now() - 200,
    message: { text: 'Recovered beyond the latest transcript page' } };
  const recovered = { ...message, message_id: 'missed-during-reconnect', create_time: Date.now() + 2000,
    message: { text: 'Recovered after reconnect' } };
  const overlap = { ...message, message_id: 'stored-active-c', message: { text: 'Stored conversation text' } };
  const newer = Array.from({ length: 17 }, (_, index) => ({ ...message, message_id: 'reconnect-page-' + index,
    create_time: Date.now() + 2500 + index, message: { text: 'Recovered message ' + index } }));
  settings.digital.reconnect = { draftText, draftGate, failure: true,
    pages: { latest: [stored, recovered, ...newer, realtime], [stored.message_id]: [overlap, gap] } };

  await popup.locator(input).fill(draftText);
  await popup.click(sendButton);
  await until(() => requests.some(row => row.path.endsWith('/sensitive-words/check') && row.body?.content === draftText),
    'pre-send check is in flight before disconnect');
  const priorTranscripts = transcriptRequests().length;
  const priorSessions = await sessions();
  await popup.evaluate(() => window.voiceSignals.connection.close(1006));
  releaseDraft();
  assert.equal((await messageWrites(draftText)).length, 0, 'disconnect cancels the draft before its Socket write');
  assert.deepEqual(await messageBubbles(acceptedText), ['Sending'], 'disconnect supplies no false delivery result');
  await until(async () => await sessions() === priorSessions + 1, 'digital socket reconnect');
  await event({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [conversation] }
  });
  await until(() => transcriptRequests().length === priorTranscripts + 1, 'one automatic transcript recovery request');
  await event(realtime);
  await popup.waitForSelector('.transcript-retry', { visible: true, timeout: 6000 });
  assert.equal(await popup.$eval(input, node => node.value), draftText);
  assert.equal((await messageWrites(acceptedText)).length, 1, 'reconnect does not replay a previously accepted Socket write');
  assert.equal((await messageWrites(draftText)).length, 0, 'reconnect does not send the retained draft');

  settings.digital.reconnect.failure = false;
  await popup.$eval('.transcript-retry', button => { button.click(); button.click(); });
  await until(async () => (await messageBubbles('Recovered beyond the latest transcript page')).length === 1,
    'manual retry backfills beyond one page');
  assert.deepEqual(transcriptRequests().slice(priorTranscripts).map(row => new URL(row.url).searchParams.get('message_id')),
    ['', '', stored.message_id], 'retry starts at the head and follows the cursor to the previous transcript');
  assert.equal((await messageBubbles('Recovered after reconnect')).length, 1);
  await event(realtime);
  assert.equal((await messageBubbles('Realtime duplicate from catch-up')).length, 1, 'Socket/HTTP/repeated Socket render once');
  assert.deepEqual(await messageBubbles(acceptedText), ['Failed'], 'the stored status settles the one pending bubble');
  assert.equal((await messageWrites(acceptedText)).length, 1, 'confirmed history never triggers another outbound attempt');

  await popup.click(sendButton);
  const [retried] = await until(async () => {
    const writes = await messageWrites(draftText);
    return writes.length === 1 && writes;
  }, 'retained draft sends once after explicit retry');
  await event({ ...retried, status: 'sent' });
  await event({ ...retried, status: 'sent' });
  assert.deepEqual(await messageBubbles(draftText), ['Sent']);
  assert.equal((await messageWrites(draftText)).length, 1);
  delete settings.digital.reconnect;
  console.log('Omni transcript reconnect, cursor catch-up, deduplication, pending message confirmation and one explicit draft retry passed.');

  await openOmniInfo(popup);
  await until(() => popup.$eval('.customer-profile', el => el.textContent.includes('Synthetic Customer'))
    .catch(() => false), 'authorized customer profile');
  assert.equal(await popup.$('.customer-profile .anticon-edit'), null);
  assert.equal(await popup.$eval('.customer-profile .field-edit-value', node => node.textContent.trim()), 'Synthetic Customer');
  const requestsForActiveSnapshot = () => popup.evaluate(() => window.voiceSignals.omni
    .filter(frame => frame.method === 'get-current-conversations').length);
  const snapshotCountBeforeCustomerWrite = await requestsForActiveSnapshot();
  const customerWrites = () => requests.filter(request => request.path.endsWith('/updateCustomerForChat') &&
    request.body?.full_name === 'Updated Customer');
  settings.digital.customerWriteFailure = true;
  await popup.click('.customer-profile .field-edit-value');
  await popup.locator('.customer-profile .field-editor input').fill('Updated Customer');
  await popup.focus(infoClose);
  await popup.waitForSelector('.customer-profile .field-editor p.error[role="alert"]', { visible: true });
  assert.equal(customerWrites().length, 1, 'failed customer write reaches the platform');
  assert.equal(await requestsForActiveSnapshot(), snapshotCountBeforeCustomerWrite, 'failed write requests no snapshot');
  assert.equal(await popup.$eval('.customer-profile .field-editor input', input => input.value), 'Updated Customer');
  settings.digital.customerWriteFailure = false;
  assert.equal(await popup.$('.customer-profile .field-editor button[type="submit"]'), null);
  await popup.$eval('.customer-profile .inline-retry', button => button.click());
  await popup.waitForSelector('.customer-profile .field-editor', { hidden: true });
  assert.equal(customerWrites().length, 2, 'the retry writes once');
  await until(async () => await requestsForActiveSnapshot() === snapshotCountBeforeCustomerWrite + 1,
    'customer write success requests exactly one active snapshot');
  assert.equal(await popup.$eval('.customer-profile .field-edit-value', node => node.textContent.trim()), 'Updated Customer');

  const customerSnapshot = name => event({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [{ ...conversation, customer_name: name }] } });
  const customerHeading = () => popup.$eval('.chat-customer strong', node => node.textContent.trim());
  await customerSnapshot(conversation.customer_name);
  await closeOmniInfo(popup);
  await popup.$eval('.chat-heading .workbench-back-button', button => button.click());
  await popup.waitForSelector('.conversation');
  assert.deepEqual(await activeNames(), [conversation.customer_name], 'old platform name wins over the CDP edit');
  await popup.$eval('.conversation', button => button.click());
  await popup.waitForSelector('.chat-customer strong');
  const platformCustomerName = 'Platform returned customer name';
  await customerSnapshot(platformCustomerName);
  assert.equal(await customerHeading(), conversation.customer_name, 'the open chat keeps its original title');
  await popup.$eval('.chat-heading .workbench-back-button', button => button.click());
  await popup.waitForSelector('.conversation');
  assert.deepEqual(await activeNames(), [platformCustomerName], 'the active list uses only the platform snapshot name');
  await popup.$eval('.conversation', button => button.click());
  await popup.waitForSelector('.chat-customer strong');
  assert.equal(await customerHeading(), platformCustomerName, 'opening the refreshed list item uses its title');
  assert.equal(await requestsForActiveSnapshot(), snapshotCountBeforeCustomerWrite + 3,
    'one customer-save request and two independent returns to the active list');
  console.log('Omni chat customer save failure sends no refresh, the retry requests one snapshot, and only the active list adopts its name until reopening.');

  await openOmniInfo(popup, 'Summary');
  await popup.waitForSelector('#conversation-summary-input:not([disabled])');
  const remarks = () => popup.evaluate(() => window.voiceSignals.omni.filter(frame =>
    frame.method === 'update-agent-cdr' && Object.hasOwn(frame.message.cdr.attributes, 'remark')));
  const remark = 'Customer confirmed the result.';
  await popup.evaluate(() => { window.voiceSignals.rejectNextRemark = true; });
  await popup.locator('#conversation-summary-input').fill(remark);
  await popup.focus(infoClose);
  await popup.waitForSelector('.conversation-details .notice.error button', { visible: true });
  assert.equal((await remarks()).length, 0);
  assert.equal((await callback('summary')).length, 0, 'rejected summary write emits no callback');
  assert.equal(await popup.$eval('#conversation-summary-input', node => node.value), remark);
  await popup.click('.conversation-details .notice.error button');
  const [summaryWrite] = await until(async () => {
    const rows = await remarks();
    return rows.length === 1 && rows;
  }, 'summary retry writes its original draft');
  assert.equal(summaryWrite.message.cdr.attributes.remark, remark);
  assert.equal(summaryWrite.conversation_id, 'active-c');
  assert.equal((await callback('summary')).length, 0, 'socket write alone emits no summary callback');
  await popup.$eval('.chat-heading .workbench-back-button', button => button.click());
  await event({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [newest, conversation] }
  });
  const openByName = name => popup.$$eval('.conversation', (rows, name) =>
    rows.find(row => row.querySelector('strong')?.textContent.trim() === name)?.click(), name);
  const headingHas = name => popup.$eval('.chat-customer', (node, name) =>
    node.textContent.includes(name), name).catch(() => false);
  await until(async () => (await activeNames()).includes('Newer Customer'), 'second conversation available');
  await openByName('Newer Customer');
  await until(() => headingHas('Newer Customer'), 'switch conversation');
  // Exercise misleading responses and duplicate echoes without prescribing a platform receipt format.
  await event({ ...summaryWrite, message_type: 'response', status: 'error' });
  await event({ ...summaryWrite, message_type: 'response', status: 'success', tenant_id: 'different-team' });
  await event({ ...summaryWrite, message_type: 'response', status: 'success' });
  await event(summaryWrite);
  await event(summaryWrite);
  await popup.$eval('.chat-heading .workbench-back-button', button => button.click());
  await openByName('Active Customer');
  await until(() => headingHas('Active Customer'), 'reopen original conversation');
  await openOmniInfo(popup, 'Summary');
  await popup.click('#conversation-tags-input');
  await popup.waitForSelector('.ant-select-item-option-content', { visible: true });
  await popup.click('.ant-select-item-option-content');
  await popup.focus(infoClose);
  await until(async () => (await callback('tagsChanged', body => body.data.added?.[0]?.id === 'tag-1')).length === 1,
    'tag delta callback includes real ID');
  assert.equal((await callback('summary')).length, 0, 'duplicate echoes after a conversation switch emit no callback');

  await closeOmniInfo(popup);
  const selectTransferOption = async (selector, label) => {
    await popup.waitForSelector(`${selector}:not([disabled])`);
    await popup.focus(selector);
    await popup.keyboard.press('ArrowDown');
    await until(() => popup.$$eval('.ant-select-item-option-content', (items, label) => {
      const choice = items.find(item => item.getClientRects().length && item.textContent.trim() === label);
      choice?.click();
      return !!choice;
    }, label), 'digital transfer destination ' + label);
  };
  const transfers = () => popup.evaluate(() => window.voiceSignals.omni.filter(row =>
    row.method === 'contact-control' && row.channel === 'digital' && row.message.command === 'TRANSFER'));
  const transferViewport = popup.viewport();
  await popup.setViewport({ width: 256, height: 460 });
  for (const toAgent of [false, true]) {
    await pressOmniAction(popup, 'Transfer');
    await popup.waitForSelector('.transfer-panel .transfer-fields .ant-select', { visible: true });
    assert.ok(await popup.$eval('.transfer-panel', panel => {
      const controls = [...panel.querySelectorAll('.transfer-fields .ant-select')];
      const footer = panel.querySelector('footer');
      const bounds = footer.getBoundingClientRect();
      return controls.length === 2 && controls.every(control => control.clientWidth > 160 &&
        control.clientWidth === controls[0].clientWidth) &&
        panel.scrollWidth <= panel.clientWidth + 1 && bounds.bottom <= innerHeight + 1;
    }), 'digital transfer fields and footer fit the narrow dialog');
    await selectTransferOption('#iframe-transfer-skillset', 'Digital transfer team');
    if (toAgent) await selectTransferOption('#iframe-transfer-agent', 'Transfer Agent');
    await popup.waitForSelector('.transfer-panel .confirm:not([disabled])');
    await popup.$eval('.transfer-panel .confirm', button => button.click());
    await popup.waitForSelector('.transfer-panel', { hidden: true });
  }
  await popup.setViewport(transferViewport);
  assert.deepEqual((await transfers()).map(row => [row.conversation_id, row.message.destination_type,
    row.message.destination]), [['active-c', 'SKILLSET', '31'], ['active-c', 'AGENT', 'transfer-user']]);
  assert.ok(requests.some(row => row.path.endsWith('/agents') && new URL(row.url).searchParams.get('state') === 'ready'));
  await event({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [
    { ...conversation, satisfaction_digital_mode: 'manual', satisfaction_digital_id: 'survey-manual' },
  ] } });
  await pressOmniAction(popup, 'Satisfaction Survey');
  await popup.waitForSelector('.survey-message a');
  await popup.waitForFunction(() => document.querySelector('.survey-message img')?.naturalWidth > 0);
  const surveyHref = await popup.$eval('.survey-message a', node => node.href);
  assert.match(surveyHref, /^https:\/\/[^/]+\/#\/omni\/satisfaction-survey\?survey_template_id=survey-manual&k=fixture-survey-key&lang=en-US$/);
  await event({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic', message: { conversations: [
    { ...conversation, satisfaction_digital_mode: 'auto', satisfaction_digital_id: 'survey-auto' },
  ] } });
  await openOmniActions(popup);
  assert.equal(await popup.$$eval('.omni-actions-drawer.ant-drawer-open .action-grid button', buttons =>
    buttons.some(button => button.textContent.trim() === 'Satisfaction Survey')), false);
  await popup.$eval('.omni-actions-drawer.ant-drawer-open header button', button => button.click());

  const ended = {
    method: 'conversation-ended', message_type: 'event', tenant_id: 'synthetic',
    conversation_id: 'active-c', customer_id: 'customer-1', message: { reason: 'finished' }
  };
  await event({ ...ended, channel: 'voice' });
  await sleep(180);
  assert.equal((await callback('ended')).length, 0);
  await popup.bringToFront();
  await pressOmniAction(popup, 'End Conversation');
  await popup.waitForSelector('#iframe-end-remark', { visible: true, timeout: 5000 });
  await popup.focus('#iframe-end-remark');
  await popup.$eval('#iframe-end-remark', input => input.select());
  await popup.keyboard.press('Backspace');
  assert.equal(await popup.$eval('#iframe-end-remark', input => input.value), '');
  await popup.focus('.confirm-panel .confirm');
  assert.equal(await popup.$eval('.confirm-panel .confirm', button =>
    button === document.activeElement && !button.disabled), true);
  await popup.keyboard.press('Space');
  await until(() => popup.evaluate(() => window.voiceSignals.omni.some(row =>
    row.method === 'agent-exit' && row.conversation_id === 'active-c' && row.message.remark === '')),
    'end request includes the empty remark');
  assert.equal((await remarks()).length, 1, 'ending with an empty remark does not overwrite the earlier edit');
  assert.equal((await callback('ended')).length, 0);
  const surveySequence = await popup.evaluate(() => window.voiceSignals.omni.filter(row => row.conversation_id === 'active-c' &&
    (row.method === 'agent-exit' || row.message?.message_type === 'survey')));
  assert.deepEqual(surveySequence.map(row => row.message.survey_template_id || row.method), ['survey-manual', 'survey-auto', 'agent-exit']);
  assert.ok(surveySequence[2].create_time - surveySequence[1].create_time >= 300);
  console.log('Omni digital transfer and manual/automatic satisfaction survey ordering passed.');
  await event({ ...ended, channel: 'digital' });
  await event({ ...ended, channel: 'digital' });
  await until(async () => (await callback('ended')).length === 1, 'digital session ended only once');
  assert.deepEqual((await callback('ended'))[0].data.content.data, { reason: 'finished' });
  assert.equal((await callback('summary')).length, 0, 'duplicate end events do not confirm summary persistence');
  console.log('Omni summary writes and retry passed; duplicate echoes and conversation switches emit no summary callback.');

  await popup.waitForSelector('.workbench-tabs');
  const email = {
    ...conversation, conversation_id: 'email-c', customer_name: 'Mail Customer',
    channel: 'digital', sub_channel: 'email', service_account: 'agent@example.invalid',
    primary_contact: 'visitor@example.invalid'
  };
  await event({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [email] }
  });
  await until(() => popup.$eval('.conversation strong', el => el.textContent.includes('Mail Customer'))
    .catch(() => false), 'email conversation');
  await popup.click('.conversation');
  await popup.waitForSelector('.email-summary');
  await popup.$eval('.email-summary', button => button.click());
  await until(() => popup.$$eval('.ant-modal', modals => modals.some(modal =>
    modal.getClientRects().length && modal.textContent.includes('Full incoming email body'))), 'email detail opens and hydrates its message');
  assert.ok(requests.some(request => request.path.endsWith('/email/messages/incoming-email-1') &&
    request.url.includes('tenant_id=synthetic')));
  await popup.$eval('.email-detail-reply', button => button.click());
  await popup.waitForSelector('.email-composer .email-contenteditable');
  await popup.locator('.email-composer .email-subject').fill('Test reply');
  await focusEmailReplyStart(popup);
  await popup.keyboard.type('Email reply body');
  await popup.$eval('.email-composer button[type="submit"]', button => button.click());
  const emailSent = await until(() => popup.evaluate(() => window.voiceSignals.omni.find(row =>
    row.method === 'send' && row.message?.id === 'fixture-email-1')), 'email write after record creation');
  const emailRecord = requests.find(request => request.path.endsWith('/email/messages'));
  assert.match(emailRecord?.body?.text_body, /Email reply body[\s\S]*Full incoming email body/);
  assert.deepEqual(emailSent.message, {
    id: 'fixture-email-1', subject: 'Test reply',
    from: { name: null, address: 'agent@example.invalid' }, to: [{ name: null, address: 'visitor@example.invalid' }],
    cc: [], type: 'email'
  });
  await until(() => popup.$eval('.transcript', el => el.textContent.includes('Email reply body')), 'email local echo');
  await popup.click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');

  const whatsapp = {
    ...conversation, conversation_id: 'whatsapp-c', customer_name: 'WhatsApp Customer',
    channel: 'digital', sub_channel: 'whatsapp', service_account: '12025550177', waba_id: 'fixture-waba'
  };
  await event({
    message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [whatsapp] }
  });
  await until(() => popup.$eval('.conversation strong', el => el.textContent.includes('WhatsApp Customer'))
    .catch(() => false), 'WhatsApp conversation');
  await popup.click('.conversation');
  await until(() => popup.$eval('.transcript .template-message', el => el.textContent.includes('Stored template {{1}}'))
    .catch(() => false), 'stored template renders its components');
  const previewClick = label => popup.$$eval('.flow-preview-entry', (buttons, label) => {
    const button = buttons.find(item => item.textContent.trim() === label);
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }, label);
  const flowRequests = () => requests.filter(row => row.path.includes('/flows/'));
  const closeFlow = async () => {
    assert.equal(await popup.$$eval('.flow-preview-actions button', buttons => {
      const visible = buttons.find(button => button.getClientRects().length);
      visible?.click();
      return !!visible;
    }), true);
    await popup.waitForFunction(() => [...document.querySelectorAll('.iframe-flow-preview-modal')]
      .every(dialog => !dialog.getClientRects().length));
  };
  const sentBeforePreview = await popup.evaluate(() => window.voiceSignals.omni.filter(frame => frame.method === 'send').length);
  assert.equal(await previewClick('Missing Flow'), false);
  assert.equal(flowRequests().length, 0);
  assert.equal(await previewClick('Template Flow'), true);
  await popup.waitForSelector('.flow-preview-failed[role="alert"]');
  assert.equal(await popup.$('.flow-preview-frame iframe'), null);
  await popup.$eval('.flow-preview-failed button', button => button.click());
  const previewFrame = await popup.waitForSelector('.flow-preview-frame iframe');
  const previewDocument = await previewFrame.contentFrame();
  await previewDocument.waitForSelector('h1');
  assert.match(await previewFrame.evaluate(node => node.sandbox.value), /^allow-scripts allow-forms allow-same-origin$/);
  assert.equal(await popup.$eval('.flow-preview-actions a', node => node.rel), 'noopener noreferrer');
  await closeFlow();
  await popup.waitForSelector('.flow-preview-frame iframe', { hidden: true });
  assert.equal(await previewClick('Interactive Flow'), true);
  await popup.waitForSelector('.flow-preview-frame iframe');
  await closeFlow();
  assert.deepEqual(flowRequests().map(row => row.path), [
    '/home/api/flows/fixture-template/preview', '/home/api/flows/fixture-template/preview', '/home/api/flows/fixture-interactive/preview',
  ]);
  assert.ok(flowRequests().every(row => row.token === 'digital-omni' && row.body === null));
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.filter(frame => frame.method === 'send').length), sentBeforePreview);
  await popup.type('.compose .whatsapp-format-content', 'Keep this draft');
  await popup.click('.compose button[aria-label="Send template"]');
  await popup.waitForSelector('.template-panel .entry-content');
  assert.deepEqual(await popup.$$eval('.template-panel .entry-content strong', rows => rows.map(row => row.textContent)),
    ['Follow up']);
  const catalogRequests = () => requests.filter(row => row.path.endsWith('/whatsapp-templates'))
    .map(row => new URL(row.url).searchParams);
  assert.ok(catalogRequests().some(query => query.get('waba_id') === 'fixture-waba' &&
    query.get('phone') === '12025550177' && query.get('status') === '2'));
  await popup.locator('input.template-search-input').fill('Follow');
  await until(() => catalogRequests().some(query => query.get('name') === 'Follow'), 'template name filter');
  await popup.click('.template-panel .language-select');
  await popup.waitForSelector('.ant-select-item-option-content', { visible: true });
  await popup.click('.ant-select-item-option-content');
  await until(() => catalogRequests().some(query => query.get('name') === 'Follow' && query.get('language') === 'en'),
    'template language filter');
  await popup.waitForSelector('.ant-select-item-option-content', { hidden: true });
  await popup.waitForSelector('.template-panel .entry-content');
  await popup.click('.template-panel .entry-content');
  await until(() => popup.$eval('.template-panel .preview-card', el => el.textContent.includes('Full follow-up {{1}}') &&
    el.textContent.includes('Account update') && el.textContent.includes('Support team') && el.textContent.includes('Confirm'))
    .catch(() => false), 'template detail preview');
  const compactComposer = () => popup.evaluate(() => {
    const input = document.querySelector('.compose .whatsapp-format-content').getBoundingClientRect();
    const send = document.querySelector('.compose button[type="submit"]').getBoundingClientRect();
    const sheet = document.querySelector('.template-sheet').getBoundingClientRect();
    const transcript = document.querySelector('.transcript-region').getBoundingClientRect();
    const compose = document.querySelector('.compose').getBoundingClientRect();
    return input.right <= send.left && input.bottom >= send.top && compose.bottom <= innerHeight + 1 &&
      sheet.height > 0 && sheet.top >= transcript.top - 1 && sheet.bottom <= compose.top;
  });
  assert.ok(await compactComposer(), 'template panel leaves the composer visible in the extension popup');
  await popup.setViewport({ width: 320, height: 480 });
  await until(compactComposer, 'template panel stays above the composer in the 320 px viewport');
  if (process.env.NXLINK_SMOKE_TEMPLATE_SCREENSHOT) {
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_TEMPLATE_SCREENSHOT });
  }
  await popup.setViewport({ width: 256, height: 460 });
  await until(compactComposer, 'template panel stays above the composer in the 256 px viewport');
  await popup.setViewport({ width: 320, height: 640 });
  await popup.waitForSelector('.template-panel .preview-send:not([disabled])');
  const windowReads = () => requests.filter(row => row.path.includes('/whatsapps/12025550177/sessions')).length;
  const readsBeforeTemplate = windowReads();
  await popup.focus('.template-panel .preview-send');
  await popup.keyboard.press('Space');
  const templateSent = await until(() => popup.evaluate(() => window.voiceSignals.omni.find(row =>
    row.method === 'send' && row.message_type === 'template')), 'WhatsApp template sends through Omni Socket');
  assert.equal(templateSent.channel, 'whatsapp');
  assert.equal(templateSent.conversation_id, 'whatsapp-c');
  assert.deepEqual(templateSent.message, { text: 'Full follow-up {{1}}', business_id: 'fixture-waba', template_id: 'fixture-meta' });
  assert.equal(await popup.$eval('.compose .whatsapp-format-content', input => input.textContent.replace(/\u200B/g, '')),
    'Keep this draft');
  assert.equal(windowReads(), readsBeforeTemplate, 'template send bypasses the reply-window check');
  await popup.waitForSelector('.template-panel', { hidden: true });
  await until(() => popup.$eval('.transcript', el => el.textContent.includes('Full follow-up {{1}}') &&
    el.textContent.includes('Support team')), 'template echo preserves preview components');
  await popup.click('.chat-heading button:first-child');
  await popup.waitForSelector('.workbench-tabs');

  const surveyFailure = { ...conversation, conversation_id: 'survey-failure-c', customer_name: 'Survey failure customer',
    satisfaction_digital_mode: 'auto', satisfaction_digital_id: 'survey-error' };
  await event({ message_type: 'event', method: 'pumpup', tenant_id: 'synthetic',
    message: { conversations: [surveyFailure] } });
  await until(() => popup.$eval('.conversation strong', node => node.textContent.includes('Survey failure customer')),
    'automatic survey failure conversation is listed');
  await popup.$eval('.conversation', button => button.click());
  await pressOmniAction(popup, 'End Conversation');
  await popup.waitForSelector('.confirm-panel .confirm:not([disabled])');
  await popup.$eval('.confirm-panel .confirm', button => button.click());
  await until(() => popup.evaluate(() => window.voiceSignals.omni.some(row =>
    row.conversation_id === 'survey-failure-c' && row.method === 'agent-exit')), 'automatic survey link failure still ends the conversation');
  assert.ok(requests.some(row => row.path.endsWith('/survey-links') && row.body?.survey_template_id === 'survey-error'));
  assert.equal(await popup.evaluate(() => window.voiceSignals.omni.some(row => row.conversation_id === 'survey-failure-c' &&
    row.message?.message_type === 'survey')), false);
  console.log('Omni end-conversation still submits after survey link failure.');
  await popup.$eval('.chat-heading button:first-child', button => button.click());
  await popup.waitForSelector('.workbench-tabs');
  await popup.click('.workbench-tabs button:nth-child(2)');
  await until(() => popup.$eval('.conversation strong', el => el.textContent.includes('History Customer'))
    .catch(() => false), 'history API renders a row');
  assert.ok(requests.some(row => row.path.endsWith('/conversation/history') &&
    new URL(row.url).searchParams.get('sort') === 'asc'), 'the same sort is sent to the history API');
  await popup.click('.conversation');
  await until(() => popup.$eval('.transcript', el => el.textContent.includes('Archived message')),
    'historical transcript');
  const alignment = await popup.$$eval('.transcript-row', rows => rows.map(row => {
    const label = row.querySelector('.message-avatar')?.textContent.trim() || '';
    const bubble = row.querySelector('.bubble');
    const avatar = row.querySelector('.message-avatar');
    const side = bubble && avatar ? (avatar.getBoundingClientRect().x < bubble.getBoundingClientRect().x ? 'left' : 'right') : '';
    const time = row.querySelector('time').getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    return { label, side, text: bubble?.textContent.trim().replace(/\s+/g, ' ') || '', color: bubble && getComputedStyle(bubble).backgroundColor,
      centered: Math.abs(time.x + time.width / 2 - bounds.x - bounds.width / 2) < 2 };
  }));
  assert.deepEqual(alignment.map(({ label, side }) => [label, side]), [['', ''], ['H', 'left'], ['Me', 'right'], ['M', 'right'], ['H', 'left']]);
  assert.ok(alignment.every(row => row.centered), 'each message timestamp is centered');
  assert.deepEqual(alignment.slice(1, 3).map(row => row.color), ['rgb(213, 228, 250)', 'rgb(255, 255, 255)']);
  assert.match(alignment[2].text, /Satisfaction Survey.*Customer support survey/);
  assert.match(alignment[3].text, /Call Duration.*00:01:05/);
  assert.equal(alignment[4].text, 'This message type is not yet supported');
  if (process.env.NXLINK_SMOKE_CHAT_SCREENSHOT) await popup.screenshot({ path: process.env.NXLINK_SMOKE_CHAT_SCREENSHOT });
  assert.equal(await popup.$('.compose'), null);
  assert.equal(await popup.$('.session-more'), null, 'historical conversation hides active actions');
  assert.equal(await popup.$('.pane-tabs'), null, 'chat has no inline detail tabs');
  const historyTranscript = await popup.$('.transcript');
  await openOmniInfo(popup);
  await popup.waitForSelector('.customer-profile dt');
  assert.deepEqual(await popup.$$eval(infoDrawer + ' [role="tab"]', tabs =>
    tabs.map(tab => [tab.textContent.trim(), tab.getAttribute('aria-selected')])),
    [['Customer', 'true'], ['Summary', 'false']]);
  assert.equal(await historyTranscript.evaluate(node => node.isConnected && node.closest('.chat-content').inert), true);
  if (process.env.NXLINK_SMOKE_INFO_SCREENSHOT) {
    await popup.waitForFunction(selector => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect && Math.abs(innerWidth - rect.right) <= 1;
    }, {}, infoDrawer + ' .context-info');
    await popup.screenshot({ path: process.env.NXLINK_SMOKE_INFO_SCREENSHOT });
  }
  await closeOmniInfo(popup);
  assert.equal(await historyTranscript.evaluate(node => node.isConnected && !node.closest('.chat-content').inert), true);
  await popup.waitForSelector('.transcript .bubble');
  console.log('Omni digital-only mode, live and history, text and email echo, WhatsApp templates, customer update and supported callbacks passed.');
  // Chrome can freeze the options renderer while another window is active.
  await options.bringToFront();
  await options.reload();
  await until(() => options.evaluate(() => !!document.querySelector('[data-options="omni"]')),
    'Omni browser options');
  const visible = await options.evaluate(() => ({
    controls: [...document.querySelectorAll('[data-options="omni"] nav button')].map(button => button.textContent.trim()),
    expected: ['extendedTitle', 'calloutTitle'].map(key => chrome.i18n.getMessage(key)),
    hasDomain: !!document.querySelector('[data-options="omni"] input[id$="_domainFlagUrl"]'),
  }));
  assert.deepEqual(visible.controls, visible.expected);
  assert.equal(visible.hasDomain, true);
  console.log('Omni browser options selected with general and web dialing controls.');
}

async function run() {
  let browser;
  try {
    await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve));
    const site = 'http://127.0.0.1:' + fixture.address().port;
    browser = await puppeteer.launch({
      executablePath: process.env.CHROME_BIN ||
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      headless: !headful,
      userDataDir: profile,
      pipe: true,
      defaultViewport: null,
      enableExtensions: true,
      args: ['--no-first-run', '--no-proxy-server', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
    });
    const extensionId = await browser.installExtension(dist);
    const extension = 'chrome-extension://' + extensionId;
    const openCustomer = async (path, name) => {
      const page = await browser.newPage();
      await page.goto(site + path + '?page=' + name);
      await page.waitForSelector('.NXL_floating_button');
      return page;
    };
    const records = page => page.evaluate(() => window.customerFixture.callbacks);
    const matches = (page, kind) => records(page).then(rows => rows.filter(row =>
      row.data.nxlinkType === kind || row.data.type === kind));
    const post = (page, data) => page.evaluate(data => window.customerFixture.post(data), data);
    const popupUrl = extension + '/popup.html';
    const options = await browser.newPage();
    await mockPlatform(options, [], {});
    await options.goto(extension + '/options.html');
    assert.ok(await options.$('#app *'), 'options renders');
    await until(() => options.evaluate(async () =>
      Boolean((await chrome.storage.local.get('extendedOption')).extendedOption)),
      'default options installed by Worker');
    const a = await openCustomer('/crm', 'A');
    const b = await openCustomer('/other', 'B');
    await b.bringToFront();
    await b.click('.NXL_floating_button');
    const popupTarget = await browser.waitForTarget(target => target.url().startsWith(popupUrl));
    const popup = await popupTarget.page();
    await popup.waitForSelector('.mobile-box-login');
    const runtime = data => popup.evaluate(async data => {
      try {
        return await chrome.runtime.sendMessage(data);
      } catch (_) {
        // Legacy fire-and-forget messages can close the response channel.
      }
    }, data);
    const setOptions = patch => popup.evaluate(async patch => {
      const { extendedOption } = await chrome.storage.local.get('extendedOption');
      for (const [key, value] of Object.entries(patch)) Object.assign(extendedOption[key], value);
      await chrome.storage.local.set({ extendedOption });
    }, patch);
    const business = message => runtime({
      active: 'toWebMessage', messageType: message.nxlinkType, message
    });
    const popupWindow = await popup.evaluate(async () => {
      const window = await chrome.windows.getCurrent();
      return {
        id: window.id, width: window.width, height: window.height,
        innerWidth, innerHeight, type: window.type
      };
    });
    assert.equal(popupWindow.type, 'popup');
    assert.equal(popupWindow.width, 350);
    assert.equal(popupWindow.height, 550);
    console.log('Popup dimensions:', popupWindow);

    await setOptions({ extendedConfig: { domainFlagUrl: '/crm' } });
    await a.bringToFront();
    await sleep(150);
    await b.bringToFront();
    await sleep(150);
    const sample = [
      {
        nxlinkType: 'login', content: {
          email: 'agent@example.invalid', sipNum: '1001',
          groupNo: '2001', numbers: '12025550100'
        }
      },
      { nxlinkType: 'agentExists', content: { code: 1 } },
      { nxlinkType: 'dialStatus', content: { code: 4 } },
      { nxlinkType: 'agentStatus', content: { code: 1 } },
      {
        nxlinkType: 'dialStatus', content: {
          code: 0, callId: 'synthetic-call',
          orderId: 'synthetic-order', direction: 1, caller: '12025550100',
          callee: '12025550101', params: '{"case":"extension-fixture"}',
          callStartTimestamp: 1700000000000, other: ''
        }
      },
      { nxlinkType: 'dialStatus', content: { code: 2, callId: 'synthetic-call' } },
      { nxlinkType: 'dialStatus', content: { code: 5, callId: 'synthetic-call' } },
      { nxlinkType: 'customizedHangupCode', content: { code: 2 } },
      { nxlinkType: 'loginstatus' }, { nxlinkType: 'logout' }, { nxlinkType: 'tokenInvalid' }
    ];
    for (const message of sample) {
      // Yield for each forwarding hop so the synthetic sequence stays observable.
      void business(message);
      await until(async () => (await records(a)).find(row =>
        JSON.stringify(row.data) === JSON.stringify(message)), 'callback ' + JSON.stringify(message));
    }
    assert.deepEqual((await records(a)).map(row => row.data), sample);
    assert.equal((await records(b)).length, 0);

    const screen = Object.fromEntries(['dr', 'sip', 'ivr'].map(key => [
      key, site + '/' + key + '?test={{callerNumber}}&missing={{undefinedValue}}'
    ]));
    const info = {
      callId: 'synthetic-inbound', callerNumber: '+1 2025550100',
      url: screen.sip, ivrWebCallbackUrl: screen.ivr
    };
    const screenPopup = data => runtime({ active: 'openUserCMR', info: data });
    await setOptions({ callbackConfig: { enable: false, drUrl: screen.dr } });
    void screenPopup(info);
    await sleep(200);
    assert.ok(browser.targets().every(target => !target.url().startsWith(site + '/dr?')));
    for (const [kind, drUrl, url] of [['dr', screen.dr, screen.sip],
    ['sip', '', screen.sip], ['ivr', '', '']]) {
      await setOptions({ callbackConfig: { enable: true, drUrl } });
      void screenPopup({ ...info, url });
      const opened = await browser.waitForTarget(target =>
        target.url() === site + '/' + kind + '?test=%2B1%202025550100&missing=');
      await (await opened.page()).close();
      await b.bringToFront();
    }

    await b.reload();
    await b.waitForSelector('.NXL_floating_button');
    const windowControl = (id, change) => options.evaluate(
      ({ id, change }) => chrome.windows.update(id, change), { id, change });
    await windowControl(popupWindow.id, { state: 'minimized' });
    assert.equal((await matches(b, 'extensionClose')).length, 0);
    await windowControl(popupWindow.id, { state: 'normal' });
    await b.bringToFront();
    assert.equal((await matches(b, 'extensionClose')).length, 0);

    await options.evaluate(id => chrome.windows.remove(id), popupWindow.id);
    await until(async () => (await matches(b, 'extensionClose')).length === 1, 'close to B');
    assert.deepEqual((await matches(b, 'extensionClose'))[0].data, { type: 'extensionClose' });
    assert.equal((await matches(a, 'extensionClose')).length, 0);
    await b.click('.NXL_floating_button');
    const reopenedTarget = await browser.waitForTarget(target =>
      target !== popupTarget && target.url().startsWith(popupUrl));
    const reopened = await reopenedTarget.page();
    await reopened.waitForSelector('.mobile-box-login');

    if (baseline) {
      await post(b, { type: 'login', message: { type: 'invalid-init', content: {} } });
      await until(async () => (await records(b)).some(row => row.data.test === 'Received'),
        'legacy immediate login transport acknowledgement');
    } else {
      await reopened.evaluate(async () => {
        const { extendedOption } = await chrome.storage.local.get('extendedOption');
        extendedOption.extendedConfig.domainFlagUrl = '';
        await chrome.storage.local.set({ extendedOption });
      });
      await b.bringToFront();
      const loginPopup = await checkLoginPaths({ browser, popup: reopened, popupUrl, options, customer: b, post, matches });
      if (!voice && !voiceLifecycle && !agentDirectory && !voiceAcw && !digital && !conversationScroll && !conversationMarks && !loginOnly && !mfa && !omniSettings && !workMode && !callbacks && !translation && !customerPermissions && !customerActions &&
          !emailEditor && !smsChannels && !assistant && !whatsappComposer && !whatsappCalling && !whatsappTranscript && !richMessages && !viberMessages &&
          !carouselMessages && !audioMessages && !conversationContext && !whatsappWindow && !composerShortcuts &&
          !composerChords && !composerFiles && !faqDirect && !readReceipts && !attachmentDownloads && !imagePreview && !chatBackground &&
          !hostAcknowledgements && !hostButton && !hostAgentStatus && !hostEmailLogin && !hostLoginOut &&
          !hostCallAck && !hostDialStatus && !hostWorkerResume && !hostVoiceConfig && !notificationCenter && !omniLocales) await checkLegacyVoice({
        browser, popup: loginPopup, popupUrl, options,
        customer: b, post, matches, site
      });
      if (mfa) await checkPasswordMfa(loginPopup, b, post);
      if (voice) await checkOmniVoice({ browser, popup: loginPopup, options, customer: b, post, matches, site });
      if (voiceLifecycle) await checkVoiceLifecycle({ browser, popup: loginPopup, popupUrl, options, customer: b, post, matches });
      if (agentDirectory) await checkAgentDirectory(loginPopup);
      if (voiceAcw) await checkVoiceAcw(loginPopup);
      if (digital) await checkDigitalWorkbench({ browser, popup: loginPopup, options, customer: b, matches, site });
      if (conversationScroll) await checkConversationScroll(loginPopup);
      if (conversationMarks) await checkConversationMarks(loginPopup);
      if (notificationCenter) await checkNotificationCenter({ popup: loginPopup, profile });
      if (omniLocales) await checkOmniLocales({ browser, popup: loginPopup, options, customer: b, popupUrl });
      if (customerPermissions) await checkConversationCustomerPermissions(loginPopup);
      if (customerActions) await checkCustomerActions(loginPopup);
      if (omniSettings) await checkOmniSettings({ popup: loginPopup, customer: b, matches, post });
      if (workMode) await checkWorkMode({ browser, popup: loginPopup, popupUrl, options, customer: b });
      if (callbacks || hostVoiceConfig) await checkCallbackTasks(loginPopup,
        hostVoiceConfig ? { customer: b, other: a, post, matches } : undefined);
      if (translation) await checkConversationTranslation(loginPopup);
      if (assistant) await checkAssistant({ popup: loginPopup, customer: b, matches });
      if (emailEditor) await checkRichEmail(loginPopup);
      if (smsChannels) await checkSmsChannels(loginPopup);
      if (whatsappCalling) await checkWhatsappCalling(loginPopup, b, matches);
      if (whatsappTranscript) await checkWhatsappTranscript(loginPopup);
      if (richMessages) await checkRichMessages(loginPopup);
      if (viberMessages) await checkViberMessages(loginPopup);
      if (carouselMessages) await checkCarouselMessages(loginPopup, site);
      if (audioMessages) await checkAudioMessages(loginPopup);
      if (conversationContext) await checkConversationContext(loginPopup);
      if (whatsappWindow) await checkWhatsappWindow(loginPopup);
      if (composerShortcuts) await checkComposerShortcuts(loginPopup);
      if (composerChords) await checkComposerChords(loginPopup);
      if (composerFiles) await checkComposerFiles(loginPopup);
      if (faqDirect) await checkFaqDirect(loginPopup);
      if (readReceipts) await checkReadReceipts(loginPopup);
      if (attachmentDownloads) await checkAttachmentDownloads(loginPopup);
      if (imagePreview) await checkImagePreview(loginPopup);
      if (chatBackground) await checkChatBackground({ popup: loginPopup, customer: b, inactive: a, post, site });
      if (hostAcknowledgements) await checkHostAcknowledgements({ popup: loginPopup, customer: b, nonRecipient: a, post, matches });
      if (hostButton) await checkHostButton({ popup: loginPopup, customer: b, other: a, post, site });
      if (hostAgentStatus) await checkHostAgentStatus({ popup: loginPopup, customer: b, other: a, options, post, matches });
      if (hostCallAck) await checkHostCallAck({ popup: loginPopup, customer: b, other: a, post, matches });
      if (hostDialStatus) await checkHostDialStatus({ popup: loginPopup, customer: b, post, matches });
      if (hostWorkerResume) await checkHostWorkerResume({ browser, popup: loginPopup, popupUrl, options, customer: b, other: a, post, matches });
      if (hostEmailLogin || hostLoginOut) await checkHostLogout({
        popup: loginPopup, customer: b, other: a, post, matches, ordinary: hostLoginOut
      });
      if (whatsappComposer) await checkWhatsappComposer({ browser, popup: loginPopup, options, customer: b, popupUrl });
    }
    console.log('Forwarded callbacks per recipient:', JSON.stringify({
      A: (await records(a)).map(row => row.data),
      B: (await records(b)).map(row => row.data)
    }));
    console.log('Browser shell, callback routing, popup variable/URL priority, close and reopen passed.');
  } finally {
    const browserProcess = browser?.process();
    try {
      if (browser) await browser.close();
    } finally {
      // Release the debugger and logging pipes even when Chrome exits without closing them.
      for (const stream of browserProcess?.stdio || []) stream?.destroy();
      await new Promise(resolve => fixture.close(resolve));
      rmSync(profile, { recursive: true, force: true });
    }
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
