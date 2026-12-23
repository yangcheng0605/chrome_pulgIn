/** 公共模块：规范化客户系统／自定义字段，处理编辑权限、输入类型及保存值。 */
import {
  canViewCustomerField,
  canReadCustomerField,
  canWriteCustomerField,
  isUnreadableCustomerFieldValue,
} from '../../shared/utils/customer/customerFieldPermissionsCore.mjs';

import { contactCountryCode } from '../../conversation/utils/channels.js';

export const customerPresetFields = [
  'full_name',
  'first_name',
  'last_name',
  'sms_phone',
  'whats_app_phone',
  'whatsapp_bsuid',
  'viber_phone',
  'zalo',
  'line',
  'messenger',
  'instagram',
  'email',
  'remark',
  'weight',
  'belong_seat_user',
  'seat_user_id',
  'country',
  'gender',
  'birthday',
  'age',
  'tags',
  'his_tags',
];
const readOnlyPresetFields = ['web', 'source_type', 'source_channel_key', 'created_at', 'updated_at', 'time_zone'];
const encryptedContacts = [
  'sms_phone',
  'whats_app_phone',
  'whatsapp_bsuid',
  'viber_phone',
  'messenger',
  'instagram',
];
const contacts = [...encryptedContacts, 'zalo', 'line', 'email'];

export function isCustomerOwnerField(field) {
  return field.is_preset && ['belong_seat_user', 'seat_user_id'].includes(field.name);
}

