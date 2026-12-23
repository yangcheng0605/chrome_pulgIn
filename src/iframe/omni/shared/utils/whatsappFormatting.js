const URL_REGEXP = /([hH][tT]{2}[pP]:\/\/|[hH][tT]{2}[pP][sS]:\/\/|[wW]{3}\.|[wW][aA][pP]\.|[fF][tT][pP]\.|[fF][iI][lL][eE]\.)[-A-Za-z0-9+&@#/%?=~_|!:,.;]+[-A-Za-z0-9+&@#/%=~_|]/g;
const URL_AT_START_REGEXP = new RegExp(`^(?:${URL_REGEXP.source})`);

const emojiCandidate = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
const emojiPresentation = /\p{Emoji_Presentation}/u;
const emojiVariation = /\uFE0F|\p{Emoji_Modifier}/u;
const emojiKeycap = /^[#*0-9]\uFE0F?\u20E3$/u;
const emojiSegmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
// 旧浏览器没有 Segmenter 时仍保留肤色、旗帜、键帽和 ZWJ 序列的完整性。
const emojiSequence = /\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?/gu;

/** 仅隔离彩色表情，普通数字、版权符号及显式文本字形不受影响。 */
export const splitWhatsappEmojiText = (value) => {
  const text = String(value || "");
  if (!text || !emojiCandidate.test(text)) return [{ text, emoji: false }];
  const parts = [];
  const append = (segment, emoji) => {
    const previous = parts[parts.length - 1];
    if (!emoji && previous && !previous.emoji) previous.text += segment;
    else if (segment) parts.push({ text: segment, emoji });
  };
  const appendSegment = segment => append(segment, emojiCandidate.test(segment) && !segment.includes("\uFE0E")
    // 现有面板包含未带 VS16 的补充平面象形符号（如 🖐），同样需要隔离。
    && (emojiPresentation.test(segment) || emojiVariation.test(segment) || emojiKeycap.test(segment)
      || segment.codePointAt(0) >= 0x1F000));
  if (emojiSegmenter) {
    for (const { segment } of emojiSegmenter.segment(text)) appendSegment(segment);
  } else {
    let offset = 0;
    for (const match of text.matchAll(emojiSequence)) {
      append(text.slice(offset, match.index), false);
      appendSegment(match[0]);
      offset = match.index + match[0].length;
    }
    append(text.slice(offset), false);
  }
  return parts;
};

export const escapeWhatsappHtml = (text = "") => String(text).replace(/[&<>"']/g, char => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

export const whatsappEmojiTextToHtml = text => splitWhatsappEmojiText(text).map(part => part.emoji
  ? `<span class="wa-format-emoji" contenteditable="false">${escapeWhatsappHtml(part.text)}</span>`
  : escapeWhatsappHtml(part.text)).join("");

const renderPlainText = (text) => {
  let html = "";
  let lastIndex = 0;
  String(text).replace(URL_REGEXP, (url, ...args) => {
    const offset = args[args.length - 2];
    html += whatsappEmojiTextToHtml(text.slice(lastIndex, offset));
    const safeUrl = escapeWhatsappHtml(url);
    html += `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="wa-format-link">${safeUrl}</a>`;
    lastIndex = offset + url.length;
    return url;
  });
  return html + whatsappEmojiTextToHtml(text.slice(lastIndex));
};

// WhatsApp 的行内代码不能紧贴字母、数字或下划线；使用 Unicode 分类覆盖中文等文字。
export const isWhatsappCodeWordCharacter = value => /[\p{L}\p{N}\p{M}_]/u.test(value || "");

const renderInline = (source, before = "", after = "") => {
  let html = "";
  let plain = "";
  let index = 0;
  const flushPlain = () => {
    html += renderPlainText(plain);
    plain = "";
  };

  while (index < source.length) {
    const url = source.slice(index).match(URL_AT_START_REGEXP)?.[0];
    if (url) {
      flushPlain();
      const safeUrl = escapeWhatsappHtml(url);
      html += `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="wa-format-link">${safeUrl}</a>`;
      index += url.length;
      continue;
    }
    const marker = source[index];
    if (["`", "*", "_", "~"].includes(marker)) {
      const end = source.indexOf(marker, index + 1);
      const body = end > index ? source.slice(index + 1, end) : "";
      const codeBoundaryValid = marker !== "`" || (!isWhatsappCodeWordCharacter(source.slice(Math.max(0, index - 2), index).match(/.$/u)?.[0] || before)
        && !isWhatsappCodeWordCharacter(source.slice(end + 1, end + 3).match(/^./u)?.[0] || after));
      if (end > index + 1 && !/^\s|\s$/.test(body) && codeBoundaryValid) {
        flushPlain();
        if (marker === "`") html += `<code class="wa-format-inline-code">${whatsappEmojiTextToHtml(body)}</code>`;
        if (marker === "*") html += `<strong>${renderInline(body, marker, marker)}</strong>`;
        if (marker === "_") html += `<em>${renderInline(body, marker, marker)}</em>`;
        if (marker === "~") html += `<s>${renderInline(body, marker, marker)}</s>`;
        index = end + 1;
        continue;
      }
    }
    plain += source[index];
    index += 1;
  }
  flushPlain();
  return html;
};

/**
 * 将 WhatsApp 文本标记转换成安全 HTML，仅供明确的 WhatsApp 消息使用。
 */
export const whatsappTextToHtml = (text) => {
  if (!text) return "";
  const lines = String(text).split("\n");
  let html = "";
  let listType = "";
  const closeList = () => {
    if (listType) html += `</${listType}>`;
    listType = "";
  };

  lines.forEach(line => {
    const unordered = line.match(/^[-*] (.*)$/);
    const ordered = line.match(/^\d+\. (.*)$/);
    if (unordered || ordered) {
      const nextListType = unordered ? "ul" : "ol";
      if (listType !== nextListType) {
        closeList();
        html += `<${nextListType} class="wa-format-list">`;
        listType = nextListType;
      }
      const itemContent = (unordered || ordered)[1];
      html += `<li>${itemContent ? renderInline(itemContent) : "<br>"}</li>`;
      return;
    }

    closeList();
    if (line.startsWith("> ")) {
      const content = line.slice(2);
      // 空引用也需要真实行盒，否则浏览器会把首次输入落到引用外，并且无法显示引用标记。
      html += `<blockquote class="wa-format-quote">${renderInline(content)}${content.trim() ? "" : "<br>"}</blockquote>`;
      return;
    }
    html += `<div class="wa-format-line">${line ? renderInline(line) : "<br>"}</div>`;
  });
  closeList();
  return html;
};

/**
 * 多渠道会话从 WhatsApp 切换到其他渠道时移除编辑器生成的标记，避免客户看到源格式。
 */
export const stripWhatsAppFormatting = (text) => String(text || "")
  .split("\n")
  .map(line => line
    .replace(/^>\s/, "")
    .replace(/^[-*]\s/, "")
    .replace(/^\d+\.\s/, "")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/_([^_\n]+)_/g, "$1")
    .replace(/~([^~\n]+)~/g, "$1"))
  .join("\n");
