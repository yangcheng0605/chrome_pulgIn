<template>
  <div
    class="whatsapp-format-editor"
    :class="{
      'whatsapp-format-editor--disabled': disabled,
      'whatsapp-format-editor--toolbar-visible': toolbarVisible,
    }"
  >
    <div class="whatsapp-format-toolbar-reveal" :aria-hidden="String(!toolbarVisible)">
      <div class="whatsapp-format-toolbar" role="toolbar" :aria-label="toolbarLabel">
        <a-tooltip
          v-for="item in toolbarItems"
          :key="item.key"
          placement="top"
          color="#fff"
          overlayClassName="whatsapp-format-tooltip"
          :mouseEnterDelay="0.18"
        >
          <template #title>
            <div class="whatsapp-format-tooltip__content">
              <div class="whatsapp-format-tooltip__label">{{ item.label }}</div>
              <div class="whatsapp-format-tooltip__meta">
                <code>{{ item.syntax }}</code>
                <kbd>{{ item.shortcut }}</kbd>
              </div>
            </div>
          </template>
          <button
            type="button"
            class="whatsapp-format-button"
            :class="[`whatsapp-format-button--${item.key}`, { 'is-active': activeFormats[item.key] }]"
            :aria-label="item.label"
            :aria-pressed="String(Boolean(activeFormats[item.key]))"
            :data-format-key="item.key"
            :tabindex="toolbarVisible ? 0 : -1"
            @mousedown.prevent="saveSelectionRange"
            @click="applyFormat(item)"
          >
            <span v-if="item.key === 'bold'" class="format-letter format-letter--bold">B</span>
            <span v-else-if="item.key === 'italic'" class="format-letter format-letter--italic">I</span>
            <span v-else-if="item.key === 'strike'" class="format-letter format-letter--strike">S</span>
            <svg v-else-if="item.key === 'bulletList'" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>
            <svg v-else-if="item.key === 'orderedList'" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h12M9 12h12M9 18h12M3 4h1v4M3 11h2l-2 3h2M3 17h2l-2 3h2"/></svg>
            <span v-else-if="item.key === 'quote'" class="format-letter format-letter--quote">“</span>
            <span v-else class="format-letter format-letter--code">&lt;/&gt;</span>
          </button>
        </a-tooltip>
      </div>
    </div>
    <div
      ref="editorRef"
      class="whatsapp-format-content notranslate"
      :class="{ 'has-forbidden-word': hasForbiddenWord }"
      :contenteditable="disabled ? 'false' : 'true'"
      translate="no"
      :data-placeholder="placeholder"
      role="textbox"
      :aria-label="placeholder"
      aria-multiline="true"
      :aria-disabled="String(disabled)"
      spellcheck="true"
      @beforeinput="handleBeforeInput"
      @input="handleInput"
      @keydown="handleKeyDown"
      @keyup="$emit('keyup', $event)"
      @mouseup="restoreEmojiCaret"
      @focus="handleFocus"
      @blur="handleBlur"
      @paste="handlePaste"
      @compositionstart="handleCompositionStart"
      @compositionend="handleCompositionEnd"
    ></div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { escapeWhatsappHtml, isWhatsappCodeWordCharacter, splitWhatsappEmojiText, whatsappTextToHtml } from "./utils/whatsappFormatting";
import { locateServerSpansInTextNodes, sanitizeRenderSpans } from "./utils/sensitiveWord/sensitiveWordEditorSpans.mjs";

const props = defineProps({
  value: { type: String, default: "" },
  toolbarVisible: { type: Boolean, default: true },
  placeholder: { type: String, default: "" },
  disabled: { type: Boolean, default: false },
  translate: { type: Function, required: true },
  toolbarLabel: { type: String, default: 'WhatsApp text formatting' },
  respectPreventedKeydown: { type: Boolean, default: false },
  separateInlineFormats: { type: Boolean, default: false },
  forbiddenWords: { type: Array, default: () => [] },
  // 服务端敏感词命中区间（UTF-16，start 含头不含尾，与当前 raw 内容对齐）。
  // 传入数组即启用 server-span 渲染模式，legacy 匹配器不再构建或运行；
  // 不传（null/undefined）时保持 forbiddenWords legacy 模式。
  forbiddenMatches: { type: Array, default: null },
});
const emit = defineEmits([
  "update:value",
  "change",
  "input",
  "pressEnter",
  "keydown",
  "keyup",
  "focus",
  "blur",
  "hasForbiddenWord",
  "compositionstart",
  "compositionend",
]);
const t = key => props.translate(key);
const editorRef = ref(null);
const isComposing = ref(false);
const hasForbiddenWord = ref(false);
let savedSelectionRange = null;
let savedTypingFormats = null;
let removingEmptyInlineCode = false;
let insertingInlineCode = false;
let pendingInlineCodeLineBreak = null;
const activeFormats = reactive({
  bold: false,
  italic: false,
  strike: false,
  bulletList: false,
  orderedList: false,
  quote: false,
  inlineCode: false,
});
const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

const toolbarItems = computed(() => [
  { key: "bold", command: "bold", label: t("interactive.chat.idnex.format-bold"), syntax: "*text*", shortcut: isMac ? "⌘B" : "Ctrl+B" },
  { key: "italic", command: "italic", label: t("interactive.chat.idnex.format-italic"), syntax: "_text_", shortcut: isMac ? "⌘I" : "Ctrl+I" },
  { key: "strike", command: "strikeThrough", label: t("interactive.chat.idnex.format-strikethrough"), syntax: "~text~", shortcut: isMac ? "⌘⇧X" : "Ctrl+Shift+X" },
  { key: "bulletList", custom: "bullet-list", label: t("interactive.chat.idnex.format-bullet-list"), syntax: "- text", shortcut: isMac ? "⌘⇧8" : "Ctrl+Shift+8" },
  { key: "orderedList", custom: "ordered-list", label: t("interactive.chat.idnex.format-numbered-list"), syntax: "1. text", shortcut: isMac ? "⌘⇧7" : "Ctrl+Shift+7" },
  { key: "quote", custom: "quote", label: t("interactive.chat.idnex.format-quote"), syntax: "> text", shortcut: isMac ? "⌘⇧." : "Ctrl+Shift+." },
  { key: "inlineCode", custom: "inline-code", label: t("interactive.chat.idnex.format-inline-code"), syntax: "`text`", shortcut: isMac ? "⌘E" : "Ctrl+E" },
]);
const normalizeEditableText = text => String(text || "").replace(/\u200B/g, "").replace(/\u00A0/g, " ");

const wrapFormattedLines = (content, marker) => content.split("\n").map(line => {
  const normalized = normalizeEditableText(line);
  const [, leading = "", body = "", trailing = ""] = normalized.match(/^(\s*)(.*?)(\s*)$/) || [];
  return body ? `${leading}${marker}${body}${marker}${trailing}` : "";
}).join("\n");

// 只读取同一视觉行的相邻正文，忽略光标支点；不能跨 br、列表项或段落补空格。
// 不修改 DOM/选区，避免干扰输入法及浏览器原生撤销历史。
const inlineCodeNeighbor = (node, backward) => {
  const formatMarker = current => current?.classList?.contains("wa-format-inline-code") ? "`"
    : ({ STRONG: "*", B: "*", EM: "_", I: "_", S: "~", STRIKE: "~" }[current?.nodeName] || "");
  const edgeText = (current) => {
    if (current.nodeType === Node.TEXT_NODE) return normalizeEditableText(current.textContent);
    if (current.nodeType !== Node.ELEMENT_NODE) return "";
    if (["BR", "DIV", "P", "LI", "UL", "OL", "BLOCKQUOTE"].includes(current.nodeName)) return "\n";
    const marker = formatMarker(current);
    if (marker) return marker;
    const children = [...current.childNodes];
    if (backward) children.reverse();
    for (const child of children) {
      const text = edgeText(child);
      if (text) return text;
    }
    return "";
  };
  let current = node;
  while (current && current !== editorRef.value) {
    let sibling = backward ? current.previousSibling : current.nextSibling;
    while (sibling) {
      const text = edgeText(sibling);
      if (text) return backward ? [...text].slice(-1)[0] : [...text][0];
      sibling = backward ? sibling.previousSibling : sibling.nextSibling;
    }
    current = current.parentNode;
    if (!current || ["DIV", "P", "LI", "UL", "OL", "BLOCKQUOTE"].includes(current.nodeName)) break;
    // 带代码的斜体会在序列化时分段，代码本身不再受外层下划线包围。
    if (["EM", "I"].includes(current.nodeName)) continue;
    const marker = formatMarker(current);
    if (marker) return marker;
  }
  return "";
};

const containsInlineCode = node => node.nodeType === Node.ELEMENT_NODE
  && (node.classList.contains("wa-format-inline-code") || Boolean(node.querySelector(".wa-format-inline-code")));

const separateInlineFormat = (node, formatted, marker) => {
  if (!props.separateInlineFormats || !formatted) return formatted;
  // Selected text stays inside the markers; separate adjacent words outside them.
  const prefix = formatted.startsWith(marker) && isWhatsappCodeWordCharacter(inlineCodeNeighbor(node, true)) ? " " : "";
  const suffix = formatted.endsWith(marker) && isWhatsappCodeWordCharacter(inlineCodeNeighbor(node, false)) ? " " : "";
  return prefix + formatted + suffix;
};

