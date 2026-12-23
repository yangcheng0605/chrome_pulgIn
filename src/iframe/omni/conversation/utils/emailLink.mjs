/** 模块：校验邮件编辑器链接并处理打开方式，阻止不支持的地址协议。 */
/** Match ordinary email links while rejecting executable/embedded document schemes. */
export function normalizeEmailLink(raw) {
  let value = String(raw || '').trim();
  if (!value || /[\u0000-\u001f\u007f]/.test(value)) return '';
  if (/^(#|\/(?!\/)|\.{1,2}\/)/.test(value)) return value;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) value = `mailto:${value}`;
  else if (/^\/\//.test(value)) value = `https:${value}`;
  else if (!/^[a-z][a-z\d+.-]*:/i.test(value) && /^[^\s/]+\.[^\s/]+/.test(value))
    value = `https://${value}`;
  try {
    const url = new URL(value);
    if (['http:', 'https:', 'ftp:'].includes(url.protocol)) return url.hostname ? url.href : '';
    if (url.protocol === 'mailto:')
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.pathname) ? url.href : '';
    if (url.protocol === 'tel:')
      return /^\+?[\d(). -]+$/.test(url.pathname) && /\d/.test(url.pathname) ? url.href : '';
  } catch (_) {
    /* Keep validation beside the address field. */
  }
  return '';
}
