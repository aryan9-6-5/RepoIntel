# Deployment and rollback

The site and its API are one Vercel project (`repointel`, Hobby plan, non-commercial use). Every push to `main` deploys production; every other branch gets a preview.

## Environment variables (Vercel > Settings > Environment Variables)
| Name | Needed for | Notes |
|---|---|---|
| `GROQ_API_KEY` | written answers, AI findings, fixes, summaries | Free key from console.groq.com. Without it the site still works, minus AI. |
| `GITHUB_TOKEN` | optional | Fine-grained token with no permissions. Raises GitHub's limit from 60 to 5000 calls an hour. |

Never prefix either name with `VITE_`: that would put it in the public page. Redeploy after changing them.

## How it is wired
- `api/[name].ts` routes to the handlers in `supabase/functions/_shared/handlers/`. The folder keeps its old name because the benchmarks refer to it.
- `vercel.json` sends every other path to the page and sets the security headers. A new external host must be added to `connect-src` there.
- Requests from other sites are refused by the browser's `Sec-Fetch-Site` header. Limits are 20 requests a minute per address and per server instance, so they slow abuse down but do not guarantee a ceiling. The free Groq plan is the hard ceiling.

## Rollback
Vercel dashboard > Deployments > promote the previous one.

## Before a release
`npx tsc -p tsconfig.app.json --noEmit`, `npx tsc -p api/tsconfig.json --noEmit`, `npm run lint`, `npm test`, `npm run build`, then `node scripts/eval.mjs` against the live site.

## Supabase
Used until December 2026. The free plan pauses idle projects, which took the site down. `supabase/functions/*/index.ts` still lets the same handlers run there.
