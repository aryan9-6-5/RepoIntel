import { supabase } from '@/integrations/supabase/client';
import { LocalBackendError, runLocally } from './localBackend';

export interface BackendResult<T> {
  data: T;
  /** true when the backend was unreachable and the browser did the work */
  local: boolean;
}

/**
 * No answer at all (network or DNS failure), or a gateway answering for a function that is not running.
 * An error the function itself returned as JSON (404, 429, a 502 from GitHub) is a real answer and is not retried here.
 */
export async function isUnreachable(error: unknown): Promise<boolean> {
  const e = error as { name?: string; context?: unknown };
  if (e?.name === 'FunctionsFetchError' || e?.name === 'FunctionsRelayError') return true;
  const res = e?.context;
  if (!(res instanceof Response) || res.status < 500) return false;
  try {
    const body = await res.clone().json();
    return typeof body?.error !== 'string';
  } catch {
    return true;
  }
}

let offline = false; // once the backend is known to be down, do not wait for it again on every click

export async function invokeBackend<T>(name: string, body: Record<string, unknown>): Promise<BackendResult<T>> {
  if (!offline) {
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (!error) return { data: data as T, local: false };
    if (!(await isUnreachable(error))) throw error;
    offline = true;
  }
  return { data: (await runLocally(name, body)) as T, local: true };
}

export async function readBackendError(error: unknown): Promise<string> {
  if (error instanceof LocalBackendError) return error.message;
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      /* fall through */
    }
  }
  return 'Could not reach GitHub. Check your connection and try again.';
}
