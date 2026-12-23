import channels from '../../voice/utils/omniChannelUtils.js';

export const surveyTemplateId = conversation =>
  conversation?.satisfaction_digital_id ?? conversation?.parameters?.satisfaction_digital_id;

/** The hosted survey belongs to the workbench service, outside the extension origin. */
export async function createSurveyMessage({ conversation, user, locale, origin, createLink }) {
  const templateId = surveyTemplateId(conversation);
  if (!templateId) throw new Error('Missing survey template');
  const surveyId = String(templateId);
  const customerId = String(conversation.customer_id || conversation.id || '');
  const conversationId = String(conversation.conversation_id || '');
  const tenantId = String(conversation.tenant_id || user.defaultTenantId || '');
  const subChannel = channels.resolveConversationSubChannel(conversation) || conversation.sub_channel || 'webchat';
  const response = await createLink({
    survey_template_id: surveyId, customer_id: customerId, conversation_id: conversationId,
    tenant_id: Number(tenantId || 0), channel: 'digital', sub_channel: subChannel,
  });
  const data = response?.data?.data;
  const key = typeof data === 'string' ? data : data?.k;
  if (Number(response?.data?.code) !== 0 || !key) throw new Error('Survey link unavailable');
  const url = new URL('/', origin);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid survey service');
  const params = new URLSearchParams({ survey_template_id: surveyId, k: String(key), lang: locale });
  url.hash = `/omni/satisfaction-survey?${params}`;
  return {
    channel: channels.normalizeChannelList(conversation.sub_channel)[0] || '',
    message: {
      message_type: 'survey', text: url.href, satisfaction_Url: url.href,
      survey_template_id: surveyId, survey_template_name: conversation.satisfaction_digital_name || '',
      customer_id: customerId, conversation_id: conversationId, tenant_id: tenantId,
    },
  };
}

export function surveyMessageUrl(row) {
  try {
    const url = new URL(row.message?.satisfaction_Url || row.message?.text || row.content);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch (_) {
    return '';
  }
}
