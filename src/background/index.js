import { normalizeOmniWebNumber } from '../iframe/omni/webNumber.mjs';
import { buildOmniPopupUrl } from '../iframe/omni/screenPopup.mjs';
import { isSerializedAcknowledgement } from '../iframe/omni/bridge/acknowledgements.mjs';
import { parseAgentStatusCode } from '../iframe/omni/bridge/agentStatus.mjs';

/* ————————————————全局变量———————————————— */
let isUseMic = null
let tabIds = []
let pendingCall = null
let pendingLogin = null
let openingPopup = null
const openingSso = new Map()
let pageInfo = null
let theLastFocusTab = null
const omniStartupTimeout = 20000
let omniPopupQueue = Promise.resolve()
let omniPopupClaims = new Map()
let digitalRouting = Promise.resolve()
const titleRecipients = new Map()
const replyTypes = new Set([
  'agentExists', 'dialStatus', 'agentStatus', 'logout', 'tokenInvalid',
  'loginstatus', 'login', 'customizedHangupCode'
])

// 后续改成缓存
/* ————————————————全局变量—End——————————————— */

/* ————————————————初始化———————————————— */

chrome.runtime.onInstalled.addListener(async() => {
  // 右键添加扩展
  chrome.contextMenus.create({
    id: "NXLink",
    title: "Make a Call",
    contexts: ["selection"] // 在所有上下文中显示，包括页面和链接
  });
  const { extendedOption } = await chrome.storage.local.get('extendedOption');
  if (!extendedOption) initializeOptions()
});
chrome.action.onClicked.addListener(async(tabValue) => {
  void createPopup().catch(() => {})
})

/* ————————————————初始—End——————————————— */

/* ————————————————接收消息———————————————— */

chrome.runtime.onMessage.addListener((data, sender, sendResponse) => {
  if (!data?.active) return;
  const popup = isPopupPage(sender);
  let task;
  switch (data.active) {
    case 'loginPopupLoaded':
      if (popup) task = loginLoaded(sender.tab.windowId);
      break;
    case 'workbenchReady':
      if (popup) task = workbenchReady(sender.tab.windowId);
      break;
    case 'omniHostLogoutConfirmed':
    case 'resetWorkbench':
      if (popup) {
        resetStartup(sender.tab.windowId, data.keepLogin);
        queueDigital(() => clearTitleAttention(sender.tab.windowId));
        if (data.active === 'omniHostLogoutConfirmed') task = forwardHostLogout(data.source);
      }
      break;
    case 'startSso':
      if (popup) task = startSso(data.url, sender.tab.windowId, data.attemptId);
      break;
    case 'cancelSso':
      if (popup) task = cancelSso(sender.tab.windowId, data.attemptId);
      break;
    case 'getTabId':
      if (sender.tab) {
        tabs(sender);
        sendResponse(sender);
      }
      break;
    case 'mediaDevices':
      isUseMic = data.status;
      CacheManager.setStorage('isUseMic', data.status);
      CacheManager.setStorage('fullDomain', data.fullDomain);
      break;
    case 'webToBackground_Login': {
      const info = sender.tab && normalizeInit(data.data);
      if (info) void queueLogin(info).catch(() => {});
      break;
    }
    case 'callOut': {
      const info = sender.tab && normalizeCall(data.data);
      if (info) void queueCall(info, sender, data.numberEntry, data.fromPage, data.hostCallDocumentKey).catch(() => {});
      break;
    }
    case 'getOmniHostAppearance':
      if (popup) task = getOmniHostAppearance();
      break;
    case 'omniHostAppearanceChanged':
      if (sender.frameId === 0 && sender.tab?.active && isWebTab(sender.tab)) task = notifyOmniHostAppearance();
      break;
    case 'clickOmniHostButton':
      if (popup) task = clickOmniHostButton(data, sender.tab.windowId);
      break;
    case 'verifyCallSource':
      if (popup) task = callSourceExists(data.source);
      break;
    case 'normalizeOmniHostNumber':
      if (popup) task = normalizeOmniHostNumber(data, sender.tab.windowId);
      break;
    case 'hangupConfig':
      if (sender.tab && data.data?.type === 'hangupConfig' && data.data.content) {
        void forwardHangup(data.data, data.fromPage).catch(() => {});
      }
      break;
    case 'omniHostChangeAgentStatus':
      if (sender.id === chrome.runtime.id && sender.frameId === 0 && isWebTab(sender.tab) &&
          parseAgentStatusCode(data.code) !== null) {
        task = forwardOmniHostCommand({ active: 'omniHostChangeAgentStatus', code: data.code }, sender);
      }
      break;
    case 'omniHostLoginOut':
    case 'omniHostToEmailLogin':
      if (sender.id === chrome.runtime.id && sender.frameId === 0 && isWebTab(sender.tab) &&
          (data.active !== 'omniHostLoginOut' || sender.documentId)) {
        task = forwardOmniHostCommand({ active: data.active }, sender);
      }
      break;
    case 'omniHostCallAck': {
      const { source, content } = data;
      if (popup && Number.isInteger(source?.tabId) && source.documentId &&
          content && Object.hasOwn(content, 'manualCallUid')) {
        task = sendToTab(source.tabId, {
          active: 'omniHostCallAck', content: { manualCallUid: content.manualCallUid },
        }, { documentId: source.documentId });
      }
      break;
    }
    case 'omniHostDialProgress':
      if (popup) task = forwardOmniHostDialProgress(data, sender.tab.windowId);
      break;
    case 'omniHostAgentStatusConfirmed':
      if (popup) task = forwardConfirmedOmniStatus(data, sender.tab.windowId);
      break;
    case 'omniHostAcknowledgement':
      if (sender.id === chrome.runtime.id && sender.frameId === 0 && isWebTab(sender.tab) &&
          isSerializedAcknowledgement(data.receipt)) {
        task = forwardOmniAcknowledgement(data, sender);
      }
      break;
    case 'toWebMessage':
      if (popup && replyTypes.has(data.messageType)) task = forwardBusiness(data);
      if (popup && data.messageType === 'digitalConversation') {
        task = queueDigital(() => routeDigital(data, sender.tab.windowId));
      }
      break;
    case 'openUserCMR':
      if (popup) openUserCMRBack(data);
      break;
    case 'openOmniScreenPopup':
      if (popup) {
        task = omniPopupQueue.then(() => openOmniScreenPopup(data, sender.tab.windowId));
        omniPopupQueue = task.catch(() => {});
      }
      break;
    case 'openPopup':
      void createPopup().catch(() => {});
      break;
    case 'openConfig':
      openNewTab('options.html');
      break;
  }
  if (task) {
    task.then(sendResponse, () => sendResponse(undefined));
    return true;
  }
});

