export function createEmailApi(request, { omniBase, omni, business }) {
  function upload(url, file, includeType = false) {
    const data = new FormData();
    data.append('file', file);
    if (includeType) data.append('fileType', file.type || 'application/octet-stream');
    return request.post(url, data);
  }

  return {
    accounts: () => request.get(omni + '/emails', { params: { page: 1, size: 100 } }),
    create: data => request.post(omniBase + '/email/messages', data),
    detail: (id, tenantId) => request.get(omniBase + '/email/messages/' + encodeURIComponent(id), {
      params: { tenant_id: String(tenantId) },
    }),
    uploadEmailInlineImage: file => upload(business + '/media/upload', file),
    uploadEmailAttachment: file => upload(omniBase + '/ag/upload', file, true),
    deleteEmailAttachments: keys => request.delete(omniBase + '/email/attachments', { data: { storage_keys: keys } }),
  };
}
