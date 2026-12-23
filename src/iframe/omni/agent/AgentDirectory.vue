<!-- 页面：坐席通讯录，支持搜索、查看分机资料和呼叫同租户坐席。 -->
<template>
  <section class="agent-directory">
    <div v-show="!selected" class="directory-view">
      <div class="directory-search">
        <input
          id="agent-directory-search"
          v-model="search"
          type="search"
          :aria-label="t('agentDirectory.searchLabel')"
          :placeholder="t('agentDirectory.searchPlaceholder')"
          autocomplete="off"
        />
      </div>
      <div ref="listView" class="directory-list" :aria-busy="loading">
        <div v-if="loading" class="notice" role="status"><WorkbenchLoading /></div>
        <div v-else-if="failed" class="notice" role="alert">
          <p>{{ t('agentDirectory.loadFailed') }}</p>
          <button class="link-button" type="button" @click="load">{{ t('workbench.retry') }}</button>
        </div>
        <p v-else-if="!filtered.length" class="notice">{{ t('agentDirectory.empty') }}</p>
        <template v-else>
          <ul>
            <li v-for="agent in filtered.slice(0, limit)" :key="agent.id">
              <button
                type="button"
                class="agent-row"
                @click="openDetail(agent, $event)"
              >
                <span
                  class="avatar"
                  :class="{ offline: !agent.online }"
                  role="img"
                  :aria-label="status(agent)"
                  :title="status(agent)"
                >
                  {{ agent.name.slice(0, 2).toUpperCase() }}
                </span>
                <span class="agent-info" :class="{ offline: !agent.online }">
                  <strong>{{ agent.name }}</strong>
                  <span v-if="agent.skillsets" class="skillsets">{{ agent.skillsets }}</span>
                  <span v-if="agent.extension" class="extension">
                    {{ t('agentDirectory.extension') }} {{ agent.extension }}
                  </span>
                </span>
              </button>
            </li>
          </ul>
          <button v-if="filtered.length > limit" class="link-button" type="button" @click="limit += pageSize">
            {{ t('workbench.more') }}
          </button>
        </template>
      </div>
    </div>
    <div v-if="selected" class="directory-view">
      <header class="detail-header">
        <WorkbenchBackButton :label="t('agentDirectory.back')" @click="back" />
        <h2 ref="detailHeading" tabindex="-1">{{ t('agentDirectory.details') }}</h2>
      </header>
      <div class="directory-detail">
        <div class="agent-summary">
          <span class="avatar" :class="{ offline: !selected.online }" aria-hidden="true">
            {{ selected.name.slice(0, 2).toUpperCase() }}
          </span>
          <strong>{{ selected.name }}</strong>
        </div>
        <dl>
          <div><dt>{{ t('agentDirectory.extension') }}</dt><dd>{{ selected.extension || '—' }}</dd></div>
          <div><dt>{{ t('agentDirectory.sip') }}</dt><dd>{{ selected.sip || '—' }}</dd></div>
          <div><dt>{{ t('workbench.skillset') }}</dt><dd>{{ selected.skillsets || '—' }}</dd></div>
          <div>
            <dt>{{ t('agentDirectory.status') }}</dt>
            <dd><span class="presence" :class="{ offline: !selected.online }">{{ status(selected) }}</span></dd>
          </div>
        </dl>
      </div>
      <footer class="directory-actions">
        <p v-if="callFailed" role="alert">{{ t('workbench.taskDialFailed') }}</p>
        <p v-else-if="blockedReason">{{ t(blockedReason) }}</p>
        <button
          v-if="blockedReason === 'workbench.outboundRequired'"
          type="button"
          class="link-button"
          @click="$emit('configure')"
        >
          {{ t('workbench.outboundConfigure') }}
        </button>
        <button type="button" class="call-button" :disabled="!!blockedReason" @click="call">
          {{ t('agentDirectory.dial') }}
        </button>
      </footer>
    </div>
  </section>
</template>

<script>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import i18n from '../i18n_config.js';
import WorkbenchBackButton from '../components/WorkbenchBackButton.vue';
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { canCallDirectoryAgent, parseAgentDirectory } from './directory.js';

const { t } = i18n.global;