// 依据 DOM 语义拆分斜体正文和代码，保留包围两者的粗体/删除线，正文中的反引号不参与分段。
const serializeItalicChildren = (node) => {
  let output = "";
  let plain = "";
  let endsWithCode = false;
  const append = (text, containsCode = false) => {
    if (!text) return;
    // 分段后新增的下划线也属于代码边界，不能只依据原 DOM 的粗体/删除线标签判断。
    if ((endsWithCode && isWhatsappCodeWordCharacter(text.slice(0, 2).match(/^./u)?.[0]))
      || (containsCode && text.startsWith("`") && isWhatsappCodeWordCharacter(output.slice(-2).match(/.$/u)?.[0]))) output += " ";
    output += text;
    endsWithCode = containsCode && text.endsWith("`");
  };
  const flushPlain = () => {
    append(wrapFormattedLines(plain, "_"));
    plain = "";
  };
  [...node.childNodes].forEach(child => {
    if (!containsInlineCode(child)) {
      plain += serializeInline(child);
      return;
    }
    flushPlain();
    if (child.classList.contains("wa-format-inline-code")) append(serializeInline(child), true);
    else {
      const content = serializeItalicChildren(child);
      const marker = { STRONG: "*", B: "*", S: "~", STRIKE: "~" }[child.nodeName];
      append(marker ? wrapFormattedLines(content, marker) : content, true);
    }
  });
  flushPlain();
  return output;
};

const serializeInline = (node, insideCode = false) => {
  if (node.nodeType === Node.TEXT_NODE) return normalizeEditableText(node.textContent);
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  if (node.dataset?.waCaretMarker !== undefined) return "";
  const isCode = node.classList.contains("wa-format-inline-code");
  const content = [...node.childNodes].map(child => serializeInline(child, insideCode || isCode)).join("");
  const tag = node.tagName.toLowerCase();
  if (tag === "strong" || tag === "b") return separateInlineFormat(node, wrapFormattedLines(content, "*"), "*");
  // 代码优先于斜体。分开包装周围正文，避免首尾下划线紧贴代码，导致接收端显示反引号。
  if (tag === "em" || tag === "i") return separateInlineFormat(node, node.querySelector(".wa-format-inline-code")
    ? serializeItalicChildren(node)
    : wrapFormattedLines(content, "_"), "_");
  if (tag === "s" || tag === "strike") return separateInlineFormat(node, wrapFormattedLines(content, "~"), "~");
  // 浏览器可能保留等价的嵌套代码包装，同一段内容只输出一层语法；正文中的反引号不改动。
  if (isCode) {
    if (insideCode) return content;
    const formatted = wrapFormattedLines(content, "`");
    const prefix = formatted.startsWith("`") && isWhatsappCodeWordCharacter(inlineCodeNeighbor(node, true)) ? " " : "";
    const suffix = formatted.endsWith("`") && isWhatsappCodeWordCharacter(inlineCodeNeighbor(node, false)) ? " " : "";
    return prefix + formatted + suffix;
  }
  if (tag === "br") return "\n";
  return content;
};

const isBlockElement = node => node.nodeType === Node.ELEMENT_NODE
  && ["DIV", "P", "UL", "OL", "BLOCKQUOTE"].includes(node.nodeName);

// execCommand 在不同浏览器中可能额外生成 div/p 包装，这里按块边界恢复真实换行。
const serializeMixedChildren = (node) => {
  let output = "";
  [...node.childNodes].forEach((child, index, children) => {
    const block = isBlockElement(child);
    if (block && output && !output.endsWith("\n")) output += "\n";
    output += block ? serializeBlock(child) : serializeInline(child);
    if (block && index < children.length - 1 && !output.endsWith("\n")) output += "\n";
  });
  return output;
};

const serializeList = (node, ordered) => {
  let sequence = 1;
  return [...node.children].flatMap(item => {
    const content = serializeMixedChildren(item);
    // 空列表项也要保留 WhatsApp 标记，否则父组件同步旧值后会删掉刚创建的列表和光标。
    if (!content.replace(/\u200B/g, "").trim()) {
      return ordered ? `${sequence++}. ` : "- ";
    }
    return content.split("\n").map(line => {
      const prefix = ordered ? `${sequence++}. ` : "- ";
      return line.replace(/\u200B/g, "").trim() ? `${prefix}${line}` : prefix;
    });
  }).join("\n");
};

const serializeBlock = (node) => {
  if (node.nodeType === Node.TEXT_NODE) return normalizeEditableText(node.textContent);
  const tag = node.tagName?.toLowerCase();
  if (tag === "ul") return serializeList(node, false);
  if (tag === "ol") return serializeList(node, true);
  if (tag === "blockquote") {
    const content = serializeMixedChildren(node);
    return content.split("\n").map(line => line.replace(/\u200B/g, "").trim() ? `> ${line}` : "").join("\n");
  }
  if (tag === "div" || tag === "p") return serializeMixedChildren(node);
  return serializeInline(node);
};

const getRawContent = () => {
  if (!editorRef.value) return "";
  // 根级代码片段与退出后的普通文本也可能处于同一视觉行，不能按根节点数补换行。
  return serializeMixedChildren(editorRef.value)
    .replace(/\n{3,}/g, "\n\n")
    // 只移除编辑器边缘的空行，保留空列表项末尾用于识别语法的空格（例如 "- "）。
    .replace(/^\n+|\n+$/g, "");
};

