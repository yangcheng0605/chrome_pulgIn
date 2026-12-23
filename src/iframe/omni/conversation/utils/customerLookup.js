/** 公共模块：从真实客户 ID、电话号码或 WhatsApp BSUID 构造 CDP 查询并校验返回记录。 */
/** PC customerInfo lookup fields. A conversation ID is never a CDP customer ID. */
export function customerLookup(conversation = {}, customerId = '') {
  const id =
    customerId ||
    conversation.customer_id ||
    conversation.cdpProfile?.customer_id ||
    conversation.cdpProfile?.id;
  if (id) return { id: String(id), query: { page_number: 1, page_size: 0, customer_ids: [id] } };
  const channel = String(conversation.sub_channel || conversation.channel || '').toLowerCase();
  const whatsapp = channel.includes('whatsapp') || channel === 'wa' || channel === '2';
  const contact = whatsapp
    ? conversation.whatsapp_bsuid ||
      conversation.whats_app_phone ||
      conversation.primary_contact ||
      conversation.customer_info?.phone
    : conversation.phone_number ||
      conversation.phone ||
      conversation.customer_info?.phone ||
      conversation.primary_contact;
  if (typeof contact !== 'string' || !contact.trim() || contact.includes('*')) return null;
  const phone = contact.trim();
  const bsuid = whatsapp && /^\w+\.[\w-]+$/.test(phone);
  if (!bsuid && !/^\+?[\d -]{6,24}$/.test(phone)) return null;
  const query = { page_number: 1, page_size: 0 };
  if (bsuid) query.whatsapp_bsuid = phone;
  else if (whatsapp) query.whatsApp_phone = phone.replace(/^\+/, '');
  else query.sms_phones = [phone];
  if (typeof conversation.hasEncrypt === 'boolean') query.hasEncrypt = conversation.hasEncrypt;
  else if (typeof conversation.isEncrypt === 'boolean') query.hasEncrypt = conversation.isEncrypt;
  return { id: '', query };
}
export function customerItems(response) {
  const data = response?.data?.data;
  if (response?.data?.code !== 0) throw Error('Customer lookup failed');
  const items = Array.isArray(data) ? data : data?.items;
  if (!Array.isArray(items)) throw Error('Invalid customer list');
  return items;
}
