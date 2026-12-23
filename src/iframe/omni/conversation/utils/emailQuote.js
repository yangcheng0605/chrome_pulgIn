/** 模块：生成邮件回复引用正文和预填草稿，规范化引用样式及原附件名称。 */
import { emailAddress, emailSentTime } from '../../customers/utils/emailMessage.js';
import { normalizeEmailLink } from './emailLink.mjs';

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const allowedTags = new Set(
  'p div span br hr b strong i em u s strike del ins small sub sup pre code blockquote h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col a img font'.split(
    ' '
  )
);
const droppedTags = new Set(
  'script style iframe frame frameset object embed applet form input button select option optgroup textarea fieldset legend link meta base head title template noscript svg math audio video source track canvas portal'.split(
    ' '
  )
);
const blockTags = new Set(
  'p div hr pre blockquote h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table thead tbody tfoot tr caption'.split(
    ' '
  )
);
const voidTags = new Set(['br', 'hr', 'img', 'col']);
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** A detached template uses the browser HTML parser without activating resources or scripts.
 * Browser DOM is required; Node callers must supply a real parser-backed DOM test adapter.
 */
function parseHtml(html) {
  if (typeof document === 'undefined' || !document.createElement)
    throw new Error('Email reply HTML requires a browser DOM');
  const template = document.createElement('template');
  if (!template.content) throw new Error('Inert HTML templates are unavailable');
  template.innerHTML = html;
  return template.content;
}

function safeColor(value) {
  const color = String(value || '').trim();
  return /^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|[a-z]{1,24}|rgba?\([\d.,% /]+\))$/i.test(color)
    ? color
    : '';
}
function whiteBackground(value) {
  const color = value.toLowerCase().replace(/\s+/g, '');
  return [
    'white',
    '#fff',
    '#ffff',
    '#ffffff',
    '#ffffffff',
    'rgb(255,255,255)',
    'rgba(255,255,255,1)',
    'rgb(100%,100%,100%)',
    'rgba(100%,100%,100%,1)',
  ].includes(color);
}
function safeDimension(value) {
  const match = /^(\d+(?:\.\d+)?)(px|pt|em|rem|%)?$/.exec(String(value || '').trim());
  return match && Number(match[1]) <= (match[2] === '%' ? 100 : 1200) ? match[0] : '';
}

export function inlineEmailImageUrl(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return '';
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url.href : '';
  } catch (_) {
    return '';
  }
}

function inlineStyle(element) {
  const style = element.style;
  if (!style) return '';
  const result = [];
  const add = (name, value) => {
    if (value) result.push(`${name}:${value}`);
  };
  // CSSOM parses declarations; finite value grammars reject URLs and arbitrary CSS functions.
  for (const name of ['color', 'background-color']) {
    const value = safeColor(style.getPropertyValue(name));
    if (name !== 'background-color' || !whiteBackground(value)) add(name, value);
  }
  const properties = {
    'font-weight': /^(?:normal|bold|bolder|lighter|[1-9]00)$/,
    'font-style': /^(?:normal|italic|oblique)$/,
    'text-align': /^(?:left|right|center|justify|start|end)$/,
    'text-decoration':
      /^(?:none|underline|line-through|overline)(?: (?:underline|line-through|overline))*$/,
    'white-space': /^(?:normal|pre|pre-wrap|pre-line)$/,
    'vertical-align': /^(?:top|middle|bottom|baseline|sub|super)$/,
  };
  for (const [name, pattern] of Object.entries(properties)) {
    const value = style.getPropertyValue(name).trim().toLowerCase();
    if (pattern.test(value)) add(name, value);
  }
  for (const name of ['font-size', 'width', 'height'])
    add(name, safeDimension(style.getPropertyValue(name)));
  const border = style.getPropertyValue('border-left').trim();
  if (/^\d{1,2}px solid /i.test(border) && safeColor(border.replace(/^\d{1,2}px solid /i, ''))) {
    add('border-left', border);
  }
  for (const name of ['padding', 'margin', 'margin-top']) {
    const value = style.getPropertyValue(name).trim();
    const dimensions = value.split(/\s+/);
    if (dimensions.length <= 4 && dimensions.every(part => part === '0' || /^\d{1,2}px$/.test(part))) add(name, value);
  }
  if (['img', 'table'].includes(element.localName)) add('max-width', '100%');
  return result.join(';');
}

