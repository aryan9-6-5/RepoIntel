# Changelog

## 2026-10-19 - Phase 0: Audit and foundation
- Added CLAUDE.md and docs/ (PROJECT_PLAN, DECISIONS, PROGRESS, CHANGELOG, HANDOFF, TESTING).
- No application code, dependencies, database, or configuration changed.
- No security fixes yet; findings S1-S7 recorded in PROGRESS.md for Phase 1.

## 2026-10-19 - Phase 1: Hardening and repository ingestion (partially complete, undeployed)
- User-visible: new `/import` page lists indexable files of a public GitHub repo; link from the explorer.
- Backend: new `repo-ingest` edge function; shared pure modules in `supabase/functions/_shared/`.
- Security: `summarize-repo` now validates/bounds input, caps body size, uses a CORS allowlist, returns sanitized errors, times out upstream calls, frames repo data as untrusted; `verify_jwt = true` for both functions (config only, needs deploy).
- Dependencies: added dev dependency `vitest`; added `npm test`.
- Bug fixes/cleanup: removed `any` usage in RepoDetailModal and the edge function (lint 10 -> 5 errors).
- Breaking: after deploy, callers without the Supabase publishable key are rejected; browsers must come from `ALLOWED_ORIGINS`.

## 2026-10-19 - Phases 2-7 (working baseline)
- New functions: repo-query (retrieval + grounded Q&A with verified citations), repo-analyze (static rules + hypotheses), repo-patch (validated edit + diff). Model switched to openai/gpt-oss-120b.
- UI: `/import` shows files, Q&A, findings, proposed diff and the local verify command (no auto-apply).
- Local tooling: scripts/verify-patch.mjs (Docker sandbox), scripts/eval.mjs (benchmark -> docs/EVAL.md).
- Security/cost: per-isolate rate limit on all repo-* functions, 5-min tree cache, CORS allowlist, .env.example, .env and supabase/.temp untracked.
- Cleanup: lint 0 errors; non-breaking npm audit fixes; vitest 3; README rewritten.

## 2026-10-19 - Explorer, evaluation, security review
- Added repo-overview (languages, entry points, dependencies, grounded architecture summary), file tree and line-numbered source viewer with clickable citations.
- Q&A prompt now includes line numbers (fixed wrong citation lines); analyze discloses AI failures; JSON-object output + medium reasoning for findings.
- Retrieval: prefix matching, tests/changelogs deprioritized, sublinear scoring (benchmark 10/12 -> 12/12, tuned on the benchmark).
- Inline `content` mode for repo-analyze/repo-patch; `verify-patch.mjs --local`; eval/fixtures + scripts/eval-bugs.mjs; multi-repo scripts/eval.mjs; docs/EVAL-BUGS.md, docs/SECURITY.md.
- Dependencies: Vite 6, Vitest 4, @swc/core pinned 1.13.5; audit 16 -> 11.

## 2026-12-30 - Works when the backend is down, one name, CI
- When Supabase cannot be reached (a paused free project broke every import on the live site), `src/lib/localBackend.ts` runs import, overview, keyword search and pattern checks in the browser with the same shared code. AI features say they are offline.
- One name everywhere: RepoIntel (was RepoPilot in docs and GitHub Repo Explorer on the page). Removed placeholder social tags that pointed at a missing image.
- CI: type-check, lint, unit tests and build on every push and pull request.
- The API moved from Supabase to Vercel functions (ADR-009). The page no longer loads the Supabase client.
- GitHub's hourly limit no longer blocks imports: the file list falls back to jsDelivr's public mirror.

## 2026-12-30 - Pull request bot
- New GitHub Action (`action.yml`, `action/review.ts`, `_shared/review.ts`): one comment with pattern matches, and optional AI suggestions, on added lines only.
- `Memo` in `llm.ts` uses plain fields so Node can run the file without a build.