function isPopupPage(sender) {
  return sender.tab && sender.url?.split(/[?#]/)[0] === chrome.runtime.getURL('popup.html');
}

function normalizeInit(info) {
  const content = info?.type === 'init' && info.content;
  if (!content || typeof content !== 'object' || Array.isArray(content)) return;
  let loginMethod = content.loginMethod;
  if (loginMethod === '0' || loginMethod === '1') loginMethod = Number(loginMethod);
  if (loginMethod == null || loginMethod === 1 ||
      (loginMethod === 0 && typeof content.email === 'string' && content.email.trim() &&
        typeof content.password === 'string' && content.password)) {
    return { ...info, content: { ...content, loginMethod } };
  }
}

function normalizeCall(info) {
  if (info?.type !== 'callOut') return;
  const callee = info?.content?.callee;
  if (typeof callee === 'string' && callee.trim()) return info;
  if (Number.isSafeInteger(callee) && callee >= 0) {
    return { ...info, content: { ...info.content, callee: String(callee) } };
  }
}

function sendToPopup(windowId, data) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage({ ...data, windowId }, reply => {
      if (chrome.runtime.lastError) resolve(undefined);
      else resolve(reply);
    });
  });
}

function sendToTab(id, data, options = {}) {
  return new Promise(resolve => {
    chrome.tabs.sendMessage(id, data, options, reply => {
      if (chrome.runtime.lastError) resolve(undefined);
      else resolve(reply);
    });
  });
}

async function activeOmniHostTab() {
  const window = await chrome.windows.getLastFocused({ windowTypes: ['normal'], populate: true });
  const tab = window?.tabs?.find(item => item.active);
  if (isWebTab(tab) && tab.status === 'complete') return tab;
}

async function getOmniHostAppearance() {
  const tab = await activeOmniHostTab();
  if (!tab) return;
  const appearance = await sendToTab(tab.id, { active: 'getOmniHostAppearance' }, { frameId: 0 });
  if (appearance && (await activeOmniHostTab())?.id === tab.id) return { ...appearance, tabId: tab.id };
}

async function clickOmniHostButton({ scope, tabId, revision }, windowId) {
  if (!scope || !Number.isInteger(tabId) || typeof revision !== 'string' || !revision || revision.length > 43) return false;
  const state = await sendToPopup(windowId, { active: 'getWorkbenchState' });
  if (!state?.ready || state.architecture !== 'omni' || state.scope !== scope) return false;
  return await sendToTab(tabId, { active: 'clickOmniHostButton', revision }, { frameId: 0 }) === true;
}

async function notifyOmniHostAppearance(hostChanged = false) {
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (popupWindow && !popupWindow.closed) {
    await sendToPopup(popupWindow.id, { active: 'omniHostAppearanceChanged', hostChanged });
  }
}

async function businessTarget() {
  await restoreTabRouting();
  const { extendedOption } = await chrome.storage.local.get('extendedOption');
  return extendedOption?.extendedConfig?.domainFlagUrl && theLastFocusTab ?
    theLastFocusTab : pageInfo;
}

