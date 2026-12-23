/** Read and format context using the skill group's permissions and display profile. */
import channelUtils from '../../voice/utils/omniChannelUtils.js';

const channelCodes = { 1: 'voice', 2: 'whatsapp', 4: 'email', 5: 'viber', 6: 'instagram',
  7: 'messenger', 8: 'line', 11: 'zalo_oa' };
const channelAliases = { wa: 'whatsapp', whats_app: 'whatsapp', web_chat: 'webchat', call: 'voice',
  phone: 'voice', mail: 'email', ins: 'instagram', zalo: 'zalo_oa', zoa: 'zalo_oa' };
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

function normalizeChannel(value) {
  const channel = id(value).toLowerCase();
  if (Object.hasOwn(channelCodes, channel)) return channelCodes[channel];
  return Object.hasOwn(channelAliases, channel) ? channelAliases[channel] : channel;
}

export function contextReference(conversation) {
  if (!conversation || conversation.__itemType === 'task') return null;
  const contextId = id(conversation.context_id);
  const skillsetId = id(conversation.skillset_id);
  if (!contextId || !skillsetId) return null;
  return { contextId, skillsetId, channel: contextChannel(conversation) };
}

export function contextChannel(conversation) {
  return normalizeChannel(channelUtils.resolveConversationSubChannel(conversation) ||
    channelUtils.getPrimaryChannel(conversation.channel) || channelUtils.getPrimaryChannel(conversation.chat_channel) ||
    channelUtils.getPrimaryChannel(conversation.channel_type) || channelUtils.getPrimaryChannel(conversation.channelType));
}

const denied = response => [401, 403].includes(Number(response?.status)) ||
  [401, 403].includes(Number(response?.data?.code));

export function createContextReader(api, onChange) {
  let generation = 0;
  return {
    async load(reference) {
      const version = ++generation;
      onChange({ status: reference ? 'loading' : 'hidden' });
      if (!reference) return;
      const update = state => { if (version === generation) onChange(state); };
      try {
        const skillsetResponse = await api.getSkillsetById(reference.skillsetId);
        if (version !== generation) return;
        if (denied(skillsetResponse)) return update({ status: 'hidden' });
        const skillset = skillsetResponse?.data?.data;
        if (skillsetResponse?.data?.code !== 0 || !isObject(skillset) || !Object.hasOwn(skillset, 'context_enabled')) {
          throw Error('Invalid skill group context settings');
        }
        if (skillset.context_enabled !== true) return update({ status: 'hidden' });

        const profileIds = [skillset.context_display_config_id, skillset.context_display_config?.id];
        const configId = profileIds.map(id).find(Boolean);
        if (!configId && profileIds.some(value => value != null && value !== '')) throw Error('Invalid context display profile ID');
        let fields = null;
        if (configId) {
          const configResponse = await api.getContextDisplayConfigById(configId);
          if (version !== generation) return;
          if (denied(configResponse)) return update({ status: 'hidden' });
          const config = configResponse?.data?.data;
          if (configResponse?.data?.code !== 0 || !isObject(config) || !Array.isArray(config.fields)) {
            throw Error('Invalid context display profile');
          }
          fields = config.fields;
        }

        const response = await api.getContextById(reference.contextId);
        if (version !== generation) return;
        if (denied(response)) return update({ status: 'hidden' });
        if (response?.data?.code !== 0 || response.data.success === false) throw Error('Invalid context');
        const data = response.data.data?.data;
        update({ status: 'ready', sections: contextSections(isObject(data) ? data : {}, fields, reference.channel) });
      } catch (error) {
        update({ status: denied(error?.response) ? 'hidden' : 'failed' });
      }
    },
    cancel() { generation++; },
  };
}

function fieldValue(data, path) {
  const keys = path.split('.').map(key => key.trim());
  if (keys.some(key => !key)) return undefined;
  const read = parts => parts.reduce((value, key) => value != null && Object.hasOwn(value, key) ? value[key] : undefined, data);
  return read(keys) ?? (keys.length > 1 && keys[0] === 'data' ? read(keys.slice(1)) : undefined);
}

function format(value) {
  if (value == null || (typeof value === 'string' && !value.trim())) return '—';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

function contextSections(data, fields, channel) {
  const sections = fields === null ? { raw: [] } : { key_summary: [], channel_context: [], customer_intent: [] };
  if (fields === null) {
    sections.raw = Object.entries(data).map(([label, value]) => ({ label, value: format(value) }));
  } else {
    const ordered = fields.filter(field => field?.enabled !== false && typeof field?.field_name === 'string' &&
      field.field_name.trim()).sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    for (const field of ordered) {
      const channels = channelUtils.normalizeChannelList(field.channels).map(normalizeChannel);
      if (channels.length && !channels.includes('all') && !channels.includes(channel)) continue;
      const section = field.display_section || 'key_summary';
      if (!Object.hasOwn(sections, section)) continue;
      const value = fieldValue(data, field.field_name);
      const empty = value == null || (Array.isArray(value) && !value.length);
      if (empty && Number(field.empty_value_policy ?? 0) === 0) continue;
      const values = section === 'channel_context' && Array.isArray(value) && value.length ? value : [value];
      for (const item of values) {
        sections[section].push({ label: field.label || field.field_name, value: format(empty ? null : item) });
      }
    }
  }
  return Object.entries(sections).filter(([, items]) => items.length).map(([key, items]) => ({ key, items }));
}