export default {
  name: 'IframeAgentDirectory',
  components: { WorkbenchBackButton, WorkbenchLoading },
  props: {
    fetchAgents: { type: Function, required: true },
    dial: { type: Function, required: true },
    dialBlock: { type: String, default: '' },
  },
  emits: ['configure'],
  setup(props) {
    const pageSize = 40;
    const limit = ref(pageSize);
    const agents = shallowRef([]);
    const selected = shallowRef(null);
    const search = ref('');
    const loading = ref(true);
    const failed = ref(false);
    const callFailed = ref(false);
    const listView = ref(null);
    const detailHeading = ref(null);
    let request = null;
    let rowButton = null;
    let listPosition = 0;

    const filtered = computed(() => {
      const keyword = search.value.trim().toLowerCase();
      return keyword
        ? agents.value.filter(agent => [agent.name, agent.account, agent.extension, agent.skillsets]
            .some(value => value.toLowerCase().includes(keyword)))
        : agents.value;
    });
    const blockedReason = computed(() => {
      if (!selected.value) return '';
      if (!selected.value.online) return 'agentDirectory.offline';
      if (!canCallDirectoryAgent(selected.value)) return 'agentDirectory.noExtension';
      return props.dialBlock;
    });
    const status = agent => t(agent.online ? 'agentDirectory.online' : 'agentDirectory.offline');

    async function load() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      loading.value = true;
      failed.value = false;
      try {
        const result = parseAgentDirectory(await props.fetchAgents(controller.signal));
        if (!controller.signal.aborted) agents.value = result;
      } catch (_) {
        if (!controller.signal.aborted) failed.value = true;
      } finally {
        if (!controller.signal.aborted) loading.value = false;
      }
    }
    watch(search, () => {
      limit.value = pageSize;
      if (listView.value) listView.value.scrollTop = 0;
    });
    async function openDetail(agent, event) {
      rowButton = event.currentTarget;
      listPosition = listView.value?.scrollTop || 0;
      callFailed.value = false;
      selected.value = agent;
      await nextTick();
      detailHeading.value?.focus({ preventScroll: true });
    }
    async function back() {
      selected.value = null;
      await nextTick();
      if (listView.value) listView.value.scrollTop = listPosition;
      rowButton?.focus({ preventScroll: true });
    }
    function call() {
      if (selected.value && !blockedReason.value) callFailed.value = !props.dial(selected.value);
    }
    onMounted(load);
    onBeforeUnmount(() => request?.abort());
    return {
      t, pageSize, limit, search, loading, failed, filtered, selected, listView, detailHeading,
      blockedReason, callFailed, status, load, openDetail, back, call,
    };
  },
};
</script>

<style lang="less" scoped>
.agent-directory, .directory-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.agent-directory { font-size: 12px; line-height: 1.4; }
h2 { margin: 0; font-size: 13px; }
.directory-search { flex: none; padding: 6px 0; }
.directory-search input {
  width: 100%;
  min-height: 40px;
  padding: 6px 9px;
  border: 1px solid #c4d5cd;
  border-radius: 9px;
  background: #fff;
  color: inherit;
  font: inherit;
}
.directory-search input::placeholder { color: #5f756a; opacity: 1; }
.directory-list, .directory-detail { flex: 1; min-height: 0; overflow: auto; }
.directory-list ul { padding: 0; margin: 0; list-style: none; }
.agent-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  padding: 6px 8px;
  border: 0;
  border-bottom: 1px solid #e5eee9;
  background: transparent;
  color: #1f2937;
  text-align: left;
  cursor: pointer;
}
.agent-row:hover { background: #f1faf5; }
.agent-row:focus-visible, input:focus-visible, button:focus-visible {
  outline: 2px solid #09895b;
  outline-offset: -2px;
}
.avatar {
  display: grid;
  place-items: center;
  flex: 0 0 30px;
  height: 30px;
  border-radius: 50%;
  background: #dff3e9;
  color: #087847;
  font-size: 11px;
  font-weight: 600;
}
.avatar.offline { color: #6b7280; background: #eff1f2; }
.agent-info { display: grid; flex: 1; min-width: 0; line-height: 1.4; }
.agent-info strong { font-size: 13px; font-weight: 600; }
.agent-info strong, .skillsets, dd { overflow-wrap: anywhere; }
.skillsets, .extension { font-size: 11px; overflow-wrap: anywhere; }
.skillsets { color: #6b7280; }
.extension { color: #4b5563; font-variant-numeric: tabular-nums; }
.agent-info.offline,
.agent-info.offline .skillsets,
.agent-info.offline .extension { color: #66746e; }
.presence { color: #087847; font-weight: 600; }
.presence.offline { color: #6b7280; }
.detail-header, .agent-summary { display: flex; align-items: center; gap: 9px; }
.detail-header { flex: none; padding: 8px 0; min-height: 48px; }
.agent-summary { margin: 6px 0 12px; overflow-wrap: anywhere; color: #1f2937; }
.agent-summary .avatar { flex-basis: 40px; height: 40px; }
dl { margin: 0; font-size: 12px; }
dl div {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
  gap: 8px;
  padding: 9px 0;
  border-bottom: 1px solid #e5eee9;
}
dt { color: #476359; overflow-wrap: anywhere; }
dd { margin: 0; }
.directory-actions { flex: none; padding: 7px 0 8px; }
.directory-actions p { margin: 0 0 4px; color: #526a61; font-size: 12px; }
.directory-actions p[role='alert'] { color: #a13b37; }
.notice { margin: 0; padding: 18px 4px; text-align: center; color: #526a61; font-size: 12px; }
.notice p { margin: 0; }
.call-button, .link-button { min-height: 44px; border: 0; border-radius: 8px; padding: 6px 10px; font: inherit; cursor: pointer; }
.link-button { background: transparent; color: #087650; }
.call-button { width: 100%; background: #087650; color: #fff; font-weight: 650; }
.call-button:disabled { background: #edf2ef; color: #546b61; cursor: not-allowed; }
</style>
