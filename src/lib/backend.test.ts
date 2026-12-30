import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { isUnreachable } from './backend';

const http = (status: number, body: string) => ({ name: 'FunctionsHttpError', context: new Response(body, { status }) });

describe('isUnreachable', () => {
  it('is true for no answer and for a gateway error', async () => {
    expect(await isUnreachable({ name: 'FunctionsFetchError' })).toBe(true);
    expect(await isUnreachable(http(540, '{"message":"project paused"}'))).toBe(true);
    expect(await isUnreachable(http(503, '<html>'))).toBe(true);
  });
  it('is false for an error the function returned itself', async () => {
    expect(await isUnreachable(http(404, '{"error":"Repository not found"}'))).toBe(false);
    expect(await isUnreachable(http(502, '{"error":"GitHub returned an unexpected error."}'))).toBe(false);
  });
});
