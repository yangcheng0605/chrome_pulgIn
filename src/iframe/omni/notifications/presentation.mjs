export const messageCategories = ['alert', 'client'];
export const messageSources = ['js', 'websocket', 'webrtc'];

const knownCategories = new Set(['system', 'broadcast', 'alert', 'business', 'task', 'client']);
const sourceNames = { js: 'JS', websocket: 'WebSocket', webrtc: 'WebRTC', api: 'API' };

export function filterMessageCenter(messages, categories, sources) {
  return messages.filter(item => {
    const category = knownCategories.has(item.method) ? item.method : 'alert';
    return (!categories.length || categories.includes(category)) &&
      (!sources.length || sources.includes(item.source));
  });
}

export function formatMessageSource(source) {
  return (Object.hasOwn(sourceNames, source) ? sourceNames[source] : String(source || '').toUpperCase()) || '—';
}

export function formatMessageTime(value, timeZone) {
  const time = Number(value);
  if (!Number.isFinite(time)) return '—';
  const zone = String(timeZone || '').match(/^UTC([+-])(\d{2}):(\d{2})$/);
  const minutes = zone ? (Number(zone[2]) * 60 + Number(zone[3])) * (zone[1] === '-' ? -1 : 1) : 0;
  const date = new Date(time + minutes * 60000);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 19).replace('T', ' ') : '—';
}
