const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCustomerApi } = require('../../../src/iframe/omni/api/customers.js');
const { buildCustomerContactRequest, contactChannels, createCustomerContactFocus,
  readableContact } = require('../../../src/iframe/omni/customers/utils/contact.js');
const { prepareContactCustomer } = require('../../../src/iframe/omni/customers/utils/contactEncryption.js');
const { canEditCustomerValue, confirmedCustomerPhone, customerPhoneTarget, normalizeCustomerFields,
  showCustomerPhoneAction,
  readableCustomValues } = require('../../../src/iframe/omni/customers/utils/fields.js');

const ok = data => ({ data: { code: 0, data } });

test('directory and conversation writes keep their CDP method and payload contracts', () => {
  const call = method => (path, options) => ({ method, path, options });
  const api = createCustomerApi({ get: call('GET'), post: call('POST'), put: call('PUT') }, {
    omniBase: '/gw/v1/omni', omni: '/gw/v1/omni/admin', cdp: '/admin/cdp', platform: '/admin/saas_plat',
  });
  const query = { page_number: 2, page_size: 10, name: 'Ada' };
  assert.deepEqual(api.list(query, 'all'), { method: 'POST', path: '/admin/cdp/customer/list', options: query });
  assert.equal(api.list(query, 'mine').path, '/admin/cdp/customer/my_list');
  const profile = { full_name: 'Ada' };
  assert.deepEqual(api.add('all', profile), { method: 'POST', path: '/admin/cdp/customer', options: profile });
  assert.deepEqual(api.add('mine', profile), { method: 'POST', path: '/admin/cdp/customer/insert',
    options: { customers: [profile], relation_source: 3 } });
  const patch = { id: 'customer-1', ...profile };
  assert.deepEqual(api.updateDirectory(patch), { method: 'PUT', path: '/admin/cdp/customer', options: patch });
  assert.equal(api.update(patch).path, '/admin/cdp/customer/updateCustomerForChat');
  assert.deepEqual(api.agents(' Ada '), { method: 'GET', path: '/gw/v1/omni/admin/agents',
    options: { params: { page: 1, size: 1000, keyword: 'Ada' } } });
  const params = { customer_id: 'customer-1', limit: 30, message_id: 'older' };
  assert.deepEqual(api.transcripts(params), { method: 'GET', path: '/gw/v1/omni/cs/transcripts',
    options: { params } });
});

test('customer email accepts the legacy envelope and rejects missing context', async () => {
  const requests = [];
  let data = { data: { subject: 'Fixture' } };
  const api = createCustomerApi({
    get(url, config) { requests.push([url, config]); return { data }; },
  }, { omniBase: '/gw/v1/omni' });
  await assert.rejects(api.emailDetail('mail', ''));
  assert.deepEqual(requests, []);
  assert.deepEqual((await api.emailDetail('mail/id', 123)).data, {
    code: 0, data: { subject: 'Fixture' },
  });
  assert.deepEqual(requests, [['/gw/v1/omni/email/messages/mail%2Fid', { params: { tenant_id: '123' } }]]);
  data = { code: 0, data: {} };
  await assert.rejects(api.emailDetail('mail', 123));
});

test('channel targets honor readable definitions, masking and usable accounts', () => {
  const customer = { id: 'customer-1', email: 'fixture@example.invalid', whats_app_phone: '12025550101',
    whatsapp_bsuid: 'US.fixture', sms_phone: '1202****101' };
  const fields = [
    { name: 'sms_phone' },
    { name: 'whats_app_phone', effective_permissions: { readable: 'false' } },
    { name: 'whatsapp_bsuid', effective_permissions: { readable: true, writable: false } },
    { name: 'email', effective_permissions: { visible: 0 } },
  ];
  const config = { supported: [
    { channel: 2, unique_key: 'wa', enable: true, status: 1, unikey_map: { phone: '12025550100' } },
    { channel: 2, unique_key: 'disabled', enable: false, status: 1, unikey_map: { phone: 'excluded' } },
    { channel: 4, unique_key: 'mail', enable: true, status: 1 },
  ] };
  assert.equal(readableContact(customer, 'whatsapp_bsuid', []), '');
  assert.equal(readableContact(customer, 'sms_phone', fields), '');
  assert.deepEqual(contactChannels(config, customer, fields).map(({ key, contact }) => [key, contact]), [
    ['2:wa', 'US.fixture'],
  ]);
  assert.deepEqual(contactChannels(config, { ...customer, desensitize: 1 }, fields), []);
  assert.deepEqual(contactChannels(config, { ...customer, isEncrypt: true }, fields), []);
});

test('encrypted contacts only request settings when a contact can be read', async () => {
  const customer = { sms_phone: '1202555010109', isEncrypt: true, desensitize: 0 };
  let requests = 0;
  const settings = () => { requests++; return ok({ salt_key: 'fixture' }); };
  assert.equal(await prepareContactCustomer(customer, [{ name: 'sms_phone',
    effective_permissions: { readable: false } }], settings), customer);
  assert.equal(await prepareContactCustomer({ ...customer, desensitize: 2 }, [{ name: 'sms_phone' }],
    settings).then(row => row.isEncrypt), true);
  assert.equal(requests, 0);
  const result = await prepareContactCustomer({ ...customer, messenger: '123****90', viber_phone: 'unavailable' },
    [{ name: 'sms_phone' }, { name: 'messenger' }, { name: 'viber_phone' }], settings);
  assert.equal(requests, 1);
  assert.equal(result.isEncrypt, false);
  assert.match(result.sms_phone, /^\d+$/);
  assert.equal(result.messenger, '123****90');
  assert.equal(result.viber_phone, '***');
  assert.equal(result.whats_app_phone, '');
});

