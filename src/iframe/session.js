import axios from 'axios';
import { getIframeUtc } from './utils/timeZone';

const auth = axios.create({ timeout: 15000 });
const invalidCodes = new Set(['401', '403', '11031', '12001', '12109', '12142', 'to_user_login']);
let freshLogin = null;

export function getServiceOrigin() {
  const region = localStorage.getItem('serviceAddress');
  return region && region !== 'all' ? region : process.env.VUE_APP_BASE_PLAT;
}

export function currentIdentity() {
  return {
    token: localStorage.getItem('iframe_token'),
    origin: getServiceOrigin(),
    deviceId: localStorage.getItem('devicesUuid') || '',
  };
}

export function isCurrentIdentity(identity) {
  const current = currentIdentity();
  return ['token', 'origin', 'deviceId'].every(key => current[key] === identity[key]);
}

export function setExtensionSession(token, method, webLogin = false) {
  localStorage.setItem('iframe_token', token);
  localStorage.setItem('extension_login_method', method);
  localStorage.removeItem('dataReceived');
  freshLogin = { token, webLogin };
}

export function loginMethod() {
  const method = localStorage.getItem('extension_login_method');
  if (method) return method;
  try {
    const previous = JSON.parse(localStorage.getItem('dataReceived') || 'null');
    if (previous?.token === localStorage.getItem('iframe_token')) return 'sso';
  } catch (_) { /* Ignore stale data from older extension versions. */ }
  return 'password';
}

export function takeFreshLogin(token) {
  const login = freshLogin?.token === token ? freshLogin : null;
  freshLogin = null;
  return login;
}

export function clearExtensionSession() {
  for (const key of ['iframe_token', 'dataReceived', 'extension_login_method',
    'extension_userInfo', 'sipsInfo', 'mStatus', 'handleStatus', 'isOffline']) {
    localStorage.removeItem(key);
  }
  freshLogin = null;
}

export function isInvalidSession(code, message) {
  return invalidCodes.has(String(code)) || message === 'token无效';
}

export function sessionHeaders(identity) {
  return {
    authorization: identity.token,
    system_id: 5,
    createTs: String(Date.now()),
    lang: (localStorage.getItem('locale') || 'en-US').replace('-', '_'),
    time_zone: getIframeUtc(),
  };
}

export async function readExtensionSession(identity, signal) {
  const response = await auth.put(
    identity.origin + process.env.VUE_APP_BASE_PLAT_PREFIX + '/user/is_login',
    {}, { headers: sessionHeaders(identity), signal }
  );
  return response.data;
}

export function notifyBackground(data) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage(data, response => {
      if (chrome.runtime.lastError) resolve(undefined);
      else resolve(response);
    });
  });
}

export function getPopupWindowId() {
  return new Promise(resolve => {
    chrome.windows.getCurrent(window => resolve(window?.id));
  });
}