async function forwardBusiness(data) {
  const target = await businessTarget();
  if (target?.id != null) await sendToTab(target.id, data);
}

function queueDigital(action) {
  const task = digitalRouting.then(action);
  digitalRouting = task.catch(() => {});
  return task;
}

const titleKey = windowId => `omniTitleRecipient:${windowId}`;

async function getTitleRecipient(windowId) {
  if (!chrome.storage.session) return titleRecipients.get(windowId);
  const key = titleKey(windowId);
  return (await chrome.storage.session.get(key))[key];
}

async function setTitleRecipient(windowId, record) {
  if (record) titleRecipients.set(windowId, record);
  else titleRecipients.delete(windowId);
  if (!chrome.storage.session) return;
  const key = titleKey(windowId);
  if (record) await chrome.storage.session.set({ [key]: record });
  else await chrome.storage.session.remove(key);
}

async function clearTitleAttention(windowId, scope, message) {
  const recipient = await getTitleRecipient(windowId);
  if (!recipient || (scope && recipient.scope !== scope)) return;
  await setTitleRecipient(windowId, null);
  const content = message?.content ||
    { event: 'titleAttention', occurredAt: Date.now(), data: { active: false } };
  await sendToTab(recipient.tabId, {
    active: 'toWebMessage', messageType: 'digitalConversation',
    message: { nxlinkType: 'digitalConversation', content },
  });
}

async function routeDigital(data, windowId) {
  const { scope, message } = data;
  const content = message?.content;
  if (message?.nxlinkType !== 'digitalConversation' || !scope ||
      !['titleAttention', 'ended', 'tagsChanged', 'summary'].includes(content?.event)) return;
  const title = content.event === 'titleAttention';
  if (title && content.data?.active === false) {
    await clearTitleAttention(windowId, scope, message);
    return;
  }
  if (title && content.data?.active !== true) return;
  const current = async () => {
    const state = await sendToPopup(windowId, { active: 'getWorkbenchState' });
    return state?.ready && state.architecture === 'omni' && state.scope === scope;
  };
  if (!await current()) return;
  const target = await businessTarget();
  if (target?.id == null) return;
  if (title) {
    const previous = await getTitleRecipient(windowId);
    if (previous?.tabId === target.id && previous.scope === scope) return;
    if (previous) await clearTitleAttention(windowId);
    // Store the recipient before posting so a subsequent close can always stop the title.
    await setTitleRecipient(windowId, { tabId: target.id, scope });
  }
  const received = await current() && await sendToTab(target.id, data);
  if (title && received !== true) await setTitleRecipient(windowId, null);
}

async function queueLogin(info) {
  const job = { info };
  pendingLogin = job;
  const window = await createPopup();
  if (pendingLogin !== job) return;
  job.windowId = window.id;
  const reply = await sendToPopup(window.id, { active: 'BackToPop_Login', info });
  if (reply?.received && pendingLogin === job) pendingLogin = null;
}

function takeLogin(windowId) {
  const job = pendingLogin;
  if (!job || (job.windowId != null && job.windowId !== windowId)) return;
  pendingLogin = null;
  return job.info;
}

async function loginLoaded(windowId) {
  const init = takeLogin(windowId);
  await restoreTabRouting();
  return { init, pageInfo };
}

async function workbenchReady(windowId) {
  takeLogin(windowId);
  void flushCall(windowId).catch(() => {});
  await restoreTabRouting();
  return { pageInfo };
}

function resetStartup(windowId, keepLogin = false) {
  if (pendingCall && (pendingCall.windowId == null || pendingCall.windowId === windowId)) pendingCall = null;
  if (!keepLogin && pendingLogin &&
      (pendingLogin.windowId == null || pendingLogin.windowId === windowId)) pendingLogin = null;
}

async function queueCall(info, sender, numberEntry, fromPage = true, hostCallDocumentKey) {
  const requestedAt = Date.now();
  const job = {
    info, numberEntry: numberEntry === 'page', fromPage,
    source: { tabId: sender.tab.id, url: sender.tab.url, documentId: sender.documentId, hostCallDocumentKey },
    requestedAt, expiresAt: requestedAt + omniStartupTimeout,
  };
  pendingCall = job;
  const window = await createPopup();
  if (pendingCall !== job) return;
  job.windowId = window.id;
  await flushCall(window.id);
}

async function callSourceExists(source) {
  if (!source || source.tabId == null) return false;
  const tab = await chrome.tabs.get(source.tabId).catch(() => null);
  if (!tab || tab.url !== source.url) return false;
  if (!source.documentId && !source.hostCallDocumentKey) return true;
  const recipient = source.documentId ? { documentId: source.documentId } : { frameId: 0 };
  return (await sendToTab(source.tabId, { active: 'checkStartupSource',
    hostCallDocumentKey: source.documentId ? undefined : source.hostCallDocumentKey,
  }, recipient)) === true;
}

