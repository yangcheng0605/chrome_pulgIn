// This state belongs to the new-system dial pad, never to the shared legacy dial state.
export const createOutboundSelectionState = () => ({
  skillsets: [],
  skillsetId: undefined,
  routes: [],
  routeId: undefined,
  numbers: [],
  numberId: undefined,
  loading: false,
  error: false,
});

const idOf = value => value == null ? '' : String(value);
const positiveID = value => /^[1-9]\d*$/.test(idOf(value));
const listOf = value => Array.isArray(value) ? value : [];

function responseData(response) {
  if (response?.data?.code !== 0 || response.data.data == null) {
    throw new Error('Outbound selection request failed');
  }
  return response.data.data;
}

export function createOutboundSkillsetSelection(state, api) {
  let generation = 0;
  let catalog = [];

  function reset() {
    generation += 1;
    catalog = [];
    Object.assign(state, createOutboundSelectionState());
  }

  async function refresh(enabled) {
    reset();
    if (enabled !== true) return;
    const requestGeneration = generation;
    state.loading = true;
    try {
      const [agentResponse, routeResponse, numberResponse] = await Promise.all([
        api.getAgent(), api.getRoutings(), api.getNumbers(),
      ]);
      if (requestGeneration !== generation) return;
      const agent = responseData(agentResponse);
      const routes = listOf(responseData(routeResponse));
      const numbers = listOf(responseData(numberResponse));
      const ids = [...new Set(listOf(agent.skillsets).map(item => idOf(item.id)).filter(positiveID))];
      const details = await Promise.all(ids.map(async id => {
        const detail = responseData(await api.getSkillset(id));
        if (idOf(detail.id) !== id) throw new Error('Unexpected skillset response');
        return detail;
      }));
      if (requestGeneration !== generation) return;
      catalog = details.filter(detail => listOf(detail.channel_type).includes('voice')).map(detail => {
        const allowedIDs = new Set(listOf(detail.number_ids).map(idOf));
        const skillNumbers = Number(detail.nx_line_enable) === 1
          ? numbers.filter(number => idOf(number.id) === '0'
            ? allowedIDs.has('-1')
            : allowedIDs.has(idOf(number.id)))
            .map(number => ({ ...number, id: idOf(number.id) }))
          : [];
        const routeIDs = Array.isArray(detail.router_ids)
          ? detail.router_ids
          : detail.router_id ? [detail.router_id] : [];
        const skillRoutes = [...new Set(routeIDs.map(idOf))]
          .map(id => routes.find(route => id !== '0' && idOf(route.id) === id))
          .filter(Boolean)
          .map(route => ({ id: idOf(route.id), name: route.name }));
        if (skillNumbers.length) skillRoutes.push({ id: '0', isDefault: true });
        return { id: idOf(detail.id), name: detail.name, routes: skillRoutes, numbers: skillNumbers };
      });
      state.skillsets = catalog.map(({ id, name }) => ({ id, name }));
    } catch {
      if (requestGeneration === generation) {
        catalog = [];
        Object.assign(state, createOutboundSelectionState(), { error: true });
      }
    } finally {
      if (requestGeneration === generation) state.loading = false;
    }
  }

  function selectSkillset(value) {
    const skillset = catalog.find(item => item.id === idOf(value));
    state.skillsetId = skillset?.id;
    state.routes = skillset?.routes || [];
    state.numbers = skillset?.numbers || [];
    state.routeId = undefined;
    state.numberId = undefined;
  }

  function selectRoute(value) {
    state.routeId = state.routes.find(item => item.id === idOf(value))?.id;
    state.numberId = state.routeId === '0' ? state.numbers[0]?.id : undefined;
  }

  function selectNumber(value) {
    state.numberId = state.routeId === '0'
      ? state.numbers.find(item => item.id === idOf(value))?.id
      : undefined;
  }

  function restoreSelection(value) {
    const skillset = catalog.find(item => item.id === idOf(value?.skillsetId));
    if (!skillset) return null;
    const route = skillset.routes.find(item => item.id === idOf(value?.routeId));
    if (!route) return null;

    let number;
    if (route.id === '0') {
      number = skillset.numbers.find(item => item.id === idOf(value?.numberId));
      if (!number) return null;
    }

    selectSkillset(skillset.id);
    selectRoute(route.id);
    if (number) selectNumber(number.id);

    return getSelection(true);
  }

  function restoreDraft(value) {
    state.skillsetId = undefined;
    state.routes = [];
    state.routeId = undefined;
    state.numbers = [];
    state.numberId = undefined;

    const skillset = catalog.find(item => item.id === idOf(value?.skillsetId));
    if (!skillset) return;
    selectSkillset(skillset.id);

    const route = state.routes.find(item => item.id === idOf(value?.routeId));
    if (!route) return;
    selectRoute(route.id);

    if (route.id !== '0') return;
    const number = state.numbers.find(item => item.id === idOf(value?.numberId));
    if (number) {
      selectNumber(number.id);
    } else {
      state.numberId = undefined;
    }
  }

  function getSelection(enabled) {
    if (enabled !== true || state.loading || state.error) return null;
    const skillset = catalog.find(item => item.id === state.skillsetId);
    if (!skillset?.routes.some(item => item.id === state.routeId)) return null;
    const number = state.routeId === '0' ? skillset.numbers.find(item => item.id === state.numberId) : null;
    if (state.routeId === '0' && !number) return null;
    return {
      skillsetId: skillset.id,
      routeId: state.routeId,
      number,
      displayNumber: number && number.id !== '0' ? number.number : '',
    };
  }

  return { refresh, reset, selectSkillset, selectRoute, selectNumber, restoreSelection, restoreDraft, getSelection };
}

export function buildOutboundDialHeaders(enabled, selection, headers = []) {
  if (enabled !== true) return [...headers];
  if (!selection) return null;
  const result = [...headers];
  if (selection.routeId !== '0') {
    result.push(`X-NXCC-Router-ID: ${selection.routeId}`);
  } else if (selection.number.id !== '0' && Number(selection.number.type) === 0) {
    result.push(`X-NXCC-Out-Caller-Number: ${selection.number.number}`);
  }
  result.push(`X-NXCC-Skillset-ID: ${selection.skillsetId}`);
  return result;
}
