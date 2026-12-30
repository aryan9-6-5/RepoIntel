import { describe, expect, it } from 'vitest';
import { shouldRunLocally } from './backend';

describe('shouldRunLocally', () => {
  it('is true with no usable answer, no AI key, or a rate limited server', () => {
    expect(shouldRunLocally(0, null)).toBe(true);
    expect(shouldRunLocally(500, { message: 'crash' })).toBe(true);
    expect(shouldRunLocally(503, { error: 'x', code: 'ai_unconfigured' })).toBe(true);
    expect(shouldRunLocally(429, { error: 'x', code: 'rate_limited' })).toBe(true);
  });
  it('is false for an answer and for a real error', () => {
    expect(shouldRunLocally(200, { ok: true })).toBe(false);
    expect(shouldRunLocally(404, { error: 'Repository not found' })).toBe(false);
    expect(shouldRunLocally(429, { error: 'AI rate limit reached.' })).toBe(false);
  });
});
