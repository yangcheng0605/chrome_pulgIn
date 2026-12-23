const reservedEvents = new Set([
  'login', 'callOut', 'hangupConfig', 'webCallReceived', 'ackMessage', 'userCustomConfig', 'userCustomButton',
  'extensionClose', 'changeAgentStatus', 'loginOut', 'toEmailLogin',
]);
const styleProperties = new Set([
  'background-color', 'color', 'border', 'border-color', 'border-style', 'border-width', 'border-radius',
  'box-shadow', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height',
  'text-align', 'text-decoration', 'text-shadow', 'width', 'height', 'padding',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block',
]);

export const defaultHostButton = { show: false, buttonText: '', eventName: '', style: {} };

function appearanceStyle(input) {
  const style = {};
  for (const [name, value] of Object.entries(input)) {
    const css = name === 'background' ? 'background-color' :
      name.replace(/[A-Z]/g, character => '-' + character.toLowerCase());
    if (styleProperties.has(css) && (typeof value === 'string' || Number.isFinite(value))) style[css] = value;
  }
  return style;
}

export function updateHostButton(current, content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return current;
  const next = { ...current };
  if (typeof content.show === 'boolean' || content.show === null) next.show = content.show === true;
  if (typeof content.buttonText === 'string' || content.buttonText === null) next.buttonText = content.buttonText || '';
  if (typeof content.eventName === 'string' || content.eventName === null) {
    const name = content.eventName || '';
    next.eventName = name.trim() && !reservedEvents.has(name) ? name : '';
  }
  if (content.style === null) next.style = {};
  else if (content.style && typeof content.style === 'object' && !Array.isArray(content.style)) {
    next.style = appearanceStyle(content.style);
  }
  return current.show === next.show && current.buttonText === next.buttonText && current.eventName === next.eventName &&
    JSON.stringify(current.style) === JSON.stringify(next.style) ? current : next;
}
