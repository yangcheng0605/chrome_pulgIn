export function parseAgentStatusCode(value) {
  const code = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isSafeInteger(code) && code > 0 ? code : null;
}

export function findHostAgentStatus(options, value) {
  const code = parseAgentStatusCode(value);
  if (code === null) return undefined;
  const status = code === 67 ? 'READY' : 'NOT_READY';
  return options.find(option => option.status === status && Number(option.reasonCode) === code);
}

export function confirmedAgentStatusCode(options, status, reasonCode) {
  if (status !== 'READY' && status !== 'NOT_READY') return null;
  const code = status === 'READY' ? 67 : parseAgentStatusCode(reasonCode);
  return findHostAgentStatus(options, code)?.status === status ? code : null;
}

export function claimHostAgentStatus(previous, source, now = Date.now()) {
  const owner = previous?.source;
  const differentDocument = owner && (source.tabId !== owner.tabId ||
    (source.documentId ? source.documentId !== owner.documentId : source.url !== owner.url));
  if (differentDocument && previous.retryAt > now) return null;
  // The platform broadcasts state without a command ID. A retry from another document
  // can still change the status, but the first matching event cannot be attributed to either request.
  return { source, retryAt: now + 30000, ambiguous: Boolean(differentDocument || previous?.ambiguous) };
}
