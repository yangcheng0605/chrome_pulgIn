/**
 * Convert the Toolkit language catalog envelope into selector options.
 * A null result is intentional: callers must surface the failure or retry
 * the Toolkit request instead of falling back to a legacy catalog.
 */
export function parseToolkitTranslationLanguages(response) {
  const body = response?.data;
  const languages = body?.code === 0 ? body?.data?.languages : null;
  if (!Array.isArray(languages) || languages.length === 0) {
    return null;
  }

  const normalized = languages.map((item) => ({
    language: item?.language,
    name: item?.name,
  }));
  if (
    normalized.some(
      (item) =>
        typeof item.language !== "string" ||
        item.language.trim() === "" ||
        typeof item.name !== "string" ||
        item.name.trim() === ""
    )
  ) {
    return null;
  }
  return normalized;
}