const saveSelectionRange = () => {
  const selection = window.getSelection();
  const editor = editorRef.value;
  if (!selection?.rangeCount || !editor?.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return;
  // 内容重建后浏览器可能把光标折叠到编辑器容器上，这不是用户选择的正文位置。
  if (selection.isCollapsed && selection.anchorNode === editor) return;
  savedSelectionRange = selection.getRangeAt(0).cloneRange();
  savedTypingFormats = selection.isCollapsed
    ? ["bold", "italic", "strikeThrough"].map(command => [command, document.queryCommandState(command)])
    : null;
};

// 点击工具栏时浏览器可能把光标恢复到上一次有文字的列表项，执行格式前恢复点击前的真实选区。
const restoreSelectionRange = () => {
  const editor = editorRef.value;
  const selection = window.getSelection();
  const range = savedSelectionRange?.cloneRange();
  editor?.focus({ preventScroll: true });
  if (!range || !editor?.contains(range.startContainer) || !editor.contains(range.endContainer)) return false;
  const current = selection.rangeCount ? selection.getRangeAt(0) : null;
  // 相同 DOM 选区也不能重复设置：这会清除浏览器保存的“后续输入关闭粗体”等状态。
  if (current && current.startContainer === range.startContainer && current.startOffset === range.startOffset
    && current.endContainer === range.endContainer && current.endOffset === range.endOffset) return true;
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
};

// 块级与行内格式在尚未输入文字时也属于有效编辑状态，避免占位提示覆盖格式光标。
const syncEmptyIndicator = () => {
  if (!editorRef.value) return;
  const hasText = Boolean(editorRef.value.textContent.replace(/\u200B/g, "").trim());
  const hasEmptyFormat = Boolean(editorRef.value.querySelector("blockquote, ul, ol, .wa-format-inline-code"));
  editorRef.value.dataset.empty = hasText || hasEmptyFormat ? "false" : "true";
};

const placeCaretAtEnd = () => {
  if (!editorRef.value) return;
  const range = document.createRange();
  range.selectNodeContents(editorRef.value);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
};

// 语法渲染完成后将光标放到行尾的普通文本节点，避免后续输入继承前一个行内样式。
const placeCaretAtPlainEnd = () => {
  if (!editorRef.value) return;
  const editableBlocks = editorRef.value.querySelectorAll(".wa-format-line, li, blockquote");
  // querySelector 对组合选择器返回文档中第一个匹配项；这里必须取真正位于末尾的编辑块。
  const lastBlock = editableBlocks[editableBlocks.length - 1] || editorRef.value;
  // 空列表项使用 br 撑开高度；继续输入前移除该占位符，避免正文落到项目符号的下一行。
  if (lastBlock.nodeName === "LI" && !hasVisibleContent(lastBlock)) lastBlock.replaceChildren();
  const boundary = document.createTextNode("\u200B");
  lastBlock.append(boundary);
  const range = document.createRange();
  range.setStart(boundary, 1);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
};

// contenteditable 会在内容删除后保留浏览器命令状态，需要显式落回普通文本节点。
const resetEmptyFormatting = () => {
  if (!editorRef.value) return;
  editorRef.value.innerHTML = "";
  const line = document.createElement("div");
  line.className = "wa-format-line";
  const boundary = document.createTextNode("\u200B");
  line.append(boundary);
  editorRef.value.append(line);
  const range = document.createRange();
  range.setStart(boundary, 1);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand("removeFormat", false);
  editorRef.value.dataset.empty = "true";
  Object.keys(activeFormats).forEach(key => { activeFormats[key] = false; });
};

const buildForbiddenPattern = () => {
  const patterns = props.forbiddenWords
    .filter(word => word && String(word).trim())
    .map(word => String(word).trim().split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"));
  return patterns.length ? new RegExp(patterns.join("|"), "gi") : null;
};

// 高亮只改变文本包装，不插入光标占位节点；后者会打断 Chrome 的中文输入法组合。
// 以所在行的文本偏移保存选区，避免相邻空列表项拥有相同全文偏移时跳到上一行。
const preserveHighlightSelection = (outsideEmoji = false) => {
  const editor = editorRef.value;
  const selection = window.getSelection();
  if (!selection?.rangeCount || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) {
    return () => {};
  }
  const capture = (node, offset) => {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const block = element.closest("li, .wa-format-line, blockquote");
    const root = block && editor.contains(block) ? block : editor;
    const range = document.createRange();
    range.selectNodeContents(root);
    range.setEnd(node, offset);
    return { node, offset, root, textOffset: range.toString().length, children: [...node.childNodes] };
  };
  // 实际命中禁词时包装节点仍需变化；除了光标，还要保留折叠选区的后续输入格式。
  const typingFormats = selection.isCollapsed && document.activeElement === editor
    ? ["bold", "italic", "strikeThrough"].map(command => [command, document.queryCommandState(command)])
    : [];
  const anchor = capture(selection.anchorNode, selection.anchorOffset);
  const focus = capture(selection.focusNode, selection.focusOffset);
  const resolve = (point) => {
    const { node, offset, root, textOffset, children } = point;
    // 未受高亮影响的节点保持原位置，尤其是空行和行内样式边界。
    if (editor.contains(node) && (node.nodeType === Node.TEXT_NODE
      ? offset <= node.textContent.length
      : children.length === node.childNodes.length && children.every((child, index) => child === node.childNodes[index]))) {
      return [node, offset];
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let remaining = textOffset;
    let last = null;
    while (walker.nextNode()) {
      last = walker.currentNode;
      if (remaining <= last.textContent.length) return [last, remaining];
      remaining -= last.textContent.length;
    }
    return last ? [last, last.textContent.length] : [root, 0];
  };
  const presentationPoint = point => outsideEmoji ? resolveEmojiCaretPoint(...point) : point;
  return () => {
    // 保留反向选区，避免选中文字后点击粗体等操作时丢失选区方向。
    selection.setBaseAndExtent(...presentationPoint(resolve(anchor)), ...presentationPoint(resolve(focus)));
    typingFormats.forEach(([command, enabled]) => {
      if (document.queryCommandState(command) !== enabled) document.execCommand(command, false);
    });
    saveSelectionRange();
  };
};

// 只处理受控插入事务保留的 span，不改写输入法原生提交的文本节点，避免破坏组合输入的撤销记录。
const normalizeEmojiPresentation = (owners) => {
  const editor = editorRef.value;
  if (!editor || isComposing.value || !owners.size) return;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const plans = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest(".wa-format-emoji")) continue;
    let owner = node.parentElement;
    while (owner && owner !== editor && !owners.has(owner)) owner = owner.parentElement;
    if (!owner || owner === editor) continue;
    const parts = splitWhatsappEmojiText(node.textContent);
    if (parts.some(part => part.emoji)) plans.push({ node, parts });
  }
  if (!plans.length) return;
  const restore = preserveHighlightSelection(true);
  plans.forEach(({ node, parts }) => {
    const fragment = document.createDocumentFragment();
    parts.forEach(part => {
      if (!part.emoji) fragment.append(document.createTextNode(part.text));
      else {
        const span = document.createElement("span");
        span.className = "wa-format-emoji";
        // 一个完整表情作为原子内容，光标不进入显示盒；浏览器继续读取外层正文格式。
        span.contentEditable = "false";
        span.textContent = part.text;
        fragment.append(span);
      }
    });
    node.replaceWith(fragment);
  });
  restore();
};

// 不可编辑的表情盒可能被 Chrome 选成光标落点；统一映射到盒外，避免有焦点却无法输入。
const resolveEmojiCaretPoint = (node, offset) => {
  const editor = editorRef.value;
  const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  const emoji = element?.closest(".wa-format-emoji");
  if (emoji && editor?.contains(emoji)) {
    const preceding = document.createRange();
    preceding.selectNodeContents(emoji);
    preceding.setEnd(node, offset);
    node = emoji.parentNode;
    offset = [...node.childNodes].indexOf(emoji) + (preceding.toString().length ? 1 : 0);
  }
  // 首次插入的原生事务还有一层透明 span。停在其边缘时继续移到外侧，才能绘制闪烁光标。
  // 只跨过表情包装，不跨过粗体、列表、引用等语义节点，也不改动任何文本节点。
  while (node?.nodeType === Node.ELEMENT_NODE && node !== editor && node.nodeName === "SPAN"
    && !node.classList.contains("wa-format-inline-code")
    && node.style.whiteSpace === "break-spaces" && node.querySelector(".wa-format-emoji")
    && (offset === 0 || offset === node.childNodes.length)) {
    const after = offset > 0;
    const parent = node.parentNode;
    offset = [...parent.childNodes].indexOf(node) + (after ? 1 : 0);
    node = parent;
  }
  // 代码区域以不可编辑表情结尾时，元素边界不能绘制光标；优先落在后续文本的起点。
  // 文本中的零宽支点会在序列化时移除，光标停在支点之前，退格仍直接删除前一个完整表情。
  if (node?.nodeType === Node.ELEMENT_NODE && node.classList.contains("wa-format-inline-code")
    && node.childNodes[offset]?.nodeType === Node.TEXT_NODE) return [node.childNodes[offset], 0];
  return [node, offset];
};

const restoreEmojiCaret = () => {
  const editor = editorRef.value;
  const selection = window.getSelection();
  if (!editor || props.disabled || isComposing.value || document.activeElement !== editor
    || !selection?.rangeCount || !selection.isCollapsed || !editor.contains(selection.anchorNode)) return;
  const [node, offset] = resolveEmojiCaretPoint(selection.anchorNode, selection.anchorOffset);
  if (node === selection.anchorNode && offset === selection.anchorOffset) return;
  // 点击后仍是同一个正文位置时，恢复浏览器的后续输入开关，防止重新设置选区重启/关闭格式。
  const formats = savedSelectionRange?.collapsed && savedSelectionRange.startContainer === node
    && savedSelectionRange.startOffset === offset ? savedTypingFormats : null;
  selection.setBaseAndExtent(node, offset, node, offset);
  formats?.forEach(([command, enabled]) => {
    if (document.queryCommandState(command) !== enabled) document.execCommand(command, false);
  });
};

const restoreEmojiAtoms = () => {
  editorRef.value?.querySelectorAll(".wa-format-emoji").forEach(span => { span.contentEditable = "false"; });
  restoreEmojiCaret();
};

const clearForbiddenMarks = () => {
  if (!editorRef.value || isComposing.value) return;
  const marks = [...editorRef.value.querySelectorAll("mark.wa-forbidden-word")];
  if (!marks.length) return;
  const restore = preserveHighlightSelection();
  marks.forEach(mark => mark.replaceWith(...mark.childNodes));
  // 仅在解包已有高亮后合并文本，确保删除部分禁词后还能重新匹配完整词语。
  editorRef.value.normalize();
  restore();
};

const highlightForbiddenWords = () => {
  // 禁词配置变化、失焦也会进入这里，不能只依赖 input 事件的组合状态保护。
  if (!editorRef.value || isComposing.value) return;
  const pattern = buildForbiddenPattern();
  clearForbiddenMarks();
  if (!pattern) return;

  const walker = document.createTreeWalker(editorRef.value, NodeFilter.SHOW_TEXT);
  const replacements = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.textContent;
    const regexp = new RegExp(pattern.source, pattern.flags);
    let match;
    let lastIndex = 0;
    const fragment = document.createDocumentFragment();
    while ((match = regexp.exec(text)) !== null) {
      fragment.append(document.createTextNode(text.slice(lastIndex, match.index)));
      const mark = document.createElement("mark");
      mark.className = "wa-forbidden-word";
      mark.textContent = match[0];
      fragment.append(mark);
      lastIndex = match.index + match[0].length;
      if (!match[0].length) regexp.lastIndex += 1;
    }
    if (!lastIndex) continue;
    fragment.append(document.createTextNode(text.slice(lastIndex)));
    replacements.push({ node, fragment });
  }
  // 未命中禁词时完全不改 DOM 和选区，保留输入法下一次组合所依赖的光标节点。
  if (!replacements.length) return;
  const restore = preserveHighlightSelection();
  replacements.forEach(({ node, fragment }) => node.replaceWith(fragment));
  restore();
};

const updateForbiddenState = (raw) => {
  if (Array.isArray(props.forbiddenMatches)) {
    // server-span 模式：命中状态来自与当前内容对齐的服务端 spans（防御性清洗后），
    // 即使个别 span 无法在富文本中定位也保持命中，避免放行被拦截的词。
    const spans = sanitizeRenderSpans(raw, props.forbiddenMatches);
    hasForbiddenWord.value = spans.length > 0;
    emit("hasForbiddenWord", hasForbiddenWord.value);
    highlightForbiddenWords(raw);
    return;
  }
  const pattern = buildForbiddenPattern();
  const matched = Boolean(pattern && pattern.test(raw));
  hasForbiddenWord.value = matched;
  emit("hasForbiddenWord", matched);
  highlightForbiddenWords(raw);
};

