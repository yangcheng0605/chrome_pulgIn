/** 模块：校验宿主外呼目标并按原协议处理号码隐私策略和 SIP user-part。 */
/** A callee user-part only: never a SIP URI, domain, header, or masked number. */
function isHostDialToken(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 512 &&
    /^[A-Za-z0-9._~%+=/-]+$/.test(value) &&
    !/%(?![0-9a-f]{2})/i.test(value)
  );
}
function successful(response) {
  if (
    ![0, '0'].includes(response?.data?.code) ||
    !response?.data?.data ||
    typeof response.data.data !== 'object' ||
    Array.isArray(response.data.data)
  )
    throw new Error('Host dial preparation failed');
  return response.data.data;
}
/** Host callOut is already encoded for modes 1/3; do not apply PC manual-dial encryption twice. */
async function prepareHostDial(command, api, isCurrent, normalize) {
  const policy = successful(await api.getHostDialPrivacy());
  if (!isCurrent()) return null;
  const mode = Number(policy.encryptType),
    type = Number(policy.type);
  if (
    !['number', 'string'].includes(typeof policy.encryptType) ||
    !['number', 'string'].includes(typeof policy.type) ||
    !/^[0-3]$/.test(String(policy.encryptType)) ||
    !/^[0-3]$/.test(String(policy.type)) ||
    ![0, 1, 2, 3].includes(mode) ||
    ![0, 1, 2, 3].includes(type)
  )
    throw new Error('Unknown host dial privacy policy');
  const original = command.originalCallee || command.callee;
  const numeric = /^\+?[\d(). -]+$/.test(original) && /\d/.test(original);
  const normalized = normalize && (mode === 0 || (mode === 2 && numeric)) ? await normalize() : null;
  if (!isCurrent()) return null;
  if (normalize && mode === 0 && !normalized) throw new Error('Dial country unavailable');
  const countryCode = normalized?.countryCode ?? command.countryCode;
  const unavailable = normalized?.countryUnavailable ?? command.countryUnavailable;
  const plain = normalized?.newcallee ?? command.callee;
  if (mode === 0 && unavailable) throw new Error('Dial country unavailable');
  let number = mode === 0 ? plain : original;
  let displayNumber = number;
  if (mode === 2) {
    const resolved = successful(
      await api.resolveHostNumber({
        originPhone: numeric && !unavailable ? plain : number,
        countryCode,
      })
    );
    if (!isCurrent()) return null;
    if (
      typeof resolved.realPhone !== 'string' ||
      !/^\+?\d+$/.test(resolved.realPhone) ||
      typeof resolved.displayPhone !== 'string' ||
      !resolved.displayPhone.trim() ||
      resolved.displayPhone.length > 512 ||
      /[\r\n]/.test(resolved.displayPhone)
    )
      throw new Error('Invalid resolved host dial number');
    number = resolved.realPhone;
    displayNumber = resolved.displayPhone;
  } else if (mode === 0 && !/^\+?\d+$/.test(number)) {
    throw new Error('Plain dial policy requires a numeric callee');
  }
  if (!isHostDialToken(number)) throw new Error('Invalid host dial target');
  const opaque = !/^\+?\d+$/.test(number);
  return Object.freeze({
    number: opaque ? number : number.replace(/^\+/, ''),
    displayNumber,
    countryCode,
    opaque,
    desensitization: [1, 2].includes(type) ? 1 : 0,
  });
}
module.exports = { isHostDialToken, prepareHostDial };
