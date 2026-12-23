/** 模块：按 CDP 权限取得真实 WhatsApp 呼叫目标，并生成租户规则下的脱敏展示号码。 */
import { customerItems, customerLookup } from './customerLookup.js';
import { readableContact } from '../../customers/utils/contact.js';
import { prepareContactCustomer } from '../../customers/utils/contactEncryption.js';
import { whatsappCallNumber } from './whatsappCalling.js';
import { canReadCustomerField, canViewCustomerField } from '../../shared/utils/customer/customerFieldPermissionsCore.mjs';

const isTrue = value => [true, 1, 'true', '1'].includes(value);
const maskedLast = number => number.slice(0, -4) + '****';
const maskedMiddle = number => number.slice(0, 3) + '*'.repeat(number.length - 5) + number.slice(-2);

/** Same formatting as PC maskedNumber, using this iframe's settings rather than PC storage. */
function whatsappCallDisplay(number, settings) {
  const mode = parseInt(settings.salt_status, 10) || 0;
  const masked = !!settings.role_need_desensitize && mode !== 0;
  return { displayNumber: masked ? (mode === 1 ? maskedLast(number) : maskedMiddle(number)) : number,
    desensitization: masked ? 1 : 0 };
}

export async function prepareWhatsappCallContact(conversation, api, tenantId, isCurrent) {
  const target = await resolveWhatsappCallContact(conversation, api, tenantId, isCurrent);
  if (!target || !isCurrent()) return null;
  const response = await api.contactSettings();
  if (!isCurrent()) return null;
  const settings = response?.data?.data;
  if (response?.data?.code !== 0 || !settings || typeof settings !== 'object' || Array.isArray(settings)) throw Error('WhatsApp display settings unavailable');
  return { number: target.number, ...whatsappCallDisplay(target.number, settings) };
}

/** Re-read field access and the current CDP record for both preview and final dial. */
export async function resolveWhatsappCallContact(conversation, api, tenantId, isCurrent) {
  const reference = customerLookup(conversation);
  if (!api || !reference || !isCurrent()) return null;
  const response = await api.fields();
  if (!isCurrent()) return null;
  if (response?.data?.code !== 0 || !Array.isArray(response.data.data)) throw Error('Invalid customer fields');
  const fields = response.data.data;
  const field = fields.find(item => item?.name === 'whats_app_phone');
  if (!field || !canViewCustomerField(field) || !canReadCustomerField(field)) return null;
  let profileField = field;
  if (conversation.skillset_id) {
    const { data } = await api.displayConfig(conversation.skillset_id);
    if (!isCurrent()) return null;
    if (data?.code !== 0) throw Error('Customer display unavailable');
    const config = data.data;
    if (config?.source === 'profile' && Array.isArray(config.fields)) {
      profileField = config.fields.find(item => item?.definition?.name === field.name)?.definition;
      if (!profileField?.id || !canReadCustomerField(profileField) || !canViewCustomerField(profileField)) return null;
    } else if (config?.source !== 'global' || config.fields !== null) {
      throw Error('Invalid customer display');
    }
  }
  if (profileField === field && [false, 0, '0', 'false'].includes(field.is_display)) return null;
  const records = customerItems(await api.list(reference.query, 'all'));
  if (!isCurrent()) return null;
  const record = reference.id
    ? records.find(item => String(item.customer_id ?? item.id) === reference.id)
    : records.length === 1 ? records[0] : null;
  if (!reference.id && records.length > 1) throw Error('Ambiguous WhatsApp customer');
  if (!record) {
    // A trusted snapshot can supply a WhatsApp target only when it has no linked CDP record.
    const number = !reference.id && !isTrue(conversation.isEncrypt) && !isTrue(conversation.hasEncrypt) &&
      !Number(conversation.desensitize) && whatsappCallNumber(conversation.whats_app_phone);
    return number ? { number } : null;
  }
  if (record.tenant_id != null && String(record.tenant_id) !== String(tenantId)) throw Error('Wrong customer tenant');
  const readableFields = [field];
  const customer = await prepareContactCustomer(isTrue(record.hasEncrypt) ? { ...record, isEncrypt: true } : record,
    readableFields, () => api.contactSettings());
  if (!isCurrent()) return null;
  const number = whatsappCallNumber(readableContact(customer, 'whats_app_phone', readableFields));
  return number ? { number } : null;
}
