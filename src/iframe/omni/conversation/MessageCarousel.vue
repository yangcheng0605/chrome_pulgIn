<template>
  <div class="message-carousel">
    <div ref="viewport" class="template-carousel" :class="{ 'has-more-cards': multiple, 'is-dragging': dragging }"
      :tabindex="multiple ? 0 : undefined" role="group" :aria-label="t('workbench.carousel')"
      @scroll.passive="updateIndex" @pointerdown="startDrag" @pointermove="drag" @pointerup="finishDrag"
      @pointercancel="finishDrag" @lostpointercapture="finishDrag" @pointerleave="leaveViewport"
      @dragstart.prevent @click.capture="captureClick"
      @keydown.left.self.prevent="move(-1)" @keydown.right.self.prevent="move(1)"
      @keydown.home.self.prevent="goTo(0)" @keydown.end.self.prevent="goTo(cards.length - 1)">
      <article v-for="(card, index) in cards" :key="index" class="carousel-card">
        <slot :card="card" />
      </article>
    </div>
    <div v-if="multiple" class="carousel-progress" role="status"
      :aria-label="`${t('workbench.carousel')} ${index + 1} / ${cards.length}`">
      <span v-for="(_, cardIndex) in cards" :key="cardIndex"
        class="carousel-dot" :class="{ active: index === cardIndex }" aria-hidden="true" />
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import i18n from '../i18n_config';

const props = defineProps({ cards: { type: Array, required: true }, messageKey: { type: String, required: true } });
const { t } = i18n.global;
const viewport = ref(null), index = ref(0), dragging = ref(false);
const multiple = computed(() => props.cards.length > 1);
let pointer = null;
let suppressClick = false;
let clickTimer;

function positions() {
  const track = viewport.value;
  if (!track) return [];
  const end = Math.max(0, track.scrollWidth - track.clientWidth);
  return Array.from(track.children, card => Math.min(card.offsetLeft, end));
}

function updateIndex() {
  const left = viewport.value?.scrollLeft || 0;
  const offsets = positions();
  index.value = offsets.reduce((nearest, offset, cardIndex) =>
    Math.abs(offset - left) < Math.abs(offsets[nearest] - left) ? cardIndex : nearest, 0);
}

function goTo(cardIndex) {
  if (!multiple.value) return;
  const offsets = positions();
  const target = offsets[Math.max(0, Math.min(cardIndex, offsets.length - 1))];
  if (target == null) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewport.value?.scrollTo({ left: target, behavior: reducedMotion ? 'instant' : 'smooth' });
}

function move(direction) { goTo(index.value + direction); }

function startDrag(event) {
  if (!multiple.value || event.pointerType !== 'mouse' || event.button !== 0 ||
      event.target.closest('a, button, input, textarea, select, audio, video')) return;
  clearTimeout(clickTimer);
  suppressClick = false;
  pointer = { id: event.pointerId, startX: event.clientX, left: viewport.value.scrollLeft };
}

function drag(event) {
  if (!pointer || pointer.id !== event.pointerId) return;
  if (!(event.buttons & 1)) { finishDrag(event); return; }
  const distance = pointer.startX - event.clientX;
  if (!dragging.value && Math.abs(distance) < 5) return;
  const track = viewport.value;
  if (!dragging.value) {
    track.setPointerCapture(event.pointerId);
    track.style.scrollSnapType = 'none';
    dragging.value = true;
    suppressClick = true;
  }
  event.preventDefault();
  track.scrollLeft = pointer.left + distance;
  updateIndex();
}

function releasePointer() {
  const id = pointer?.id;
  pointer = null;
  const track = viewport.value;
  if (id != null && track?.hasPointerCapture(id)) track.releasePointerCapture(id);
  track?.style.removeProperty('scroll-snap-type');
  dragging.value = false;
}

function finishDrag(event) {
  if (!pointer || pointer.id !== event.pointerId) return;
  const moved = dragging.value;
  if (moved) updateIndex();
  releasePointer();
  if (!moved) return;
  goTo(index.value);
  clickTimer = setTimeout(() => { suppressClick = false; }, 0);
}

function leaveViewport(event) {
  if (!dragging.value && pointer?.id === event.pointerId) releasePointer();
}

function captureClick(event) {
  if (!suppressClick || event.detail === 0) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

watch(() => JSON.stringify([props.messageKey, props.cards]), () => {
  releasePointer();
  clearTimeout(clickTimer);
  suppressClick = false;
  index.value = 0;
  viewport.value?.scrollTo({ left: 0, behavior: 'instant' });
}, { flush: 'post' });

onBeforeUnmount(() => { releasePointer(); clearTimeout(clickTimer); });
</script>

<style scoped>
.message-carousel { min-width: 0; width: 220px; max-width: 100%; }
.template-carousel { position: relative; display: flex; gap: 8px; min-width: 0;
  overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; }
.template-carousel::-webkit-scrollbar { display: none; }
.template-carousel.has-more-cards { cursor: grab; }
.template-carousel.is-dragging { cursor: grabbing; user-select: none; }
.template-carousel:focus-visible { outline: none; box-shadow: inset 0 0 0 2px #10b879; border-radius: 8px; }
.carousel-card { box-sizing: border-box; flex: 0 0 100%; display: grid; align-content: start; gap: 6px;
  min-width: 0; max-width: 100%; padding: 8px; border: 1px solid #dce8e0; border-radius: 8px;
  scroll-snap-align: start; scroll-snap-stop: always; }
.has-more-cards .carousel-card { flex-basis: calc(100% - 20px); }
.carousel-progress { display: flex; justify-content: center; align-items: center; gap: 5px; min-height: 18px; padding-top: 4px; }
.carousel-dot { width: 5px; height: 5px; border-radius: 5px; background: #d3dfd7; }
.carousel-dot.active { width: 16px; background: #087d53; }
</style>
