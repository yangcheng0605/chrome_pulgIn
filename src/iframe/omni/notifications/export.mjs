const maximumCellLength = 32767;

function cellDetails(details) {
  const text = JSON.stringify(details, null, 2) ?? '';
  if (text.length <= maximumCellLength) return text;
  return text.slice(0, maximumCellLength - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
}

/** Export a snapshot of the full retained center, independent of the view filters. */
export async function exportMessageWorkbook({
  messages, headers, formatTime, formatLevel, formatSource, isActive,
  loadLibrary = () => import('xlsx'), now = Date.now,
}) {
  if (!messages.length || !isActive()) return false;
  const rows = [headers, ...messages.map(item => [
    formatTime(item.time), formatLevel(item.level), formatSource(item.source),
    item.content || item.title || '', item.traceId || '', item.count, cellDetails(item.detailsRaw),
  ])];

  const { utils, writeFileXLSX } = await loadLibrary();
  if (!isActive()) return false;
  const book = utils.book_new();
  utils.book_append_sheet(book, utils.aoa_to_sheet(rows), 'MessageCenter');
  writeFileXLSX(book, `message-center-${now()}.xlsx`, { compression: true });
  return true;
}