/** Age is a derived birthday value; its permissions and required rule share that source. */
export function normalizeCustomerFields(fields = []) {
  const definitions = fields.filter((field) => field && typeof field.name === 'string').map((field) => ({
    ...field,
    field_type: field.field_type == null ? field.field_type : Number(field.field_type),
    is_preset: field.is_preset == null
      ? customerPresetFields.includes(field.name) || readOnlyPresetFields.includes(field.name)
      : [true, 1, '1', 'true'].includes(field.is_preset),
  }));
  const birthday = definitions.find((field) => field.name === 'birthday');
  return definitions.map((field) => field.name === 'age' && birthday ? {
    ...field,
    required: birthday.required,
    effective_permissions: birthday.effective_permissions,
  } : field);
}
function customDocument(customer) {
  const raw = customer.customize_field ?? customer.customer_field_map;
  if (raw == null || raw === '') return { valid: true, values: {} };
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? { valid: true, values: value }
      : { valid: false, values: {} };
  } catch (_) {
    return { valid: false, values: {} };
  }
}
export function customValues(customer) {
  return customDocument(customer).values;
}
export function isEncryptedCustomerField(customer, field) {
  return (
    field.is_preset &&
    encryptedContacts.includes(field.name) &&
    [true, 1, '1', 'true'].includes(customer.isEncrypt)
  );
}
export function rawCustomerValue(customer, field) {
  if (!field.is_preset) return customValues(customer)[field.name];
  if (field.name === 'age') {
    if (isUnreadableCustomerFieldValue(customer.birthday)) return customer.birthday;
    if (customer.age != null) return customer.age;
    if (!customer.birthday) return '';
    const birthday = typeof customer.birthday === 'string' && /^\d+$/.test(customer.birthday)
      ? Number(customer.birthday) : customer.birthday;
    const birth = new Date(birthday), today = new Date();
    if (!Number.isFinite(birth.getTime())) return '';
    return today.getFullYear() - birth.getFullYear() -
      (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate()) ? 1 : 0);
  }
  if (field.name === 'belong_seat_user') return customer.seat_user_id ?? customer.belong_seat_user;
  if (field.name === 'tags') return customer.tag_ids ?? customer.tags;
  if (field.name === 'his_tags') return customer.his_tag_ids ?? customer.his_tags;
  return customer[field.name];
}
function containsUnreadable(value) {
  if (isUnreadableCustomerFieldValue(value)) return true;
  if (Array.isArray(value)) return value.some(containsUnreadable);
  return value && typeof value === 'object' && Object.values(value).some(containsUnreadable);
}
export function canEditCustomerValue(customer, field, readonly = false) {
  const value = rawCustomerValue(customer, field);
  return (
    !readonly &&
    customer.desensitize === 0 &&
    canViewCustomerField(field) &&
    canReadCustomerField(field) &&
    canWriteCustomerField(field) &&
    !containsUnreadable(value) &&
    !(
      field.is_preset &&
      contacts.includes(field.name) &&
      typeof value === 'string' &&
      value.includes('*')
    ) &&
    !(
      field.is_preset &&
      encryptedContacts.includes(field.name) &&
      [true, 1, '1', 'true'].includes(customer.isEncrypt)
    )
  );
}
export function fieldDateInput(value, withTime = false) {
  if (value == null || value === '') return '';
  const date = new Date(typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return withTime ? `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
}
export function customerFieldInput(customer, field) {
  const value = rawCustomerValue(customer, field);
  if (!canReadCustomerField(field) || containsUnreadable(value))
    return isUnreadableCustomerFieldValue(value) ? value : '***';
  if (field.is_preset && ['tags', 'his_tags'].includes(field.name))
    return (Array.isArray(value) ? value : [])
      .map((item) => (typeof item === 'object' ? item?.id : item))
      .filter((item) => item != null);
  if ((!field.is_preset && [5, 6].includes(field.field_type)) || field.name === 'birthday')
    return fieldDateInput(value, field.field_type === 6);
  if (!field.is_preset && field.field_type === 4) return Array.isArray(value) ? [...value] : [];
  if (!field.is_preset && field.field_type === 2) return value == null ? '' : String(value);
  return value == null ? '' : value;
}

/** Do not overwrite malformed documents. Opaque values are omitted on save, like PC. */
export function canRoundTripCustom(customer) {
  return customDocument(customer).valid;
}

/** Preserve unselected values while excluding unreadable fields and masked placeholders. */
export function readableCustomValues(customer, fields) {
  const definitions = new Map(normalizeCustomerFields(fields).map((field) => [field.name, field]));
  return Object.fromEntries(Object.entries(customValues(customer)).filter(([name, value]) => {
    const field = definitions.get(name);
    return (!field || canReadCustomerField(field)) && !containsUnreadable(value);
  }));
}

export function customerFieldOptions(field) {
  if (typeof field.field_type_info === 'string') {
    try {
      const parsed = JSON.parse(field.field_type_info);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }
  return Array.isArray(field.field_type_info) ? field.field_type_info : [];
}

export function supportsCustomerFieldEdit(field) {
  if (field.is_preset) return customerPresetFields.includes(field.name);
  if (field.field_type !== 10) return [1, 2, 3, 4, 5, 6, 11].includes(field.field_type);
  const definition = customerFieldOptions(field);
  return definition.length > 0 &&
    definition.every(child => child && child.id != null && ['String', 'Long', 'Date', 'Time'].includes(child.type)) &&
    new Set(definition.map(child => String(child.id))).size === definition.length;
}

export function formatCustomerValue(row, field, t) {
  const raw = rawCustomerValue(row, field);
  if (isUnreadableCustomerFieldValue(raw)) return raw;
  if (!canReadCustomerField(field) || containsUnreadable(raw)) return '***';
  if (isEncryptedCustomerField(row, field) ||
      (field.is_preset && contacts.includes(field.name) && raw && Number(row.desensitize) > 0)) {
    return typeof raw === 'string' && raw.includes('*') ? raw : '***';
  }
  if (raw == null || raw === '') return '—';
  if (field.is_preset && ['tags', 'his_tags'].includes(field.name)) {
    const items = Array.isArray(row[field.name]) ? row[field.name] : raw;
    return Array.isArray(items)
      ? items.filter(item => item != null).map(item => typeof item === 'object'
        ? item.tag_name || item.name || item.id : item).join(', ') || '—' : '—';
  }
  if (field.is_preset && field.name === 'gender') {
    return [0, 1].includes(Number(raw))
      ? t(Number(raw) === 0 ? 'iframeCustomers.female' : 'iframeCustomers.male') : '—';
  }
  if (isCustomerOwnerField(field)) return String(raw) === '0' ? '—' : String(row.belong_seat_user || raw);
  if (!field.is_preset && field.field_type === 10) {
    return (Array.isArray(raw) ? raw : []).map(entry => (Array.isArray(entry) ? entry : [])
      .map(item => item?.value).filter(item => item != null && item !== '').join(' · '))
      .filter(Boolean).join(' / ') || '—';
  }
  if (!field.is_preset && [3, 4].includes(field.field_type)) {
    const labels = new Map(customerFieldOptions(field).filter(Boolean)
      .map(option => [String(option.id), option.name]));
    return (Array.isArray(raw) ? raw : [raw]).map(item => labels.get(String(item)) || item).join(', ') || '—';
  }
  if ([5, 6].includes(field.field_type) || ['birthday', 'created_at', 'updated_at'].includes(field.name)) {
    return fieldDateInput(raw, field.field_type === 6 || ['created_at', 'updated_at'].includes(field.name))
      .replace('T', ' ') || '—';
  }
  return String(raw);
}


export const isSystemCustomerPhone = (field) => field.is_preset && field.name === 'sms_phone';

export function showCustomerPhoneAction(row, field) {
  const phone = rawCustomerValue(row, field);
  return (isSystemCustomerPhone(field) || (!field.is_preset && field.field_type === 11)) &&
    (typeof phone === 'string' || Number.isSafeInteger(phone)) && canViewCustomerField(field) && canReadCustomerField(field) &&
    (/^\+?\d+$/.test(String(phone ?? '').trim()) ||
      (isEncryptedCustomerField(row, field) && typeof phone === 'string' && !!phone.trim() && !phone.includes('*')));
}

export function customerPhoneTarget(row, field) {
  if (!showCustomerPhoneAction(row, field) || isEncryptedCustomerField(row, field)) return null;
  const raw = String(rawCustomerValue(row, field)).trim();
  const number = isSystemCustomerPhone(field) ? String(row.smsCallPhone || raw).trim() : raw;
  const countryCode = isSystemCustomerPhone(field) ? String(row.sms_phone_home || '').replace(/^\+/, '').toUpperCase() : '';
  return /^\+?\d+$/.test(number) && contactCountryCode(countryCode) !== null ? { number, countryCode } : null;
}

export function confirmedCustomerPhone(requested, source, field) {
  const target = customerPhoneTarget(source, field);
  if (!target) return null;
  const explicit = String(source.sms_phone).trim();
  const raw = explicit.replace(/^\+/, '');
  const number = target.number.replace(/^\+/, '');
  const country = contactCountryCode(target.countryCode);
  // A national dial string can retain a trunk zero that the +country representation omits.
  const matchesNational = explicit.startsWith('+') && !!country && number.startsWith('0') && raw === country + number.slice(1);
  if (raw !== number && raw !== country + number && !matchesNational) return null;
  return [raw, number].includes(String(requested).replace(/^\+/, '')) ? target : null;
}