async function flushCall(windowId) {
  const job = pendingCall;
  if (!job || job.windowId !== windowId || job.delivering) return;
  const state = await sendToPopup(windowId, { active: 'getWorkbenchState' });
  if (pendingCall !== job || job.delivering || !state) return;
  if (job.scope && job.scope !== state.scope) {
    pendingCall = null;
    return;
  }
  if (!state.ready && !state.restored) job.waitedForFreshLogin = true;
  job.scope = state.scope;
  if (!state.ready) return;
  job.delivering = true;
  try {
    if (!state.token || (!state.restored && (job.waitedForFreshLogin || job.requestedAt < state.readyAt))) return;
    if (state.architecture === 'legacy') {
      const info = await normalizeLegacyCall(job.info, state);
      if (pendingCall === job) {
        await sendToPopup(windowId, { active: 'BackToPop_Call', scope: state.scope, info });
      }
      return;
    }
    if (state.architecture !== 'omni' || !job.fromPage || job.expiresAt <= Date.now() ||
        !await callSourceExists(job.source) || pendingCall !== job) return;
    const info = job.numberEntry ? {
      ...job.info, content: await normalizeNumber(job.info.content, state),
    } : job.info;
    if (!await callSourceExists(job.source) || pendingCall !== job || job.expiresAt <= Date.now()) return;
    await sendToPopup(windowId, {
      active: 'BackToPop_Call', scope: state.scope, info,
      source: job.source, expiresAt: job.expiresAt, numberEntry: job.numberEntry,
    });
  } finally {
    if (pendingCall === job) pendingCall = null;
  }
}

function normalizeNumber(content, state) {
  return normalizeOmniWebNumber(content,
    number => fetchCode(state.origin, number),
    () => fetchCountryCode(state.origin, state.token));
}

async function normalizeOmniHostNumber(data, windowId) {
  if (typeof data.content?.callee !== 'string' || data.content.callee.length > 512) return;
  const state = await sendToPopup(windowId, { active: 'getWorkbenchState' });
  if (state?.ready && state.architecture === 'omni' && state.scope === data.scope && state.token) {
    return normalizeNumber(data.content, state);
  }
}

async function omniCommandHostTab() {
  await restoreTabRouting();
  const { extendedOption } = await chrome.storage.local.get('extendedOption');
  const flag = extendedOption?.extendedConfig?.domainFlagUrl;
  if (flag && theLastFocusTab) {
    const tab = await chrome.tabs.get(theLastFocusTab.id).catch(() => null);
    if (isWebTab(tab) && tab.status === 'complete' && tab.url.includes(flag)) return tab;
  }
  return activeOmniHostTab();
}

function currentHostDocument({ tabId, url, documentId }) {
  return documentId
    ? sendToTab(tabId, { active: 'checkStartupSource' }, { documentId })
    : callSourceExists({ tabId, url });
}

async function forwardOmniHostCommand(command, sender) {
  const receivedAt = Date.now();
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (!popupWindow || popupWindow.closed) return;
  const state = await sendToPopup(popupWindow.id, { active: 'getWorkbenchState' });
  if (!state?.ready || state.architecture !== 'omni' || state.readyAt > receivedAt) return;
  const source = { tabId: sender.tab.id, url: sender.tab.url, documentId: sender.documentId };
  if ((await omniCommandHostTab())?.id !== source.tabId || !await currentHostDocument(source)) return;
  await sendToPopup(popupWindow.id, { ...command, scope: state.scope, source });
}

async function forwardOmniHostDialProgress({ scope, source, message, acknowledgementScope }, windowId) {
  if (!scope || !Number.isInteger(source?.tabId) || message?.nxlinkType !== 'dialStatus') return;
  const { documentId, hostCallDocumentKey } = source;
  if (!documentId && !hostCallDocumentKey) return;
  const state = await sendToPopup(windowId, { active: 'getWorkbenchState' });
  if (!state?.ready || state.architecture !== 'omni' || state.scope !== scope) return;
  await sendToTab(source.tabId, {
    active: 'toWebMessage', messageType: 'dialStatus', message, acknowledgementScope,
    hostCallDocumentKey: documentId ? undefined : hostCallDocumentKey,
  }, documentId ? { documentId } : { frameId: 0 });
}

async function forwardConfirmedOmniStatus({ scope, source, code }, windowId) {
  if (!scope || !Number.isInteger(source?.tabId) || parseAgentStatusCode(code) === null) return;
  const state = await sendToPopup(windowId, { active: 'getWorkbenchState' });
  if (!state?.ready || state.architecture !== 'omni' || state.scope !== scope) return;
  if (!source.documentId && !await currentHostDocument(source)) return;
  const target = source.documentId ? { documentId: source.documentId } : { frameId: 0 };
  await sendToTab(source.tabId, {
    active: 'toWebMessage', messageType: 'agentStatus', message: { nxlinkType: 'agentStatus', content: { code } },
  }, target);
}

