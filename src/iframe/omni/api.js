import axios from 'axios';
import { isInvalidSession, sessionHeaders } from '../session';
import { createConversationApi } from './api/conversation';
import { createCustomerApi } from './api/customers';
import { createFaqApi } from './api/faq';
import { createMediaApi } from './api/media';
import { createTranslationApi } from './api/translation';
import { createEmailApi } from './api/email';
import { createSettingsApi } from './settings/api.mjs';

const omniBase = '/gw/v1/omni';
const omni = omniBase + '/admin';
const omniAgent = omniBase + '/ag';
const cdp = '/admin/cdp';
const cc = process.env.VUE_APP_BASE_CC_PREFIX;
const platform = process.env.VUE_APP_BASE_PLAT_PREFIX;
const business = process.env.VUE_APP_BASE_API_PREFIX || '/home/api';

export function createOmniApi(identity, signal, onInvalid = () => {}, preferences) {
  const transport = { baseURL: identity.origin, timeout: 15000, signal };
  const request = axios.create(transport);
  // Host log failures must never invalidate the workbench or its active call.
  const hostLogRequest = axios.create(transport);
  function addSessionHeaders(config) {
    const headers = {
      ...sessionHeaders(identity),
      usertoken: identity.token,
      currentdomain: new URL(identity.origin).host,
    };
    const locale = localStorage.getItem('omniUiLocale');
    if (locale) headers.lang = locale.replace('-', '_');
    if (preferences) headers.time_zone = preferences.getItem('nx-utc') || 'UTC+08:00';
    for (const [name, value] of Object.entries(headers)) config.headers.set(name, value);
    return config;
  }
  request.interceptors.request.use(addSessionHeaders);
  hostLogRequest.interceptors.request.use(addSessionHeaders);
  request.interceptors.response.use(response => {
    const { code, msg } = response.data || {};
    if (Number(code) !== 403 && isInvalidSession(code, msg)) onInvalid();
    return response;
  }, error => {
    if (error.response?.status === 401) onInvalid();
    return Promise.reject(error);
  });
  let currentAgentRequest;
  const media = createMediaApi(request, business, platform, omniBase);
  return {
    host: { reportAcknowledgement: records => hostLogRequest.post(omni + '/log-reports', records) },
    settings: createSettingsApi(request, { platform, omni, omniAgent, cc }),
    conversation: createConversationApi(request, omniBase, omni, omniAgent),
    faq: createFaqApi(request, business, omni),
    translation: createTranslationApi(request, omniBase),
    media,
    templates: {
      getTemplates: params => request.get(omni + '/whatsapp-templates', { params }),
      getTemplate: id => request.get(omni + '/whatsapp-templates/' + encodeURIComponent(id)),
      getLanguages: () => request.get(business + '/whatsapi/languages'),
      getFlowPreview: id => request.get(business + '/flows/' + encodeURIComponent(id) + '/preview'),
    },
    customers: createCustomerApi(request, { omniBase, omni, cdp, platform, resolveMedia: media.resolve }),
    sms: {
      templates: signal => request.get(omni + '/sms-templates', { params: { page: 1, size: 9999 }, signal }),
      send: (data, signal) => request.post(omniBase + '/do/sms/messages', data, { signal }),
    },
    email: createEmailApi(request, { omniBase, omni, business }),
    getDigitalSettings: () => request.get(omni + '/digital/settings'),
    logout: () => request.put(platform + '/user/logout'),
    notifyLogout: sipNum => request.post(cc + '/api/ccAgent/logout/notice', {
      status: 'logout-web', sipNum, deviceUniqueIdentification: identity.deviceId,
    }),
    getRegistration: params => request.get(omni + '/agents/register', { params }),
    getCurrentAgent() {
      if (!currentAgentRequest) {
        currentAgentRequest = request.get(omni + '/agents/me').finally(() => { currentAgentRequest = undefined; });
      }
      return currentAgentRequest;
    },
    setWorkMode: work_mode => request.patch(omni + '/agents/me', { work_mode }),
    getOutboundRoutings: () => request.get(omni + '/agents/routings'),
    getOutboundNumbers: () => request.get(omni + '/agents/did-numbers'),
    getOutboundCountries: () => request.get(omni + '/countries/me'),
    getSkillset: id => request.get(omni + '/skillsets/' + encodeURIComponent(id)),
    getVoiceSkillsets: () => request.get(omni + '/skillsets', { params: { channel: 'voice' } }),
    getDigitalSkillsets: () => request.get(omni + '/skillsets', { params: { channel: 'digital' } }),
    getAvailableAgents: (skillset, state = 'available') => request.get(omni + '/agents', {
      params: { skillset, state },
    }),
    getDirectoryAgents: signal => request.get(omni + '/agents', { params: { page: 1, size: 9999 }, signal }),
    getNotReadyCodes: () => request.get(omni + '/not-ready-codes/bundle'),
    getTenantSettings: () => request.get(omni + '/tenants'),
    switchOnline: online_status => request.put(platform + '/user/switch_online_status', { online_status }),
    getInternalDialPrivacy: () => request.post(cc + '/api/ccConfig/v1/queryDesensitization', {}),
    getHostDialPrivacy: () => request.post(cc + '/api/fs/ccConfig/v1/queryDesensitization', {}),
    resolveHostNumber: data => request.post(cc + '/api/ccConfig/v1/queryEncryptAndDesensitizeInfo', data),
    getContext: id => request.get('/gw/v1/omni/cs/contexts/' + encodeURIComponent(id), { timeout: 5000 }),
  };
}
