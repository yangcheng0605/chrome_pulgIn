<template>
  <component v-if="workbench" :is="workbench" ref="activeWorkbench"
    :key="scope" :session="session" :signing-out="signingOut" :switching-team="switchingTeam"
    v-bind="architecture === 'omni' ? { hostSignOutPending } : {}"
    @sign-out="signOut()"
    @session-invalid="invalidateSession" />
  <a-alert v-if="failed" type="error" show-icon
    :message="t(recoveringTeam ? 'extensionEntry.teamRecovery' : 'extensionEntry.sessionError')">
    <template #action>
      <a-button size="small" @click="workbench ? signOut() : checkSession()">
        {{ t('extensionEntry.retry') }}
      </a-button>
    </template>
  </a-alert>
  <a-spin v-else-if="!workbench" class="session-loading" :tip="t('extensionEntry.checkingSession')" />
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import i18n from './utils/i18n_config';
import {
  clearExtensionSession, currentIdentity, getPopupWindowId, isCurrentIdentity, isInvalidSession,
  loginMethod, notifyBackground, readExtensionSession, takeFreshLogin,
} from './session';
import { syncWorkbenchWindow } from './omni/windowSize';
import { createTeamTransition, restoreTeamSession, teamId } from './omni/settings/teamTransition.mjs';
import { createHostLogout, isConfirmedHostLogout } from './omni/settings/hostLogout.mjs';
import { waitForRelease } from './omni/voice/utils/transportShutdown.mjs';

const router = useRouter();
const { t } = i18n.global;
const workbench = shallowRef(null);
const activeWorkbench = ref(null);
const session = shallowRef(null);
const scope = ref('');
const failed = ref(false);
const signingOut = ref(false);
const hostSignOutPending = ref(false);
const switchingTeam = ref(false);
const recoveringTeam = ref(false);
const teamTransition = createTeamTransition(localStorage);
const hostLogout = createHostLogout(localStorage);
let confirmedHostSignOut;
let invalidatedDuringHostSignOut = false;
let request;
let windowId;
let ready = false;
let readyAt;
let identity;
let architecture;
let freshLogin;
let teamRelease;
let acceptsRestoredCall = false;
let disposed = false;
const restoringHangups = [];

function stop() {
  request?.abort();
  ready = false;
  restoringHangups.length = 0;
  signingOut.value = false;
  hostSignOutPending.value = false;
  confirmedHostSignOut = undefined;
  invalidatedDuringHostSignOut = false;
  switchingTeam.value = false;
  workbench.value = null;
  session.value = null;
}

function openLogin(path = '/iframe_login') {
  void syncWorkbenchWindow(windowId, false);
  return router.replace(path);
}

async function finishSession(kind, checkpoint) {
  if (disposed || !identity || !isCurrentIdentity(identity)) return;
  const google = checkpoint ? checkpoint.destination === 'google' : kind === 'logout' && loginMethod() === 'sso';
  const path = google ? '/iframe_google' : '/iframe_login';
  stop();
  clearExtensionSession();
  if (checkpoint) hostLogout.clear(checkpoint);
  if (checkpoint?.source) {
    void notifyBackground({ active: 'omniHostLogoutConfirmed', source: checkpoint.source });
    void syncWorkbenchWindow(windowId, false);
    // Write the hash before loading the lazy login component so a refresh keeps this destination.
    window.location.replace(router.resolve(path).href);
    return;
  }
  await notifyBackground({ active: 'resetWorkbench', keepLogin: kind === 'tokenInvalid' });
  await notifyBackground({ active: 'toWebMessage', messageType: kind, message: { nxlinkType: kind } });
  if (!disposed) await openLogin(path);
}

function invalidateSession() {
  if (confirmedHostSignOut) return;
  if (hostSignOutPending.value) invalidatedDuringHostSignOut = true;
  else void finishSession('tokenInvalid');
}

async function teamSettings(identity, signal) {
  const { createOmniApi } = await import('./omni/api');
  return createOmniApi(identity, signal).settings;
}

