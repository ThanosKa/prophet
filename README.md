<div align="center">

<img src="./apps/marketing/public/logo.svg" alt="Prophet" width="80" height="80" />

<h1>Prophet</h1>

[![Next.js 16](https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React 18](https://img.shields.io/badge/React_18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript_5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![shadcn/ui](https://img.shields.io/badge/shadcn/ui-Radix-8A3FFC?style=for-the-badge)](https://ui.shadcn.com/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Chrome Extension](https://img.shields.io/badge/Chrome_Extension-4285F4?style=for-the-badge&logo=google-chrome&logoColor=white)](https://developer.chrome.com/docs/extensions/)
[![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)](https://clerk.com/)
[![Anthropic](https://img.shields.io/badge/Anthropic_Claude-000000?style=for-the-badge&logo=anthropic&logoColor=white)](https://www.anthropic.com/)
[![Stripe](https://img.shields.io/badge/Stripe-635BFF?style=for-the-badge&logo=stripe&logoColor=white)](https://stripe.com/)
[![Upstash Redis](https://img.shields.io/badge/Upstash_Redis-00E9A3?style=for-the-badge&logo=redis&logoColor=white)](https://upstash.com/)
[![pnpm](https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=for-the-badge)](LICENSE)
[![Stars](https://img.shields.io/github/stars/ThanosKa/prophet?style=for-the-badge&logo=github)](https://github.com/ThanosKa/prophet/stargazers)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-brightgreen?style=for-the-badge)](CONTRIBUTING.md)

<p>AI-powered Chrome side panel extension with streaming chat, secure backend API, and credits-based billing. Built for developers who want a production-ready SaaS template with authentication, rate limiting, and AI integration.</p>

[Report Bug](https://github.com/ThanosKa/prophet/issues/new?template=bug_report.md) · [Request Feature](https://github.com/ThanosKa/prophet/issues/new?template=feature_request.md) · [Discussions](https://github.com/ThanosKa/prophet/discussions)

</div>

---

## Screenshots

<div align="center">
  <img src="./apps/marketing/public/hero.jpg" alt="Prophet - AI-powered Chrome extension in action" width="90%" />
</div>

---

## Table of Contents

- [About](#about)
- [Features](#features)
  - [Chrome Extension](#chrome-extension)
  - [Backend & API](#backend--api)
  - [Developer Experience](#developer-experience)
- [Screenshots](#screenshots)
- [Demo](#demo)
- [How It Works](#how-it-works)
- [Built With](#built-with)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Setup](#environment-setup)
  - [Database Setup](#database-setup)
  - [Run Locally](#run-locally)
  - [Load Chrome Extension](#load-chrome-extension)
  - [Testing](#testing)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Deployment](#deployment)
  - [Deploy to Vercel](#deploy-to-vercel)
  - [Production Checklist](#production-checklist)
- [CI/CD](#cicd)
- [Contributing](#contributing)
- [Security](#security)
- [Acknowledgments](#acknowledgments)
- [Star History](#star-history)
- [Contact](#contact)
- [Support & Sponsor](#support--sponsor)
- [License](#license)
- [Contributions](#contributions)

---

## About

Prophet is a production-ready Chrome extension SaaS template that demonstrates how to build a complete AI-powered application with streaming chat, authentication, payments, and rate limiting. It features a side panel extension that communicates with a secure Next.js backend API powered by Anthropic's Claude AI.

Perfect for developers who want to:

- Ship a Chrome extension SaaS product quickly
- Learn modern full-stack architecture patterns
- Build AI-powered applications with streaming responses
- Implement credits-based billing with Stripe
- Scale from 0 to production with proper infrastructure

## Features

### Chrome Extension

- **Side Panel Chat Interface**: Native Chrome side panel with beautiful UI
- **Streaming AI Responses**: Real-time Claude AI responses with streaming
- **Multi-Chat Support**: Create, manage, and switch between multiple conversations
- **Authentication Flow**: Seamless Clerk authentication via web app
- **Auto-Sync Sessions**: Extension automatically syncs auth state
- **Offline Support**: Graceful handling of network issues

### Backend & API

- **Credits-Based Billing**: Pay-per-use credits (1 credit = 1 cent, at least 1 credit per Turn)
- **Subscription Tiers**: Free ($0.07 one-time), Pro ($10/month), Premium ($30/month), Ultra ($60/month); $10 one-time credits that never expire
- **Rate Limiting**: Tier-based limits (Free: 5/min, Pro: 20/min, Premium/Ultra: 60/min) + global burst protection
- **Streaming API**: Server-Sent Events for real-time AI responses
- **Webhooks**: Clerk user sync + Stripe payment processing
- **Token Tracking**: Accurate usage monitoring with cost attribution

### Developer Experience

- **Monorepo Setup**: pnpm workspaces for efficient package management
- **Type Safety**: End-to-end TypeScript with Zod validation
- **Database Migrations**: Drizzle ORM with version-controlled schema
- **Testing**: Vitest for unit and integration tests
- **Linting & Formatting**: Oxlint + oxfmt
- **Claude Code Skills**: Comprehensive coding standards in `.claude/skills/`
- **Hot Reload**: Fast dev experience with Vite + Next.js

## Demo

- Run locally: `pnpm dev` → Extension at `localhost:5173`, Marketing at `localhost:3000`
- Chrome Extension: Load `apps/sidepanel/dist` as unpacked extension
- Sign in via marketing site → Auth syncs to extension → Start chatting

Quick preview: Sign in → Open Prophet extension → Type message → Claude streams response → Credits deducted automatically

## How It Works

1. User installs Chrome extension and clicks "Sign in via Prophet Website"
2. Opens marketing site in new tab, authenticates with Clerk
3. Clerk stores session in `chrome.storage.local` via extension sync
4. Extension detects session change → auto-reloads → user is logged in
5. User types message → Extension sends to `/api/chat` endpoint
6. Backend authenticates user, checks credits, validates rate limit
7. Streams request to Anthropic Claude API → proxies response back
8. Extension receives Server-Sent Events → displays streamed response
9. Backend tracks tokens, deducts credits, saves message to database
10. User can view chat history, manage subscription, purchase credits

## Built With

| Category         | Technology                                                     |
| ---------------- | -------------------------------------------------------------- |
| Framework        | Next.js 16 (App Router)                                        |
| Language         | TypeScript (strict mode)                                       |
| Styling          | Tailwind CSS + shadcn/ui                                       |
| State Management | Zustand + TanStack Query                                       |
| Extension        | Vite + CRXJS + React 18                                        |
| Auth             | Clerk v2.0 (web + extension)                                   |
| Database         | Supabase (PostgreSQL) + Drizzle ORM                            |
| AI Model         | Anthropic Claude (Sonnet 4.5)                                  |
| Rate Limiting    | Upstash Redis (sliding window)                                 |
| Caching          | Upstash Redis (tier caching, 5min TTL)                         |
| Payments         | Stripe (subscriptions + webhooks)                              |
| Validation       | Zod                                                            |
| Build Tool       | pnpm workspaces                                                |
| Hosting          | Cloudflare Workers via vinext (`www` redirect still on Vercel) |

## Getting Started

### Prerequisites

- Node.js 26 (`.nvmrc`)
- pnpm 12 (the version in `packageManager`)
- Accounts: Clerk, Supabase, Anthropic, Upstash Redis, Stripe

### Installation

```bash
git clone https://github.com/ThanosKa/prophet.git
cd prophet
pnpm install
```

### Environment Setup

See [`.claude/docs/setup.md`](.claude/docs/setup.md) for detailed instructions.

**Quick setup:**

```bash
# Marketing app (backend API)
cp apps/marketing/.env.example apps/marketing/.env.local
# Fill in: DATABASE_URL, ANTHROPIC_API_KEY, CLERK keys, UPSTASH keys, STRIPE keys

# Sidepanel extension
cp apps/sidepanel/.env.example apps/sidepanel/.env.local
# Fill in: VITE_CLERK_PUBLISHABLE_KEY, VITE_API_URL
```

### Database Setup

```bash
pnpm db:migrate
```

Optional: Seed test data (auto-detects first user):

```bash
pnpm -F @prophet/marketing db:seed
```

### Run Locally

```bash
# Start both apps in parallel
pnpm dev

# Or individually:
pnpm dev:web          # Marketing + API at localhost:3000
pnpm dev:sidepanel    # Extension dev server at localhost:5173
```

### Load Chrome Extension

After building the sidepanel:

```bash
pnpm -F @prophet/sidepanel build
```

1. Open `chrome://extensions`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked"
4. Select `apps/sidepanel/dist` folder
5. Click the extension icon to open the sidepanel

### Testing

```bash
pnpm lint              # Oxlint, whole repo
pnpm lint:fix          # Oxlint with fixes
pnpm format            # oxfmt, write
pnpm format:check      # oxfmt, check only
pnpm typecheck         # TypeScript validation
pnpm test              # Run tests once
pnpm test:watch        # Run tests in watch mode
pnpm test:coverage     # Coverage report
pnpm check             # lint, format:check, typecheck, test (stops at the first failure)
```

`pnpm install` points git at `.githooks/`, whose `pre-push` hook runs `pnpm check` before every push.

## Project Structure

```
prophet/
├── apps/
│   ├── sidepanel/          # Chrome extension (Vite + React 18)
│   │   ├── src/
│   │   │   ├── components/ # React components
│   │   │   ├── hooks/      # Custom hooks
│   │   │   ├── store/      # Zustand stores
│   │   │   └── lib/        # Utilities
│   │   └── manifest.json   # Chrome extension manifest
│   ├── marketing/          # Next.js marketing + API
│   │   ├── app/
│   │   │   ├── api/        # API routes (chat, webhooks)
│   │   │   └── ...         # Pages and layouts
│   │   ├── components/     # React components
│   │   ├── lib/
│   │   │   ├── db/         # Drizzle schema, migrations
│   │   │   ├── ratelimit/  # Rate limiting logic
│   │   │   └── cache/      # Redis caching
│   │   └── scripts/        # Seed scripts
│   └── shared/             # Shared code
│       ├── types/          # Shared TypeScript types
│       └── utils/          # Shared utilities
├── .claude/
│   ├── docs/               # Detailed documentation
│   └── skills/             # Coding standards (topic-based)
└── .github/
    ├── workflows/          # CI/CD pipelines
    └── ISSUE_TEMPLATE/     # Issue templates
```

## Architecture

Prophet uses a custom browser automation architecture built on accessibility tree snapshots and client-side tool execution via Chrome DevTools Protocol (CDP).

📖 **For detailed technical documentation, see [ARCHITECTURE.md](ARCHITECTURE.md)**

**Quick Overview:**

**Monorepo Structure:**

- `apps/sidepanel` - Chrome extension (Vite + React 18)
- `apps/marketing` - Next.js landing page + backend API (App Router)
- `apps/shared` - Shared types, utilities, Zod schemas

**Data Flow:**
Extension → Backend API (`/api/chat`) → Anthropic API (streaming) → Backend → Extension

**Why Client-Side Tool Execution?**

- Tools execute in the Chrome extension (not backend) to access CDP
- CDP is only available in Chrome extensions - not on servers
- Enables automation in the user's logged-in browser session
- Backend never sees browsing activity (privacy + security)

**Authentication:**

- Clerk handles authentication across web app and Chrome extension
- Extension syncs session via `chrome.storage.local`
- Auto-reload on auth state changes

**SaaS Model:**

- Credits-based billing (1 credit = 1 cent; each Turn costs Anthropic's cost plus a margin, rounded up, minimum 1 credit)
- Tiers: Free ($0.07 one-time), Pro ($10/month), Premium ($30/month), Ultra ($60/month); plan credits equal the price
- Stripe subscriptions with automatic credit allocation
- Subscription credits reset monthly and don't roll over; purchased credits ($10 one-time) never expire

**Security:**

- ANTHROPIC_API_KEY never exposed to client (server-side only)
- All requests authenticated via Clerk middleware
- Rate limiting per tier + global burst protection (500 req/min)
- Input validation with Zod schemas
- Resource ownership verification on all queries

**Caching:**

- User tier cached in Redis (5min TTL) for fast rate limit checks
- Cache invalidation on Stripe/Clerk webhook events
- Reduces database load for high-traffic scenarios

## Deployment

Only the marketing app (backend API) needs deployment. The Chrome extension runs client-side.

### Deploy to Cloudflare Workers

`apps/marketing` runs on Cloudflare Workers through vinext, as the Worker `prophet-marketing` (`apps/marketing/cloudflare.config.ts`). It has served `prophetchrome.com` since 2026-11-08. The Next.js scripts (`dev`, `build`) keep working beside it.

**How a change reaches production:** merging to `main` updates the Worker: `.github/workflows/deploy.yml` deploys on the push to `main` without re-running checks, and stops if `apps/marketing/lib/db/migrations/` changed, so migrate first and then press Run workflow. To deploy by hand, follow the steps below with Node 26 and `CLOUDFLARE_ACCOUNT_ID` set.

1. Put the six `NEXT_PUBLIC_*` values in `apps/marketing/.env.production.local`. They are inlined at build time, and the build stops if one is missing or the Clerk key is not `pk_live_` (set `ALLOW_CLERK_TEST_KEY=1` only for a local preview on placeholder values).
2. Set the server values as Worker secrets: every name declared with `bindings.secret()` in `cloudflare.config.ts`. `cf deploy --secrets-file <file.json>` uploads them; later deploys keep them. There is no `DATABASE_URL` on the Worker.
3. The database is reached only through the Hyperdrive binding `HYPERDRIVE` (caching off, `verify-full` TLS). Without the binding every database request fails with an error, never a direct connection.
4. Build and deploy from `apps/marketing`: `pnpm build:vinext`, then `npx cf deploy --prebuilt` (or `pnpm deploy:vinext`, which builds first).

Run `db:migrate` before deploying code that needs a schema change.

### Error tracking

Server and browser errors from `apps/marketing` go to Better Stack Errors through the Sentry SDK (`lib/error-tracking.ts`, `worker/index.ts`, `instrumentation.ts`, `instrumentation-client.ts`): what a request throws, every `logger.error` and `logger.fatal` line, uncaught browser errors, and render errors that reach `app/global-error.tsx` (vinext's default error page, unchanged). It is off unless the build sets `NEXT_PUBLIC_ERROR_TRACKING_ENV`: the deploy workflow sets `production` and the commit SHA as the release. Set `development` in `.env.local` to send local errors, and `production` in `.env.production.local` before a manual deploy. Events carry no user, cookies, headers other than the user agent, bodies, query strings or screenshots. The browser drops errors that say nothing about our code (`lib/error-noise.ts`): it does not start for crawlers and automated browsers, ignores scripts from browser extensions, drops a script download cut off because the visitor left the page, and drops a hydration mismatch on a page Chrome translated. When a script fails to load while the visitor stays, usually a tab left open across a deploy asking for a chunk the new build no longer has, the page reloads itself once (`lib/stale-build.ts`) and that error is dropped; a second failure within a minute in the same tab is reported. The extension does not report errors. Uptime: [status page](https://thanoska.betteruptime.com).

### Vercel (fallback only)

Vercel still builds `main`, but since the cutover it serves only `www.prophetchrome.com` (a 308 to the root) and visitors whose DNS still holds the old answer. The project is kept as the way back: take `prophetchrome.com` off the Worker and add back the DNS-only CNAME to Vercel's target. The original setup was:

1. Push your code to GitHub
2. Import the project in Vercel
3. Set root directory to `apps/marketing`
4. Add all environment variables from `.env.local`
5. Update `NEXT_PUBLIC_APP_URL` to your production domain
6. Deploy

### Production Checklist

- [ ] Configure production environment variables
- [ ] Set up Supabase connection pooling (Session mode recommended)
- [ ] Configure Clerk production instance and webhooks (`/api/webhooks/clerk`)
- [ ] Enable Stripe live mode with webhook endpoint (`/api/stripe/webhook`)
- [ ] Set up Upstash Redis production instance
- [ ] Add production Clerk extension ID to Allowed Origins
- [ ] Configure custom domain and SSL
- [ ] Test all payment flows and webhooks
- [ ] Verify Chrome extension connects to production API
- [ ] Review rate limits and scaling strategy

## CI/CD

Before every push, the `pre-push` hook runs `pnpm check` locally. `.github/workflows/ci.yml` runs on pull requests only:

- PR into `dev`: Oxlint (`pnpm lint`), format check (`pnpm format:check`) and TypeScript type checking (`pnpm typecheck`)
- PR into `main`: the same, plus tests (`pnpm test`) and the Next.js and extension builds (`pnpm build`) with placeholder env
- A new push to a PR cancels the older run; `[skip ci]` in the head commit skips it
- Uses Node.js 26 and pnpm 12 for consistency
- Deploys nothing itself: `.github/workflows/deploy.yml` deploys the Worker on every push to `main` (see Deployment). Vercel is no longer connected to GitHub and only serves the `www` redirect and the fallback

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and follow our [Code of Conduct](CODE_OF_CONDUCT.md). Use the issue templates for bugs and features, and the PR template when submitting changes.

Key areas for contribution:

- UI/UX improvements
- Performance optimizations
- Documentation improvements
- Bug fixes and security patches

## Security

Report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Do not file public issues for security concerns.

Key security features:

- Server-side API key management
- Row-level security (RLS) migration available
- Rate limiting and abuse prevention
- Webhook signature verification
- Input validation and sanitization

## Acknowledgments

- [Anthropic](https://www.anthropic.com/) for Claude AI
- [Clerk](https://clerk.com/) for authentication
- [shadcn/ui](https://ui.shadcn.com) for UI components
- [Cloudflare Workers](https://workers.cloudflare.com) for hosting
- [Next.js](https://nextjs.org/) for the framework
- [Drizzle](https://orm.drizzle.team/) for the ORM
- [Upstash](https://upstash.com/) for serverless Redis

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=ThanosKa/prophet&type=Date)](https://star-history.com/#ThanosKa/prophet&Date)

## Contact

- GitHub Issues: [Open an issue](https://github.com/ThanosKa/prophet/issues)
- GitHub Discussions: [Start a discussion](https://github.com/ThanosKa/prophet/discussions)
- Creator: [@ThanosKa](https://github.com/ThanosKa)

## Support & Sponsor

**Documentation & Help:**

- Architecture Guide: [ARCHITECTURE.md](ARCHITECTURE.md) - How Prophet's browser automation works
- Project Documentation: [CLAUDE.md](CLAUDE.md)
- Claude Code Skills: [.claude/skills/](.claude/skills/)
- Detailed Setup: [.claude/docs/setup.md](.claude/docs/setup.md)
- Database Schema: [.claude/docs/database-schema.md](.claude/docs/database-schema.md)
- Key Patterns: [.claude/docs/patterns.md](.claude/docs/patterns.md)

**Support the Project:**

- ⭐ Star the repo
- ☕ [Buy Me a Coffee](https://buymeacoffee.com/thaka)
- 💖 [GitHub Sponsors](https://github.com/sponsors/ThanosKa)

## License

Licensed under the Apache 2.0 License - see [LICENSE](LICENSE).

## Contributions

Contributions are welcome! Please feel free to submit a Pull Request.

### Contributors

<a href="https://github.com/ThanosKa/prophet/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ThanosKa/prophet" alt="Contributors"/>
</a>
