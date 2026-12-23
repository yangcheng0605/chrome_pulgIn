// Template list items, local echoes and transcript messages do not share one shape.
export const getCarouselCards = (record) => {
  if (!record || typeof record !== "object") return [];
  const sources = [record, record.message, record.whatsAppTemplate, record.message?.whatsAppTemplate, record.message?.template];
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    if (Array.isArray(source.carousel_cards)) return source.carousel_cards;
    const cards = source.components?.find?.((component) => component?.type === "CAROUSEL")?.cards;
    if (Array.isArray(cards)) return cards;
  }
  return [];
};

export const toCarouselDisplayCards = (record) => getCarouselCards(record).map((card) => {
  const components = Array.isArray(card?.components) ? card.components : [];
  const header = components.find((component) => component?.type === "HEADER") || {};
  const body = components.find((component) => component?.type === "BODY") || {};
  const buttons = components.find((component) => component?.type === "BUTTONS") || {};
  const example = header.example || {};
  const parameter = header.parameters?.[0];
  const document = header.document || parameter?.document;
  const video = header.video || parameter?.video;
  const format = header.format || (video ? "VIDEO" : document ? "DOCUMENT" : "IMAGE");
  const media = (String(format).toUpperCase() === "DOCUMENT" && document) ||
    header.image || header.video || parameter?.image || parameter?.video || {};
  return {
    format,
    mediaId: header.media_id || header.mediaId || media.id || "",
    url: header.url || media.link || example.custom_header_handle_url || "",
    filename: header.filename || header.file_name || header.fileName || media.filename || media.file_name || media.fileName || "",
    body: body.text || "",
    buttons: Array.isArray(buttons.buttons) ? buttons.buttons : [],
  };
});