async function checkSession() {
  stop();
  failed.value = false;
  recoveringTeam.value = false;
  const candidate = currentIdentity();
  if (!candidate.token) return openLogin();
  if (!identity || !isCurrentIdentity(identity)) {
    freshLogin = takeFreshLogin(candidate.token);
    acceptsRestoredCall = !identity && !freshLogin;
  }
  identity = candidate;
  scope.value = crypto.randomUUID();
  const attempt = new AbortController();
  request = attempt;
  const current = () => !disposed && !attempt.signal.aborted && isCurrentIdentity(candidate);
  try {
    const confirmedLogout = await hostLogout.read(candidate);
    if (!current()) return;
    if (confirmedLogout) return finishSession('logout', confirmedLogout);
    const target = await teamTransition.read(candidate);
    if (!current()) return;
    if (target) {
      recoveringTeam.value = true;
      acceptsRestoredCall = false;
      await waitForRelease(teamRelease?.identity === target.identity ? teamRelease.release : undefined);
    }
    const readSession = () => readExtensionSession(candidate, attempt.signal);
    const response = target ? await restoreTeamSession(target, {
      refreshAuth: async () => {
        const settings = await teamSettings(candidate, attempt.signal);
        if (!current()) return null;
        return settings.refreshAuth();
      },
      readSession,
      isCurrent: current,
    }) : await readSession();
    if (!current()) return;
    if (isInvalidSession(response?.code, response?.msg)) return finishSession('tokenInvalid');
    const data = response?.data;
    if (response?.code !== 0 || !data?.userInfo || typeof data.userInfo !== 'object' ||
        Array.isArray(data.userInfo)) throw new Error('Invalid session response');
    architecture = (target ? Number(data.userInfo.useNewSystem) : data.userInfo.useNewSystem) === 1 ? 'omni' : 'legacy';
    const component = architecture === 'omni' ? await import('./omni/OmniWorkbench.vue') :
      await import('./index.vue');
    if (!current()) return;
    localStorage.setItem('extension_userInfo', JSON.stringify(data.userInfo));
    session.value = {
      userInfo: data.userInfo, voiceSeat: data.voiceSeat, textSeat: data.textSeat,
      loginMethod: loginMethod(), notifyLegacyLogin: !!target || !freshLogin?.webLogin,
      scope: scope.value, identity: candidate, signal: attempt.signal,
      switchTeam,
      ...(architecture === 'legacy' && {
        teamApi: { getTeams: async () => (await teamSettings(candidate, attempt.signal)).getTeams() },
      }),
    };
    if (target) {
      teamTransition.clear(target);
      teamRelease = undefined;
    }
    recoveringTeam.value = false;
    workbench.value = component.default;
    void syncWorkbenchWindow(windowId, architecture === 'omni');
    await nextTick();
    if (!current()) return;
    ready = true;
    readyAt = Date.now();
    const hangups = restoringHangups.splice(0);
    if (architecture === 'legacy') {
      for (const message of hangups) sendToWorkbench(message);
    }
    const reply = await notifyBackground({ active: 'workbenchReady' });
    if (current() && reply?.pageInfo) sendToWorkbench({ active: 'getActiveTab', info: reply.pageInfo });
  } catch (error) {
    if (!current()) return;
    if (!recoveringTeam.value && isInvalidSession(error?.response?.status, error?.response?.data?.msg)) {
      return finishSession('tokenInvalid');
    }
    failed.value = true;
    void notifyBackground({ active: 'resetWorkbench' });
  }
}

async function switchTeam(tenantId) {
  const targetId = teamId(tenantId);
  const user = session.value?.userInfo;
  if (!targetId || !user || targetId === teamId(user.defaultTenantId) ||
      switchingTeam.value || signingOut.value || hostSignOutPending.value || !activeWorkbench.value?.canSwitchTeam()) return false;
  const candidate = identity;
  const attempt = request;
  const current = () => !disposed && !attempt.signal.aborted && isCurrentIdentity(candidate);
  switchingTeam.value = true;
  try {
    const target = await teamTransition.prepare(candidate, user.id, targetId);
    const settings = await teamSettings(candidate, attempt.signal);
    if (!current() || !activeWorkbench.value?.canSwitchTeam()) return false;
    const response = await settings.switchTeam(tenantId);
    if (response?.data?.code !== 0) return false;
    teamTransition.confirm(target);
    if (!current()) return false;
    teamRelease = { identity: target.identity, release: activeWorkbench.value?.quiesce() };
    stop();
    await nextTick();
    await notifyBackground({ active: 'resetWorkbench' });
    if (disposed || !isCurrentIdentity(candidate)) return false;
    await checkSession();
    return ready;
  } finally {
    if (request === attempt) switchingTeam.value = false;
  }
}

function sendToWorkbench(message) {
  activeWorkbench.value?.handleBackgroundMessage?.(message);
}

