/** Keyboard handling shared by the two Omni chat input types. */
const COMPOSITION_COMMIT_WINDOW_MS = 24;

export function createComposerShortcuts({ canSend, send, navigate, sendOriginalAndNext, acceptSuggestion }) {
  let composing = false;
  let committedAt = -Infinity;
  let spaceHeld = false;
  let ctrlAltHeld = false;

  function consume(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    compositionStart() {
      committedAt = -Infinity;
      composing = true;
      spaceHeld = false;
    },
    compositionEnd() {
      composing = false;
      // Some IMEs report compositionend before the confirming Enter reaches the editor.
      committedAt = performance.now();
      spaceHeld = false;
    },
    reset() {
      composing = false;
      committedAt = -Infinity;
      spaceHeld = ctrlAltHeld = false;
    },
    keyup(event) {
      if (event.key === 'Enter' && !composing) committedAt = -Infinity;
      if (event.code === 'Space' || !event.shiftKey) spaceHeld = false;
      if (!event.ctrlKey || !event.altKey) ctrlAltHeld = false;
    },
    keydown(event) {
      if (event.defaultPrevented) return;
      const ime = composing || event.isComposing || event.keyCode === 229 || event.target?.composing;
      const justCommitted = performance.now() - committedAt <= COMPOSITION_COMMIT_WINDOW_MS;
      if (event.ctrlKey && event.altKey && !event.shiftKey && !event.metaKey && /^(Control|Alt)(Left|Right)$/.test(event.code)) {
        const firstPress = !ctrlAltHeld && !event.repeat;
        ctrlAltHeld = true;
        if (ime || justCommitted || event.key === 'AltGraph' || event.getModifierState?.('AltGraph')) return;
        consume(event);
        if (firstPress) sendOriginalAndNext();
        return;
      }
      if (ime) return;
      if (event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'Space') {
        if (justCommitted) return;
        consume(event);
        if (!event.repeat) spaceHeld = true;
        return;
      }
      if (event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        consume(event);
        if (!event.repeat) navigate(event.key === 'ArrowUp' ? -1 : 1);
      } else if (event.key === 'Enter' && event.shiftKey && spaceHeld && !event.ctrlKey && !event.altKey && !event.metaKey) {
        consume(event);
        if (!justCommitted && !event.repeat) acceptSuggestion();
      } else if (event.key === 'Enter' && !event.shiftKey) {
        consume(event);
        if (!justCommitted && !event.repeat && canSend()) send();
      }
    },
  };
}

export function adjacentConversation(items, id, direction) {
  const conversations = items.filter(item => item.conversation_id && item.__itemType !== 'task');
  const index = conversations.findIndex(item => String(item.conversation_id) === String(id));
  return index < 0 ? undefined : conversations[index + direction];
}
