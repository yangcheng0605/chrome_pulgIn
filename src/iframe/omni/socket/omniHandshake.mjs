// The server selects only omni.chat.v1. Neither credential enters the request URI.
export async function prepareOmniHandshake({ origin, token, windowId, lang, signal, request = fetch }) {
  if (!token) throw Object.assign(new Error("Missing session"), { status: 401 });
  const chatPath = "/gw/v1/omni/ag/chat";
  const params = new URLSearchParams({ wind_unique_id: windowId, lang });
  const ticketUrl = new URL(chatPath + "/ticket", origin);
  if (ticketUrl.protocol !== "https:") throw new Error("Chat ticket requires an HTTPS service origin");
  ticketUrl.search = params.toString();
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 10000);
  try {
    const response = await request(ticketUrl.href, {
      method: "POST",
      credentials: "omit",
      headers: { Authorization: token },
      redirect: "error",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw Object.assign(new Error("Chat authorization failed"), { status: response.status });
    }
    const { ticket } = await response.json();
    if (typeof ticket !== "string" || !/^[a-f0-9]{64}$/.test(ticket)) {
      throw new Error("Invalid chat ticket");
    }
    const socketUrl = new URL(chatPath, origin);
    socketUrl.protocol = "wss:";
    return { url: socketUrl.href, protocols: ["omni.chat.v1", "ticket." + ticket] };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
