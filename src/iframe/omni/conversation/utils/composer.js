/** 模块：文字发送门禁和原文／翻译发送调度，处理敏感词及渠道有效期。 */
import { parseSensitiveWordCheckResponse } from '../../shared/utils/sensitiveWord/sensitiveWordRuntime.mjs';
import channels from '../../voice/utils/omniChannelUtils.js';
import whatsappSession from '../../shared/views/omni/chat/components/whatsappSession.js';
import { whatsappSessionParams } from './whatsappWindow.js';
import { VIDEO_METADATA_UNAVAILABLE } from '../../shared/utils/chat/attachments/omniVideoMetadata.mjs';

export const canComposeText = (conversation) =>
  !conversation.isHistoryConversation &&
  !!conversation.conversation_id &&
  channels
    .getDigitalSubChannels(conversation.sub_channel)
    .some((channel) => !['voice', 'telephony', 'email'].includes(channel));

/** Validate the exact draft before writing; never resend an uncertain socket write. */
export function createTextSender(options) {
  let revision = 0;
  let disposed = false;
  let busy = false;
  return {
    invalidate() {
      revision++;
    },
    dispose() {
      disposed = true;
      revision++;
    },
    async submit(input = {}) {
      if (disposed || busy) return;
      const conversation = options.getConversation();
      const draft = options.getDraft();
      const text = input.text ?? draft;
      let media = (input.media ?? options.getAttachments?.() ?? []).map((item) => ({ ...item }));
      const subChannels = channels.getDigitalSubChannels(conversation.sub_channel);
      const conversationId = conversation.conversation_id;
      const serviceAccount = conversation.service_account;
      const scope = options.getScope?.(input);
      if (
        typeof text !== 'string' ||
        (!text.trim() && !media.length && !input.prepareMedia) ||
        !canComposeText(conversation)
      )
        return;
      if (media.some((item) => (item.id == null || String(item.id).trim() === '') && !item.url)) {
        options.onIssue('faqMediaInvalid');
        return;
      }
      if (!options.isConnected(input)) {
        options.onIssue('sendDisconnected');
        return;
      }
      // The legacy local matcher is not wired into the iframe; do not bypass it.
      if (text.trim() && options.sensitiveWordMode === 'legacy') {
        options.onIssue('sendLegacyUnavailable');
        return;
      }
      busy = true;
      options.onBusy(true);
      const current = revision;
      const valid = () =>
        !disposed &&
        current === revision &&
        (input.isCurrent?.() ?? true) &&
        (input.preserveDraft || draft === options.getDraft()) &&
        scope === options.getScope?.(input) &&
        conversationId === options.getConversation().conversation_id &&
        serviceAccount === options.getConversation().service_account &&
        subChannels.join(',') ===
          channels.getDigitalSubChannels(options.getConversation().sub_channel).join(',');
      let windowDeadline = Infinity;
      let mediaSent = 0;
      let textSent = false;
      let outgoingText = text;
      try {
        if (subChannels.includes('whatsapp')) {
          const account = conversation.service_account;
          if (!account) {
            options.onIssue('sendWindowClosed');
            return;
          }
          const params = whatsappSessionParams(conversation);
          let response;
          try {
            response = await options.getWhatsappSession(account, params);
          } catch (_) {
            if (valid()) options.onIssue('sendWindowFailed');
            return;
          }
          if (!valid()) return;
          if (response?.data?.code !== 0) {
            options.onIssue('sendWindowFailed');
            return;
          }
          const session = whatsappSession.normalizeWhatsappSession(response.data.data);
          windowDeadline = Date.now() + session.remainingTime * 1000;
          if (session.noSession) {
            options.onIssue('sendWindowClosed');
            return;
          }
        }
        let check;
        try {
          if (text.trim()) check = await options.checkSensitiveWords({ content: text });
        } catch (_) {
          /* PC Toolkit checks fail open on transport errors. */
        }
        if (!valid()) return;
        if (parseSensitiveWordCheckResponse(check, text).blocked) {
          options.onIssue('sendBlocked');
          return;
        }
        if (!options.isConnected(input)) {
          options.onIssue('sendDisconnected');
          return;
        }
        if (Date.now() >= windowDeadline) {
          options.onIssue('sendWindowClosed');
          return;
        }
        if (text.trim() && input.prepareText) {
          try {
            outgoingText = await input.prepareText(text);
          } catch (_) {
            if (valid()) options.onIssue('translation.sendFailed');
            return;
          }
          if (!valid() || typeof outgoingText !== 'string' || !outgoingText.trim()) return;
          if (outgoingText !== text) {
            let translatedCheck;
            try {
              translatedCheck = await options.checkSensitiveWords({ content: outgoingText });
            } catch (_) {
              /* Same PC fail-open transport behavior as the original-text check. */
            }
            if (!valid()) return;
            if (parseSensitiveWordCheckResponse(translatedCheck, outgoingText).blocked) {
              options.onIssue('sendBlocked');
              return;
            }
          }
        }
        if (input.prepareMedia) {
          const active = () => valid() && options.isConnected(input);
          try {
            media = await input.prepareMedia(active);
            if (!Array.isArray(media) || !media.length) throw new Error('Missing attachment');
          } catch (error) {
            if (active()) options.onIssue(error?.code === VIDEO_METADATA_UNAVAILABLE
              ? 'uploadErrors.videoMetadata' : 'uploadFailed');
            return;
          }
          if (!valid()) return;
        }
        let echo = null;
        for (const item of media) {
          if (!valid()) return;
          if (!options.isConnected(input) || Date.now() >= windowDeadline) {
            options.onIssue(
              mediaSent
                ? 'sendPartial'
                : Date.now() >= windowDeadline
                ? 'sendWindowClosed'
                : 'sendDisconnected'
            );
            return;
          }
          echo = options.sendMedia
            ? options.sendMedia(item, input)
            : options.sendImage?.(item, input);
          if (!echo) {
            options.onIssue(mediaSent ? 'sendPartial' : 'sendDisconnected');
            return;
          }
          mediaSent++;
          input.onProgress?.('image');
        }
        if (text.trim()) {
          if (!valid()) return;
          if (!options.isConnected(input) || Date.now() >= windowDeadline) {
            options.onIssue(
              mediaSent
                ? 'sendPartial'
                : Date.now() >= windowDeadline
                ? 'sendWindowClosed'
                : 'sendDisconnected'
            );
            return;
          }
          echo = options.send(outgoingText, input);
          if (!echo) {
            options.onIssue(mediaSent ? 'sendPartial' : 'sendDisconnected');
            return;
          }
          textSent = true;
          input.onProgress?.('text');
        }
        return echo;
      } finally {
        if (!input.preserveDraft && valid()) {
          if (mediaSent) options.removeAttachments?.(mediaSent);
          if (textSent) options.clearDraft();
        }
        busy = false;
        if (!disposed) options.onBusy(false);
      }
    },
  };
}
