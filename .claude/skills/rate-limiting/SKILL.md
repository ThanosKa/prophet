---
name: rate-limiting
description: How Prophet limits requests per user and tier with Upstash. Use when adding an API route, changing a limit, or debugging a 429.
---

# Rate limiting

All of it is in `apps/marketing/lib/ratelimit.ts`; the limits per tier are the `chatLimits` and `apiLimits` objects there.

- Call `checkRateLimit({ userId, type })` right after `auth()`. `type` is `"chat"` for the agent route and `"api"` (the default) for everything else.
- On failure return 429 with code `RATE_LIMIT_EXCEEDED` and the `X-RateLimit-*` headers. The sample is in `.claude/docs/patterns.md`, Rate Limiting.
- A global limit across all users is checked before the user's own one.
- Each tier has its own `Ratelimit` with its own prefix. Keep prefixes unique, or tiers share a counter.
- The limiter's background work goes through `keepRequestOpenUntil(pending)` instead of being awaited, so it finishes without slowing the response.
- Without Upstash credentials, or with the fake ones, limiting is off and a log line says so. Local development works like that.
- These limits stop bursts. What a user may spend is decided by credits (the Hold), not here.

Tests: `ratelimit.test.ts`, `ratelimit.config.test.ts` (the limits) and `ratelimit.order.test.ts` (the order of the checks), next to the module.