async function forwardHostLogout(source) {
  if (!Number.isInteger(source?.tabId) || !source.documentId) return;
  await sendToTab(source.tabId, {
    active: 'toWebMessage', messageType: 'logout', message: { nxlinkType: 'logout' },
  }, { documentId: source.documentId });
}

async function forwardOmniAcknowledgement({ receipt, scope }, sender) {
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (!popupWindow || popupWindow.closed || !scope) return;
  const state = await sendToPopup(popupWindow.id, { active: 'getWorkbenchState' });
  if (!state?.ready || state.architecture !== 'omni' || state.scope !== scope) return;
  const currentDocument = await currentHostDocument({
    tabId: sender.tab.id, url: sender.tab.url, documentId: sender.documentId,
  });
  if (currentDocument === true) await sendToPopup(popupWindow.id, { active: 'omniHostAcknowledgement', scope, receipt });
}

async function forwardHangup(info, fromPage) {
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (!popupWindow) return;
  const state = await sendToPopup(popupWindow.id, { active: 'getWorkbenchState' });
  if (!state) return;
  const duringRestore = !state.ready && state.restored;
  const canForward = state.ready && (state.architecture === 'legacy' ||
    (state.architecture === 'omni' && fromPage !== false));
  if (duringRestore || canForward) {
    await sendToPopup(popupWindow.id, { active: 'BackToPop_hangup', scope: state.scope, info, duringRestore });
  }
}

async function startSso(url, windowId, attemptId) {
  const login = new URL(url);
  const redirect = new URL(login.searchParams.get('redirect_url'));
  if (typeof attemptId !== 'string' || !attemptId) return false;
  openingSso.set(windowId, attemptId);
  const active = () => openingSso.get(windowId) === attemptId;
  let tabId;
  try {
    const { popupWindow, serviceAddress } = await chrome.storage.local.get(['popupWindow', 'serviceAddress']);
    const origin = serviceAddress && serviceAddress !== 'all' ?
      serviceAddress : process.env.VUE_APP_BASE_PLAT;
    if (!active() || popupWindow?.id !== windowId || login.origin !== origin ||
        login.pathname !== process.env.VUE_APP_BASE_PLAT_PREFIX + '/sso/login' ||
        redirect.href !== chrome.runtime.getURL('popup.html') + '#/iframe_redirect') return false;
    await closeSsoTab(windowId);
    if (!active()) return false;
    const window = await chrome.windows.create({
      url: 'about:blank', type: 'normal', width: 550, height: 600, top: 80, left: 100,
    });
    tabId = window.tabs?.[0]?.id;
    if (tabId == null || !active()) return false;
    await chrome.storage.local.set({ pendingSso: {
      tabId, ownerWindowId: windowId, attemptId, expiresAt: Date.now() + 10 * 60 * 1000,
    } });
    if (!active()) return false;
    await chrome.tabs.update(tabId, { url });
    return active();
  } finally {
    if (active()) {
      openingSso.delete(windowId);
    } else if (tabId != null) {
      await closeSsoTab(windowId, attemptId);
      await chrome.tabs.remove(tabId).catch(() => {});
    }
  }
}

async function cancelSso(windowId, attemptId) {
  if (!attemptId || openingSso.get(windowId) === attemptId) openingSso.delete(windowId);
  await closeSsoTab(windowId, attemptId);
}

async function closeSsoTab(windowId, attemptId) {
  const { pendingSso } = await chrome.storage.local.get('pendingSso');
  if (pendingSso?.ownerWindowId === windowId && (!attemptId || pendingSso.attemptId === attemptId)) {
    await chrome.storage.local.remove('pendingSso');
    await chrome.tabs.remove(pendingSso.tabId).catch(() => {});
  }
}

