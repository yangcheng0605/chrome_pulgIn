<!-- 页面：客户目录入口，管理所有／我的客户、搜索分页及创建和详情导航。 -->
<template>
  <div ref="pageRoot" class="customers-page">
    <CustomerCreate
      v-if="view === 'create'"
      ref="createForm"
      :api="api"
      :scope="scope"
      :fields="fields"
      @back="returnToList"
      @saved="afterSave"
    />
    <CustomerDetail
      v-else-if="view === 'detail'"
      ref="detailView"
      :key="selectedId"
      :api="api"
      :customer-id="selectedId"
      :tenant-id="tenantId"
      :connected="connected"
      :can-dial="canDial"
      :send-contact="sendContact"
      :dial-contact="dialContact"
      :fields="fields"
      @back="returnToList"
      @updated="updateCustomer"
    />
    <template v-else>
      <a-tabs
        class="customer-tabs"
        :active-key="scope"
        :tab-bar-gutter="20"
        :aria-label="t('omniNavigation.customers')"
        @change="scope = $event"
      >
        <a-tab-pane key="all" :tab="t('iframeCustomers.allCustomers')" />
        <a-tab-pane key="mine" :tab="t('iframeCustomers.myCustomers')" />
      </a-tabs>
      <div class="customer-search-row">
        <form v-if="canSearchName" class="customer-search" role="search" @submit.prevent="search">
          <input
            ref="searchInput"
            v-model="searchText"
            :aria-label="t('iframeCustomers.searchName')"
            :placeholder="t('iframeCustomers.searchName')"
            type="search"
            @keydown.esc.prevent="clearSearch"
          />
          <button v-if="searchText" type="button" class="search-clear"
            :aria-label="t('iframeCustomers.clearSearch')" @click="clearSearch">
            <CloseOutlined aria-hidden="true" />
          </button>
          <button type="submit" class="search-submit" :aria-label="t('iframeCustomers.searchName')">
            <SearchOutlined aria-hidden="true" />
          </button>
        </form>
        <span v-else class="search-spacer"></span>
        <a-button
          type="text"
          class="add-customer"
          html-type="button"
          :disabled="!fieldsLoaded || loading"
          :aria-label="t('iframeCustomers.add')"
          :title="t('iframeCustomers.add')"
          @click="openCreate"
        >
          <PlusOutlined aria-hidden="true" />
        </a-button>
      </div>
      <div v-if="loading" class="notice" role="status">
        <WorkbenchLoading />
      </div>
      <div v-else-if="error" class="notice" role="alert">
        {{ t('iframeCustomers.failed') }}
        <a-button type="text" html-type="button" @click="initialize">
          {{ t('workbench.retry') }}
        </a-button>
      </div>
      <template v-else>
        <div v-if="refreshFailed" class="notice" role="alert">
          {{ t('iframeCustomers.failed') }}
          <a-button type="text" html-type="button" @click="refreshList">{{
            t('workbench.retry')
          }}</a-button>
        </div>
        <div v-if="!items.length" class="notice">
          {{ t('iframeCustomers.noCustomers') }}
        </div>
        <a-button
          type="text"
          v-for="item in items"
          :key="item.id"
          html-type="button"
          class="customer-card"
          :disabled="item.id == null"
          @click="openCustomer(item)"
        >
          <a-avatar class="customer-avatar" :size="34" shape="square" aria-hidden="true">{{
            customerName(item).slice(0, 1)
          }}</a-avatar>
          <span class="customer-name">{{ customerName(item) }}</span
          ><span class="arrow" aria-hidden="true">›</span>
        </a-button>
        <div v-if="hasMore" ref="sentinel" class="load-more">
          <span v-if="moreFailed" role="alert">{{ t('iframeCustomers.failed') }}</span>
          <a-button
            type="text"
            html-type="button"
            :loading="loadingMore"
            :disabled="loadingMore"
            @click="loadMore"
          >
            <span>{{ moreFailed ? t('workbench.retry') : t('iframeCustomers.loadMore') }}</span>
          </a-button>
        </div>
      </template>
    </template>
  </div>
