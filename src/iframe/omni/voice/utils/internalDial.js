/** 模块：准备客户／预约任务的隐私外呼目标，隔离取消、旧身份及迟到结果。 */
const { isHostDialToken } = require('./hostDial');

function dataOf(response) {
  const data = response?.data?.data;
  if (
    ![0, '0'].includes(response?.data?.code) ||
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  )
    throw new Error('Internal dial preparation failed');
  return data;
}
function displayOf(data) {
  if (
    typeof data.displayPhone !== 'string' ||
    !data.displayPhone.trim() ||
    data.displayPhone.length > 512 ||
    /[\r\n]/.test(data.displayPhone)
  )
    throw new Error('Invalid internal display number');
  return data.displayPhone;
}

/** PC getNumberGoCall: internal numeric contacts require encryption in modes 1/3. */
async function prepareInternalDial(number, countryCode, api, isCurrent) {
  if (typeof number !== 'string' || !/^\+?\d+$/.test(number))
    throw new Error('Invalid internal dial number');
  if (
    typeof countryCode !== 'string' ||
    (countryCode && !/^(?:\d{1,4}|[A-Za-z]{2})$/.test(countryCode))
  )
    throw new Error('Invalid internal country');
  const policy = dataOf(await api.getInternalDialPrivacy());
  if (!isCurrent()) return null;
  if (!/^[0-3]$/.test(String(policy.encryptType)) || !/^[0-3]$/.test(String(policy.type)))
    throw new Error('Unknown internal dial privacy policy');
  const mode = Number(policy.encryptType);
  let target = number.replace(/^\+/, ''),
    displayNumber = number;
  if (mode !== 0) {
    const input = { originPhone: number, countryCode };
    const resolved = dataOf(
      await api.resolveHostNumber({ ...input, ...([1, 3].includes(mode) ? { oprType: 2 } : {}) })
    );
    if (!isCurrent()) return null;
    target = mode === 2 ? resolved.realPhone : resolved.encryptPhone;
    if (mode === 3) {
      const displayed = dataOf(await api.resolveHostNumber(input));
      if (!isCurrent()) return null;
      displayNumber = displayOf(displayed);
    } else displayNumber = displayOf(resolved);
  }
  if (
    typeof target !== 'string' ||
    !isHostDialToken(target) ||
    (mode === 2 && !/^\+?\d+$/.test(target))
  )
    throw new Error('Invalid prepared internal target');
  const opaque = !/^\+?\d+$/.test(target);
  return Object.freeze({
    number: opaque ? target : target.replace(/^\+/, ''),
    displayNumber,
    opaque,
    desensitization: [1, 2].includes(Number(policy.type)) ? 1 : 0,
  });
}

module.exports = { prepareInternalDial };
