/** 公共模块：保留标签真实 ID，解析目录并计算宿主标签回调的增删差量。 */
/** Keep actual catalog/CDR IDs independently of the names used by the editor. */
function tagRecords(raw) {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch (_) {
      raw = raw ? [raw] : [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const name = typeof item === 'string' ? item : item?.tag_name || item?.name || item?.label;
    if (typeof name !== 'string' || !name.trim()) return [];
    const id = typeof item === 'object' && item ? item.id ?? item.tag_id : undefined;
    return [
      { name, ...(['string', 'number'].includes(typeof id) && String(id) !== '' ? { id } : {}) },
    ];
  });
}
function resolveTagRecords(raw, catalog = []) {
  const known = new Map();
  for (const item of tagRecords(catalog)) {
    const existing = known.get(item.name);
    if (!existing) known.set(item.name, { ...item });
    else if (item.id != null) {
      if (existing.id != null && String(existing.id) !== String(item.id)) {
        existing.ambiguous = true;
        delete existing.id;
      } else if (!existing.ambiguous) existing.id = item.id;
    }
  }
  return tagRecords(raw).map((item) => {
    const id = item.id ?? known.get(item.name)?.id;
    return { name: item.name, ...(id != null ? { id } : {}) };
  });
}
function tagDifference(before, after, catalog = []) {
  const previous = new Map(tagRecords(before).map((item) => [item.name, item]));
  const next = new Map(tagRecords(after).map((item) => [item.name, item]));
  return {
    added: resolveTagRecords(
      [...next.values()].filter((item) => !previous.has(item.name)),
      catalog
    ),
    removed: resolveTagRecords(
      [...previous.values()].filter((item) => !next.has(item.name)),
      catalog
    ),
  };
}
module.exports = { tagRecords, resolveTagRecords, tagDifference };
