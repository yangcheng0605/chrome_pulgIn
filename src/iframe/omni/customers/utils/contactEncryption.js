/** 公共模块：按客户字段权限和当前隐私配置准备可读取的联系方式。 */
import { readableContact } from './contact.js';

const encryptedFields = [
  'sms_phone',
  'whats_app_phone',
  'whatsapp_bsuid',
  'viber_phone',
  'messenger',
  'instagram',
];

// CDP stores the transformed numeric tail, zero padding and tail size.
function decodeContact(encoded, salt) {
  let hash = 0;
  for (let i = 0; i < salt.length; i++) hash = (hash << 5) + hash + salt.charCodeAt(i);
  const tailLength = Number(encoded.slice(-1));
  const padding = Number(encoded.slice(-2, -1));
  const prefix = encoded.slice(0, -tailLength - 2);
  const tail = Number(encoded.slice(-tailLength - 2, -2)) ^ (hash & ((1 << 26) - 1));
  const decoded = (tail & 0xff000000) + ((tail >> 8) & 0x0000ff00) +
    ((tail << 8) & 0x00ff0000) + ((tail >> 4) & 0x0000000f) + ((tail << 4) & 0x000000f0);
  return prefix + '0'.repeat(padding) + decoded;
}

function isEncodedContact(value) {
  if (typeof value !== 'string' || value.includes('*')) return false;
  const length = Number(value.slice(-1));
  // The PC codec stores the numeric tail length and zero padding in its last two digits.
  return length > 0 && value.length >= length + 2 && /^\d+$/.test(value.slice(-length - 2));
}

/** Resolve only contacts needed for this modal, using settings from its own token. */
export async function prepareContactCustomer(customer, fields, getSettings) {
  if (![true, 1, '1', 'true'].includes(customer.isEncrypt)) return customer;
  const candidate = { ...customer, isEncrypt: false };
  const readableFields = encryptedFields.filter((field) =>
    readableContact(candidate, field, fields)
  );
  if (!readableFields.length) return customer;

  const response = await getSettings();
  const salt = response.data?.data?.salt_key;
  if (response.data?.code !== 0 || typeof salt !== 'string' || !salt.trim()) {
    throw new Error('Contact decryption settings unavailable');
  }

  // Keep opaque values masked while flipping the profile-wide encryption flag.
  const result = { ...customer, isEncrypt: false };
  for (const field of encryptedFields) {
    const value = customer[field];
    result[field] = typeof value === 'string' && value.includes('*') ? value : value ? '***' : '';
  }
  for (const field of readableFields) {
    const encoded = customer[field];
    if (!isEncodedContact(encoded)) continue;
    const value = decodeContact(encoded, salt);
    if (typeof value === 'string' && value && !value.includes('NaN') && !value.includes('*')) {
      result[field] = value;
    }
  }
  return result;
}
