import { computed, onBeforeUnmount, watch } from 'vue';
import { createTextSender } from '../conversation/utils/composer';
import { canRecordVoiceReply, voiceReplyMedia } from '../conversation/utils/voiceReply.js';
import { voiceReplyScope } from '../conversation/utils/voiceReply.mjs';

export function useWhatsappVoiceReply({ user, selected, channel, outgoing, active, available, connected, microphoneBusy, blocked,
  window, getSession, uploadVoice, sendMedia, onIssue }) {
  const scope = computed(() => voiceReplyScope(selected.value || {}, {
    architecture: 'omni', tenantId: user.defaultTenantId, userId: user.id, channel: channel.value,
  }));
  const eligible = computed(() => available.value && canRecordVoiceReply(selected.value || {}, channel.value));
  const windowState = window.state;
  const disabled = computed(() => !eligible.value || !connected.value || microphoneBusy.value || blocked.value ||
    windowState.value.status !== 'open');
  let attempt = null;
  let revision = 0;
  const key = () => JSON.stringify([scope.value, revision]);
  const validAttempt = () => !disabled.value && active.value && attempt === key();
  const sender = createTextSender({
    getConversation: outgoing,
    getScope: key,
    getDraft: () => '',
    isConnected: validAttempt,
    getWhatsappSession: getSession,
    sendMedia,
    onBusy: () => {},
    onIssue,
  });

  function invalidateAttempt() {
    attempt = null;
    revision++;
    sender.invalidate();
  }

  watch([scope, eligible, window.contextKey], invalidateAttempt);
  watch(connected, invalidateAttempt, { flush: 'sync' });
  watch(disabled, value => { if (value) invalidateAttempt(); });
  onBeforeUnmount(sender.dispose);

  return {
    active, eligible, disabled, scope, windowState, refreshWindow: window.refresh, invalidateAttempt,
    setActive(value) { active.value = value; },
    beginSubmit() { attempt = !disabled.value && active.value ? key() : null; },
    upload(file, progress) {
      if (!validAttempt()) throw Error('Voice upload unavailable');
      return uploadVoice(file, progress);
    },
    async send(media, file) {
      const normalized = voiceReplyMedia(media, file);
      if (!normalized || file.scope !== scope.value || !validAttempt()) throw Error('Voice reply unavailable');
      const echo = await sender.submit({ text: '', media: [normalized], preserveDraft: true });
      if (!echo) throw Error('Voice reply was not dispatched');
      return echo;
    },
  };
}
