<template>
  <a-modal :open="true" :width="authenticator ? 438 : undefined"
    :wrap-class-name="authenticator ? 'mfa-auth-dialog' : undefined" :centered="authenticator" :footer="null" :mask-closable="false" @cancel="cancel">
    <template #title>
      <template v-if="authenticator">
        <span class="mfa-mark" aria-hidden="true"><SafetyCertificateOutlined /></span>
        <span class="mfa-heading">{{ t(enroll ? 'mfa.login.bindTitle' : 'mfa.login.title') }}</span>
      </template>
      <template v-else>{{ t('mfa.login.title') }}</template>
    </template>
    <form @submit.prevent="verify">
      <p v-if="authenticator" class="mfa-description">{{ t(enroll ? 'mfa.login.scan' : 'mfa.login.openApp') }}</p>
      <div v-if="enroll" v-show="enrollment || !error" class="mfa-panel">
        <a-spin v-if="!enrollment && !error" />
        <div v-show="enrollment" ref="qr" class="mfa-qr"></div>
        <small v-if="enrollment">{{ t('mfa.login.apps') }}</small>
      </div>
      <template v-if="setupTenant">
        <a-radio-group v-model:value="setupMode">
          <a-radio value="create">{{ t('mfa.login.create') }}</a-radio>
          <a-radio value="invite">{{ t('mfa.login.invite') }}</a-radio>
        </a-radio-group>
        <label for="mfa-setup-value">{{ t(setupMode === 'create' ? 'mfa.login.teamName' : 'mfa.login.inviteLink') }}</label>
        <a-input id="mfa-setup-value" v-if="setupMode === 'create'" v-model:value="teamName" maxlength="100" />
        <a-input id="mfa-setup-value" v-else v-model:value="inviteLink" autocomplete="off" />
      </template>
      <template v-else-if="choosing">
        <label for="mfa-login-tenant">{{ t('mfa.login.tenant') }}</label>
        <select id="mfa-login-tenant" v-model="tenantId">
          <option v-for="tenant in challenge.tenants" :key="tenant.id" :value="tenant.id">{{ tenant.name }}</option>
        </select>
      </template>
      <template v-else>
        <p v-if="challenge.policyNotice === 'ENABLE_ADMIN_MFA'" class="mfa-policy-notice">{{ t('mfa.login.adminPolicyNotice') }}</p>
        <label for="mfa-login-otp">{{ t('mfa.login.otp') }}</label>
        <MfaCodeInput input-id="mfa-login-otp" v-model="otp" :disabled="busy || (enroll && !enrollment)" />
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
      <a-button html-type="submit" type="primary" :loading="busy" :disabled="!ready">{{ t(submitLabel) }}</a-button>
    </form>
  </a-modal>
</template>

<script>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { SafetyCertificateOutlined } from "@ant-design/icons-vue";
import MfaCodeInput from "./MfaCodeInput.vue";
import QRCode from "qrcodejs2-fix";
import i18n from "../utils/i18n_config";
import { readInviteKey, readMfaChallenge } from "./mfaLogin.mjs";
import { completeMfaOnboarding, loginMfaRequest } from "../api";

export default {
  components: { SafetyCertificateOutlined, MfaCodeInput },
  props: { challenge: { type: Object, required: true }, origin: { type: String, required: true } },
  emits: ["success", "cancel"],
  setup(props, { emit }) {
    const t = key => i18n.global.t(key);
    const qr = ref(null);
    const otp = ref("");
    const error = ref("");
    const busy = ref(false);
    const enrollment = ref("");
    const enroll = props.challenge.action === "ENROLL_REQUIRED";
    const authenticator = enroll || props.challenge.action === "VERIFY_REQUIRED";
    const submitLabel = enroll ? "mfa.login.bindSubmit" : authenticator ? "mfa.login.verifySubmit" : "mfa.login.verify";
    let active = true;
    let expiryTimer;
    const choosing = props.challenge.action === "SELECT_TENANT";
    const tenantId = ref(choosing ? props.challenge.tenants[0].id : "");
    const setupTenant = props.challenge.action === "SETUP_TENANT";
    const setupMode = ref("create");
    const teamName = ref("");
    const inviteLink = ref("");
    const ready = computed(() => {
      if (busy.value) return false;
      if (setupTenant) return setupMode.value === "create" ? Boolean(teamName.value.trim()) : Boolean(readInviteKey(inviteLink.value));
      if (choosing) return Boolean(tenantId.value);
      return (!enroll || enrollment.value) && /^\d{6}$/.test(otp.value);
    });
    const send = (step, fields = {}) => loginMfaRequest(props.origin, props.challenge.prefix, step,
      { challengeId: props.challenge.challengeId, ...fields });
    function cancel() {
      if (busy.value) return;
      active = false;
      emit("cancel");
      void send("cancel");
    }
    function fail(message) {
      error.value = message || t("mfa.login.retry");
    }
    onMounted(async () => {
      expiryTimer = setTimeout(() => {
        active = false;
        emit("cancel", t("mfa.login.expired"));
      }, Math.max(0, props.challenge.expiry - Date.now()));
      if (!enroll) return;
      try {
        const { data } = await send("enrollment");
        if (!active) return;
        if (data?.code !== 0 || !data.data?.enrollmentId || !data.data?.otpauthUri?.startsWith("otpauth://totp/")) {
          fail(data?.message);
          return;
        }
        await nextTick();
        if (!active || !qr.value) return;
        new QRCode(qr.value, { text: data.data.otpauthUri, width: 180, height: 180 });
        qr.value.removeAttribute("title");
        enrollment.value = data.data.enrollmentId;
      } catch {
        if (active) fail();
      }
    });
    async function verify() {
      if (!active || !ready.value) return;
      busy.value = true;
      error.value = "";
      try {
        let response;
        if (setupTenant) {
          const fields = setupMode.value === "create" ? {tenantName: teamName.value.trim()} : {inviteKey: readInviteKey(inviteLink.value)};
          response = await completeMfaOnboarding(props.origin, { ...fields, issuer: props.challenge.issuer, challengeId: props.challenge.challengeId });
          if (!active) return;
          const next = { code: 12800, data: response.data?.data };
          if (response.data?.code === 0 && readMfaChallenge(next)?.action === "SELECT_TENANT") {
            active = false;
            emit("success", {data: next});
            return;
          }
        } else if (choosing) {
          response = await send("tenant", {tenantId: tenantId.value});
        } else {
          response = await send(enroll ? "enrollment/confirm" : "verify",
            enroll ? { enrollmentId: enrollment.value, otp: otp.value } : { otp: otp.value });
        }
        if (!active) return;
        if (!setupTenant && (response.data?.code === 12800
            || (response.data?.code === 0 && response.data?.data?.token))) {
          active = false;
          emit("success", response);
        } else if ([12802, 12803, 12804, 12805, 12820].includes(response.data?.code)) {
          active = false;
          emit("cancel", response.data.message || t("mfa.login.expired"));
        } else {
          fail(response.data?.message || response.data?.msg);
        }
      } catch {
        if (active) fail();
      } finally {
        otp.value = "";
        busy.value = false;
      }
    }
    onBeforeUnmount(() => {
      active = false;
      clearTimeout(expiryTimer);
      otp.value = "";
      enrollment.value = "";
    });
    return { t, authenticator, enrollment, submitLabel, qr, otp, error, busy, enroll, choosing, tenantId, setupTenant, setupMode, teamName, inviteLink, ready, verify, cancel };
  }
};
</script>

<style src="./dialog.css"></style>
