<template>
  <div class="mfa-entry">
    <div class="mfa-digits">
      <span v-for="n in 6" :key="n" aria-hidden="true" :class="{ current: n === Math.min(modelValue.length + 1, 6) }">{{ modelValue[n - 1] }}</span>
    </div>
    <input ref="field" :id="inputId" :value="modelValue" autocomplete="one-time-code" inputmode="numeric"
      :disabled="disabled" @input="updateOtp" />
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
  inputId: { type: String, required: true },
  modelValue: { type: String, required: true },
  disabled: Boolean,
});
const emit = defineEmits(['update:modelValue']);
const field = ref(null);
let focusedOnOpen = false;
watch([field, () => props.disabled], ([input, disabled]) => {
  if (input && !disabled && !focusedOnOpen) {
    input.focus({ preventScroll: true });
    focusedOnOpen = true;
  }
}, { flush: 'post' });

function updateOtp(event) {
  const input = event.target;
  input.value = input.value.replace(/[^0-9]/g, '').slice(0, 6);
  emit('update:modelValue', input.value);
}
</script>
