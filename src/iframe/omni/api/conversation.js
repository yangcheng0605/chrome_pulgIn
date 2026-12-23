/** 接口：活跃／历史会话、聊天记录、客户字段、会话标签及上下文查询。 */
/** History endpoints use the Omni base prefix rather than the admin prefix. */
export function createConversationApi(
  request,
  omniBasePrefix,
  adminPrefix = omniBasePrefix,
  agentPrefix = omniBasePrefix
) {
  if (typeof request !== 'function' || !omniBasePrefix) {
    throw new TypeError('request and Omni base prefix are required');
  }
  const prefix = omniBasePrefix.replace(/\/+$/, '');
  return {
    getSkillsetById(id) {
      return request({ method: 'get', url: `${adminPrefix}/skillsets/${encodeURIComponent(id)}` });
    },
    getContextById(id) {
      return request({ method: 'get', url: `${prefix}/cs/contexts/${encodeURIComponent(id)}` });
    },
    getContextDisplayConfigById(id) {
      return request({
        method: 'get',
        url: `${adminPrefix}/context-display-configs/${encodeURIComponent(id)}`,
      });
    },
    getConversationInfo(params) {
      return request({ method: 'get', url: `${prefix}/rq/cdr`, params });
    },
    getConversationTags() {
      return request({ method: 'get', url: `${adminPrefix}/tags` });
    },
    createSurveyLink(data) {
      return request({ method: 'post', url: `${agentPrefix}/survey-links`, data });
    },
    checkSensitiveWords(data) {
      return request({ method: 'post', url: `${prefix}/toolkit/sensitive-words/check`, data });
    },
    getWhatsappSession(businessPhone, params) {
      return request({
        method: 'get',
        url: `${adminPrefix}/whatsapps/${encodeURIComponent(businessPhone)}/sessions`,
        params,
      });
    },
    completeCallbackTask(taskId) {
      return request({
        method: 'post',
        url: `${prefix}/cbm/tasks/update`,
        data: { _id: taskId, status: 'completed' },
      });
    },
    createCallbackTask(data) {
      return request({ method: 'post', url: `${prefix}/cbm/tasks`, data });
    },
    getCallbackTask(taskId) {
      return request({ method: 'get', url: `${prefix}/cbm/tasks`, params: { _id: taskId } });
    },
    cancelCallbackTask(taskId) {
      return request({
        method: 'delete',
        url: `${prefix}/cbm/tasks`,
        params: { _id: taskId },
        data: { _id: taskId },
      });
    },
    getActiveTranscripts({ conversation_id, ...params }) {
      return request({
        method: 'get',
        url: `${prefix}/cs/transcripts/${encodeURIComponent(conversation_id)}`,
        params: { message_id: '', ...params },
      });
    },
    getHistory(params) {
      return request({ method: 'get', url: `${prefix}/rq/conversation/history`, params });
    },
    getHistoryTranscripts(params) {
      return request({
        method: 'get',
        url: `${prefix}/rq/conversation/history/transcripts`,
        params,
      });
    },
  };
}