function quoteNode(node) {
  if (node.nodeType === 3) return escapeHtml(node.nodeValue);
  if (node.nodeType !== 1) return '';
  const tag = node.localName.toLowerCase();
  if (node.namespaceURI !== HTML_NAMESPACE || droppedTags.has(tag)) return '';
  const contents = () => Array.from(node.childNodes, quoteNode).join('');
  if (!allowedTags.has(tag)) return contents();
  const attrs = [];
  const add = (name, value) => {
    if (value) attrs.push(`${name}="${escapeHtml(value)}"`);
  };
  const get = (name) => node.getAttribute(name) || '';
  add('title', get('title'));
  if (/^(?:ltr|rtl|auto)$/.test(get('dir'))) add('dir', get('dir'));
  if (tag === 'a') {
    add('href', normalizeEmailLink(get('href')));
    if (get('target') === '_blank') {
      add('target', '_blank');
      add('rel', 'noopener noreferrer');
    }
  }
  if (tag === 'img') {
    const url = inlineEmailImageUrl(get('src'));
    if (!url) return escapeHtml(get('alt'));
    add('src', url);
    add('alt', get('alt'));
    add('referrerpolicy', 'no-referrer');
  }
  if (['table', 'td', 'th', 'col', 'img'].includes(tag)) {
    for (const name of ['width', 'height']) add(name, safeDimension(get(name)));
  }
  if (['td', 'th', 'col'].includes(tag)) {
    for (const name of ['colspan', 'rowspan', 'span']) {
      const value = get(name);
      if (/^[1-9]\d?$/.test(value)) add(name, value);
    }
  }
  if (['table', 'td', 'th', 'tr'].includes(tag)) {
    const color = safeColor(get('bgcolor'));
    if (!whiteBackground(color)) add('bgcolor', color);
    for (const name of ['border', 'cellpadding', 'cellspacing']) {
      if (/^\d{1,2}$/.test(get(name))) add(name, get(name));
    }
  }
  if (tag === 'font') {
    add('color', safeColor(get('color')));
    if (/^[1-7]$/.test(get('size'))) add('size', get('size'));
  }
  add('style', inlineStyle(node));
  return `<${tag}${attrs.length ? ` ${attrs.join(' ')}` : ''}>${
    voidTags.has(tag) ? '' : `${contents()}</${tag}>`
  }`;
}

function textContent(node) {
  if (node.nodeType === 3) return node.nodeValue || '';
  const tag = node.localName;
  if (tag === 'br') return '\n';
  const text = Array.from(node.childNodes || [], textContent).join('');
  if (['td', 'th'].includes(tag)) return `${text}\t`;
  return blockTags.has(tag) ? `${text}\n` : text;
}

export function readEmailBody(html) {
  const safeHtml = Array.from(parseHtml(html || '').childNodes, quoteNode).join('');
  const content = parseHtml(safeHtml);
  return {
    html: safeHtml,
    text: textContent(content).replace(/\u00a0/g, ' ').trim(),
    hasImages: Boolean(content.querySelector('img')),
  };
}

/** Build a local reply draft only. Recipient validation and attachment ownership stay with the form. */
export function buildEmailReplyDraft(detail = {}, { t } = {}) {
  if (typeof t !== 'function') throw new TypeError('Email reply translation function is required');
  detail = detail || {};
  const subject = String(detail.subject || detail.title || '');
  const from = emailAddress(detail.from);
  const label = (name) => escapeHtml(t(`workbench.emailDraft.${name}`));
  const header = (name, value) => `<div>${label(name)}: ${escapeHtml(value || '--')}</div>`;
  const attachments = Array.isArray(detail.attachments) ? detail.attachments.filter(Boolean) : [];
  const names = attachments
    .map((item) =>
      typeof item === 'string' ? item : item.file_name || item.filename || item.storage_key || '--'
    )
    .join(', ');
  const original = detail.html_body || detail.body || '';
  const quoted = original
    ? Array.from(parseHtml(String(original)).childNodes, quoteNode).join('')
    : `<div style="white-space:pre-wrap">${escapeHtml(detail.text_body || '')}</div>`;
  const body =
    '<p><br></p><p><br></p>' +
    '<blockquote style="border-left:3px solid #d9d9d9;margin:12px 0 0;padding:12px 14px;color:#666">' +
    `<div><strong>----- ${label('originalEmail')} -----</strong></div>` +
    header('from', from) +
    header('sentAt', detail.internal_date || emailSentTime(detail.original_time)) +
    header('to', emailAddress(detail.to)) +
    header('subject', subject) +
    (names ? header('attachments', names) : '') +
    `<div style="margin-top:10px">${quoted}</div></blockquote>`;
  return {
    to: from,
    cc: [],
    subject: /^re:/i.test(subject.trim()) ? subject : `Re: ${subject}`,
    body,
    textBody: textContent(parseHtml(body)).trim(),
  };
}
