/** 模块：管理历史会话筛选、分页及切换查询后的过期响应。 */
/** Page history independently of the live Socket snapshot. */
export function createHistoryLoader({ fetchPage, pageSize = 20 }) {
  if (typeof fetchPage !== 'function' || !Number.isInteger(pageSize) || pageSize <= 0) {
    throw new TypeError('fetchPage and a positive pageSize are required');
  }
  let query = { sort: '' };
  let version = 0;
  let disposed = false;
  let state = { items: [], page: 0, total: 0, hasMore: true, loading: false };

  function setQuery(next = {}) {
    if (disposed) throw new Error('History loader is disposed');
    const sort = next.sort ?? '';
    if (sort !== '' && sort !== 'asc') throw new TypeError('Invalid sort');
    query = { ...next, sort };
    version++;
    state = { items: [], page: 0, total: 0, hasMore: true, loading: false };
  }

  async function loadMore() {
    if (disposed) throw new Error('History loader is disposed');
    if (state.loading || !state.hasMore) return;
    const currentVersion = version;
    const fillingFirstPage = state.page === 0;
    state.loading = true;
    try {
      do {
        const page = state.page + 1;
        const response = await fetchPage({ ...query, page, page_size: pageSize });
        if (currentVersion !== version) return;
        if (response?.data?.code !== 0) {
          const error = new Error('History request failed');
          error.response = response;
          throw error;
        }
        const data = response.data.data;
        if (!data || !Array.isArray(data.conversations)) throw new Error('Invalid history response');
        const items = state.items.concat(data.conversations);
        const total = data.total == null ? NaN : Number(data.total);
        if (!Number.isFinite(total) || total < 0) throw new Error('Invalid history total');
        state = {
          items,
          page,
          total,
          hasMore: data.conversations.length > 0 && items.length < total,
          loading: true,
        };
        // Keep the server's page boundaries while filling a short first batch.
      } while (fillingFirstPage && state.hasMore && state.items.length < pageSize);
    } catch (error) {
      if (currentVersion === version) throw error;
    } finally {
      if (currentVersion === version) state.loading = false;
    }
  }

  return {
    setQuery,
    loadMore,
    getState: () => ({ ...state, items: [...state.items] }),
    dispose() {
      disposed = true;
      version++;
      state.loading = false;
    },
  };
}
