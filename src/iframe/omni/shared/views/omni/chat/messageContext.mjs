export const buildSendContext = (conversation = {}, context = null) => {
  const serviceAccount = conversation.service_account || conversation.email_service_account || "";
  const serviceAccountName = conversation.service_account_name || "";
  const nextContext = { ...(context || {}) };
  if (!nextContext.service_account && serviceAccount) nextContext.service_account = serviceAccount;
  if (!nextContext.service_account_name && serviceAccountName) nextContext.service_account_name = serviceAccountName;
  return Object.keys(nextContext).length ? nextContext : null;
};