async function handleSsoRedirect(tab) {
  const url = new URL(tab.url);
  const [path, query] = url.hash.split('?');
  if (path !== '#/iframe_redirect' || url.href.split(/[?#]/)[0] !== chrome.runtime.getURL('popup.html')) return;
  const { pendingSso } = await chrome.storage.local.get('pendingSso');
  if (!pendingSso || pendingSso.tabId !== tab.id || pendingSso.expiresAt < Date.now()) return;
  await chrome.storage.local.remove('pendingSso');
  const params = new URLSearchParams(query);
  const token = params.get('token');
  const info = token && params.get('loginType') === '2' && !params.has('error') ?
    { token } : { error: true };
  await sendToPopup(pendingSso.ownerWindowId, { active: 'BackToPop_SSOToken',
    attemptId: pendingSso.attemptId, info });
  await chrome.tabs.remove(tab.id).catch(() => {});
}

/* ————————————————接收消息—End——————————————— */

/*  ————————————————事件——————————————— */
// 首次安装扩展 初始化配置页数据
function initializeOptions() {
  CacheManager.setStorage('extendedOption', {
    callbackConfig:{
      enable: true,
      drUrl: null,
    },
    extendedConfig:{
      isFloatingBtn: true,
      domainFlagUrl: null,
      // serviceAddress: null
    },
    callConfig:{
      isNumberMatch: false,
    }
  });
}
// crm 呼入回调 打开tab
function openUserCMRBack(data){
  const  { callId = '', callerNumber='', url='', calleeNumber='', sipNumber='', agentAccount='', ivrWebCallbackUrl= ''} = data.info
  let lastTab
  chrome.tabs.query({currentWindow: true}, function(tabs) {
    if (tabs && tabs.length>0) {
      lastTab = tabs[tabs.length-1]
    } else {
      lastTab = pageInfo || null
    }
  });
  CacheManager.getStorage('extendedOption',(result)=>{
    const config = result.callbackConfig
    let callbackUrl, replacements = {}
    if (config && config.enable) {
      // url 分权重使用   插件配置 > sip头返回的活动配置 > 呼叫中心配置
      callbackUrl = config.drUrl ? config.drUrl : url ? url : ivrWebCallbackUrl ? ivrWebCallbackUrl : ""
      // 正则表达式匹配参数和值
      var pattern = /{{(.*?)}}/g;
      var match, params = [], regexStr
      while ((match = pattern.exec(callbackUrl)) !== null) {
        var paramName = match[1];
        params.push(paramName);
        replacements[match[0]] = data.info[paramName];
      }
      regexStr = new RegExp("{{" + params.join("}}|{{") + "}}","g");
      console.log(replacements)
      if (callbackUrl) {
        callbackUrl = callbackUrl.replace(regexStr, function(matched) {
          return replacements[matched] ? encodeURIComponent(replacements[matched]):'';
        });
        console.log(callbackUrl)
        console.log('📌Last Page:', lastTab) 
        chrome.tabs.create({ 
          url: callbackUrl, 
          openerTabId: lastTab.id,
          index: lastTab.index + 1,
          windowId: lastTab.windowId
        }, function(window) {
          if (window) {
            chrome.windows.update(window.windowId, { focused: true });
          }
        });
        onFocusExtension()
      }
    }
  })
}
async function openOmniScreenPopup(data, windowId) {
  const { info, keys, scope, attempt } = data;
  if (!info || !Array.isArray(keys) || !keys.length || keys.length > 8 ||
      keys.some(key => typeof key !== 'string' || key.length > 512)) return false;
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (popupWindow?.id !== windowId) return false;
  const url = buildOmniPopupUrl(info);
  if (!url) return false;
  if (chrome.storage.session && !omniPopupClaims.size) {
    const { omniScreenPopupClaims } = await chrome.storage.session.get('omniScreenPopupClaims');
    omniPopupClaims = new Map(omniScreenPopupClaims || []);
  }
  const now = Date.now();
  for (const [key, expiry] of omniPopupClaims) {
    if (expiry <= now) omniPopupClaims.delete(key);
  }
  const persistClaims = async expiry => {
    for (const key of keys) omniPopupClaims.set(key, expiry);
    while (omniPopupClaims.size > 256) omniPopupClaims.delete(omniPopupClaims.keys().next().value);
    if (chrome.storage.session) await chrome.storage.session.set({
      omniScreenPopupClaims: [...omniPopupClaims],
    }).catch(() => {});
  };
  const previous = keys.find(key => omniPopupClaims.has(key));
  if (previous) {
    await persistClaims(omniPopupClaims.get(previous));
    return false;
  }
  await restoreTabRouting();
  const opener = pageInfo?.id != null ? await chrome.tabs.get(pageInfo.id).catch(() => null) : null;
  const browserWindow = opener ? null : await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  const current = await sendToPopup(windowId, { active: 'verifyOmniPopup', scope, attempt });
  if (current !== true) return false;
  const tab = await chrome.tabs.create({
    url,
    ...(opener ? { openerTabId: opener.id, windowId: opener.windowId, index: opener.index + 1 } :
      browserWindow ? { windowId: browserWindow.id } : {}),
  });
  const fallbackKey = keys.some(key => key.includes(':ringing:'));
  await persistClaims(now + (fallbackKey ? 45000 : 10 * 60 * 1000));
  if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  return true;
}
/*  ————————————————事件 END—————————————— */

/* ————————————————发送消息———————————————— */

async function normalizeLegacyCall(message, { origin, token }) {
  const content = { ...message.content };
  if (content.countryCode) {
    content.newcallee = content.countryCode + content.callee;
  } else {
    try {
      const countryCode = await fetchCode(origin, content.callee);
      content.countryCode = countryCode || await fetchCountryCode(origin, token);
      content.newcallee = countryCode ? content.callee : content.countryCode + content.callee;
    } catch (_) {
      return message;
    }
  }
  content.origincallee = content.callee;
  content.isExtended = true;
  return { ...message, content };
}

/* ————————————————发送消息—End——————————————— */



/* ————————————————监听标签页———————————————— */

// 标签页打开时
chrome.tabs.onCreated.addListener(function(tab) {
  console.log('📌tab Open:',tab)
  if (tabIds.indexOf(tab.id) == -1) {
    tabIds.push(tab.id);
  }
});
async function restoreTabRouting() {
  if (!chrome.storage.session || pageInfo) return;
  const { tabRouting } = await chrome.storage.session.get('tabRouting');
  if (!tabRouting) return;
  const getTab = async id => {
    const tab = id == null ? null : await chrome.tabs.get(id).catch(() => null);
    return isWebTab(tab) ? tab : null;
  };
  const [page, matching] = await Promise.all([getTab(tabRouting.page), getTab(tabRouting.matching)]);
  if (!pageInfo) pageInfo = page;
  if (!theLastFocusTab) theLastFocusTab = matching;
}

function isWebTab(tab) {
  return /^https?:\/\//.test(tab?.url || '');
}

function saveTabRouting() {
  if (chrome.storage.session) void chrome.storage.session.set({
    tabRouting: { page: pageInfo?.id, matching: theLastFocusTab?.id }
  }).catch(() => {});
}

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  void notifyOmniHostAppearance(true).catch(() => {});
  if (!tabIds.includes(tabId)) tabIds.push(tabId);
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!isWebTab(tab)) return;
  const { extendedOption, popupWindow, pendingSso } = await chrome.storage.local.get([
    'extendedOption', 'popupWindow', 'pendingSso'
  ]);
  if (pendingSso?.tabId === tabId) return;
  await restoreTabRouting();
  pageInfo = tab;
  const flag = extendedOption?.extendedConfig?.domainFlagUrl;
  if (flag && tab.url.includes(flag)) theLastFocusTab = tab;
  saveTabRouting();
  if (popupWindow) void sendToPopup(popupWindow.id, { active: 'getActiveTab', info: tab });
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (tab.active && ['loading', 'complete'].includes(changeInfo.status)) {
    void notifyOmniHostAppearance(true).catch(() => {});
  }
  if (!tabIds.includes(tabId)) tabIds.push(tabId);
  if (changeInfo.status !== 'complete' || !tab.url) return;
  if (tab.url.startsWith('chrome-extension:')) {
    await handleSsoRedirect(tab);
  } else if (isWebTab(tab)) {
    const { pendingSso } = await chrome.storage.local.get('pendingSso');
    if (pendingSso?.tabId === tabId) return;
    await restoreTabRouting();
    pageInfo = tab;
    saveTabRouting();
  }
});
chrome.windows.onFocusChanged.addListener(async windowId => {
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (popupWindow && !popupWindow.closed && windowId !== popupWindow.id && windowId !== chrome.windows.WINDOW_ID_NONE) {
    void sendToPopup(popupWindow.id, { active: 'omniHostAppearanceChanged', hostChanged: true });
  }
  if (popupWindow?.id === windowId) {
    setTimeout(() => { void sendToPopup(windowId, { active: 'extension_active' }); }, 200);
  }
});
chrome.tabs.onRemoved.addListener(async tabId => {
  const index = tabIds.indexOf(tabId);
  if (index !== -1) tabIds.splice(index, 1);
  await restoreTabRouting();
  if (theLastFocusTab?.id === tabId) theLastFocusTab = null;
  if (pageInfo?.id === tabId) pageInfo = null;
  saveTabRouting();
  void notifyOmniHostAppearance().catch(() => {});
});
chrome.windows.onRemoved.addListener(async windowId => {
  const { popupWindow } = await chrome.storage.local.get('popupWindow');
  if (popupWindow?.id !== windowId) return;
  await chrome.storage.local.remove('popupWindow');
  resetStartup(windowId);
  await cancelSso(windowId);
  await queueDigital(() => clearTitleAttention(windowId)).catch(() => {});
  await restoreTabRouting();
  if (pageInfo?.id != null) await sendToTab(pageInfo.id, {
    active: 'toWebMessage', messageType: 'extensionClose', message: { type: 'extensionClose' },
  });
});