const updateModel = () => {
  const raw = getRawContent();
  emit("update:value", raw);
  emit("change", { target: { value: raw } });
  emit("input", { target: { value: raw } });
  updateForbiddenState(raw);
  return raw;
};

const renderValue = (value, moveCaret = false) => {
  if (!editorRef.value) return;
  // 重建内容会让旧 Range 自动折叠到容器起点，不能再把它当作有效插入位置。
  savedSelectionRange = null;
  savedTypingFormats = null;
  if (value) {
    editorRef.value.innerHTML = whatsappTextToHtml(value);
  } else {
    editorRef.value.innerHTML = '<div class="wa-format-line">\u200B</div>';
  }
  editorRef.value.dataset.empty = value ? "false" : "true";
  if (moveCaret) placeCaretAtEnd();
  updateForbiddenState(String(value || ""));
  updateToolbarState();
};

const applyTypedSyntax = () => {
  if (!editorRef.value) return false;
  // innerText 会包含浏览器绘制的列表序号，不能用它判断用户是否刚输入了 Markdown 源语法。
  const walker = document.createTreeWalker(editorRef.value, NodeFilter.SHOW_TEXT);
  const unformattedText = [];
  while (walker.nextNode()) {
    const parent = walker.currentNode.parentElement;
    if (!parent?.closest("strong, em, s, strike, .wa-format-inline-code")) {
      unformattedText.push(normalizeEditableText(walker.currentNode.textContent));
    }
  }
  const hasInlineSyntax = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/.test(unformattedText.join("\n"));
  const plainLineText = [...editorRef.value.childNodes]
    .filter(node => node.nodeType === Node.TEXT_NODE || ["DIV", "P"].includes(node.nodeName))
    // 普通编辑块中的 Shift+Enter 会生成 br；textContent 不包含该换行，必须按编辑器结构序列化。
    .map(node => node.nodeType === Node.TEXT_NODE
      ? normalizeEditableText(node.textContent)
      : serializeMixedChildren(node))
    .join("\n");
  // 列表标记输入完成后立即进入列表模式，无需等待列表项出现正文。
  const hasListSyntax = /(^|\n)(?:[-*] |1\. )/.test(plainLineText);
  const hasQuoteSyntax = /(^|\n)> .+/.test(plainLineText);
  const hasLineSyntax = hasListSyntax || hasQuoteSyntax;
  const hasVisibleSyntax = hasInlineSyntax || hasLineSyntax;
  if (!hasVisibleSyntax) return false;
  const raw = getRawContent();
  const html = whatsappTextToHtml(raw);
  if (editorRef.value.innerHTML === html) return false;
  editorRef.value.innerHTML = html;
  editorRef.value.dataset.empty = "false";
  placeCaretAtPlainEnd();
  return true;
};

const getFormatAncestor = (node, selector) => {
  const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  const match = element?.closest(selector);
  return match && editorRef.value?.contains(match) ? match : null;
};

const selectedTextNodes = (range) => {
  const walker = document.createTreeWalker(editorRef.value, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.textContent.replace(/\u200B/g, "") && range.intersectsNode(node)) nodes.push(node);
  }
  return nodes;
};

const selectionFullyInlineCode = range => {
  const nodes = selectedTextNodes(range);
  return nodes.length > 0 && nodes.every(node => getFormatAncestor(node, ".wa-format-inline-code"));
};

const unwrapInlineCode = (root) => {
  root.querySelectorAll(".wa-format-inline-code").forEach(element => element.replaceWith(...element.childNodes));
  root.normalize();
};

const toggleInlineCode = () => {
  const selection = window.getSelection();
  if (!selection.rangeCount || !editorRef.value.contains(selection.anchorNode)) return;
  const range = selection.getRangeAt(0);
  if (!range.collapsed) {
    const shouldApply = !selectionFullyInlineCode(range);
    const fragment = range.extractContents();
    unwrapInlineCode(fragment);
    if (shouldApply) {
      const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) if (walker.currentNode.textContent.replace(/\u200B/g, "")) nodes.push(walker.currentNode);
      nodes.forEach(node => {
        const code = document.createElement("code");
        code.className = "wa-format-inline-code";
        node.replaceWith(code);
        code.append(node);
      });
    }
    const inserted = [...fragment.childNodes];
    range.insertNode(fragment);
    if (inserted.length) {
      range.setStartBefore(inserted[0]);
      range.setEndAfter(inserted[inserted.length - 1]);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    return;
  }

  const active = getFormatAncestor(selection.anchorNode, ".wa-format-inline-code");
  if (active) {
    // 从真实光标处拆开代码，不能直接跳到整个代码节点末尾；换行后的末尾 br 可能只是当前空行的占位。
    const trailingRange = range.cloneRange();
    trailingRange.setEnd(active, active.childNodes.length);
    const trailing = active.cloneNode(false);
    trailing.append(trailingRange.extractContents());
    const boundary = document.createTextNode("\u200B\u200B");
    active.after(boundary, trailing);
    // 两侧已有文字继续保留代码格式，空侧仅解包而不删除 br，保持当前行及后续空行的位置。
    if (!hasVisibleContent(active)) active.replaceWith(...active.childNodes);
    if (!hasVisibleContent(trailing)) trailing.replaceWith(...trailing.childNodes);
    // 光标留在普通文本内部，避免 insertText 吸附前半段代码、insertHTML 表情吸附后半段代码。
    // 两侧支点不进入消息内容，方向键和删除通过 skipInlineCodeCaretAnchor 跳过。
    range.setStart(boundary, 1);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }
  const code = document.createElement("code");
  code.className = "wa-format-inline-code";
  code.append(document.createTextNode("\u200B"));
  range.insertNode(code);
  range.setStart(code.firstChild, 1);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
};

const toggleQuote = () => {
  const selection = window.getSelection();
  if (!selection.rangeCount || !editorRef.value.contains(selection.anchorNode)) return;
  const range = selection.getRangeAt(0);
  const isCollapsed = range.collapsed;
  const contentBeforeStart = document.createRange();
  contentBeforeStart.selectNodeContents(editorRef.value);
  contentBeforeStart.setEnd(range.startContainer, range.startOffset);
  const contentBeforeEnd = document.createRange();
  contentBeforeEnd.selectNodeContents(editorRef.value);
  contentBeforeEnd.setEnd(range.endContainer, range.endOffset);
  const startText = serializeMixedChildren(contentBeforeStart.cloneContents());
  const endText = serializeMixedChildren(contentBeforeEnd.cloneContents());
  const startLine = (startText.match(/\n/g) || []).length;
  let endLine = (endText.match(/\n/g) || []).length;
  // 选区刚好结束在下一行行首时，不应把下一行也包含进来。
  if (!isCollapsed && endText.endsWith("\n")) endLine -= 1;

  const lines = getRawContent().split("\n");
  // 源文本会裁掉末尾空行，按选区行号补齐，避免格式误应用到上一行。
  while (lines.length <= Math.max(startLine, endLine)) lines.push("");
  const safeStart = Math.min(startLine, lines.length - 1);
  const safeEnd = Math.max(safeStart, Math.min(endLine, lines.length - 1));
  const affectedLines = lines.slice(safeStart, safeEnd + 1);
  // 空引用在消息正文中仍是空字符串，切换时结合当前 DOM 识别，避免按钮无法取消空引用。
  const activeQuote = isCollapsed ? getFormatAncestor(selection.anchorNode, "blockquote") : null;
  const removeQuote = Boolean(activeQuote) || (affectedLines.length > 0 && affectedLines.every(line => line.startsWith("> ")));

  // 引用是行级格式，统一基于源文本逐行切换，避免 <br> 同处一个 DOM 块时误处理全文。
  affectedLines.forEach((line, index) => {
    const lineIndex = safeStart + index;
    const plainLine = line.startsWith("> ") ? line.slice(2) : line;
    lines[lineIndex] = removeQuote ? plainLine : `> ${plainLine}`;
  });
  renderValue(lines.join("\n"));

  const logicalLines = [...editorRef.value.children].flatMap(node =>
    ["UL", "OL"].includes(node.nodeName) ? [...node.children] : [node]
  );
  const firstLine = logicalLines[safeStart];
  const lastLine = logicalLines[safeEnd] || firstLine;
  if (!firstLine) return;
  const restoredRange = document.createRange();
  if (isCollapsed) {
    restoredRange.selectNodeContents(firstLine);
    if (!normalizeEditableText(firstLine.textContent).trim() && firstLine.lastChild?.nodeName === "BR") {
      // 空行的 br 仅撑开编辑区域；光标停在它之前，首次输入仍留在当前引用行内。
      restoredRange.setStartBefore(firstLine.lastChild);
      restoredRange.collapse(true);
    } else restoredRange.collapse(false);
  } else {
    restoredRange.selectNodeContents(firstLine);
    restoredRange.setEndAfter(lastLine);
  }
  selection.removeAllRanges();
  selection.addRange(restoredRange);
};

