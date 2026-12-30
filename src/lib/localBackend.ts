import { staticChecks } from '../../supabase/functions/_shared/findings.ts';
import { ingestRepo, type IngestResult } from '../../supabase/functions/_shared/ingest.ts';
import { TtlCache } from '../../supabase/functions/_shared/limits.ts';
import { buildTree, overviewFromPaths, parseManifest, pickManifests } from '../../supabase/functions/_shared/overview.ts';
import { parseRepoRef } from '../../supabase/functions/_shared/repoUrl.ts';
import { chunkFile, rankPaths, searchChunks } from '../../supabase/functions/_shared/search.ts';
import { loadSource } from '../../supabase/functions/_shared/source.ts';

/**
 * Runs the parts of the backend that need no secret key in the visitor's browser, with the same shared code the edge
 * functions use. Used when the server cannot answer (it is down, has no AI key, or is rate limited by GitHub), so importing,
 * browsing, code search and pattern checks keep working. Anything that needs the AI model says that it is offline.
 */

export type FetchFn = (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>;

/** An error whose message is already written for the visitor. */
export class LocalBackendError extends Error {}

const AI_OFFLINE = 'The AI service is offline right now.';
const MAX_FILES = 12; // half of the server's 24: these downloads run on the visitor's connection
const cache = new TtlCache<IngestResult>(300_000); // GitHub allows 60 unauthenticated API calls an hour per visitor

const browserFetch: FetchFn = (url, init) => {
  const headers = { ...init?.headers };
  delete headers['User-Agent']; // the browser sends its own
  return fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
};

type Body = Record<string, unknown>;

export async function runLocally(name: string, body: Body, doFetch: FetchFn = browserFetch, trees: TtlCache<IngestResult> = cache): Promise<unknown> {
  if (name === 'repo-patch') throw new LocalBackendError(`${AI_OFFLINE} Proposing a fix needs it.`);

  if (name === 'summarize-repo') throw new LocalBackendError(`${AI_OFFLINE} Summaries need it.`);

  if (name === 'repo-analyze') {
    const src = await loadSource(body, doFetch, undefined, trees);
    if (src.ok === false) throw new LocalBackendError(src.error);
    return {
      repoId: src.repoId, commitSha: src.commitSha, path: src.path, lines: src.text.split('\n').length,
      llmStatus: 'offline', findings: staticChecks(src.text),
    };
  }

  const ref = typeof body.repo === 'string' ? parseRepoRef(body.repo) : null;
  if (!ref) throw new LocalBackendError('Enter a public GitHub repository as owner/repo or a github.com URL.');
  const repo = await ingestRepo(ref, doFetch, undefined, trees);
  if (repo.ok === false) throw new LocalBackendError(repo.message);
  if (name === 'repo-ingest') return repo;

  const paths = repo.files.map((f) => f.path);
  const read = async (path: string): Promise<string | null> => {
    const res = await doFetch(
      `https://raw.githubusercontent.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/${repo.commitSha}/${path.split('/').map(encodeURIComponent).join('/')}`,
    );
    return res.ok ? res.text() : null;
  };

  if (name === 'repo-overview') {
    const overview = overviewFromPaths(paths);
    const manifests = await Promise.all(pickManifests(overview.configFiles).map(async (p) => [p, await read(p)] as const));
    const dependencies = manifests.flatMap(([p, text]) => {
      const parsed = text ? parseManifest(p, text) : null;
      return parsed ? [parsed] : [];
    });
    return {
      repoId: repo.repoId, commitSha: repo.commitSha, overview, dependencies, tree: buildTree(paths),
      ...(body.summary ? { summaryError: `${AI_OFFLINE} The facts above come straight from the files.` } : {}),
    };
  }

  if (name === 'repo-query') {
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    if (!query) throw new LocalBackendError('Type a question first.');
    const wanted = rankPaths(paths, query, MAX_FILES);
    const chunks = (await Promise.all(wanted.map(async (p) => {
      const text = await read(p);
      return text ? chunkFile(p, text) : [];
    }))).flat();
    const snippets = searchChunks(chunks, query, 8);
    return {
      repoId: repo.repoId, commitSha: repo.commitSha, snippets,
      answer: snippets.length
        ? `${AI_OFFLINE} These are the closest matches from a keyword search of the code, not a written answer.`
        : `${AI_OFFLINE} A keyword search found no matching code either.`,
      citations: { valid: snippets.map((s) => `${s.path}:${s.start}-${s.end}`), invalid: [], grounded: false },
      searchOnly: true,
    };
  }

  throw new LocalBackendError(AI_OFFLINE);
}