/* ————————————————监听标签页—End—————————————— */

/* ————————————————监听鼠标右键——————————————— */
// 监听右键菜单项点击事件
chrome.contextMenus.onClicked.addListener(function(info, tab) {
  if (info.menuItemId === "NXLink" && info.selectionText) {
    const phoneRegex = /(\+|00)?\d{1,4}[-.\s]?\(?\d{1,3}?\)?[-.\s]?\d{1,4}[-.\s]?\d{1,4}[-.\s]?\d{1,9}/g;
    const matches = info.selectionText.match(phoneRegex);
    if (matches && matches.length>0) {
      void queueCall({
        type: 'callOut',
        content: { caller: '', callee: info.selectionText, countryCode: '', orderId: '', params: '' },
      }, { tab }, 'page').catch(() => {});
    } else {
      showNotification('The format is incorrect：'+info.selectionText)
    }
  }
});
/* ————————————————监听鼠标右键—————————————— */




/* ————————————————公共方法—————————————— */
// 缓存
const CacheManager = {
  setStorage: (key, data) => {
    chrome.storage.local.set({ [key]: data });
  },
  getStorage: (key, callback) => {
    chrome.storage.local.get(key, (result) => {
      callback(result[key]);
    });
  },
  deleteStorage: (key) => {
    chrome.storage.local.remove(key);
  },
}
// 创建并显示通知
function showNotification(message) {
  chrome.notifications.getPermissionLevel(function(permissionLevel) {
    if (permissionLevel === 'granted') {
      // 创建通知
      chrome.notifications.create({
        type: 'basic',
        iconUrl: chrome.runtime.getURL("assets/logo.png"),
        title: 'Tips',
        message: message,
      }, function(notificationId) {
        // 创建通知后的回调函数
        if (chrome.runtime.lastError) {
          console.error(chrome.runtime.lastError.message);
          return;
        }
        console.log('📌Notification created with ID:', notificationId);
      });
    }
  });
}
// 创建或聚焦唯一的工作台窗口
function createPopup() {
  if (openingPopup) return openingPopup;
  openingPopup = (async () => {
    const { popupWindow } = await chrome.storage.local.get('popupWindow');
    if (popupWindow?.id != null && !popupWindow.closed) {
      const existing = await chrome.windows.get(popupWindow.id).catch(() => null);
      if (existing) return chrome.windows.update(existing.id, { focused: true, drawAttention: true });
    }
    const current = await chrome.windows.getCurrent();
    const displays = await chrome.system.display.getInfo();
    const bounds = (displays.find(display => display.isPrimary) || displays[0])?.workArea;
    const width = 350;
    const height = 550;
    const position = bounds && {
      left: Math.min(Math.max(0, current.left + current.width - width), bounds.width - width),
      top: Math.min(80, bounds.height - height),
    };
    const window = await chrome.windows.create({
      url: 'popup.html', type: 'popup', width, height, ...position,
    });
    await chrome.storage.local.set({ popupWindow: { id: window.id } });
    return window;
  })().finally(() => { openingPopup = null; });
  return openingPopup;
}

