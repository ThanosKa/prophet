# Prophet

Chrome side panel AI agent sold on prepaid credits. pnpm monorepo: a Vite/React 18 extension and a Next.js 16/React 19 site that is also the only backend, on a Cloudflare Worker.

## Where things are

- `apps/sidepanel`: the extension. It owns the agent loop and runs browser tools over the Chrome DevTools Protocol.
- `apps/marketing`: landing pages and the API (`app/api/`). Packages are filtered as `pnpm -F @prophet/marketing`, `@prophet/sidepanel`, `@prophet/shared`.
- `apps/shared`: Zod schemas, types and limits, imported by both apps as `@prophet/shared`.
- One Turn is one `POST /api/agent/chat`: side panel → API → Anthropic (streaming) → SSE back → the side panel runs the released tool calls in the user's tab and POSTs the results, until the Run ends. Clerk authenticates both the web app and the extension.
- Terms (Run, Turn, Credit, Margin): `GLOSSARY.md`.
- Before working on the agent loop, tool execution or SSE events, read `ARCHITECTURE.md`.
- Before working on the agent route, prompt caching, model IDs, rate limits or credit billing, read `.claude/docs/patterns.md`.
- Before changing the database schema, migrations or queries, read `.claude/docs/database-schema.md`.
- Before touching extension sign-in/sign-out, Clerk config or `/auth-success`, read `.claude/docs/chrome-extension-auth.md`.
- Before changing pricing or tiers, read `.claude/docs/pricing-model.md`.
- Before writing marketing copy, SEO pages or blog posts, read `.claude/docs/product-marketing-context.md`.
- Noindexed and redirected URLs: the list in `apps/marketing/lib/seo/pruned.mjs`; `PRUNED.md` records why.

## Run it

- `pnpm dev` starts both apps: marketing and API at `localhost:3000`, extension dev server at `localhost:5173`.
- Before setting up env vars, seeding, or loading the unpacked extension, read `.claude/docs/setup.md`.
- Before running the agent without spending Credits (`VITE_USE_DEV_API`), read `.claude/docs/MOCK_MODE_GUIDE.md`. `pnpm test:agent` spends real Anthropic money.
- `db:migrate` and `db:push` write to whatever `DATABASE_URL` points at, and a local `.env.local` can point at production. `db:seed` and `db:seed:reset` refuse any host but localhost. `docker compose up -d --wait db` starts the local Postgres (`.claude/docs/setup.md`).
- `pnpm check` (lint, format:check, typecheck, test) is what "done" means; the pre-push hook in `.githooks/` runs it before every push (`pnpm install` turns the hook on).
- CI (`.github/workflows/ci.yml`): a PR into `dev` runs lint, format:check and typecheck; a PR into `main` also runs test and build. Nothing runs on a push.
- `pnpm build:sidepanel` builds the extension in Vite development mode; `pnpm -F @prophet/sidepanel build:prod` builds it in production mode.

## Deploy

- Production is the `prophet-marketing` Cloudflare Worker, serving `prophetchrome.com`. Merging to `main` deploys it (`.github/workflows/deploy.yml`, no checks re-run): a `migrate` job (no Approve step; the `production` Environment limits it to `main`) backs up, rehearses and applies pending migrations, then the code deploys. Migrations are expand/contract (`.claude/docs/database-schema.md`, Migrations).
- Marketing pages are prerendered at build time (vinext `prerender` with `staticAssetsAdapter`, `apps/marketing/vite.config.ts`) and served from Static Assets, so a visit runs no page code. The Clerk proxy runs only on `/account`, `/auth-success`, sign-in/up and `/api`: a new page that calls `auth()` goes into the matcher in `apps/marketing/proxy.ts` (`proxy.test.ts` fails otherwise), and a marketing page reads auth on the client only.
- By hand: from `apps/marketing`, `pnpm build:vinext` then `npx cf deploy --prebuilt`, on Node 26 (README, Deployment). `www` → root is a 301 that Cloudflare sends before the Worker; there is no Vercel project.
- Logs: `npx wrangler tail prophet-marketing --format pretty` streams live requests (start it before the request). The last 3 days are in Better Stack Logs, source "Prophet (Cloudflare Worker)".
- Errors: Better Stack Errors (Sentry SDK, `apps/marketing/lib/error-tracking.ts`) gets server errors, `logger.error` lines and browser errors; a build without `NEXT_PUBLIC_ERROR_TRACKING_ENV` sends nothing.
- Extension release: bump the version in `apps/sidepanel/manifest.ts` and `apps/sidepanel/package.json`, and add notes to `apps/sidepanel/RELEASE_NOTES.md`.

## Code

- Installed extension builds outlive deploys, so the API still accepts what older builds send (`LEGACY_MODEL_ALIASES`, `LEGACY_MAX_AGENT_TURNS`, continuations without `runId`). `apps/marketing/lib/agent/request-kind.ts` names each kind and is where one is retired.
- API helpers: `checkRateLimit({ userId, type })` (`apps/marketing/lib/ratelimit.ts`, `'chat'` or `'api'`) right after `auth()`; `success(data)` / `error({ message, code })` and `INTERNAL_ERROR_MESSAGE` from `apps/marketing/types`; `logger` from `apps/marketing/lib/logger.ts`. Webhook routes are listed in `isPublicRoute` in `apps/marketing/proxy.ts`; `/api/agent/chat/dev` answers 403 outside development.
- Stripe webhooks use `constructEventAsync` on the raw body: the sync `constructEvent` throws on Workers.
- Concurrent Turns lose a debit under read-modify-write, so `creditsRemaining` and `purchasedCredits` change only in one `UPDATE` with a SQL expression (``sql`${users.creditsRemaining} - ${cost}` ``), and a settlement and its `usageRecords` row share one `db.transaction`.
- Redis (Upstash) is optional: rate limiting and caching keep working without it, and `apps/marketing/lib/cache.ts` falls back to the database.
- React Compiler is on in all three builds. `useMountEffect` lives in `apps/marketing/hooks/` and `apps/sidepanel/src/hooks/`.
- `ANTHROPIC_API_KEY` stays server-side: the extension reaches Anthropic only through the marketing API.