const toggleList = (ordered) => {
  const selection = window.getSelection();
  if (!selection.rangeCount || !editorRef.value.contains(selection.anchorNode)) return;
  const range = selection.getRangeAt(0);
  const isCollapsed = range.collapsed;
  const contentBeforeStart = document.createRange();
  contentBeforeStart.selectNodeContents(editorRef.value);
  contentBeforeStart.setEnd(range.startContainer, range.startOffset);
  const contentBeforeEnd = document.createRange();
  contentBeforeEnd.selectNodeContents(editorRef.value);
  contentBeforeEnd.setEnd(range.endContainer, range.endOffset);
  const startText = serializeMixedChildren(contentBeforeStart.cloneContents());
  const endText = serializeMixedChildren(contentBeforeEnd.cloneContents());
  const startLine = (startText.match(/\n/g) || []).length;
  let endLine = (endText.match(/\n/g) || []).length;
  if (!isCollapsed && endText.endsWith("\n")) endLine -= 1;

  const lines = getRawContent().split("\n");
  // 退出上一段列表后产生的普通空行必须保留，否则新列表会错误覆盖上一项。
  while (lines.length <= Math.max(startLine, endLine)) lines.push("");
  const safeStart = Math.min(startLine, lines.length - 1);
  const safeEnd = Math.max(safeStart, Math.min(endLine, lines.length - 1));
  const affectedLines = lines.slice(safeStart, safeEnd + 1);
  const targetPattern = ordered ? /^\d+\. / : /^[-*] /;
  const removeList = affectedLines.length > 0 && affectedLines.every(line => targetPattern.test(line));

  // 列表是行级格式：空内容也直接创建列表项，已有另一种列表格式时切换类型。
  affectedLines.forEach((line, index) => {
    const lineIndex = safeStart + index;
    const plainLine = line.replace(/^[-*] /, "").replace(/^\d+\. /, "");
    lines[lineIndex] = removeList ? plainLine : `${ordered ? `${index + 1}. ` : "- "}${plainLine}`;
  });
  renderValue(lines.join("\n"));

  const logicalLines = [...editorRef.value.children].flatMap(node =>
    ["UL", "OL"].includes(node.nodeName) ? [...node.children] : [node]
  );
  const firstLine = logicalLines[safeStart];
  const lastLine = logicalLines[safeEnd] || firstLine;
  if (!firstLine) return;
  const restoredRange = document.createRange();
  if (isCollapsed) {
    restoredRange.selectNodeContents(firstLine);
    restoredRange.collapse(false);
  } else {
    restoredRange.selectNodeContents(firstLine);
    restoredRange.setEndAfter(lastLine);
  }
  selection.removeAllRanges();
  selection.addRange(restoredRange);
};

const textWithLineBreaks = (node) => {
  if (node.nodeType === Node.TEXT_NODE) return normalizeEditableText(node.textContent);
  if (node.nodeName === "BR") return "\n";
  return [...node.childNodes].map(textWithLineBreaks).join("");
};

const isCaretOnEmptyQuoteLine = (quote) => {
  const selection = window.getSelection();
  if (!selection.rangeCount || !selection.isCollapsed) return false;
  const beforeCaret = document.createRange();
  beforeCaret.selectNodeContents(quote);
  beforeCaret.setEnd(selection.anchorNode, selection.anchorOffset);
  const lines = textWithLineBreaks(beforeCaret.cloneContents()).split("\n");
  return !lines[lines.length - 1].trim();
};

const hasVisibleContent = node => Boolean(node.textContent.replace(/\u200B/g, "").trim() || node.querySelector(":not(br)"));
const removeEdgeBreaks = (container, edge) => {
  const childKey = edge === "start" ? "firstChild" : "lastChild";
  while (container[childKey]) {
    const node = container[childKey];
    const emptyText = node.nodeType === Node.TEXT_NODE && !node.textContent.replace(/\u200B/g, "").trim();
    if (node.nodeName !== "BR" && !emptyText) break;
    node.remove();
  }
};

let caretRevealFrame = 0;
const revealCaretLine = () => {
  cancelAnimationFrame(caretRevealFrame);
  const selection = window.getSelection();
  const expectedNode = selection?.anchorNode;
  const expectedOffset = selection?.anchorOffset;
  // 手动修改列表/引用并设置 Range 不会触发浏览器的原生滚动，等本轮布局更新后补齐。
  // 只在本次编辑位置仍有效时处理，不打断用户随后移动光标、选择文本或切换会话。
  caretRevealFrame = requestAnimationFrame(() => {
    caretRevealFrame = 0;
    const editor = editorRef.value;
    const current = window.getSelection();
    if (!editor || props.disabled || isComposing.value || document.activeElement !== editor
      || !current?.rangeCount || !current.isCollapsed || !editor.contains(current.anchorNode)
      || current.anchorNode !== expectedNode || current.anchorOffset !== expectedOffset) return;

    const viewport = editor.getBoundingClientRect();
    if (!editor.clientHeight || !viewport.height) return;
    // DOM 矩形与 scrollTop 可能受 CSS 缩放影响，先统一到编辑区的滚动坐标。
    const scale = viewport.height / editor.offsetHeight;
    const style = getComputedStyle(editor);
    let top = viewport.top + editor.clientTop * scale;
    const bottom = top + (editor.clientHeight - (parseFloat(style.paddingBottom) || 0)) * scale;
    const toolbar = props.toolbarVisible && editor.parentElement.querySelector(".whatsapp-format-toolbar-reveal");
    if (toolbar) top = Math.max(top, toolbar.getBoundingClientRect().bottom);
    if (bottom <= top) return;

    const block = getFormatAncestor(current.anchorNode, "li, .wa-format-line, blockquote");
    const blockRect = block?.getBoundingClientRect();
    let target = current.getRangeAt(0).getBoundingClientRect();
    // 空 li 的折叠 Range 没有尺寸，用真实行框保证序号/圆点也立即可见。
    // 长列表项不能整体塞入视口，保留光标所在的当前行，而不是滚到该项末尾。
    if (blockRect && blockRect.height <= bottom - top) target = blockRect;
    else if (!target.height && blockRect) {
      target = { top: blockRect.top, bottom: blockRect.top + (parseFloat(style.lineHeight) || blockRect.height) * scale };
    }
    if (!target.height && !blockRect) return;
    const delta = target.bottom > bottom ? target.bottom - bottom : target.top < top ? target.top - top : 0;
    // 仅最小滚动当前编辑区，不使用 scrollIntoView，避免连带移动消息记录或整个页面。
    if (delta) editor.scrollTop += delta / scale;
  });
};

const exitQuoteAtCaret = (quote) => {
  const selection = window.getSelection();
  const trailingRange = document.createRange();
  trailingRange.setStart(selection.anchorNode, selection.anchorOffset);
  trailingRange.setEnd(quote, quote.childNodes.length);
  const trailing = trailingRange.extractContents();
  removeEdgeBreaks(quote, "end");
  removeEdgeBreaks(trailing, "start");
  const plainBlock = document.createElement("div");
  plainBlock.className = "wa-format-line";
  plainBlock.append(hasVisibleContent(trailing) ? trailing : document.createElement("br"));
  quote.after(plainBlock);
  if (!hasVisibleContent(quote)) quote.remove();
  const range = document.createRange();
  range.selectNodeContents(plainBlock);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  editorRef.value.focus();
};

const insertListItemAtCaret = (listItem) => {
  const selection = window.getSelection();
  const range = selection.getRangeAt(0);
  const trailingRange = document.createRange();
  trailingRange.setStart(range.startContainer, range.startOffset);
  trailingRange.setEnd(listItem, listItem.childNodes.length);
  const trailing = trailingRange.extractContents();
  const nextItem = document.createElement("li");
  nextItem.append(hasVisibleContent(trailing) ? trailing : document.createElement("br"));
  listItem.after(nextItem);
  const nextRange = document.createRange();
  nextRange.selectNodeContents(nextItem);
  nextRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(nextRange);
};

const exitListAtCaret = (listItem) => {
  const selection = window.getSelection();
  const list = listItem.parentElement;
  if (!list || !["UL", "OL"].includes(list.nodeName)) return;

  // 光标不在列表末项时拆分列表，确保退出点后方的列表内容及编号结构不丢失。
  const trailingItems = [];
  let sibling = listItem.nextElementSibling;
  while (sibling) {
    const nextSibling = sibling.nextElementSibling;
    trailingItems.push(sibling);
    sibling = nextSibling;
  }
  const trailingList = trailingItems.length ? document.createElement(list.nodeName.toLowerCase()) : null;
  if (trailingList) {
    trailingList.className = "wa-format-list";
    trailingItems.forEach(item => trailingList.append(item));
  }

  const plainLine = document.createElement("div");
  plainLine.className = "wa-format-line";
  plainLine.append(document.createElement("br"));
  listItem.remove();
  list.after(plainLine);
  if (trailingList) plainLine.after(trailingList);
  if (!list.children.length) list.remove();

  const range = document.createRange();
  range.selectNodeContents(plainLine);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
};

