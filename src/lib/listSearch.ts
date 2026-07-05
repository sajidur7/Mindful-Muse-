/** Normalize a raw search string for case-insensitive partial matching. */
export function normalizeSearchQuery(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Strip optional Mindful Muse display-ID prefix (e.g. MM-P0001 → p0001). */
function stripDisplayIdPrefix(value: string): string {
  return value.replace(/^mm-/, '');
}

/**
 * Case-insensitive partial match for a single field.
 * Supports queries with or without the MM- prefix on display IDs.
 */
export function searchFieldMatches(field: string | null | undefined, query: string): boolean {
  if (!field || !query) return false;
  const haystack = field.toLowerCase();
  if (haystack.includes(query)) return true;
  const strippedHaystack = stripDisplayIdPrefix(haystack);
  const strippedQuery = stripDisplayIdPrefix(query);
  return strippedHaystack.includes(strippedQuery) || haystack.includes(strippedQuery);
}

/** True when query is empty or any field partially matches (case-insensitive). */
export function matchesListSearch(
  rawQuery: string,
  fields: Array<string | null | undefined>,
): boolean {
  const query = normalizeSearchQuery(rawQuery);
  if (!query) return true;
  return fields.some((field) => searchFieldMatches(field, query));
}