test('directory custom field patches preserve readable values outside the edited field', () => {
  const definitions = normalizeCustomerFields([
    { name: 'birthday', required: '1', effective_permissions: { readable: 'false', writable: false } },
    { name: 'age' }, { name: 'hidden', effective_permissions: { readable: false } },
    { name: 'object', field_type: 10 }, { name: 'phone', field_type: 11 }, { name: 'safe', field_type: 1 },
  ]);
  const customer = { birthday: '***', desensitize: 0,
    customize_field: JSON.stringify({ hidden: 'confidential', safe: 'keep', phone: '***',
      object: [[{ id: 'nested', value: '***' }]], legacy: 'keep too' }) };
  const field = name => definitions.find(definition => definition.name === name);
  assert.equal(canEditCustomerValue(customer, field('age')), false);
  assert.equal(canEditCustomerValue(customer, field('object')), false);
  assert.equal(canEditCustomerValue(customer, field('safe')), true);
  assert.deepEqual(readableCustomValues(customer, definitions), { safe: 'keep', legacy: 'keep too' });
});

test('proactive contact waits for one server conversation and respects dialog cancellation', async () => {
  const user = { id: 10, defaultTenantId: 20, tenantNickName: 'Agent' };
  const target = { customer_id: 30, channel: 'email', customer_channel_id: 'fixture@example.invalid',
    service_account: 'account', skillset_id: 40, skillset_name: 'Group' };
  const envelope = buildCustomerContactRequest(user, target);
  assert.equal(envelope.method, 'outbound-contact');
  assert.equal(envelope.conversation_id, null);
  assert.deepEqual(envelope.context, { customer_info: { id: 'fixture@example.invalid' },
    service_account: 'account', skillset_id: '40', skillset_name: 'Group' });
  const callbacks = new Map();
  let timerId = 0;
  const focus = createCustomerContactFocus({
    setTimer: (callback, delay) => (callbacks.set(++timerId, { callback, delay }), timerId),
    clearTimer: id => callbacks.delete(id),
  });
  const controller = new AbortController();
  const cancelled = focus.wait(target, controller.signal);
  const match = { conversation_id: 'server-only-id', customer_id: '30',
    sub_channel: ['email', 'voice'], service_account: 'account', skillset_id: '40' };
  focus.receive([match, { ...match, conversation_id: 'ambiguous' }]);
  assert.deepEqual([...callbacks.values()].map(timer => timer.delay), [15000]);
  focus.receive([{ ...match, service_account: 'other' }, match]);
  controller.abort();
  assert.equal(await cancelled, null);
  assert.equal(callbacks.size, 0);
  const opened = focus.wait(target);
  focus.receive([match]);
  focus.receive([]);
  assert.deepEqual([...callbacks.values()].map(timer => timer.delay), [15000]);
  focus.receive([match]);
  [...callbacks.values()].find(timer => timer.delay === 500).callback();
  assert.equal(await opened, match);
  assert.equal(callbacks.size, 0);
});

test('phone actions depend on read and display permission, not write permission', () => {
  const [system, custom] = normalizeCustomerFields([
    { name: 'sms_phone', effective_permissions: { visible: true, readable: true, writable: false } },
    { name: 'backup', field_type: '11' },
  ]);
  const row = { sms_phone: '+12025550100', smsCallPhone: '2025550100', sms_phone_home: 'US',
    customize_field: { backup: '+12025550102' } };
  assert.equal(showCustomerPhoneAction(row, system), true);
  assert.deepEqual(customerPhoneTarget(row, system), { number: '2025550100', countryCode: 'US' });
  assert.deepEqual(customerPhoneTarget(row, custom), { number: '+12025550102', countryCode: '' });
  assert.equal(customerPhoneTarget(row, { ...system, effective_permissions: { visible: false } }), null);
  assert.equal(customerPhoneTarget(row, { ...system, effective_permissions: { readable: false } }), null);
  assert.equal(customerPhoneTarget({ ...row, sms_phone: '1202****100' }, system), null);
  assert.equal(customerPhoneTarget({ ...row, sms_phone: ['12025550100'] }, system), null);
  assert.equal(customerPhoneTarget({ ...row, isEncrypt: true }, system), null);
  assert.equal(customerPhoneTarget({ ...row, sms_phone_home: 'bogus' }, system), null);
  assert.deepEqual(confirmedCustomerPhone('12025550100', row, system), customerPhoneTarget(row, system));
  assert.equal(confirmedCustomerPhone('12025550101', row, system), null);
  assert.equal(confirmedCustomerPhone('12025550100', { ...row, smsCallPhone: '2025550109' }, system), null);
  const uk = { ...row, sms_phone: '+442079460958', smsCallPhone: '02079460958', sms_phone_home: 'GB' };
  assert.deepEqual(confirmedCustomerPhone(uk.sms_phone, uk, system), { number: '02079460958', countryCode: 'GB' });
});
