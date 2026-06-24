/** Base URL for the local Express API (dev). Uses Vite proxy when set to a relative path. */
export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (configured?.trim()) return configured.replace(/\/$/, '');
  return '/local-api';
}

export async function checkLocalApiHealth(): Promise<{ ok: boolean; detail: string; url: string }> {
  const candidates = [
    getApiBaseUrl(),
    '/local-api',
    'http://127.0.0.1:3002',
    'http://localhost:3002',
  ].filter((v, i, a) => v && a.indexOf(v) === i);

  for (const base of candidates) {
    const url = `${base}/health`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        return { ok: true, detail: JSON.stringify(data), url };
      }
    } catch {
      /* try next */
    }
  }

  return {
    ok: false,
    detail: `Not reachable. Start the API with "npm run dev" (port 3002). Tried: ${candidates.map((c) => `${c}/health`).join(', ')}`,
    url: `${getApiBaseUrl()}/health`,
  };
}
