<!-- 组件：选择并确认切换团队，展示当前团队及可恢复的切换结果。 -->
<template>
  <a-drawer
    root-class-name="iframe-team-drawer"
    :open="true"
    placement="bottom"
    height="85%"
    :get-container="false"
    :root-style="{ position: 'absolute', zIndex: 100 }"
    :title="t('settings.selectTeam')"
    :closable="!busy"
    :mask-closable="!busy"
    :keyboard="!busy"
    @close="close"
    @after-open-change="focusDialog"
  >
    <div ref="sheet" class="team-sheet">
      <div class="team-list">
        <p v-if="loading" role="status"><WorkbenchLoading /></p>
        <p v-else-if="failed" role="alert">
          {{ t('settings.loadFailed') }}
          <button type="button" class="retry" @click="load">{{ t('settings.retry') }}</button>
        </p>
        <p v-else-if="!teams.length">{{ t('settings.noTeams') }}</p>
        <button
          v-for="team in teams"
          :key="team.tenant_id"
          type="button"
          class="team"
          :class="{ selected: selected && selected.tenant_id === team.tenant_id, current: isCurrentTeam(team) }"
          :aria-pressed="!!selected && selected.tenant_id === team.tenant_id"
          :disabled="busy || isCurrentTeam(team)"
          @click="
            selected = team;
            error = '';
          "
        >
          <span class="team-info"
            ><strong>{{ team.company_name || '—' }}</strong
            ><span>{{ team.tenant_name || '—' }}</span></span
          ><small v-if="isCurrentTeam(team)" class="current-team">{{ t('settings.currentTeam') }}</small>
          <small v-if="team.role_name">{{ team.role_name }}</small>
        </button>
      </div>
      <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    </div>
    <template #footer>
      <a-button class="confirm" :disabled="busy || transitioning || !selected || isCurrentTeam(selected)" :loading="busy" @click="submit">
        <span>{{ t('settings.confirm') }}</span>
      </a-button>
    </template>
  </a-drawer>
</template>
<script>
import WorkbenchLoading from '../../components/WorkbenchLoading.vue';
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { Drawer, Button } from 'ant-design-vue';
import { t as settingsText } from '../i18n';
export default {
  name: 'IframeTeamSettings',
  components: { WorkbenchLoading, ADrawer: Drawer, AButton: Button },
  props: {
    api: { type: Object, required: true },
    switchTeam: { type: Function, required: true },
    currentTeamId: { type: [String, Number], default: null },
    connectedCall: { type: Boolean, default: false },
    locale: String,
    transitioning: Boolean,
  },
  emits: ['back'],
  setup(props, { emit }) {
    const t = key => settingsText(key, undefined, props.locale);
    const teams = ref([]),
      loading = ref(false),
      failed = ref(false),
      selected = ref(null),
      busy = ref(false),
      error = ref('');
    const isCurrentTeam = (team) => team && props.currentTeamId != null && props.currentTeamId !== '' && String(team.tenant_id) === String(props.currentTeamId);
    let generation = 0;
    const sheet = ref(null);
    const previousFocus = typeof document === 'undefined' ? null : document.activeElement;
    async function focusDialog() {
      await nextTick();
      const dialog = sheet.value?.closest('.ant-drawer-content');
      if (dialog && !dialog.contains(document.activeElement)) {
        dialog.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
      }
    }
    const onKeydown = (event) => {
      if (event.key !== 'Tab') return;
      const dialog = sheet.value?.closest('.ant-drawer-content');
      if (!dialog) return;
      const controls = Array.from(dialog.querySelectorAll('button:not(:disabled), [tabindex="0"]'));
      if (!controls.length) { event.preventDefault(); return; }
      const first = controls[0], last = controls[controls.length - 1];
      if (!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    const close = () => { if (!busy.value) emit('back'); };
    const load = async () => {
      const id = ++generation;
      loading.value = true;
      failed.value = false;
      try {
        const response = await props.api.getTeams();
        if (response?.data?.code !== 0 || !Array.isArray(response.data.data))
          throw new Error('Team request failed');
        if (id === generation) teams.value = response.data.data.filter(item => item?.tenant_id != null && item.tenant_id !== '');
      } catch (_) {
        if (id === generation) failed.value = true;
      } finally {
        if (id === generation) loading.value = false;
      }
    };
    const submit = async () => {
      if (busy.value || props.transitioning || !selected.value || isCurrentTeam(selected.value)) return;
      if (props.connectedCall) {
        error.value = 'settings.callBlocked';
        return;
      }
      busy.value = true;
      error.value = '';
      try {
        if (await props.switchTeam(selected.value.tenant_id) === false) error.value = 'settings.switchFailed';
      } catch (_) {
        error.value = props.connectedCall ? 'settings.callBlocked' : 'settings.switchFailed';
      } finally {
        busy.value = false;
        if (error.value) void focusDialog();
      }
    };
    onMounted(() => {
      load();
      if (typeof document !== 'undefined') document.addEventListener?.('keydown', onKeydown, true);
      focusDialog();
    });
    onBeforeUnmount(() => {
      generation += 1;
      if (typeof document !== 'undefined') document.removeEventListener?.('keydown', onKeydown, true);
      if (previousFocus?.isConnected !== false) previousFocus?.focus?.({ preventScroll: true });
    });
    return {
      t,
      sheet,
      focusDialog,
      onKeydown,
      teams,
      isCurrentTeam,
      loading,
      failed,
      selected,
      busy,
      error,
      load,
      submit,
      close,
    };
  },
};
</script>
<style lang="less" scoped>
.team-sheet { display: flex; flex: 1; flex-direction: column; min-height: 0; color: #18372e; font-size: 12px; }
.team-list {
  min-height: 0;
  overflow-y: auto;
  padding: 2px 2px 4px;
}
.team {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 60px;
  gap: 9px;
  margin: 8px 0;
  padding: 12px;
  border: 1px solid #e4ece7;
  border-radius: 14px;
  background: #fff;
  color: #29483d;
  text-align: left;
  cursor: pointer;
}
.team.current { background: #f7faf8; cursor: default; }
.team small.current-team { background: #eaf8f0; color: #087e54; }
.team.selected {
  background: #effaf4;
}
.team-info {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 4px;
  overflow-wrap: anywhere;
}
.team-info span {
  color: #71847c;
}
.team small {
  flex: 0 1 auto;
  max-width: 35%;
  overflow-wrap: anywhere;
  padding: 3px 6px;
  border-radius: 5px;
  background: #fff6c9;
  color: #796c22;
}
.retry {
  color: #087e54;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.error {
  color: #b44848;
}
.confirm {
  flex: none;
  width: 100%;
  min-height: 44px;
  border: 0;
  border-radius: 12px;
  background: #08a969;
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}
.confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>

<style lang="less">
.iframe-team-drawer {
  .ant-drawer-content-wrapper { max-height: 560px; }
  .ant-drawer-content { border-radius: 25px 25px 0 0; }
  .ant-drawer-header { padding: 14px; border-bottom-color: #edf2ef; }
  .ant-drawer-title { color: #18372e; font-size: 15px; font-weight: 700; }
  .ant-drawer-body { display: flex; min-height: 0; padding: 8px 14px; overflow: hidden; }
  .ant-drawer-footer { padding: 12px 14px 18px; border-top-color: #edf2ef; }
}
</style>
