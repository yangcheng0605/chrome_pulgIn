// A token change supersedes both successes and failures of the previous request.
// Only the latest attempt may deliver a socket or report an authentication error.
function createOmniDialer({ getToken, prepareHandshake, WebSocket }) {
  let current;

  function cancel() {
    current?.controller.abort();
    current = null;
  }

  async function open(onOpen, onFailure) {
    const token = getToken();
    if (current && current.token === token) return;
    cancel();
    const attempt = { token, controller: new AbortController() };
    current = attempt;
    let socket;
    try {
      if (!token) throw Object.assign(new Error("Missing session"), { status: 401 });
      const { url, protocols } = await prepareHandshake(token, attempt.controller.signal);
      if (current !== attempt) return;
      if (token !== getToken()) return open(onOpen, onFailure);
      socket = new WebSocket(url, protocols);
    } catch (error) {
      if (current !== attempt) return;
      if (token !== getToken()) return open(onOpen, onFailure);
      current = null;
      onFailure({ code: [401, 403].includes(error?.status) ? 4001 : 1006 });
      return;
    }
    current = null;
    onOpen(socket);
  }

  return { open, cancel };
}

module.exports = { createOmniDialer };
