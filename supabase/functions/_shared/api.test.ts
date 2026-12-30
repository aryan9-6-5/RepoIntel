import { describe, expect, it } from 'vitest';
import { POST } from '../../../api/[name].ts';

const post = (name: string, body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request(`https://site.test/api/${name}`, { method: 'POST', body: JSON.stringify(body), headers }));

describe('api', () => {
  it('routes by name and rejects unknown names', async () => {
    expect((await post('repo-ingest', { repo: '???' })).status).toBe(400);
    expect((await post('nope', {})).status).toBe(404);
  });
  it('refuses calls made from another site', async () => {
    expect((await post('repo-ingest', {}, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
  });
  it('says so when there is no AI key, so the page can fall back', async () => {
    const r = await post('summarize-repo', { type: 'repo-summary', repoData: { name: 'x' } });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ code: 'ai_unconfigured' });
  });
});
