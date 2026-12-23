export const omniMessageFilename = row => row?.message?.filename || row?.message?.file_name || row?.message?.fileName
  || row?.filename || row?.file_name || row?.fileName || '';

export const omniMessageUrl = row => row?.message?.url || row?.media_link || row?.url || '';

export function isViberImageFile(row = {}) {
  const rawChannel = row.sub_channel || row.channel;
  const channel = Array.isArray(rawChannel) ? rawChannel[0] : rawChannel;
  if (!(String(channel).toLowerCase() === 'viber' || Number(channel) === 5) || !['file', 'document'].includes(row.message_type)) return false;
  const mime = String(row.message?.mime_type || row.mime_type || '').split(';')[0].trim().toLowerCase();
  if (mime && mime !== 'application/octet-stream') return mime.startsWith('image/');
  const filename = omniMessageFilename(row) || String(omniMessageUrl(row)).split(/[?#]/)[0];
  return /\.(jpe?g|png|gif|webp|bmp|avif|svg|ico)$/i.test(filename);
}
