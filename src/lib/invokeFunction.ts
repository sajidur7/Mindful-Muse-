import { supabase } from "@/integrations/supabase/client";
import type { FunctionInvokeOptions } from "@supabase/supabase-js";

import { getApiBaseUrl } from "@/lib/apiBaseUrl";

const LOCAL_API = getApiBaseUrl();

export async function invokeFunction<T = unknown>(
  name: string,
  options?: FunctionInvokeOptions,
): Promise<{ data: T | null; error: Error | null }> {
  if (LOCAL_API) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(`${LOCAL_API}/functions/v1/${name}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify(options?.body ?? {}),
      });

      const data = await response.json();
      if (!response.ok) {
        return { data: null, error: new Error(data.error || response.statusText) };
      }
      return { data: data as T, error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err : new Error("Function invoke failed") };
    }
  }

  const { data, error } = await supabase.functions.invoke(name, options);
  if (error) return { data: null, error };
  if (data && typeof data === "object" && "error" in data && data.error) {
    return { data: null, error: new Error(String(data.error)) };
  }
  return { data: data as T, error: null };
}
