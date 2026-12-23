import { reactive, ref } from "vue";
function toResponseShape(error) {
  return error?.response || (error?.data ? error : { data: {} });
}

const languageSources = new Set([
  "preference",
  "tenant_default",
  "system_default",
]);

const runtimeStateFields = {
  session: "sessionEnabled",
  agentLanguage: "agentLanguage",
  customerLanguage: "customerLanguage",
};

function isLanguage(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.language === "string" &&
    value.language.length > 0 &&
    languageSources.has(value.source)
  );
}

/**
 * Parse only the frozen Toolkit runtime-state envelope. Keeping this strict
 * prevents the Omni UI from silently reviving the legacy Transcript fields.
 */
export function parseToolkitTranslationRuntimeState(response, { expectsCustomer } = {}) {
  const data = response?.data?.data;
  if (
    response?.data?.code !== 0 ||
    !data ||
    typeof data !== "object" ||
    typeof data.policy_enabled !== "boolean" ||
    typeof data.session_enabled !== "boolean" ||
    !isLanguage(data.agent_language)
  ) {
    return null;
  }

  if (expectsCustomer) {
    if (!isLanguage(data.customer_language)) return null;
  } else if (data.customer_language !== null) {
    return null;
  }

  return {
    policyEnabled: data.policy_enabled,
    sessionEnabled: data.session_enabled,
    agentLanguage: {
      language: data.agent_language.language,
      source: data.agent_language.source,
    },
    customerLanguage:
      data.customer_language === null
        ? null
        : {
            language: data.customer_language.language,
            source: data.customer_language.source,
          },
  };
}

function successfulPayload(response) {
  if (response?.data?.code !== 0 || !response?.data?.data) return null;
  return response.data.data;
}

function requiresConfirmation(error) {
  return (
    error?.code === "ECONNABORTED" ||
    /timeout|timed out/i.test(String(error?.message || "")) ||
    error?.response?.status === 502
  );
}

function noCustomerScope(customerId) {
  return customerId === null || customerId === undefined || customerId === "";
}

/**
 * Client-side state machine for the Toolkit Translation Runtime APIs.
 *
 * `key` identifies the browser's current tenant/user/conversation scope. It
 * is never trusted by the backend; its sole purpose is rejecting responses
 * that arrive after the agent changes tenant or conversation.
 */