const updateToolbarState = () => {
  const selection = window.getSelection();
  const anchorNode = selection.anchorNode;
  const inside = Boolean(anchorNode && editorRef.value?.contains(anchorNode));
  const commandMap = {
    bold: "bold",
    italic: "italic",
    strike: "strikeThrough",
  };
  Object.entries(commandMap).forEach(([key, command]) => {
    try {
      activeFormats[key] = inside && document.queryCommandState(command);
    } catch (_) {
      activeFormats[key] = false;
    }
  });
  activeFormats.bulletList = inside && Boolean(getFormatAncestor(anchorNode, "ul"));
  activeFormats.orderedList = inside && Boolean(getFormatAncestor(anchorNode, "ol"));
  activeFormats.quote = inside && Boolean(getFormatAncestor(anchorNode, "blockquote"));
  activeFormats.inlineCode = inside && Boolean(getFormatAncestor(anchorNode, ".wa-format-inline-code"));
  if (inside && selection.rangeCount && !selection.isCollapsed) {
    activeFormats.inlineCode = selectionFullyInlineCode(selection.getRangeAt(0));
  }
};

const applyFormat = (item, restoreSelection = true) => {
  if (props.disabled || isComposing.value) return;
  // 快捷键发生在编辑器当前光标上，不恢复旧选区，保留连续切换格式的输入状态。
  if (restoreSelection) restoreSelectionRange();
  clearForbiddenMarks();
  if (item.command) document.execCommand(item.command, false);
  if (item.custom === "bullet-list") toggleList(false);
  if (item.custom === "ordered-list") toggleList(true);
  if (item.custom === "quote") toggleQuote();
  if (item.custom === "inline-code") toggleInlineCode();
  syncEmptyIndicator();
  updateModel();
  updateToolbarState();
  // execCommand 切换后未必触发 selectionchange；立即保存当前的后续输入格式。
  saveSelectionRange();
  if (["bullet-list", "ordered-list", "quote"].includes(item.custom)) revealCaretLine();
};

const shortcutMap = {
  KeyB: { key: "bold", shift: false },
  KeyI: { key: "italic", shift: false },
  KeyX: { key: "strike", shift: true },
  Digit8: { key: "bulletList", shift: true },
  Digit7: { key: "orderedList", shift: true },
  Period: { key: "quote", shift: true },
  KeyE: { key: "inlineCode", shift: false },
};

const skipInlineCodeCaretAnchor = (forward) => {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!selection?.isCollapsed || node?.nodeType !== Node.TEXT_NODE
    || !editorRef.value?.contains(node)) return;
  const bordersCode = [node.previousSibling, node.nextSibling]
    .some(sibling => sibling?.classList?.contains("wa-format-inline-code"));
  if (!getFormatAncestor(node, ".wa-format-inline-code, .wa-format-code-boundary") && !bordersCode) return;
  let offset = selection.anchorOffset;
  // 代码内及退出代码后的边界支点不占用一次方向键或删除操作，实际编辑仍交给浏览器原生事务。
  while (forward ? node.textContent[offset] === "\u200B" : offset > 0 && node.textContent[offset - 1] === "\u200B") {
    offset += forward ? 1 : -1;
  }
  if (offset === selection.anchorOffset) return;
  const formats = ["bold", "italic", "strikeThrough"].map(command => [command, document.queryCommandState(command)]);
  selection.setBaseAndExtent(node, offset, node, offset);
  formats.forEach(([command, enabled]) => {
    if (document.queryCommandState(command) !== enabled) document.execCommand(command, false);
  });
};

const removeEmptyInlineCode = (event) => {
  const selection = window.getSelection();
  const code = getFormatAncestor(selection?.anchorNode, ".wa-format-inline-code");
  if (props.disabled || isComposing.value || event.isComposing || !event.cancelable
    || !selection?.isCollapsed || !code || code.textContent.replace(/\u200B/g, "") || code.querySelector("br")) return false;
  // 仅剩支点的代码先退出格式，不能让原生退格删到前面的正文；代码内的换行仍交给原生退格处理。
  event.preventDefault();
  const range = selection.getRangeAt(0);
  const before = range.cloneRange();
  before.selectNodeContents(code);
  before.setEnd(range.startContainer, range.startOffset);
  const caretOffset = inlineCodeTextLength(before.cloneContents());
  inlineCodeHistory.set(code, { ...inlineCodeHistory.get(code), historyUndo: { anchor: caretOffset, focus: caretOffset } });
  const plain = document.createElement("span");
  plain.className = "wa-format-code-boundary";
  plain.style.whiteSpace = "break-spaces";
  plain.style.fontFamily = "inherit";
  plain.innerHTML = code.innerHTML || "\u200B";
  const existing = new Set(editorRef.value.querySelectorAll("[style]"));
  range.selectNode(code);
  selection.removeAllRanges();
  selection.addRange(range);
  removingEmptyInlineCode = true;
  try {
    // 显式普通文本包装避免 Chrome 沿用原代码样式，原生事务支持撤销及重做。
    document.execCommand("insertHTML", false, plain.outerHTML);
  } finally {
    removingEmptyInlineCode = false;
  }
  const inserted = [...editorRef.value.querySelectorAll("[style]")]
    .find(node => !existing.has(node) && node.style.whiteSpace === "break-spaces" && node.style.fontFamily === "inherit");
  if (inserted) {
    inserted.classList.add("wa-format-code-boundary");
    const point = inlineCodePoint(inserted, caretOffset);
    let redoOffset = caretOffset;
    // 光标停在支点前，下一次退格直接删除正文，不额外消耗一次按键。
    while (point[0].nodeType === Node.TEXT_NODE && point[1] > 0 && point[0].textContent[point[1] - 1] === "\u200B") {
      point[1]--;
      redoOffset--;
    }
    selection.setBaseAndExtent(...point, ...point);
    inlineCodeHistory.set(inserted, { historyRedo: { anchor: redoOffset, focus: redoOffset } });
  } else console.debug("[WhatsAppFormatEditor] Plain code boundary unavailable after format removal");
  syncEmptyIndicator();
  updateModel();
  updateToolbarState();
  saveSelectionRange();
  return true;
};

const handleKeyDown = (event) => {
  emit("keydown", event);
  if (props.respectPreventedKeydown && event.defaultPrevented) return;
  if (props.disabled || isComposing.value || event.isComposing || event.keyCode === 229) return;
  if (event.key === "Backspace" && !event.altKey && !event.ctrlKey && !event.metaKey
    && removeEmptyInlineCode(event)) return;
  if (!event.shiftKey && ["Backspace", "Delete", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    skipInlineCodeCaretAnchor(["Delete", "ArrowRight"].includes(event.key));
  }
  const primaryModifier = isMac ? event.metaKey : event.ctrlKey;
  const shortcut = primaryModifier && !event.altKey ? shortcutMap[event.code] : null;
  if (shortcut && shortcut.shift === event.shiftKey) {
    event.preventDefault();
    const item = toolbarItems.value.find(candidate => candidate.key === shortcut.key);
    if (item) applyFormat(item, false);
    return;
  }
  if (event.key === "Enter" && event.shiftKey) {
    const anchorNode = window.getSelection().anchorNode;
    const activeListItem = getFormatAncestor(anchorNode, "li");
    if (activeListItem) {
      event.preventDefault();
      if (hasVisibleContent(activeListItem)) {
        insertListItemAtCaret(activeListItem);
      } else {
        exitListAtCaret(activeListItem);
      }
      syncEmptyIndicator();
      updateModel();
      updateToolbarState();
      revealCaretLine();
      return;
    }
    const activeQuote = getFormatAncestor(anchorNode, "blockquote");
    if (activeQuote && isCaretOnEmptyQuoteLine(activeQuote)) {
      event.preventDefault();
      exitQuoteAtCaret(activeQuote);
      updateModel();
      updateToolbarState();
      revealCaretLine();
    }
    return;
  }
  if (event.key === "Enter" && !event.shiftKey) emit("pressEnter", event);
};

const handleInput = (event) => {
  // 受控代码插入先恢复语义和光标，再统一提交模型，避免粘贴时父组件用中间态重建编辑器。
  if (insertingInlineCode) return;
  if (isComposing.value || event?.isComposing) return;
  if (["historyUndo", "historyRedo"].includes(event?.inputType)) {
    restoreEmojiAtoms();
    restoreInlineCodeHistorySelection(event.inputType);
  }
  const codeBeforeLineBreak = pendingInlineCodeLineBreak;
  pendingInlineCodeLineBreak = null;
  if (event?.inputType === "insertLineBreak" && codeBeforeLineBreak && editorRef.value.contains(codeBeforeLineBreak)) {
    // Chrome 可能把换行光标移入代码后的普通文本；仅在原生换行越出代码时恢复新行代码格式。
    if (!getFormatAncestor(window.getSelection()?.anchorNode, ".wa-format-inline-code")) {
      toggleInlineCode();
      const nextCode = getFormatAncestor(window.getSelection()?.anchorNode, ".wa-format-inline-code");
      if (nextCode) inlineCodeHistory.set(nextCode, { historyRedo: { anchor: 1, focus: 1 } });
    }
    revealCaretLine();
  }
  clearForbiddenMarks();
  if (!editorRef.value.textContent.replace(/\u200B/g, "").trim()) {
    const emptyQuote = getFormatAncestor(window.getSelection()?.anchorNode, "blockquote");
    const emptyCode = getFormatAncestor(window.getSelection()?.anchorNode, ".wa-format-inline-code");
    // 删除正文后仍保留当前引用或代码；空代码由下一次退格退出，不因正文暂时为空而清除。
    // 撤销/重做同样不能重建节点，否则清空后的重做会丢失原生插入位置。
    if (emptyQuote || emptyCode || removingEmptyInlineCode || ["historyUndo", "historyRedo"].includes(event?.inputType)) {
      if (emptyQuote || emptyCode || removingEmptyInlineCode) syncEmptyIndicator();
      else editorRef.value.dataset.empty = "true";
      updateToolbarState();
    } else resetEmptyFormatting();
    updateModel();
    return;
  }
  editorRef.value.dataset.empty = "false";
  applyTypedSyntax();
  updateModel();
  updateToolbarState();
};

const handleCompositionStart = (event) => {
  isComposing.value = true;
  emit("compositionstart", event);
};
const handleCompositionEnd = (event) => {
  isComposing.value = false;
  handleInput();
  emit("compositionend", event);
};

const inlineCodeHistory = new WeakMap();
let inlineCodeHistoryNodes = null;
const inlineCodeTextLength = node => node.textContent.length + node.querySelectorAll("br").length;
const inlineCodePoint = (code, offset) => {
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeName === "BR") offset -= 1;
    else if (node.nodeType === Node.TEXT_NODE) {
      if (offset <= node.textContent.length) return resolveEmojiCaretPoint(node, offset);
      offset -= node.textContent.length;
    }
  }
  return [code, code.childNodes.length];
};
const restoreInlineCodeHistorySelection = (inputType) => {
  if (!inlineCodeHistoryNodes) return;
  // 只恢复本次撤销/重做重新接回的代码或退出边界，不干预普通文字输入自身的原生撤销选区。
  const code = [...editorRef.value.querySelectorAll(".wa-format-inline-code, .wa-format-code-boundary")]
    .find(node => !inlineCodeHistoryNodes.has(node) && inlineCodeHistory.has(node));
  inlineCodeHistoryNodes = null;
  const point = code && inlineCodeHistory.get(code)[inputType];
  if (point) window.getSelection().setBaseAndExtent(...inlineCodePoint(code, point.anchor), ...inlineCodePoint(code, point.focus));
};

