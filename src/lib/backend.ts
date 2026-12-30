import { LocalBackendError, runLocally } from './localBackend';

export interface BackendResult<T> {
  data: T;
  /** true when the browser did the work because the server could not */
  local: boolean;
}

/** An error the server described in words a visitor can read. */
class ServerError extends Error {}

/**
 * Should the browser try instead? Yes when there was no usable answer, the server has no AI key, or GitHub has rate
 * limited the server (the visitor has a separate allowance). Other errors, such as 404, are real answers.
 */
export function shouldRunLocally(status: number, body: unknown): boolean {
  const b = body as { error?: unknown; code?: unknown } | null;
  if (typeof b !== 'object' || b === null) return true;
  if (status < 400) return false;
  return typeof b.error !== 'string' || b.code === 'ai_unconfigured' || b.code === 'rate_limited';
}

export async function invokeBackend<T>(name: string, body: Record<string, unknown>): Promise<BackendResult<T>> {
  let status = 0;
  let answer: unknown = null;
  try {
    const res = await fetch(`/api/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    status = res.status;
    answer = await res.json();
  } catch {
    // no server, or an answer that is not JSON (the dev server returns the page itself)
  }
  if (shouldRunLocally(status, answer)) return { data: (await runLocally(name, body)) as T, local: true };
  if (status >= 400) throw new ServerError((answer as { error: string }).error);
  return { data: answer as T, local: false };
}

export function readBackendError(error: unknown): string {
  if (error instanceof ServerError || error instanceof LocalBackendError) return error.message;
  return 'Could not reach GitHub. Check your connection and try again.';
}