export function useTranslationRuntimeState({
  fetchRuntimeState,
  setSessionState,
  setAgentLanguage,
  setCustomerLanguage,
  onError,
  onPendingConfirmation,
} = {}) {
  const runtimeState = ref(null);
  const loading = ref(false);
  const loadFailed = ref(false);
  const pendingConfirmation = ref(false);
  const activeScopeKey = ref("");
  const activeCustomerId = ref(null);
  const saving = reactive({
    session: false,
    agentLanguage: false,
    customerLanguage: false,
  });
  let scopeGeneration = 0;
  let readGeneration = 0;
  const mutationGenerations = {
    session: 0,
    agentLanguage: 0,
    customerLanguage: 0,
  };
  const fieldRevisions = {
    session: 0,
    agentLanguage: 0,
    customerLanguage: 0,
  };
  const pendingFieldRevisions = new Map();
  const updatePendingConfirmation = () => {
    pendingConfirmation.value = pendingFieldRevisions.size > 0;
  };

  const report = (error) => {
    if (onError) onError(toResponseShape(error));
  };

  const isCurrentScope = (requestScopeGeneration) =>
    requestScopeGeneration === scopeGeneration;
  const isCurrentRead = (requestScopeGeneration, requestReadGeneration) =>
    isCurrentScope(requestScopeGeneration) &&
    requestReadGeneration === readGeneration;
  const isCurrentMutation = (
    requestScopeGeneration,
    savingKey,
    requestMutationGeneration
  ) =>
    isCurrentScope(requestScopeGeneration) &&
    requestMutationGeneration === mutationGenerations[savingKey];
  const invalidateReads = () => {
    readGeneration += 1;
  };
  const captureFieldRevisions = () =>
    Object.fromEntries(
      Object.keys(runtimeStateFields).map((savingKey) => [savingKey, {
        revision: fieldRevisions[savingKey],
        pendingRevision: pendingFieldRevisions.get(savingKey),
        saving:
          saving[savingKey] &&
          pendingFieldRevisions.get(savingKey) !== fieldRevisions[savingKey],
      }])
    );
  const mergeReadState = (parsed, fieldRevisionsAtRead) => {
    const merged = { ...parsed };
    for (const [savingKey, stateField] of Object.entries(runtimeStateFields)) {
      const fieldAtRead = fieldRevisionsAtRead[savingKey];
      if (
        fieldAtRead.saving ||
        fieldAtRead.revision !== fieldRevisions[savingKey]
      ) {
        if (runtimeState.value) merged[stateField] = runtimeState.value[stateField];
      } else if (
        fieldAtRead.pendingRevision !== undefined &&
        fieldAtRead.pendingRevision === pendingFieldRevisions.get(savingKey)
      ) {
        pendingFieldRevisions.delete(savingKey);
      }
    }
    updatePendingConfirmation();
    return merged;
  };

  const refreshRuntimeState = async () => {
    const requestScopeGeneration = scopeGeneration;
    const requestReadGeneration = ++readGeneration;
    const fieldRevisionsAtRead = captureFieldRevisions();
    const customerId = activeCustomerId.value;
    if (!activeScopeKey.value || typeof fetchRuntimeState !== "function") {
      return false;
    }

    loading.value = true;
    try {
      const response = await fetchRuntimeState(
        noCustomerScope(customerId) ? {} : { customer_id: customerId }
      );
      const parsed = parseToolkitTranslationRuntimeState(response, {
        expectsCustomer: !noCustomerScope(customerId),
      });
      if (!parsed) throw response;
      if (!isCurrentRead(requestScopeGeneration, requestReadGeneration)) return false;

      runtimeState.value = mergeReadState(parsed, fieldRevisionsAtRead);
      loadFailed.value = false;
      return true;
    } catch (error) {
      if (!isCurrentRead(requestScopeGeneration, requestReadGeneration)) return false;
      loadFailed.value = true;
      report(error);
      return false;
    } finally {
      if (isCurrentRead(requestScopeGeneration, requestReadGeneration)) {
        loading.value = false;
      }
    }
  };

  const setScope = async ({ key, customerId = null } = {}) => {
    scopeGeneration += 1;
    invalidateReads();
    activeScopeKey.value = typeof key === "string" ? key : "";
    activeCustomerId.value = noCustomerScope(customerId) ? null : String(customerId);
    runtimeState.value = null;
    loading.value = false;
    loadFailed.value = false;
    pendingConfirmation.value = false;
    pendingFieldRevisions.clear();
    saving.session = false;
    saving.agentLanguage = false;
    saving.customerLanguage = false;
    return refreshRuntimeState();
  };

  const retryRuntimeState = async () => {
    if (!loadFailed.value) return false;
    return refreshRuntimeState();
  };

  const mutate = async ({ savingKey, request, apply }) => {
    const requestScopeGeneration = scopeGeneration;
    if (!activeScopeKey.value || typeof request !== "function") return false;

    const requestMutationGeneration = ++mutationGenerations[savingKey];
    fieldRevisions[savingKey] += 1;
    saving[savingKey] = true;
    try {
      const response = await request();
      if (
        !isCurrentMutation(
          requestScopeGeneration,
          savingKey,
          requestMutationGeneration
        )
      ) {
        return false;
      }
      apply(response);
      pendingFieldRevisions.delete(savingKey);
      updatePendingConfirmation();
      return true;
    } catch (error) {
      if (
        !isCurrentMutation(
          requestScopeGeneration,
          savingKey,
          requestMutationGeneration
        )
      ) {
        return false;
      }
      if (requiresConfirmation(error)) {
        // Any subsequent read can confirm this revision, including a focus refresh
        // that supersedes the automatic confirmation request.
        pendingFieldRevisions.set(savingKey, fieldRevisions[savingKey]);
        updatePendingConfirmation();
        if (onPendingConfirmation) onPendingConfirmation(toResponseShape(error));
        await refreshRuntimeState();
        return false;
      }
      report(error);
      return false;
    } finally {
      if (
        isCurrentMutation(
          requestScopeGeneration,
          savingKey,
          requestMutationGeneration
        )
      ) {
        saving[savingKey] = false;
      }
    }
  };

  const saveSessionEnabled = (enabled) =>
    mutate({
      savingKey: "session",
      request: () => setSessionState({ enabled }),
      apply: (response) => {
        const payload = successfulPayload(response);
        if (!payload || typeof payload.enabled !== "boolean") throw response;
        if (runtimeState.value) {
          runtimeState.value = {
            ...runtimeState.value,
            sessionEnabled: payload.enabled,
          };
        }
      },
    });

  const saveAgentLanguage = (language) =>
    mutate({
      savingKey: "agentLanguage",
      request: () => setAgentLanguage({ language }),
      apply: (response) => {
        const payload = successfulPayload(response);
        if (!payload || typeof payload.language !== "string" || !payload.language) {
          throw response;
        }
        if (runtimeState.value) {
          runtimeState.value = {
            ...runtimeState.value,
            agentLanguage: { language: payload.language, source: "preference" },
          };
        }
      },
    });

  const saveCustomerLanguage = (language) =>
    mutate({
      savingKey: "customerLanguage",
      request: () => {
        if (noCustomerScope(activeCustomerId.value)) {
          throw { data: { code: 25000 } };
        }
        return setCustomerLanguage(activeCustomerId.value, { language });
      },
      apply: (response) => {
        const payload = successfulPayload(response);
        if (!payload || typeof payload.language !== "string" || !payload.language) {
          throw response;
        }
        if (runtimeState.value) {
          runtimeState.value = {
            ...runtimeState.value,
            customerLanguage: { language: payload.language, source: "preference" },
          };
        }
      },
    });

  return {
    runtimeState,
    loading,
    loadFailed,
    pendingConfirmation,
    activeScopeKey,
    activeCustomerId,
    saving,
    setScope,
    refreshRuntimeState,
    retryRuntimeState,
    saveSessionEnabled,
    saveAgentLanguage,
    saveCustomerLanguage,
  };
}
