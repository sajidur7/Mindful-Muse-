/** Short-lived in-memory cache for idempotent AI word batches (Draw & Guess). */
const TTL_MS = 5 * 60 * 1000;
let cachedWords: string[] = [];
let expiresAt = 0;

export function takeCachedDrawWords(count: number): string[] | null {
  if (cachedWords.length < count || Date.now() > expiresAt) return null;
  const taken = cachedWords.splice(0, count);
  return taken.length === count ? taken : null;
}

export function storeDrawWords(words: string[]) {
  cachedWords = [...words];
  expiresAt = Date.now() + TTL_MS;
}
