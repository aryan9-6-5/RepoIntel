# RepoIntel

AI codebase-intelligence assistant for **public GitHub repositories**. It retrieves real source, answers questions with
line-level citations that are verified against the retrieved code, flags likely bugs (clearly labeling what is a pattern
match versus an unverified model hypothesis), proposes minimal patches as reviewable diffs, and verifies patches only inside
an isolated local Docker sandbox. It never applies, commits or pushes anything on its own.

Live demo: https://repointel-rho.vercel.app (free tier: AI answers are rate limited). If the server cannot answer, importing, browsing, keyword code search, dependency overview and pattern checks run in the browser instead, and the page says that AI answers are offline.

It evolved from GitHub Profile Explorer; it is one page: search a profile and click Analyze on a repository (or type `owner/repo` in the search box) to open the code analysis in place. `/?analyze=owner/repo` is a shareable link, and old `/import?repo=` links redirect to it.

## Architecture
```
React + Vite UI --/api--> Vercel functions (same-origin only, input caps, rate limit)
  repo-ingest   GitHub tree -> filtered file list (no code executed)
  repo-query    path ranking + raw fetch at pinned commit + line-exact chunks + keyword scoring (+ Groq answer, citations verified)
  repo-analyze  5 static rules + optional Groq hypotheses (validated to real lines)
  repo-patch    Groq proposes a line-range edit; server validates it and renders a diff
  repo-overview languages, entry points, dependencies, file tree, optional grounded architecture summary
  summarize-repo  (original) profile/repo summary
scripts/verify-patch.mjs  local Docker: install --ignore-scripts, tests --network none, baseline vs patched
scripts/eval.mjs          live benchmark -> docs/EVAL.md
```
Pure logic lives in `supabase/functions/_shared/` and is unit-tested with Vitest.

## Pull request bot
RepoIntel can comment on pull requests in any repository. Add `.github/workflows/repointel.yml`:
```yaml
name: RepoIntel
on: pull_request
permissions:
  contents: read
  pull-requests: write
jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: aryan9-6-5/RepoIntel@main
        # Optional AI suggestions. Changed code is sent to Groq, so leave this out for private code.
        # with:
        #   groq-api-key: ${{ secrets.GROQ_API_KEY }}
```
It checks only the lines the pull request adds, keeps one comment up to date, and stays silent when it finds nothing. It never runs the pull request's code, never repeats a line that may hold a password, and marks AI suggestions as not verified. The five pattern checks are aimed at JavaScript and TypeScript. AI suggestions are often wrong on real code (22% to 28% were right in `docs/EVAL-REAL.md` and the held-out test), which is why they are off by default. Pull requests from forks get the result in the run summary instead of a comment.

## Setup
Requirements: Node 20+, a free Groq API key, the Vercel CLI, Docker (only for patch verification).
```bash
npm install
npm run dev                 # http://localhost:8080, page only: code search and pattern checks, no AI
cp .env.example .env        # add GROQ_API_KEY (and GITHUB_TOKEN if you have one)
npx vercel dev              # the page and the API together
```
Notes: `.npmrc` sets `legacy-peer-deps=true` (needed for the Vite 6 / plugin peer ranges) and `@swc/core` is pinned to 1.13.5 (newer versions fail to load on some Windows machines).
Secrets live only in the Vercel project's environment variables and never reach the browser. See `docs/DEPLOY.md`.

## Commands
`npm test` - unit tests - `npm run lint` - `npm run build` - `node scripts/eval.mjs` - `node scripts/verify-patch.mjs <owner/repo> <sha> patch.json "npm test"`

## Limits and honesty
- Public repos only; max 3000 files, 200 KB/file, 20 MB total; Node projects only for patch verification.
- Findings from the model are hypotheses, never confirmed bugs. A patch is "verified" only when the sandbox run says so.
- Free-tier limits apply (Groq, GitHub). When GitHub's hourly limit is used up, the file list comes from jsDelivr's public mirror, which can be a few hours behind.
- Rate limiting and caching are per server instance (best effort), not global.
- See `docs/EVAL.md` for the (small) benchmark and `docs/PROGRESS.md` for known issues.

## Docs
`CLAUDE.md`, `docs/PROJECT_PLAN.md`, `DECISIONS.md`, `PROGRESS.md`, `CHANGELOG.md`, `HANDOFF.md`, `TESTING.md`, `DEPLOY.md`, `SECURITY.md`, `EVAL.md`, `EVAL-BUGS.md`, `EVAL-REAL.md`, `EVAL-CONTEXT.md`.
