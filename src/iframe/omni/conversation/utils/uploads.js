/** 模块：按渠道校验附件格式／大小并归一化上传结果。 */
import channels from '../../voice/utils/omniChannelUtils.js';
import { isVideoMime, needsVideoMetadata, videoMetadataUnavailableError } from '../../shared/utils/chat/attachments/omniVideoMetadata.mjs';
import { measureVideoForUpload } from '../../shared/utils/chat/attachments/omniVideoProbe.js';

const supportWaFileType = ["audio/aac" , "audio/mp4", "audio/mpeg", "audio/amr", "audio/ogg", "text/plain",
    "application/pdf", "application/vnd.ms-powerpoint", "application/msword", "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "image/jpeg", "image/png", "video/mp4", "video/3gp", "video/3gpp", "image/webp"];
const supportViberFileType = ["application/msword", "application/rtf", "application/msword", "application/vnd.oasis.opendocument.text", "application/vnd.oasis.opendocument.formula",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
    "application/vnd.oasis.opendocument.text-flat-xml", "text/plain", "application/pdf", "application/vnd.ms-xpsdocument", "application/vnd.adobe.pdx", "application/postscript",
    "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.oasis.opendocument.spreadsheet",
    "application/vnd.oasis.opendocument.spreadsheet-flat-xml", "text/csv", "application/vnd.ms-excel.sheet.macroEnabled.12",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.template", "image/jpeg", "image/png", "video/mp4", "image/bmp", "image/gif", "image/svg+xml", "video/3gpp", "video/quicktime"];
const supportLineFileType = ["audio/x-m4a", "audio/mpeg", "image/jpeg", "image/png", "video/mp4",
    "application/pdf", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
const supportWebchatFileType = ["audio/aac" , "audio/mp4", "audio/mpeg", "audio/ogg", "text/plain",
    "application/pdf", "application/vnd.ms-powerpoint", "application/msword", "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "image/jpeg", "image/png", "video/mp4", "video/3gp", "video/3gpp", "image/webp", "video/quicktime"];
const supportZOAFileType = ["application/pdf", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/jpeg", "image/png"];

const channelTypes = {
  viber: supportViberFileType,
  line: supportLineFileType,
  webchat: supportWebchatFileType,
  zoa: supportZOAFileType,
};

export const getAttachmentChannel = (conversation) =>
  channels
    .getDigitalSubChannels(conversation.sub_channel)
    .find((channel) => !['telephony', 'email'].includes(channel)) || '';

export const getAttachmentAccept = (channel) =>
  (channelTypes[channel] || supportWaFileType).join(',');

/** Match PC chatArea.fileCheck, including its ZOA limits and MIME allowlists. */
export function validateAttachment(file, channel) {
  if (!file?.type || !(channelTypes[channel] || supportWaFileType).includes(file.type))
    return 'uploadErrors.unsupported';
  if (file.name?.length > 100) return 'uploadErrors.filename';
  if (!Number.isFinite(file.size) || file.size < 0) return 'uploadErrors.unsupported';
  const megabytes = file.size / 1024 / 1024;
  const image = ['image/jpeg', 'image/png'].includes(file.type);
  if (channel === 'zoa') {
    if (image && megabytes > 1) return 'uploadErrors.zoaImage';
    if (!image && megabytes > 5) return 'uploadErrors.zoaDocument';
    return '';
  }
  if (file.type === 'image/webp' && file.size > 100 * 1024) return 'uploadErrors.sticker';
  if (/^(audio|video)\//.test(file.type) && megabytes > 16) return 'uploadErrors.media';
  if (image && megabytes > 5) return 'uploadErrors.image';
  if (!image && megabytes > 20) return 'uploadErrors.document';
  return '';
}

/**
 * Measures the video and uploads a real thumbnail through the caller's own upload
 * transport. Throws a coded error when the provider requires metadata we could
 * not measure, so the agent is told instead of the send failing downstream.
 */
export async function measureVideoMetadata(file, uploadMedia) {
  const thumbnailName = `${file.name.replace(/\.[^.]*$/, '') || 'video'}-thumbnail.jpg`;
  return measureVideoForUpload(file, async (thumbnail) => {
    const response = await uploadMedia(new File([thumbnail], thumbnailName, { type: 'image/jpeg' }));
    const url = response?.data?.data?.url;
    if (response?.data?.code !== 0 || !url) throw videoMetadataUnavailableError();
    return url;
  });
}

/** True when this file needs measurement before it can be sent to the target channel. */
export const requiresVideoMeasurement = (file, channel) =>
  isVideoMime(file?.type) && needsVideoMetadata([channel]);

/** The Omni socket uses media locators; legacy Viber/Line transport fields are not forwarded. */
export function normalizeUploadedAttachment(response, file, channel) {
  const data = response?.data?.data;
  if (response?.data?.code !== 0 || !data) throw new Error('Attachment upload failed');
  const id = data.media_id || data.fileKey || data.key || data.id || null;
  const url = data.url || data.fileUrl || data.media_link || '';
  if (
    (id != null && !['string', 'number'].includes(typeof id)) ||
    typeof url !== 'string' ||
    ((id == null || !String(id).trim()) && !url.trim())
  )
    throw new Error('Missing uploaded media locator');
  const mime = data.mime_type || file.type;
  let type = 'file';
  if (mime.startsWith('video/')) type = 'video';
  else if (mime.startsWith('audio/')) type = 'audio';
  else if (mime.startsWith('image/')) {
    type =
      mime === 'image/webp' && !['webchat', 'zoa', 'line'].includes(channel) ? 'sticker' : 'image';
  }
  return {
    id,
    url,
    type,
    filename: data.original_filename || file.name || '',
    mime_type: mime,
  };
}
