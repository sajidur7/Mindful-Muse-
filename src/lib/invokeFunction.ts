import { supabase } from "@/integrations/supabase/client";
import type { FunctionInvokeOptions } from "@supabase/supabase-js";

import { getApiBaseUrl } from "@/lib/apiBaseUrl";

const LOCAL_API = getApiBaseUrl();
const AI_TIMEOUT_MS = 45_000;

let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;

async function getAccessToken(): Promise<string | undefined> {
  if (cachedAccessToken && Date.now() < tokenExpiresAt) {
    return cachedAccessToken;
  }
  const { data: { session } } = await supabase.auth.getSession();
  cachedAccessToken = session?.access_token ?? null;
  tokenExpiresAt = Date.now() + 60_000;
  return cachedAccessToken ?? undefined;
}

function buildHeaders(token?: string, extra?: Record<string, string>) {
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export async function invokeFunction<T = unknown>(
  name: string,
  options?: FunctionInvokeOptions,
): Promise<{ data: T | null; error: Error | null }> {
  if (LOCAL_API) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const token = await getAccessToken();
      const response = await fetch(`${LOCAL_API}/functions/v1/${name}`, {
        method: "POST",
        headers: buildHeaders(token),
        body: JSON.stringify(options?.body ?? {}),
        signal: controller.signal,
      });

      const data = await response.json();
      if (!response.ok) {
        return { data: null, error: new Error(data.error || response.statusText) };
      }
      return { data: data as T, error: null };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return { data: null, error: new Error("Request timed out — please try again") };
      }
      return { data: null, error: err instanceof Error ? err : new Error("Function invoke failed") };
    } finally {
      clearTimeout(timeout);
    }
  }

  const { data, error } = await supabase.functions.invoke(name, options);
  if (error) return { data: null, error };
  if (data && typeof data === "object" && "error" in data && data.error) {
    return { data: null, error: new Error(String(data.error)) };
  }
  return { data: data as T, error: null };
}

/** Stream SSE chunks from a local API function (falls back to non-streaming invoke). */
export async function invokeStreamingFunction(
  name: string,
  body: Record<string, unknown>,
  onChunk: (text: string) => void,
): Promise<{ error: Error | null }> {
  if (!LOCAL_API) {
    const { data, error } = await invokeFunction<{ reply: string }>(name, { body });
    if (error || !data?.reply) return { error: error ?? new Error("No response from AI") };
    onChunk(data.reply);
    return { error: null };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const token = await getAccessToken();
    const response = await fetch(`${LOCAL_API}/functions/v1/${name}`, {
      method: "POST",
      headers: buildHeaders(token, { Accept: "text/event-stream" }),
      body: JSON.stringify({ ...body, stream: true }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return { error: new Error(data.error || response.statusText) };
    }

    const reader = response.body?.getReader();
    if (!reader) return { error: new Error("Streaming not supported") };

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payload = line.slice(6).trim();
        if (payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as { content?: string };
          if (parsed.content) onChunk(parsed.content);
        } catch {
          /* ignore malformed SSE frames */
        }
      }
    }

    return { error: null };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { error: new Error("Request timed out — please try again") };
    }
    return { error: err instanceof Error ? err : new Error("Stream failed") };
  } finally {
    clearTimeout(timeout);
  }
}
