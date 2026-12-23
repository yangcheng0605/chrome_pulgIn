const ticketFormat = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function temporaryStatus(value) {
  const status = Number(value);
  return status === 408 || status === 429 || (status >= 500 && status < 600);
}

function ticketUnavailable(retryable = false) {
  return Object.assign(new Error('ASM WebSocket ticket unavailable'), { retryable });
}

export async function prepareLegacyAsmHandshake({ origin, ticketPath, sipNumber, asmIp, headers, signal }) {
  const ticketUrl = new URL(ticketPath, origin);
  if (ticketUrl.protocol !== 'https:') throw ticketUnavailable();
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 10000);
  try {
    let response;
    try {
      response = await fetch(ticketUrl, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: '{}',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch (_) {
      throw ticketUnavailable(true);
    }
    if (!response.ok) throw ticketUnavailable(temporaryStatus(response.status));
    const result = await response.json();
    const ticket = result?.data?.ticket;
    if (result?.code !== 0 || typeof ticket !== 'string' || !ticketFormat.test(ticket)) {
      throw ticketUnavailable(result?.networkError === true || temporaryStatus(result?.code));
    }

    const socketUrl = new URL('/cc/asm/websocket', origin);
    socketUrl.protocol = 'wss:';
    socketUrl.searchParams.set('sipNumber', sipNumber);
    socketUrl.searchParams.set('asmIp', asmIp || '');
    return { url: socketUrl.href, protocols: ['nxlink.asm.v1', `ticket.${ticket}`] };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}
