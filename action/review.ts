// The GitHub Action. It reads the pull request through GitHub's API and never checks out or runs its code.
import { appendFileSync, readFileSync } from 'node:fs';
import { MARKER, review, toComment, type ChangedFile } from '../supabase/functions/_shared/review.ts';

const env = process.env;
const input = (name: string) => env[`INPUT_${name.toUpperCase()}`]?.trim() || undefined;
const api = env.GITHUB_API_URL ?? 'https://api.github.com';
const repo = env.GITHUB_REPOSITORY!;
const token = input('github-token');

function gh(path: string, init: { method?: string; body?: string; accept?: string } = {}): Promise<Response> {
  return fetch(`${api}/repos/${path}`, {
    method: init.method ?? 'GET',
    body: init.body,
    headers: { Authorization: `Bearer ${token}`, Accept: init.accept ?? 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(30_000),
  });
}

async function pages<T>(path: string, max: number): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= max; page++) {
    const r = await gh(`${path}?per_page=100&page=${page}`);
    if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${path}`);
    const batch = (await r.json()) as T[];
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

async function main() {
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH!, 'utf8'));
  const pr = event.pull_request;
  if (!pr) return console.log('Not a pull request, nothing to do.');
  if (!token) throw new Error('github-token is empty');

  const headRepo: string = pr.head.repo?.full_name ?? repo;
  const read = async (path: string) => {
    const r = await gh(`${headRepo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${pr.head.sha}`, { accept: 'application/vnd.github.raw+json' });
    return r.ok ? r.text() : null;
  };
  const result = await review(await pages<ChangedFile>(`${repo}/pulls/${pr.number}/files`, 3), read, input('groq-api-key'));
  const body = toComment(result, `${env.GITHUB_SERVER_URL ?? 'https://github.com'}/${headRepo}`, pr.head.sha);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${body}\n`);

  const mine = (await pages<{ id: number; body?: string; user?: { type?: string } }>(`${repo}/issues/${pr.number}/comments`, 10))
    .find((c) => c.user?.type === 'Bot' && c.body?.startsWith(MARKER));
  if (!mine && !result.files.length) return console.log('Nothing found, so no comment.');
  const saved = mine
    ? await gh(`${repo}/issues/comments/${mine.id}`, { method: 'PATCH', body: JSON.stringify({ body }) })
    : await gh(`${repo}/issues/${pr.number}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
  // Pull requests from forks get a read-only token: the result is still in the run's summary.
  if (saved.status === 403) return console.log('::notice::No permission to comment here. The result is in the run summary.');
  if (!saved.ok) throw new Error(`Could not save the comment: ${saved.status}`);
  console.log(mine ? 'Comment updated.' : 'Comment added.');
}

main().catch((e) => {
  console.log(`::error::RepoIntel: ${e instanceof Error ? e.message : 'failed'}`);
  process.exitCode = 1;
});
