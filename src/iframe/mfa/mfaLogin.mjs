const prefixes = ["/user/mfa/login", "/user/mfa/legacy-login"];

export function readMfaChallenge(envelope) {
  const data = envelope?.data;
  if (envelope?.code !== 12800 || !/^[A-Za-z0-9_-]{43}$/.test(data?.challengeId || "")) return null;
  const expiry = Date.parse(data.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) return null;
  const action = data.action;
  if (action === "SETUP_TENANT") {
    if (!["LOGIN", "USER"].includes(data.issuer) || data.completePath !== "/user/mfa/onboarding") return null;
    return { action, challengeId: data.challengeId, prefix: prefixes[data.issuer === "LOGIN" ? 0 : 1], issuer: data.issuer, expiry };
  }
  const next = { ENROLL_REQUIRED: "enrollment", VERIFY_REQUIRED: "verify", SELECT_TENANT: "tenant" }[action];
  if (typeof next !== "string") return null;
  const prefix = prefixes.find(candidate => data.completePath === candidate + "/" + next);
  if (!prefix) return null;
  if (action === "SELECT_TENANT") {
    if (!Array.isArray(data.tenants) || !data.tenants.length ||
        !data.tenants.every(t => typeof t?.id === "string" && /^[1-9]\d*$/.test(t.id) && typeof t.name === "string")) {
      return null;
    }
    return { action, challengeId: data.challengeId, prefix, expiry, tenants: data.tenants };
  }
  return { action, challengeId: data.challengeId, prefix, expiry, policyNotice: data.policyNotice };
}

export function readInviteKey(value) {
  const key = /(?:^|\/)(invite:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})(?:$|[?#/])/.exec(value.trim());
  return key?.[1] || "";
}
