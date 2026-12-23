<template>
  <MfaLoginDialog v-if="challenge" :key="challenge.challengeId + challenge.action"
    :challenge="challenge" :origin="origin" @success="advance" @cancel="cancel" />
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import { message } from 'ant-design-vue';
import { getLoginOrigin } from '../api';
import { readMfaChallenge } from './mfaLogin.mjs';
import MfaLoginDialog from './MfaLoginDialog.vue';

const challenge = shallowRef(null);
const origin = ref('');
let finish;
let active = true;

function advance(response) {
  if (!active || getLoginOrigin() !== origin.value) return cancel();
  const next = readMfaChallenge(response?.data);
  if (next) {
    challenge.value = next;
  } else {
    challenge.value = null;
    finish(response);
  }
}

function cancel(reason) {
  challenge.value = null;
  if (reason) message.error(reason);
  finish?.(null);
}

async function authenticate(request) {
  if (finish || !active) return null;
  origin.value = getLoginOrigin();
  const completion = new Promise(resolve => { finish = resolve; });
  try {
    const response = await request();
    if (active) advance(response);
    return await completion;
  } finally {
    finish = null;
  }
}

onBeforeUnmount(() => { active = false; cancel(); });
defineExpose({ authenticate });
</script>
