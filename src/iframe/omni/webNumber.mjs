// The Extension accepts local numbers from web selection, the context menu and the host bridge.
export async function normalizeOmniWebNumber(content, identify, getDefault) {
  const raw = String(content.callee);
  const number = raw.trim().replace(/[(). -]/g, '');
  const requestedCode = String(content.countryCode || '').trim().replace(/^\+/, '');
  const base = { ...content, origincallee: raw, countryCode: requestedCode };
  if (!/^\+?\d+$/.test(number)) return { ...base, newcallee: raw };

  const international = number.startsWith('+') || number.startsWith('00');
  const digits = number.replace(/^(\+|00)/, '');
  const explicit = /^\d{1,4}$/.test(requestedCode);
  const lookup = async () => {
    try {
      const code = String(await identify(digits) || '').replace(/^\+/, '');
      return /^\d{1,4}$/.test(code) ? code : '';
    } catch (_) {
      return '';
    }
  };
  if (international) {
    return { ...base, newcallee: digits, countryCode: requestedCode || await lookup() };
  }
  if (explicit) {
    const alreadyFull = digits.startsWith(requestedCode) && await lookup() === requestedCode;
    return { ...base, newcallee: alreadyFull ? digits : requestedCode + digits };
  }
  const identified = await lookup();
  if (identified) return { ...base, newcallee: digits, countryCode: requestedCode || identified };
  try {
    const fallback = String(await getDefault() || '').replace(/^\+/, '');
    if (/^\d{1,4}$/.test(fallback)) {
      return { ...base, newcallee: fallback + digits, countryCode: requestedCode || fallback };
    }
  } catch (_) {
    // The workbench can still process an opaque target with the tenant privacy policy.
  }
  return { ...base, newcallee: digits, countryUnavailable: true };
}
