/** 接口：消息媒体取址、附件上传及录音上传，复用现有媒体协议。 */
import { createOmniVoiceUpload } from '../shared/utils/chat/voiceReplyUpload.mjs';

/** PC media lookup routes, using only the iframe's authenticated transport. */
export function createMediaApi(request, mediaPrefix, platformPrefix, omniPrefix) {
  const uploadForm = (data) => request({ method: 'post', url: `${omniPrefix}/ag/upload`, data });
  return {
    uploadVoice: createOmniVoiceUpload({ upload: uploadForm }),
    upload(file) {
      const data = new FormData();
      data.append('file', file);
      data.append('fileType', file.type || 'application/octet-stream');
      // Axios/browser supplies the multipart boundary; leave Content-Type unset.
      return uploadForm(data);
    },
    async resolve({ url, mediaId, type, channel, userId, incoming, waPhone = '', filename = '' }) {
      if (url) return url;
      if (!mediaId) throw new Error('Missing media ID');
      const attachment = ['file', 'document'].includes(type);
      let endpoint = `${mediaPrefix}/media/getUrlByMediaId`;
      let params = { media_id: mediaId };
      // PC attachments use their own download routing, independently of robot identity.
      if (!attachment && Number(userId) === -1) {
        endpoint = `${platformPrefix}/file`;
        params = { id: mediaId, wa_phone: waPhone };
      } else if (channel === 'whatsapp' && (!attachment || incoming)) {
        endpoint = `${mediaPrefix}/media/getMediaUrl`;
        params = { media_id: mediaId, wa_phone: waPhone };
        if (attachment) params.file_name = filename ? encodeURIComponent(filename) : filename;
      }
      const response = await request({ method: 'get', url: endpoint, params });
      const payload = response?.data;
      if (payload?.code !== 0) throw new Error('Media lookup failed');
      const resolved = typeof payload.data === 'string' ? payload.data : payload.data?.url;
      if (typeof resolved !== 'string' || !resolved) throw new Error('Missing media URL');
      return resolved;
    },
  };
}
