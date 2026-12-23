import { identityKey } from './teamTransition.mjs';

const storageKey = 'nxlink-omni-host-logout';
const emailStorageKey = 'nxlink-omni-email-logout';
const confirmedCodes = new Set(['0', '12001', '12109']);

export function isConfirmedHostLogout(code) {
  return (typeof code === 'number' || typeof code === 'string') && confirmedCodes.has(String(code));
}

export function createHostLogout(storage) {
  async function prepare(identity, destination, source) {
    return { fingerprint: await identityKey(identity), destination, source };
  }

  async function read(identity) {
    try {
      const raw = storage.getItem(storageKey);
      const previous = storage.getItem(emailStorageKey);
      if (!raw && !previous) return null;
      const fingerprint = await identityKey(identity);
      const saved = JSON.parse(raw || 'null');
      if (saved?.fingerprint === fingerprint && ['email', 'google'].includes(saved.destination)) return saved;
      if (previous === fingerprint) return { fingerprint, destination: 'email' };
    } catch (_) { /* An unreadable checkpoint cannot authorize recovery. */ }
    return null;
  }

  function confirm({ fingerprint, destination, source }) {
    try {
      // Persist the document ID without the CRM URL, which may contain private query parameters.
      const recipient = source && { tabId: source.tabId, documentId: source.documentId };
      storage.setItem(storageKey, JSON.stringify({ fingerprint, destination, source: recipient }));
    } catch (_) { /* The current popup still completes logout. */ }
  }

  function clear({ fingerprint }) {
    try {
      const saved = JSON.parse(storage.getItem(storageKey) || 'null');
      if (saved?.fingerprint === fingerprint) storage.removeItem(storageKey);
      if (storage.getItem(emailStorageKey) === fingerprint) storage.removeItem(emailStorageKey);
    } catch (_) { /* The cleared session will not match this checkpoint again. */ }
  }

  return { prepare, read, confirm, clear };
}