// 原生 insertHTML 会把多行 code 拆成多个节点，并在 br 与文本换行之间转换。
// 用不含换行的正文偏移定位新增表情，不依赖第一个样式 span，也不插入临时光标节点。
const inlineInsertionTextLength = text => text.replace(/[\r\n]/g, "").length;
const inlineInsertionPoint = offset => {
  const walker = document.createTreeWalker(editorRef.value, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const length = inlineInsertionTextLength(node.textContent);
    if (offset <= length) {
      let index = 0;
      while (offset > 0 && index < node.textContent.length) {
        if (!/[\r\n]/.test(node.textContent[index])) offset -= 1;
        index += 1;
      }
      return resolveEmojiCaretPoint(node, index);
    }
    offset -= length;
  }
  return [editorRef.value, editorRef.value.childNodes.length];
};

const insertEmojiInInlineCode = (text) => {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return false;
  let range = selection.getRangeAt(0);
  const code = getFormatAncestor(range.startContainer, ".wa-format-inline-code");
  // 跨代码边界的选区沿用普通替换规则，不把代码外的正文意外纳入代码格式。
  if (!code || getFormatAncestor(range.endContainer, ".wa-format-inline-code") !== code) return false;
  // 高亮是临时显示层，不能带入原生代码替换事务，否则 Chrome 会保留旧 code 再嵌套一层。
  // 解包时沿用现有选区保护，插入后由正常敏感词检测恢复高亮与拦截状态。
  clearForbiddenMarks();
  range = selection.getRangeAt(0);
  const precedingText = document.createRange();
  precedingText.selectNodeContents(editorRef.value);
  precedingText.setEnd(range.startContainer, range.startOffset);
  const caretTextOffset = inlineInsertionTextLength(precedingText.toString()) + inlineInsertionTextLength(text) + 1;
  const before = document.createRange();
  before.selectNodeContents(code);
  before.setEnd(range.startContainer, range.startOffset);
  const after = document.createRange();
  after.selectNodeContents(code);
  after.setStart(range.endContainer, range.endOffset);
  // 普通多行代码用 span，避免 Chrome 连续替换根级 code 时留下嵌套包装。
  // 列表项会完全解包 span，沿用原有的 code 事务载体以保留列表内的代码格式。
  const replacement = code.closest("li") ? code.cloneNode(false) : document.createElement("span");
  replacement.append(before.cloneContents());
  const startOffset = inlineCodeTextLength(replacement);
  const endOffset = inlineCodeTextLength(code) - inlineCodeTextLength(after.cloneContents());
  const backward = !selection.isCollapsed && selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
  inlineCodeHistory.set(code, { ...inlineCodeHistory.get(code), historyUndo: {
    anchor: backward ? endOffset : startOffset, focus: backward ? startOffset : endOffset,
  } });
  text.split(/\r\n?|\n/).forEach((line, index) => {
    if (index) replacement.append(document.createElement("br"));
    replacement.append(document.createTextNode(line));
  });
  // 支点随原生插入事务进入历史，避免事后插入临时光标节点破坏撤销/重做。
  // 固定的文本支点也区分粘贴末尾的空行；它随原生事务撤销，序列化时移除。
  replacement.append(document.createTextNode("\u200B"));
  replacement.append(after.cloneContents());
  // 克隆中的旧表情先还原为文本，避免原生插入把不可编辑节点提升为独立块；事务后统一恢复显示盒。
  replacement.querySelectorAll(".wa-format-emoji").forEach(emoji => emoji.replaceWith(emoji.textContent));
  // Chrome 会把代码内的 insertHTML 表情包装提到代码外。用一次原生事务替换当前代码节点，
  // 既保留代码边界，也让撤销恢复原节点及其输入法历史；不手动搬动已插入的节点。
  replacement.style.whiteSpace = "break-spaces";
  const existing = new Set(editorRef.value.querySelectorAll("[style]"));
  range.selectNode(code);
  selection.removeAllRanges();
  selection.addRange(range);
  insertingInlineCode = true;
  try {
    document.execCommand("insertHTML", false, replacement.outerHTML);
  } finally {
    insertingInlineCode = false;
  }
  // 多行插入可能产生多个样式包装；已有 code 祖先时不能再次给内层 span 添加代码语义。
  const insertedNodes = [...editorRef.value.querySelectorAll("[style]")]
    .filter(node => !existing.has(node) && node.style.whiteSpace === "break-spaces");
  if (!insertedNodes.length) {
    console.debug("[WhatsAppFormatEditor] Inline code insertion wrapper unavailable");
    return true;
  }
  insertedNodes.forEach(node => {
    if (!getFormatAncestor(node, ".wa-format-inline-code")) node.classList.add("wa-format-inline-code");
  });
  normalizeEmojiPresentation(new Set(insertedNodes));
  const point = inlineInsertionPoint(caretTextOffset);
  selection.setBaseAndExtent(...point, ...point);
  // 将重做位置挂在真正包含光标的代码片段上，保留原生撤销/重做事务。
  const inserted = getFormatAncestor(selection.anchorNode, ".wa-format-inline-code");
  if (inserted) {
    const preceding = document.createRange();
    preceding.selectNodeContents(inserted);
    preceding.setEnd(selection.anchorNode, selection.anchorOffset);
    const caretOffset = inlineCodeTextLength(preceding.cloneContents());
    inlineCodeHistory.set(inserted, { ...inlineCodeHistory.get(inserted), historyRedo: { anchor: caretOffset, focus: caretOffset } });
  }
  restoreEmojiAtoms();
  return true;
};

const insertPlainText = (text) => {
  const parts = splitWhatsappEmojiText(text);
  if (parts.some(part => part.emoji)) {
    const formats = ["bold", "italic", "strikeThrough"].map(command => [command, document.queryCommandState(command)]);
    // Chrome 会丢弃只有 class 的 span。保留原生插入的外层节点，才能完整撤销其中的表情盒。
    // break-spaces 保留粘贴空格且允许换行，不能使用会阻止长句换行的 pre。
    const renderPart = part => {
      const content = escapeWhatsappHtml(part.text);
      if (part.emoji) return `<span class="wa-format-emoji" style="white-space:break-spaces">${content}</span>`;
      // 混合粘贴的正文继承当前格式；只有表情使用独立的正常字形显示盒。
      return formats.reduce((result, [command, enabled]) => {
        const tag = { bold: "b", italic: "i", strikeThrough: "s" }[command];
        return enabled ? `<${tag}>${result}</${tag}>` : result;
      }, content);
    };
    const lines = text.split(/\r\n?|\n/);
    // 多行插入使用真实行块，避免末行正文与表情落成两个根节点，被序列化误判为换行。
    const html = lines.length === 1 ? parts.map(renderPart).join("")
      : lines.map(line => `<div>${splitWhatsappEmojiText(line).map(renderPart).join("") || "<br>"}</div>`).join("");
    const previousSpans = new Set(editorRef.value.querySelectorAll("span[style]"));
    const insertedInCode = insertEmojiInInlineCode(text);
    if (!insertedInCode) document.execCommand("insertHTML", false, html);
    // 仅包装这次原生事务新增的节点；已有文本节点可能属于输入法的历史记录，不能替换。
    const owners = new Set([...editorRef.value.querySelectorAll("span[style]")]
      .filter(span => !previousSpans.has(span) && span.style.whiteSpace === "break-spaces"));
    normalizeEmojiPresentation(owners);
    restoreEmojiAtoms();
    // 显示盒隔离字形，不应重置用户已开启或关闭的后续输入格式。
    formats.forEach(([command, enabled]) => {
      if (document.queryCommandState(command) !== enabled) document.execCommand(command, false);
    });
    updateToolbarState();
    saveSelectionRange();
    if (insertedInCode) handleInput();
  } else document.execCommand("insertText", false, text);
};