// 监测到新的tab  与 tabs contentjs 通信
function tabs(obj) {
  // 在背景页面发送消息，需要当前 tabID
  const { tab } = obj
  chrome.tabs.sendMessage(tab.id, { tab }, function (response) {
    console.log(response)
  });
};
// 获取当前 tab ID
function getCurrentTabId() {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      // console.log('activeTab:',  tabs[0])
      resolve(tabs.length ? tabs[0].id : null)
    });
  })
};
// 封装打开一个新得tab页面
function openNewTab(html) {
  if (html.startsWith('http://') || html.startsWith('https://')) {
    chrome.tabs.create({ url: html },function(window) {
      if (window) {
        chrome.windows.update(window.windowId, { focused: true });
      }
    });
  } else {
    var url = chrome.runtime.getURL(html);
    if (url) {
      chrome.tabs.create({ url: url }, function(window) {
        if (window) {
          chrome.windows.update(window.windowId, { focused: true });
        }
      });
    }
  }
}
// 聚焦插件1
function onFocusExtension() {
  CacheManager.getStorage('popupWindow',(res)=>{
    if (res && !res.closed) {
      chrome.windows.update(res.id, { focused: true, drawAttention: true });
    }
  })
}
// 聚焦插件2
function alwaysOnTop() {
  CacheManager.getStorage('popupWindow',(res)=>{
    if (!chrome.runtime.lastError && res) {
      chrome.windows.get(res.id, function(window) {
        // "normal", "minimized", "maximized" or "fullscreen"
        if (window && window.state != 'minimized' && !res.closed) {
          chrome.windows.update(res.id, { focused: true, drawAttention: true });
        }
      });
    }
  })
}
async function fetchCode(origin, number) {
  const response = await fetch(origin + '/cc/api/fs/webCall/getCountryCode?phoneNumber=' +
    encodeURIComponent(number));
  const result = await response.json();
  return result.code === 0 ? result.data : '';
}

async function fetchCountryCode(origin, token) {
  const response = await fetch(origin + '/cc/api/ccCountry/v1/queryCallOutDefaultCountry', {
    method: 'post',
    headers: { createTs: String(Date.now()), usertoken: token, authorization: token },
  });
  const result = await response.json();
  return result.code === 0 ? result.data.code : '';
}
/* ————————————————请求—End————————————— */
