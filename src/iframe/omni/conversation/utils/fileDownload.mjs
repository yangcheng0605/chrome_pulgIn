/** Keep signed media URLs intact while rejecting non-web URLs and embedded credentials. */
export function fileDownloadUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? value : '';
  } catch (_) { return ''; }
}

function decoded(value) {
  try { return decodeURIComponent(value); } catch (_) { return value; }
}

export function fileDownloadName(filename, disposition, url) {
  if (filename) return filename;
  const encoded = /(?:^|;)\s*filename\*\s*=\s*UTF-8'[^']*'([^;]+)/i.exec(disposition || '')?.[1];
  if (encoded?.trim()) return decoded(encoded.trim());
  const ordinary = /(?:^|;)\s*filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/i.exec(disposition || '');
  if (ordinary) {
    const name = ordinary[1]?.replace(/\\(["\\])/g, '$1') || ordinary[2]?.trim();
    if (name) return name;
  }
  return decoded(new URL(url).pathname.split('/').pop()) || 'attachment';
}

export async function saveFileAttachment(url, filename, signal) {
  const response = await fetch(url, { signal, credentials: 'omit' });
  if (!response.ok) throw Error('Attachment download failed');
  const blob = await response.blob();
  if (signal.aborted) return;

  const link = document.createElement('a');
  link.download = fileDownloadName(filename, response.headers.get('Content-Disposition'), response.url || url);
  const objectUrl = URL.createObjectURL(blob);
  try {
    link.href = objectUrl;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
