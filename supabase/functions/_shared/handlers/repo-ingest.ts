import { allowedOrigins, type Env } from "../env.ts";
import { ingestRepo, type IngestResult } from "../ingest.ts";
import { TtlCache, clientIp, overLimit } from "../limits.ts";
import { parseRepoRef } from "../repoUrl.ts";
import { corsHeadersFor } from "../validate.ts";

const treeCache = new TtlCache<IngestResult>(300_000); // 5 min: saves GitHub quota

const STATUS: Record<string, number> = {
  not_found: 404,
  rate_limited: 429,
  repo_too_large: 413,
  too_many_files: 413,
  upstream_error: 502,
};

export async function handle(req: Request, env: Env): Promise<Response> {
  const cors = corsHeadersFor(req.headers.get("origin"), allowedOrigins(env));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (await overLimit(clientIp(req), { url: env("SUPABASE_URL"), key: env("SUPABASE_SERVICE_ROLE_KEY") }, fetch, 20, 60, (m) => console.error(m))) return json({ error: "Too many requests. Please wait a minute." }, 429);

  try {
    const raw = await req.text();
    if (raw.length > 2_000) return json({ error: "Request too large" }, 413);
    let body: { repo?: unknown };
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const ref = typeof body?.repo === "string" ? parseRepoRef(body.repo) : null;
    if (!ref) return json({ error: "Enter a public GitHub repository as owner/repo or a github.com URL." }, 400);

    const result = await ingestRepo(
      ref,
      (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(15_000) }),
      env("GITHUB_TOKEN") ?? undefined, treeCache);
    if (result.ok === false) return json({ error: result.message, code: result.code, resetAt: result.resetAt }, STATUS[result.code] ?? 500);
    return json(result);
  } catch (error) {
    console.error("repo-ingest failed:", error instanceof Error ? error.name : "unknown");
    return json({ error: "Internal error" }, 500);
  }
}
