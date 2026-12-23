/** CDP and customer contact requests use the workbench's authenticated transport. */
export function createCustomerApi(request, { omniBase, omni, cdp, platform, resolveMedia }) {
  const customer = `${cdp}/customer`;
  return {
    fields: () => request.get(`${omni}/customer-fields`),
    displayConfig: id => request.get(`${omni}/skillsets/${encodeURIComponent(id)}/customer-display-config`),
    list: (query, scope) => request.post(`${customer}/${scope === 'mine' ? 'my_list' : 'list'}`, query),
    update: data => request.put(`${customer}/updateCustomerForChat`, data),
    updateDirectory: data => request.put(customer, data),
    add: (scope, data) => scope === 'mine'
      ? request.post(`${customer}/insert`, { customers: [data], relation_source: 3 })
      : request.post(customer, data),
    transcripts: params => request.get(`${omniBase}/cs/transcripts`, { params }),
    async emailDetail(id, tenantId) {
      if (!id || !tenantId) throw Error('Missing customer email context');
      const response = await request.get(`${omniBase}/email/messages/${encodeURIComponent(id)}`, {
        params: { tenant_id: String(tenantId) },
      });
      const { code, data } = response?.data || {};
      if ((code !== undefined && code !== 0) || !data || typeof data !== 'object' ||
          Array.isArray(data) || !Object.keys(data).length) throw Error('Customer email unavailable');
      return { ...response, data: { ...response.data, code: 0 } };
    },
    resolveMedia,
    countries: () => request.get(`${platform}/nx_cloud/country`),
    agents: (keyword = '') => request.get(`${omni}/agents`, {
      params: { page: 1, size: 1000, keyword: keyword.trim() },
    }),
    tags: () => request.get(`${cdp}/tag`, { params: { page_number: 1, page_size: 0 } }),
    contactSettings: () => request.get(`${platform}/basic_settings`),
    contactChannels: () => request.get(`${omni}/digital/configs`),
    contactAgent: () => request.get(`${omni}/agents/info`),
    verifyContact: data => request.post(`${omni}/blacklists/verifications`, data),
  };
}
