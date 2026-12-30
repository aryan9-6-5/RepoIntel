import { describe, expect, it } from 'vitest';
import { TtlCache } from '../../supabase/functions/_shared/limits.ts';
import { runLocally } from './localBackend';

const files: Record<string, string> = {
  'src/index.js': 'function listen(port) {\n  return http.createServer(port);\n}\neval(input);\n',
  'package.json': '{"dependencies":{"vary":"1"}}',
};
const github = async (url: string) => {
  if (url.endsWith('/repos/a/b')) return Response.json({ default_branch: 'main', size: 1, private: false, html_url: 'h' });
  if (url.includes('/git/trees/')) {
    return Response.json({ sha: 'c1', truncated: false, tree: Object.keys(files).map((path) => ({ path, type: 'blob', size: 50, sha: path })) });
  }
  const path = Object.keys(files).find((p) => url.endsWith(`/a/b/c1/${p}`));
  return path ? new Response(files[path]) : new Response('{}', { status: 404 });
};
const run = <T,>(name: string, body: object) => runLocally(name, { repo: 'a/b', ...body }, github, new TtlCache(1000)) as Promise<T>;

describe('runLocally', () => {
  it('imports and describes a repository', async () => {
    expect(await run('repo-ingest', {})).toMatchObject({ ok: true, commitSha: 'c1' });
    const o = await run<{ dependencies: unknown[]; overview: { entryPoints: string[] } }>('repo-overview', {});
    expect(o.dependencies).toMatchObject([{ runtime: ['vary'] }]);
    expect(o.overview.entryPoints).toEqual(['src/index.js']);
  });
  it('returns search matches and never presents them as a grounded AI answer', async () => {
    const r = await run<{ snippets: { path: string }[]; citations: { grounded: boolean }; searchOnly: boolean }>('repo-query', { query: 'how does listen work' });
    expect(r.snippets[0].path).toBe('src/index.js');
    expect(r.citations.grounded).toBe(false);
    expect(r.searchOnly).toBe(true);
  });
  it('runs the pattern checks and reports that the AI was offline', async () => {
    expect(await run('repo-analyze', { path: 'src/index.js' })).toMatchObject({ llmStatus: 'offline', findings: [{ rule: 'eval', line: 4 }] });
  });
  it('explains what it cannot do', async () => {
    await expect(run('repo-patch', {})).rejects.toThrow(/AI service is offline/);
    await expect(runLocally('repo-ingest', { repo: 'a/missing' }, github, new TtlCache(1000))).rejects.toThrow(/not found/i);
  });
});
