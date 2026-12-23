/** 接口：Toolkit 会话翻译配置、语言及消息翻译请求。 */
/** PC Toolkit contracts, using the iframe transport and its current credentials. */
export function createTranslationApi(request, prefix) {
  const url = `${prefix}/toolkit/translation`;
  return {
    getLanguages: () => request({ method: 'get', url: `${url}/languages` }),
    getRuntime: (params) => request({ method: 'get', url: `${url}/runtime-state`, params }),
    saveAgentLanguage: (data) =>
      request({ method: 'put', url: `${url}/preferences/me/language`, data }),
    saveSessionState: (data) => request({ method: 'put', url: `${url}/session-state`, data }),
    saveCustomerLanguage: (customerId, data) =>
      request({
        method: 'put',
        url: `${url}/preferences/customers/${encodeURIComponent(String(customerId))}/language`,
        data,
      }),
    recoverInbound: (data) =>
      request({ method: 'post', url: `${url}/inbound-results/batch`, data }),
    translateText: (data) => request({ method: 'post', url: `${url}/operations/text`, data }),
  };
}
