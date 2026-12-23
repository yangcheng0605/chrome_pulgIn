const ensureSuccess = response => {
  if (response?.data?.code !== 0) throw new Error("Voice upload failed");
  return response.data.data || {};
};
const progressHandler = onProgress => event => {
  if (event.total > 0) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
};

// Keep the legacy pre-signed PUT and Omni multipart contracts separate.
export const createLegacyVoiceUpload = ({ getPresignedUrl, put }) => async (file, onProgress) => {
  const data = ensureSuccess(await getPresignedUrl({
    filename: encodeURIComponent(file.name), contentType: file.type, fileSize: file.size,
  }));
  if (!data.uploadUrl || !data.fileUrl || !data.fileKey) throw new Error("Missing upload destination");
  await put(data.uploadUrl, file, { headers: { "Content-Type": file.type }, onUploadProgress: progressHandler(onProgress) });
  return { media_id: data.fileKey, media_link: data.fileUrl };
};

export const createOmniVoiceUpload = ({ upload }) => async file => {
  const form = new FormData();
  form.append("file", file);
  form.append("fileType", file.type);
  const data = ensureSuccess(await upload(form));
  const media_id = data.media_id || data.fileKey || data.key || "";
  const media_link = data.url || data.fileUrl || data.media_link || "";
  if (!media_id && !media_link) throw new Error("Missing uploaded media");
  return { media_id, media_link };
};

export function buildVoiceReplyMessage(conversation, media, file, architecture) {
  return {
    ...media,
    channel: architecture === "omni" ? "whatsapp" : 2,
    ...(architecture === "omni" ? { sub_channel: "whatsapp" } : {}),
    customer_id: conversation.customer_id || conversation.id,
    business_whats_app_phone: conversation.user_channel_id,
    user_channel_id: conversation.user_channel_id,
    saas_conversation_id: conversation.saas_conversation_id,
    type: "5", filename: file.filename, mime_type: "audio/mpeg", preview_url: false,
  };
}
