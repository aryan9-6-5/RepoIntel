import type { Env } from '../supabase/functions/_shared/env.ts';
import { handle as analyze } from '../supabase/functions/_shared/handlers/repo-analyze.ts';
import { handle as ingest } from '../supabase/functions/_shared/handlers/repo-ingest.ts';
import { handle as overview } from '../supabase/functions/_shared/handlers/repo-overview.ts';
import { handle as patch } from '../supabase/functions/_shared/handlers/repo-patch.ts';
import { handle as query } from '../supabase/functions/_shared/handlers/repo-query.ts';
import { handle as summarize } from '../supabase/functions/_shared/handlers/summarize-repo.ts';

const handlers: Record<string, (req: Request, env: Env) => Promise<Response>> = {
  'repo-analyze': analyze,
  'repo-ingest': ingest,
  'repo-overview': overview,
  'repo-patch': patch,
  'repo-query': query,
  'summarize-repo': summarize,
};

/** Runs the backend on Vercel. Secrets: GROQ_API_KEY (AI) and optionally GITHUB_TOKEN (more GitHub calls per hour). */
export async function POST(req: Request): Promise<Response> {
  // Browsers send this header and pages cannot fake it: other sites cannot spend this project's free AI quota.
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return Response.json({ error: 'Not allowed' }, { status: 403 });
  const handler = handlers[new URL(req.url).pathname.split('/').pop() ?? ''];
  if (!handler) return Response.json({ error: 'Not found' }, { status: 404 });
  return handler(req, (name) => process.env[name]);
}