</template>
<script>
import WorkbenchLoading from '../components/WorkbenchLoading.vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Avatar, Button, Tabs } from 'ant-design-vue';
import { CloseOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons-vue';
import {
  canReadCustomerField,
  canViewCustomerField,
  isUnreadableCustomerFieldValue,
} from '../shared/utils/customer/customerFieldPermissionsCore.mjs';
import i18n from './i18n.js';
import { customerItems } from '../conversation/utils/customerLookup';
import CustomerCreate from './components/CustomerCreate.vue';
import CustomerDetail from './components/CustomerDetail.vue';

export default {
  name: 'IframeCustomersPage',
  components: {
    WorkbenchLoading,
    AAvatar: Avatar,
    AButton: Button,
    CloseOutlined,
    PlusOutlined,
    SearchOutlined,
    ATabs: Tabs,
    ATabPane: Tabs.TabPane,
    CustomerCreate,
    CustomerDetail,
  },
  props: {
    api: { type: Object, required: true },
    tenantId: { type: [String, Number], default: '' },
    connected: Boolean,
    canDial: Boolean,
    sendContact: { type: Function, default: null },
    dialContact: { type: Function, default: null },
  },
  setup(props, { expose }) {
    const { t } = i18n.global;
    const scope = ref('all');
    const fieldsLoaded = ref(false);
    const fields = ref([]);
    const view = ref('list');
    const pageRoot = ref(null);
    const createForm = ref(null);
    const detailView = ref(null);
    let listScrollTop = 0;
    let restoring = false;
    const scrollContainer = () => pageRoot.value;
    function requestLeave(leave) {
      const child = view.value === 'detail' ? detailView.value : createForm.value;
      if (view.value !== 'list' && child?.requestLeave) child.requestLeave(leave);
      else leave();
    }
    expose?.({ requestLeave });
    async function openView(nextView) {
      restoring = false;
      listScrollTop = scrollContainer()?.scrollTop || 0;
      observer?.disconnect();
      view.value = nextView;
      await nextTick();
      if (view.value === nextView && scrollContainer()) scrollContainer().scrollTop = 0;
    }
    function openCreate() {
      if (fieldsLoaded.value && !loading.value) return openView('create');
    }
    async function returnToList() {
      restoring = true;
      view.value = 'list';
      await nextTick();
      if (view.value !== 'list') return;
      if (scrollContainer()) scrollContainer().scrollTop = listScrollTop;
      restoring = false;
      observe();
    }
    const selectedId = ref(null);
    const sentinel = ref(null);
    const loadingMore = ref(false);
    const moreFailed = ref(false);
    const refreshFailed = ref(false);
    let observer;
    const items = ref([]);
    const total = ref(0);
    const page = ref(1);
    const pageSize = 10;
    const searchText = ref('');
    const searchInput = ref(null);
    const query = ref('');
    const loading = ref(true);
    const error = ref(false);
    let generation = 0;
    const nameField = computed(() => fields.value.find(field => field.name === 'full_name'));
    const nameVisible = computed(() => {
      const field = nameField.value;
      return fieldsLoaded.value && !!field && ![false, 0, '0', 'false'].includes(field.is_display) &&
        canViewCustomerField(field);
    });
    const canSearchName = computed(() => nameVisible.value && canReadCustomerField(nameField.value));
    function customerName(item) {
      if (!nameVisible.value) return t('iframeCustomers.unnamed');
      if (!canSearchName.value)
        return isUnreadableCustomerFieldValue(item.full_name) ? item.full_name : '***';
      return item.full_name || t('iframeCustomers.unnamed');
    }
    const hasMore = computed(() => items.value.length < total.value);
    async function load(append = false, refreshLoaded = false) {
      const current = ++generation;
      if (append) loadingMore.value = true;
      else {
        loading.value = true;
        loadingMore.value = false;
      }
      error.value = false;
      moreFailed.value = false;
      refreshFailed.value = false;
      try {
        const response = await props.api.list({
          page_number: refreshLoaded ? 1 : page.value,
          page_size: refreshLoaded ? page.value * pageSize : pageSize,
          name: canSearchName.value ? query.value : '',
        }, scope.value);
        if (current !== generation) return;
        const rows = customerItems(response);
        const combined = new Map((append ? items.value : []).map(item => [String(item.id), item]));
        const previousCount = combined.size;
        for (const item of rows) {
          const id = item?.customer_id ?? item?.id;
          if (id == null || id === '' ||
            (item.tenant_id != null && String(item.tenant_id) !== String(props.tenantId))) continue;
          combined.set(String(id), { ...item, id });
        }
        items.value = [...combined.values()];
        const reportedTotal = Number(response.data.data?.total);
        total.value = rows.length && (!append || combined.size > previousCount)
          ? Math.max(items.value.length, reportedTotal || 0) : items.value.length;
      } catch (e) {
        if (current === generation) {
          if (refreshLoaded) {
            refreshFailed.value = true;
          } else if (append) {
            page.value -= 1;
            moreFailed.value = true;
          } else {
            items.value = [];
            error.value = true;
          }
        }
      } finally {
        if (current === generation) {
          loading.value = false;
          loadingMore.value = false;
        }
      }
    }
    async function initialize() {
      const current = ++generation;
      loading.value = true;
      error.value = false;
      fieldsLoaded.value = false;
      fields.value = [];
      try {
        const response = await props.api.fields();
        if (response.data?.code !== 0 || !Array.isArray(response.data.data))
          throw new Error('Invalid customer fields');
        if (current !== generation) return;
        fields.value = response.data.data.filter(field => field && typeof field.name === 'string');
        fieldsLoaded.value = true;
        await load();
      } catch (e) {
        if (current === generation) {
          error.value = true;
          loading.value = false;
        }
      }
    }
    function search() {
      if (!canSearchName.value) return;
      query.value = searchText.value.trim();
      if (scrollContainer()) scrollContainer().scrollTop = 0;
      page.value = 1;
      load();
    }
    function clearSearch() {
      if (!searchText.value && !query.value) return;
      searchText.value = '';
      searchInput.value?.focus();
      search();
    }
    function loadMore() {
      if (
        view.value !== 'list' ||
        restoring ||
        !hasMore.value ||
        loadingMore.value ||
        loading.value
      )
        return;
      page.value += 1;
      return load(true);
    }
    function updateCustomer(patch) {
      items.value = items.value.map((item) =>
        String(item.id) === String(patch.id) ? { ...item, ...patch } : item
      );
    }
    function openCustomer(item) {
      if (item.id == null) return;
      selectedId.value = item.id;
      openView('detail');
    }
    async function refreshList() {
      restoring = true;
      view.value = 'list';
      // Creation does not return a complete record; refresh the loaded range in one request.
      const current = generation + 1;
      await load(false, true);
      if (current === generation && view.value === 'list') return returnToList();
      restoring = false;
    }
    function afterSave() {
      return refreshList();
    }
    function observe() {
      if (observer) observer.disconnect();
      if (
        view.value !== 'list' ||
        restoring ||
        !sentinel.value ||
        typeof IntersectionObserver === 'undefined'
      )
        return;
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting) && !moreFailed.value) loadMore();
        },
        { root: scrollContainer(), rootMargin: '120px' }
      );
      observer.observe(sentinel.value);
    }
    watch([sentinel, loadingMore, view], observe, { flush: 'post' });
    watch(
      [scope, () => props.tenantId, () => props.api],
      ([, tenant, api], [, previousTenant, previousApi]) => {
        view.value = 'list';
        page.value = 1;
        listScrollTop = 0;
        query.value = '';
        searchText.value = '';
        if (scrollContainer()) scrollContainer().scrollTop = 0;
        if (fieldsLoaded.value && tenant === previousTenant && api === previousApi) load();
        else initialize();
      }
    );
    onMounted(initialize);
    onBeforeUnmount(() => {
      generation += 1;
      if (observer) observer.disconnect();
    });
    return {
      t,
      scope,
      fields,
      view,
      pageRoot,
      createForm,
      detailView,
      openCreate,
      returnToList,
      requestLeave,
      selectedId,
      sentinel,
      fieldsLoaded,
      canSearchName,
      items,
      total,
      hasMore,
      searchText,
      searchInput,
      loading,
      loadingMore,
      moreFailed,
      refreshFailed,
      refreshList,
      error,
      customerName,
      initialize,
      search,
      clearSearch,
      loadMore,
      openCustomer,
      updateCustomer,
      afterSave,
    };
  },
};
</script>
<style lang="less" scoped>
@import './styles/controls.less';
.customer-button-layout();
.customers-page {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow: auto;
  padding: 0 14px;
}
.customer-tabs {
  color: #859790;
  .customer-tab-bar();
}
.customer-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0;
}
.search-spacer {
  flex: 1;
}
.customer-search {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  min-height: 40px;
  padding: 0 4px 0 11px;
  border: 1px solid #e4ede8;
  border-radius: 11px;
  background: #fff;
  &:focus-within { border-color: #10b879; }
  input {
    display: block;
    flex: 1;
    min-width: 0;
    min-height: 38px;
    padding: 0;
    border: 0;
    border-radius: 0;
    outline: none;
    box-shadow: none;
    appearance: none;
    color: var(--omni-ink, #18372e);
    background: transparent;
    font: inherit;
    font-size: 12px;
  }
  input::placeholder { color: var(--omni-muted, #536d60); }
  input::-webkit-search-cancel-button,
  input::-webkit-search-decoration { appearance: none; }
  button {
    display: inline-grid;
    flex: 0 0 32px;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--omni-accent, #087b52);
    font-size: 15px;
    cursor: pointer;
    &:hover { background: var(--omni-tint, #f0f8f4); }
  }
  .search-clear {
    color: var(--omni-muted, #536d60);
    font-size: 12px;
  }
}
.add-customer {
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 1px solid #dcebe3;
  border-radius: 10px;
  background: #fff;
  color: #079864;
  font-size: 16px;
  line-height: 1;
}
.add-customer:not(:disabled):hover {
  border-color: #c9e3d6;
  background: var(--omni-tint, #f0f8f4);
  color: var(--omni-accent, #087b52);
}
.add-customer:disabled {
  opacity: 0.5;
}
.customer-card {
  width: 100%;
  white-space: normal;
  text-align: left;
  background: #fff;
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 9px 0;
  padding: 11px;
  border: 1px solid #edf2ef;
  border-radius: 14px;
}
.customer-avatar {
  flex: 0 0 34px;
  border-radius: 12px;
  color: #087d53;
  background: #e7f6ee;
  font-weight: 800;
}
.customer-name {
  min-width: 0;
  overflow-wrap: anywhere;
  color: #2d493e;
  font-size: 12px;
  font-weight: 800;
}
.notice {
  padding: 28px 8px;
  color: #61796d;
  font-size: 13px;
  line-height: 1.5;
  text-align: center;
}
.arrow {
  margin-left: auto;
  color: #91a29c;
}
.load-more {
  text-align: center;
}
.load-more button {
  min-height: 40px;
  color: #079864;
}
</style>
