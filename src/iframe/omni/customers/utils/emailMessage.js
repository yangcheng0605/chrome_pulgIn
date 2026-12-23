/** 模块：规范化客户邮件摘要、正文、附件地址、收发地址和时间。 */
import dayjs from 'dayjs';
import { fileDownloadUrl } from '../../conversation/utils/fileDownload.mjs';

export function emailAddress(value) {
  if (Array.isArray(value)) return value.map(emailAddress).filter(Boolean).join(', ');
  if (!value) return '';
  if (typeof value === 'object') return value.address || value.email || value.name || '';
  return String(value);
}

export function emailSummary(row = {}) {
  const message = row.message || {};
  const dto = row.chatRecordEmailDTO || {};
  return {
    id: message.id || row.message_id || row.id || '',
    subject:
      dto.title ||
      message.subject ||
      message.title ||
      row.subject ||
      row.title ||
      message.text ||
      row.content ||
      '',
    original_time: message.original_time || row.original_time || '',
    from: message.from || row.from,
    to: message.to || row.to,
    cc: message.cc || dto.carbonCopy || [],
    html_body: dto.body || message.html_body || '',
    text_body: message.text_body || message.text || '',
    attachments: dto.attachments || message.attachments || [],
  };
}

export function emailAttachmentUrl(item) {
  return fileDownloadUrl(item?.url) || fileDownloadUrl(item?.attachment);
}

export function emailDocument(html) {
  // Isolate email HTML from the workbench and block scripts, forms and remote CSS.
  return `<html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'"><base target="_blank"><style>body{margin:0;padding:12px;font:14px/1.5 sans-serif;color:#23453a;overflow-wrap:anywhere}img,table{max-width:100%}img{height:auto}pre{white-space:pre-wrap}</style></head><body>${String(
    html || ''
  )}</body></html>`;
}

export function emailSentTime(value) {
  if (value == null || value === '') return '';
  const text = String(value);
  const timestamp = /^\d+$/.test(text) ? Number(text) * (text.length <= 10 ? 1000 : 1) : value;
  const date = dayjs(timestamp);
  return date.isValid() ? date.format('YYYY-MM-DD HH:mm:ss') : '';
}
