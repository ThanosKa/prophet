# Prophet

Chrome side panel AI agent sold on prepaid credits, in a pnpm monorepo:

- `apps/sidepanel`: the extension (Vite, React 18). It owns the agent loop and runs browser tools over the Chrome DevTools Protocol.
- `apps/marketing`: landing pages and the only backend (Next.js 16, React 19). The API is `app/api/`.
- `apps/shared`: Zod schemas, types and limits, imported by both as `@prophet/shared`.

## Data flow

One `POST /api/agent/chat` is one Turn: side panel → API → Anthropic (streaming) → SSE back → the side panel runs the released tool calls in the user's tab and POSTs the results, until the Run ends. Clerk authenticates both the web app and the extension.

Installed extension builds outlive deploys, so the API keeps accepting what older builds send (`LEGACY_MODEL_ALIASES`, `LEGACY_MAX_AGENT_TURNS`, continuations without `runId`; `apps/marketing/lib/agent/request-kind.ts` names each kind and is where one is retired).

## Commands

- Filter by package with `pnpm -F @prophet/marketing`, `@prophet/sidepanel` or `@prophet/shared`; root scripts in `package.json` fan out with `pnpm -r`.
- Lint is Oxlint (`.oxlintrc.json` at the root covers every app; it extends `tooling/oxlint/base.json`, `style.json`, `bugs.json` (type-aware: floating promises, bad `async` handlers, deprecated APIs, unbound methods) `unsafe.json` (type-aware: no hidden `any`) `react-compiler.json` (bans `memo`, `useMemo` and `useCallback`) and `no-use-effect.json` (bans `useEffect` and `useLayoutEffect` everywhere except the one `use-mount-effect.ts` in each app's `hooks/` folder: `apps/marketing/hooks/` and `apps/sidepanel/src/hooks/`), and the custom rules are in `tooling/oxlint/plugins/`), the formatter is oxfmt (`.oxfmtrc.json`). `tooling/` is a copy of the home repo's shared setup. Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test` (Vitest once; `pnpm test:watch` watches); `pnpm lint:fix` and `pnpm format` fix what they can. CI on pull requests runs lint, format check, typecheck, test and `pnpm build` (both apps, with placeholder env); run them before pushing.
- React Compiler is on in every React build: the side panel (`apps/sidepanel/vite.config.ts`, `target: "18"`, with `react-compiler-runtime` shipped), `next build` (`reactCompiler: true`) and the Worker build (`apps/marketing/vite.config.ts`, Babel preset). It skips a component it cannot compile without any error: run `node <home>/tooling/scripts/react-compiler-report.mjs apps/<app>` (needs the app's `@babel/core`) after a big change; a `try`/`finally`, a `for await`, `??=`, or a name that starts with `use` on a non-hook are the usual causes.
- `pnpm build:sidepanel` builds in Vite development mode; `pnpm -F @prophet/sidepanel build:prod` builds in production mode.
- Leave to the developer: `db:migrate`, `db:push`, `db:seed` and `db:seed:reset` write to whatever `DATABASE_URL` points at, and a local `.env.local` can point at production. `pnpm test:agent` spends real Anthropic money. `db:generate` is yours.

## Before working on

- Any code (writing, editing or reviewing a diff) → read `CODING_STANDARDS.md`; every rule there applies
- Agent route, prompt caching, model IDs, rate limits or credit billing → read `.claude/docs/patterns.md`
- Agent loop, tool execution or SSE events → read `ARCHITECTURE.md`
- Naming anything about Runs, Turns or Credits → read `GLOSSARY.md` and use its terms in code, commits and copy
- Database schema, migrations or queries → read `.claude/docs/database-schema.md`
- Seeding, local setup, env vars or loading the unpacked extension → read `.claude/docs/setup.md`
- Extension sign-in/sign-out, Clerk config or `/auth-success` → read `.claude/docs/chrome-extension-auth.md`
- Running the agent without spending Credits (`VITE_USE_DEV_API`, `pnpm test:agent`) → read `.claude/docs/MOCK_MODE_GUIDE.md`
- Pricing, tiers or Margin → read `.claude/docs/pricing-model.md`
- Marketing copy, SEO pages or blog posts → read `.claude/docs/product-marketing-context.md`
- Noindexing or redirecting a URL → edit the list in `apps/marketing/lib/seo/pruned.mjs`; `PRUNED.md` records what was pruned and why

## Git

- Branch from `dev` as `<type>/<topic>` (`feat/`, `fix/`, `chore/`, `docs/`, `seo/`) and open the PR against `dev`; merging `dev` into `main` is the maintainer's step. `autopilot/seo-*` branches belong to the SEO autopilot.
- Write Conventional Commits with a scope, naming the behaviour: `fix(marketing): keep one live Run per chat`. Scopes in use: `marketing`, `sidepanel`, `shared`, `seo`, `db`, `claude`.
- Production is the `prophet-marketing` Cloudflare Worker, serving `prophetchrome.com` since 2026-11-08. Merging to `main` updates it: `.github/workflows/deploy.yml` deploys once CI passes, and stops if migration files changed. By hand: from `apps/marketing`, `pnpm build:vinext` then `npx cf deploy --prebuilt`, on Node 24.22 or newer (README, Deployment). Vercel is no longer connected to GitHub; it serves only the `www` → root redirect and is kept as the way back. A schema change has an ordering rule: see `.claude/docs/database-schema.md`.
- Logs: `npx wrangler tail prophet-marketing --format pretty` streams live requests through the owner's `wrangler login`, so start it before the request you want to see. The last 3 days of production logs are in Better Stack Logs, source "Prophet (Cloudflare Worker)", which the Better Stack MCP can query.
- Errors: Better Stack Errors (Sentry SDK, `apps/marketing/lib/error-tracking.ts`) gets the live site's server errors, `logger.error` lines and browser errors; a build without `NEXT_PUBLIC_ERROR_TRACKING_ENV` sends nothing (README, Error tracking).
- An extension release bumps the version in `apps/sidepanel/manifest.ts` and `apps/sidepanel/package.json`, and adds notes to `apps/sidepanel/RELEASE_NOTES.md`.
- If your change makes a line in these docs false, fix that line in the same PR.

## Guardrails

- Keep `ANTHROPIC_API_KEY` and every other secret server-side: the extension reaches Anthropic only through the marketing API, and client bundles read only public keys (`VITE_*`, `NEXT_PUBLIC_*`).

## Agent skills

### Issue tracker

Issues and specs are local markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels, recorded as a `Status:` line in each issue. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.