const handleBeforeInput = (event) => {
  pendingInlineCodeLineBreak = null;
  if (["historyUndo", "historyRedo"].includes(event.inputType)) {
    inlineCodeHistoryNodes = new Set(editorRef.value.querySelectorAll(".wa-format-inline-code, .wa-format-code-boundary"));
    return;
  }
  if (event.inputType === "deleteContentBackward" && removeEmptyInlineCode(event)) return;
  if (!props.disabled && !isComposing.value && !event.isComposing && event.inputType === "insertLineBreak") {
    const selection = window.getSelection();
    const code = getFormatAncestor(selection?.anchorNode, ".wa-format-inline-code");
    if (code && getFormatAncestor(selection.focusNode, ".wa-format-inline-code") === code) pendingInlineCodeLineBreak = code;
  }
  if (!props.disabled && !isComposing.value && !event.isComposing
    && ["deleteContentBackward", "deleteContentForward"].includes(event.inputType)) {
    skipInlineCodeCaretAnchor(event.inputType === "deleteContentForward");
  }
  if (props.disabled || isComposing.value || event.isComposing || !event.cancelable
    || !["insertText", "insertReplacementText"].includes(event.inputType) || !event.data) return;
  if (!splitWhatsappEmojiText(event.data).some(part => part.emoji)) return;
  event.preventDefault();
  insertPlainText(event.data);
};

const handlePaste = (event) => {
  event.preventDefault();
  const text = event.clipboardData?.getData("text/plain") || "";
  insertPlainText(text);
};

const handleFocus = (event) => {
  emit("focus", event);
  updateToolbarState();
};
const handleBlur = (event) => {
  // 表情面板接管焦点前保存最后选区，避免依赖异步 selectionchange 的时序。
  saveSelectionRange();
  emit("blur", event);
  updateForbiddenState(getRawContent());
};
const onSelectionChange = () => {
  restoreEmojiCaret();
  saveSelectionRange();
  updateToolbarState();
};

watch(() => props.value, value => {
  if (String(value || "") !== getRawContent()) renderValue(value);
});
watch(() => props.forbiddenWords, () => updateForbiddenState(getRawContent()), { deep: true });
watch(() => props.forbiddenMatches, () => updateForbiddenState(getRawContent()), { deep: true });
onMounted(() => {
  renderValue(props.value);
  document.addEventListener("selectionchange", onSelectionChange);
});
onBeforeUnmount(() => {
  document.removeEventListener("selectionchange", onSelectionChange);
  cancelAnimationFrame(caretRevealFrame);
});

const insertText = (text) => {
  if (props.disabled || isComposing.value || !text || !editorRef.value) return;
  // 面板内点击会改变浏览器选区；先恢复编辑位置，失效时明确回退到正文末尾。
  const typingFormats = savedTypingFormats;
  if (!restoreSelectionRange()) {
    console.debug("[WhatsAppFormatEditor] Insertion selection unavailable; appending at end");
    placeCaretAtEnd();
  } else {
    // 重设 Range 会从所在 DOM 重新继承格式，恢复用户此前关闭粗体等后续输入状态。
    typingFormats?.forEach(([command, enabled]) => {
      if (document.queryCommandState(command) !== enabled) document.execCommand(command, false);
    });
  }
  insertPlainText(text);
  handleInput();
  saveSelectionRange();
};

defineExpose({
  focus: () => editorRef.value?.focus(),
  insertText,
});
</script>

<style lang="less">
.whatsapp-format-editor {
  position: relative;
  width: 100%;
  height: calc(100% - 48px);
  min-height: 74px;
  overflow: hidden;
  background: #fff;
}

.whatsapp-format-toolbar-reveal {
  position: absolute;
  z-index: 2;
  top: 0;
  right: 0;
  left: 0;
  height: 40px;
  overflow: hidden;
  pointer-events: none;
}

.whatsapp-format-toolbar {
  display: flex;
  align-items: center;
  min-height: 40px;
  gap: 3px;
  padding: 3px 8px;
  background: rgba(255, 255, 255, 0.98);
  border-bottom: 1px solid #e8ecea;
  opacity: 0;
  transform: translateY(-105%);
  transition:
    transform 280ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 170ms ease-out;
  will-change: transform, opacity;
}

.whatsapp-format-editor--toolbar-visible {
  .whatsapp-format-toolbar-reveal {
    pointer-events: auto;
  }

  .whatsapp-format-toolbar {
    opacity: 1;
    transform: translateY(0);
  }
}

.whatsapp-format-button {
  width: 34px;
  height: 32px;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 4px;
  color: #425049;
  background: transparent;
  cursor: pointer;

  &:hover,
  &:focus-visible,
  &.is-active {
    color: #00804e;
    background: #eaf7f0;
  }

  &.is-active {
    box-shadow: inset 0 0 0 1px #acd9c1;
  }

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  svg circle {
    fill: currentColor;
    stroke: none;
  }
}

.whatsapp-format-button--bulletList,
.whatsapp-format-button--quote {
  margin-left: 9px;
  position: relative;

  &::before {
    content: "";
    position: absolute;
    left: -6px;
    top: 6px;
    width: 1px;
    height: 20px;
    background: #dfe5e1;
  }
}

.whatsapp-format-tooltip {
  .ant-tooltip-inner {
    min-width: 116px;
    padding: 8px 10px;
    color: #26362e;
    background: #fff;
    border: 1px solid #dfe8e3;
    border-radius: 6px;
    box-shadow: 0 6px 18px rgba(31, 55, 43, 0.14);
  }

  .ant-tooltip-arrow-content {
    background: #fff;
    box-shadow: -1px -1px 0 #dfe8e3;
  }
}

.whatsapp-format-tooltip__content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.whatsapp-format-tooltip__label {
  color: #26362e;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  white-space: nowrap;
}

.whatsapp-format-tooltip__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;

  code,
  kbd {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 6px;
    border-radius: 4px;
    font: 12px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
  }

  code {
    color: #007a4a;
    background: #edf8f2;
  }

  kbd {
    color: #56635c;
    background: #f6f8f7;
    border: 1px solid #dfe5e1;
    box-shadow: 0 1px 0 #dfe5e1;
  }
}

.format-letter { font-size: 17px; line-height: 1; }
.format-letter--bold { font-weight: 700; }
.format-letter--italic { font-family: Georgia, serif; font-style: italic; }
.format-letter--strike { text-decoration: line-through; }
.format-letter--quote { font: 28px/1 Georgia, serif; transform: translateY(4px); }
.format-letter--code { font: 600 11px/1 ui-monospace, SFMono-Regular, Consolas, monospace; }

.whatsapp-format-content {
  position: absolute;
  inset: 0;
  overflow: auto;
  padding: 8px 11px;
  color: #333;
  font-size: 14px;
  line-height: 24px;
  outline: none;
  caret-color: #00a062;
  overflow-wrap: anywhere;
  transition: padding-top 280ms cubic-bezier(0.22, 1, 0.36, 1);

  &:empty::before,
  &[data-empty="true"]::before {
    content: attr(data-placeholder);
    position: absolute;
    left: 11px;
    top: 8px;
    color: #bfbfbf;
    pointer-events: none;
  }

  // 空列表、引用或行内代码已进入编辑态，显式覆盖 :empty 占位规则。
  &[data-empty="false"]::before {
    content: none;
  }

  a { pointer-events: none; }
  .wa-format-line { min-height: 24px; }
  .wa-format-list,
  ul,
  ol { margin: 0; padding-left: 24px; }
  ul { list-style: disc outside; }
  ol { list-style: decimal outside; }
  li { min-height: 24px; }
  .wa-format-quote { margin: 2px 0; padding-left: 10px; border-left: 3px solid #76aa8d; color: #52665a; }
  .wa-format-inline-code { padding: 2px 4px; border-radius: 3px; background: #e7eeea; font: 13px/1.6 ui-monospace, SFMono-Regular, Consolas, monospace; }
  .wa-forbidden-word { color: inherit; background: rgba(255, 77, 79, 0.18); text-decoration: underline wavy #ff4d4f; }
}

.whatsapp-format-editor--toolbar-visible .whatsapp-format-content {
  padding-top: 44px;

  &:empty::before,
  &[data-empty="true"]::before {
    top: 44px;
  }
}

.whatsapp-format-editor--disabled {
  background: #f5f5f5;
  color: rgba(0, 0, 0, 0.25);
  cursor: not-allowed;
}

@media (prefers-reduced-motion: reduce) {
  .whatsapp-format-toolbar,
  .whatsapp-format-content {
    transition: none;
  }
}
</style>