function handleMessage(message, sender, reply) {
  if (sender.id !== chrome.runtime.id || sender.tab || disposed) return;
  if (message.windowId !== windowId) return;
  if (message.active === 'getActiveTab' ||
      (architecture === 'omni' && message.active === 'omniHostAppearanceChanged')) {
    if (ready && isCurrentIdentity(identity)) sendToWorkbench(message);
    return;
  }
  if (!identity || !isCurrentIdentity(identity)) return;
  const logoutPending = signingOut.value || hostSignOutPending.value;
  if (message.active === 'verifyOmniPopup') {
    reply(ready && !signingOut.value && architecture === 'omni' && message.scope === scope.value &&
      activeWorkbench.value?.isOmniPopupCurrent(message.attempt) === true);
  } else if (message.active === 'getWorkbenchState') {
    reply({ scope: scope.value, ready: ready && !logoutPending, readyAt, architecture,
      restored: acceptsRestoredCall, ...(ready && !logoutPending
        ? { token: identity.token, origin: identity.origin } : {}) });
  } else if (['omniHostAcknowledgement', 'omniHostChangeAgentStatus', 'omniHostToEmailLogin',
    'omniHostLoginOut'].includes(message.active)) {
    if (architecture === 'omni' && ready && !logoutPending && !switchingTeam.value && message.scope === scope.value) {
      if (message.active === 'omniHostLoginOut' || message.active === 'omniHostToEmailLogin') void signOut(message);
      else sendToWorkbench(message);
    }
  } else if (message.active === 'BackToPop_hangup' && message.duringRestore) {
    if (message.scope !== scope.value || failed.value || signingOut.value) return;
    if (!ready && acceptsRestoredCall) restoringHangups.push(message);
    else if (ready && architecture === 'legacy') sendToWorkbench(message);
  } else if (ready && !logoutPending &&
      (message.active === 'extension_active' ||
        (message.scope === scope.value && ['BackToPop_Call', 'BackToPop_hangup'].includes(message.active)))) {
    sendToWorkbench(message);
    reply({ accepted: true });
  }
}

function handleStorage(event) {
  if ([null, 'iframe_token', 'serviceAddress', 'devicesUuid'].includes(event.key) &&
      identity && !isCurrentIdentity(identity)) {
    void notifyBackground({ active: 'resetWorkbench' });
    void checkSession();
  }
}

async function signOut(hostCommand) {
  if (architecture !== 'omni' || signingOut.value || hostSignOutPending.value ||
      switchingTeam.value || !isCurrentIdentity(identity)) return;
  const fromHost = !!hostCommand;
  const checkHostCallGuard = () => {
    if (activeWorkbench.value?.canHostSignOut()) return true;
    activeWorkbench.value?.reportHostSignOutFailure(true);
    return false;
  };
  if (fromHost && !checkHostCallGuard()) return;
  const attempt = request;
  const candidate = identity;
  const current = () => !attempt.signal.aborted && isCurrentIdentity(candidate);
  // The host may request logout while a conversation editor is open. Keep it mounted until confirmation.
  signingOut.value = !fromHost;
  hostSignOutPending.value = fromHost;
  failed.value = false;
  try {
    const { createOmniApi } = await import('./omni/api');
    let checkpoint;
    if (fromHost) {
      const ordinaryLogout = hostCommand.active === 'omniHostLoginOut';
      const destination = ordinaryLogout && loginMethod() === 'sso' ? 'google' : 'email';
      checkpoint = await hostLogout.prepare(candidate, destination, ordinaryLogout ? hostCommand.source : undefined);
    }
    if (!current() || (fromHost && !checkHostCallGuard())) return;
    const { data } = await createOmniApi(candidate, attempt.signal).logout();
    if (!current()) return;
    const confirmed = fromHost ? isConfirmedHostLogout(data?.code) :
      data?.code === 0 || isInvalidSession(data?.code, data?.msg);
    if (!confirmed) throw new Error('Logout failed');
    if (checkpoint) {
      confirmedHostSignOut = checkpoint;
      hostLogout.confirm(checkpoint);
      signingOut.value = true;
      hostSignOutPending.value = false;
    }
    await activeWorkbench.value?.completeSignOut(fromHost);
    if (current()) await finishSession('logout', checkpoint);
  } catch (error) {
    if (!current()) return;
    if (confirmedHostSignOut) {
      await finishSession('logout', confirmedHostSignOut);
    } else if (fromHost) {
      if (!invalidatedDuringHostSignOut) activeWorkbench.value?.reportHostSignOutFailure();
    } else if (isInvalidSession(error?.response?.status, error?.response?.data?.msg)) {
      await finishSession('logout');
    } else {
      failed.value = true;
    }
  } finally {
    if (request === attempt) {
      signingOut.value = false;
      hostSignOutPending.value = false;
      if (fromHost && invalidatedDuringHostSignOut && current()) {
        await finishSession('tokenInvalid');
      }
    }
  }
}

onMounted(async () => {
  chrome.runtime.onMessage.addListener(handleMessage);
  window.addEventListener('storage', handleStorage);
  windowId = await getPopupWindowId();
  if (!disposed) await checkSession();
});
onBeforeUnmount(() => {
  disposed = true;
  stop();
  chrome.runtime.onMessage.removeListener(handleMessage);
  window.removeEventListener('storage', handleStorage);
});
</script>

<style scoped>
.session-loading {
  margin: 24px auto;
}
</style>
