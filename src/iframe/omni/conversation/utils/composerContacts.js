/** Resolve contact details for the current conversation and enforce both field permission layers. */
import { contactScope, isEmailAddress } from './channels';
import { customerItems, customerLookup } from './customerLookup';
import { readableContact } from '../../customers/utils/contact';
import { prepareContactCustomer } from '../../customers/utils/contactEncryption';
import { canReadCustomerField, canViewCustomerField } from '../../shared/utils/customer/customerFieldPermissionsCore.mjs';

const contactFields = new Set(['sms_phone', 'email', 'whats_app_phone', 'whatsapp_bsuid']);
const anonymous = conversation => [true, 1, '1', 'true'].includes(conversation.anonymous);
const canSeeContact = field => field && canReadCustomerField(field) && canViewCustomerField(field);
export const validSmsPhone = phone => /^\+?\d{6,32}$/.test(phone);

export function composerContactScope(conversation, tenantId, agentId) {
  return JSON.stringify([contactScope(conversation, tenantId, agentId),
    customerLookup(conversation), conversation.skillset_id, anonymous(conversation)]);
}

export async function loadComposerContact(api, conversation, tenantId, isCurrent) {
  const reference = customerLookup(conversation);
  if (anonymous(conversation) || !reference || !isCurrent()) return null;

  const [fieldsResponse, displayResponse] = await Promise.all([
    api.fields(), conversation.skillset_id ? api.displayConfig(conversation.skillset_id) : null,
  ]);
  if (!isCurrent()) return null;
  const fieldsData = fieldsResponse?.data;
  if (fieldsData?.code !== 0 || !Array.isArray(fieldsData.data)) throw Error('Missing customer fields');
  let fields = fieldsData.data.filter(field => contactFields.has(field?.name) && canSeeContact(field));
  if (displayResponse) {
    const { code, data } = displayResponse.data || {};
    if (code !== 0) throw Error('Missing customer display configuration');
    if (data?.source === 'profile' && Array.isArray(data.fields)) {
      fields = fields.filter(field => data.fields.some(item => item?.definition?.name === field.name &&
        canSeeContact(item.definition)));
    } else if (data?.source !== 'global' || data.fields !== null) {
      throw Error('Invalid customer display configuration');
    }
  }
  if (!fields.length) return null;

  const records = customerItems(await api.list(reference.query));
  if (!isCurrent()) return null;
  if (!records.length) return null;
  const record = records[0];
  const id = String(record?.customer_id ?? record?.id ?? '');
  if (records.length !== 1 || !id || (reference.id && reference.id !== id) ||
      (record.tenant_id != null && String(record.tenant_id) !== String(tenantId))) {
    throw Error('Customer scope mismatch');
  }
  const profile = await prepareContactCustomer(record, fields, () => api.contactSettings());
  if (!isCurrent()) return null;
  const phone = readableContact(profile, 'sms_phone', fields);
  const email = readableContact(profile, 'email', fields);
  const whatsapp = readableContact(profile, 'whats_app_phone', fields) || readableContact(profile, 'whatsapp_bsuid', fields);
  return { id, profile, phone: validSmsPhone(phone) ? phone : '', email: isEmailAddress(email) ? email : '', whatsapp };
}
