/** 接口：FAQ 分类、内容、偏好及输入联想查询。 */
/** FAQ still uses the PC business API prefix with the iframe request client. */
export function createFaqApi(request, businessPrefix, omniPrefix) {
  if (typeof request !== 'function' || !businessPrefix) {
    throw new TypeError('request and business prefix are required');
  }
  const prefix = businessPrefix.replace(/\/+$/, '');
  const settingsUrl = () => {
    if (!omniPrefix) throw new Error('Omni admin prefix is required');
    return `${omniPrefix.replace(/\/+$/, '')}/digital/user-settings`;
  };
  return {
    getPreferences() {
      return request({ method: 'get', url: settingsUrl() });
    },
    setPreferences(data) {
      return request({ method: 'put', url: settingsUrl(), data });
    },
    getLanguages() {
      return request({ method: 'get', url: `${prefix}/faqTenantLanguage` });
    },
    getGroups(params) {
      return request({ method: 'get', url: `${prefix}/faqGroup`, params });
    },
    getEntries(params) {
      return request({ method: 'get', url: `${prefix}/faq`, params });
    },
  };
}
