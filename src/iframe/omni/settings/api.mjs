/** 接口：团队、通用设置、设备、诊断及退出所需的真实业务请求。 */
/** Settings endpoints using the workbench's isolated, authenticated transport. */
export function createSettingsApi(request, { platform, omni, omniAgent, cc }) {
  if (typeof request !== 'function') throw new TypeError('request is required');
  const url = (prefix, path) => {
    if (!prefix) throw new Error('Settings API prefix is required');
    return `${prefix.replace(/\/+$/, '')}${path}`;
  };
  return {
    getSession: () => request({ method: 'put', url: url(platform, '/user/is_login'), data: {} }),
    logout: () => request({ method: 'put', url: url(platform, '/user/logout') }),
    notifyLogout: (deviceId, sipNum) =>
      request({
        method: 'post',
        url: url(cc, '/api/ccAgent/logout/notice'),
        data: { status: 'logout-web', sipNum, deviceUniqueIdentification: deviceId },
      }),
    getTeams: () => request({ method: 'get', url: url(platform, '/tenant/tenantsInSwitch') }),
    switchTeam: (tenantId) =>
      request({
        method: 'put',
        url: url(platform, '/user/switch_tenant'),
        data: { tenant_id: tenantId },
      }),
    refreshAuth: () => request({ method: 'post', url: url(omniAgent, '/auth/refresh') }),
    switchLanguage: (locale) =>
      request({
        method: 'post',
        url: url(platform, '/user/switch_language'),
        data: { lang: locale.replace('-', '_') },
      }),
    getTimeZones: () => request({ method: 'get', url: url(platform, '/timeZone') }),
    getDevices: () => request({ method: 'get', url: url(platform, '/devices') }),
    getOnlineDevices: (ids) =>
      request({
        method: 'post',
        url: url(omni, '/agents/register-device-list'),
        data: { device_list: ids },
      }),
    removeDevices: (ids) =>
      request({
        method: 'delete',
        url: url(platform, '/devices/batch'),
        data: { deviceUniqueIdentifications: ids },
      }),
    notifyRemovedDevices: (ids, sipNum = '') =>
      request({
        method: 'post',
        url: url(cc, '/api/ccAgent/logout/notice/batch'),
        data: { status: 'logout-web', sipNum, deviceUniqueIdentifications: ids },
      }),
    checkConnection: () => request({ method: 'get', url: url(cc, '/api/echo'), timeout: 10000 }),
    getDiagnosticEndpoints: () => request({ method: 'post', url: url(cc, '/api/ccCallMonitorData/v1/getEndPointDataList'), timeout: 15000 }),
  };
}
