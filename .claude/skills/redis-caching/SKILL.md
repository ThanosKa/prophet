---
name: redis-caching
description: How Prophet uses Upstash Redis as a cache. Use when changing the user tier cache, changing a user's tier, or adding another cached value.
---

# Redis cache

One value is cached: the user's tier, in `apps/marketing/lib/cache.ts`. Redis also backs the rate limiter (see the `rate-limiting` skill).

- Read the tier with `getUserTier({ userId })`. It tries Redis, then the database, and stores the result for `CACHE_TTL_SECONDS`.
- After any write that changes a tier, call `invalidateUserTierCache({ userId })`, after the transaction commits.
- Never cache credit balances. Billing reads and changes them in Postgres.

If you add another cached value, follow the same shape:

- `redis` is `null` without credentials, so handle that case.
- Wrap each Redis call in `try/catch`, log with `logger`, and fall back to the database. A Redis outage must not fail a request.
- Set a TTL, and check a cached value before trusting it, as `isValidTier` does.
- The Upstash client serialises for you; don't add `JSON.stringify` or `JSON.parse`.
- Take the client as an optional `redisClient` argument so tests can pass a fake (`cache.test.ts`).
