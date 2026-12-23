export function isCurrentAgentLoggedOutEvent(response = {}, currentAgentId) {
  const message = response?.message || {};
  const eventAgentId = String(message.agent_id ?? "");
  const loggedInAgentId = String(currentAgentId ?? "");

  return response?.message_type === "event" &&
    response?.method === "agent-status" &&
    String(message.status || "").toUpperCase() === "LOGGED_OUT" &&
    eventAgentId !== "" &&
    loggedInAgentId !== "" &&
    eventAgentId === loggedInAgentId;
}
