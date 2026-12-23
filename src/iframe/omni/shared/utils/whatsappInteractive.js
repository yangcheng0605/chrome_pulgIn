const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

// 老接口平铺 interactive，新架构 transcript 放在 message 内；只读取，不改写消息原文。
export const getMessageInteractive = message => {
  if (isRecord(message?.interactive)) return message.interactive;
  return isRecord(message?.message?.interactive) ? message.message.interactive : null;
};

export const getWhatsAppOriginalMessage = row => row?.message?.original?.messages?.[0];

// 历史记录可能只保留 WhatsApp 原始回调，工作台的实时包也可能使用这个结构。
export const getWhatsAppInteractive = row => [
  row?.interactive,
  row?.message?.interactive,
  getWhatsAppOriginalMessage(row)?.interactive,
  row?.message?.original?.interactive,
].find(value => isRecord(value) && typeof value.type === "string" && value.type.trim()) || null;

export const getWhatsAppRichMessageType = row => {
  if (row?.method && row.method !== "send") return "";
  const types = ["contacts", "interactive", "button"];
  const type = row?.message_type;
  if (types.includes(type)) return type;
  if (type && (type !== "text" || row?.message?.text || row?.content)) return "";
  const nested = row?.message?.message_type || row?.message?.type || getWhatsAppOriginalMessage(row)?.type;
  return types.includes(nested) ? nested : getWhatsAppInteractive(row) ? "interactive" : "";
};

export const isWhatsAppInteractiveReply = interactive =>
  ["button_reply", "list_reply", "nfm_reply"].includes(interactive?.type);

// 只有回复按钮消息拥有 reply 按钮，voice_call 等类型不能套用按钮数组结构。
export const getReplyButtons = interactive => {
  if (interactive?.type !== "button" || !Array.isArray(interactive.action?.buttons)) return [];
  return interactive.action.buttons.filter(button => isRecord(button) && isRecord(button.reply)
    && typeof button.reply.title === "string" && button.reply.title.trim());
};

export const getTemplateButtons = component => Array.isArray(component?.buttons)
  ? component.buttons.filter(isRecord) : [];
