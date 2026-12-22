# Database Schema

Core database tables using Drizzle ORM with Supabase PostgreSQL.

## Users

```typescript
users {
  id: string                           // Clerk user ID
  email: string
  firstName: string
  lastName: string
  profileImageUrl: string
  tier: 'free' | 'pro' | 'premium' | 'ultra'
  creditsRemaining: number             // Subscription credits + Free grant (cents); may go negative after an overage
  purchasedCredits: number             // Purchased credits (cents); never expire, CHECK >= 0, default 0
  creditsIncluded: number              // Monthly allocation (cents)
  billingPeriodStart: timestamp
  billingPeriodEnd: timestamp
  stripeCustomerId: string
  stripeSubscriptionId: string
  stripePriceId: string
  subscriptionStatus: 'active' | 'canceled' | 'past_due' | 'incomplete'
  cancelAtPeriodEnd: boolean
  createdAt: timestamp
  updatedAt: timestamp
}
```

### Two credit balances

A user's balance is `creditsRemaining + purchasedCredits`; APIs return that total as
`creditsRemaining` plus `purchasedCredits` on its own (`totalCredits()` in
`apps/marketing/lib/credit-balance.ts`). `holdCredits` checks a Turn's hold against
the total and takes it Subscription credits first, then Purchased credits, returning the
split as a `CreditHold`. `settleCredits` returns the unused hold Purchased-first and
takes any overage from `creditsRemaining` down to 0, then `purchasedCredits` down to 0;
only the remainder pushes `creditsRemaining` negative. Both are single SQL-expression
`UPDATE`s that compute the split in SQL.

Outside a Turn, both balances change only through `apps/marketing/lib/credit-grants.ts`;
the Clerk webhook, `ensureDbUser` and the Stripe webhook each translate an event into one of
its four actions. `grantFreeCredits` inserts the user with the Free grant, once (the insert
does nothing when the row exists). `setSubscriptionCredits` sets `creditsRemaining` to the
plan's Credits when a subscription starts (only if the row holds another subscription or an
incomplete one) and at a renewal (only if the invoice's period end differs from the stored
one). `addPurchasedCredits` adds a purchase to `purchasedCredits` once per checkout session
(via `credit_purchases`). `endSubscriptionCredits` lapses `creditsRemaining` to
`least(creditsRemaining, Free grant)` when the user's current subscription is deleted (a
deletion of any other subscription changes nothing). Plan changes leave both balances alone.
`lib/credit-rules.test.ts` states these rules as tests.

## Credit Purchases

```typescript
creditPurchases {
  stripeCheckoutSessionId: string  // PK; a redelivered checkout.session.completed adds nothing
  userId: string                   // FK → users.id (cascade delete)
  credits: number                  // Purchased credits added by this checkout
  createdAt: timestamp
}
```

## Chats

```typescript
chats {
  id: uuid
  userId: string          // FK → users.id (cascade delete)
  title: string
  contextTokens: number             // Newest prompt + output, clamped to the model's context window
  contextInputTokens: number
  contextOutputTokens: number
  contextReasoningTokens: number
  contextCachedInputTokens: number
  createdAt: timestamp
  updatedAt: timestamp
}
```

## Messages

```typescript
messages {
  id: uuid
  chatId: uuid            // FK → chats.id (cascade delete)
  role: 'user' | 'assistant'
  content: text
  model: string           // resolved model actually called, e.g. 'claude-sonnet-5-6'
  inputTokens: number
  outputTokens: number
  costCents: number       // Actual API cost in cents
  toolCalls: text | null  // JSON string, see below
  createdAt: timestamp    // Run rows write clock_timestamp(), so they keep their real order under the chat lock
}
```

- **One assistant row per Run.** A Run's user row is saved when the Run starts, before
  its first Turn. Its assistant row is the first assistant row after that user row:
  inserted at the end of the first Turn with text or released tool calls, then updated
  after every Turn, including a Stop, disconnect or error. `content` is the Run's
  visible text so far; tokens and cost add up over the Run's Turns. A refused Turn adds
  a fixed "Claude declined" note instead of its text and tool calls.
- **`tool_calls`** holds every tool call the server released to the extension during the
  Run, oldest first: `[{ type: 'tool_use', id, name, input, isError? }]`. `isError` is
  filled in from the call's `tool_result` when the next Turn arrives. Tool results are
  never stored, and neither is the text a `fill_element_by_uid` call typed: its `input`
  keeps only the `uid`. Read it only through `parseStoredToolCalls` (`@prophet/shared`), which
  validates it with `storedToolCallSchema`.
- Every transaction that writes a Run's record locks the chat row first, then the user row.

## Usage Records

```typescript
usageRecords {
  id: uuid
  userId: string          // FK → users.id (cascade delete)
  inputTokens: number     // Uncached input only (Anthropic `input_tokens`)
  cacheCreationInputTokens: number  // Prompt-cache writes (billed 1.25x input)
  cacheReadInputTokens: number      // Prompt-cache reads (0.1x input, 0.05x on Opus 5.6 / Sonnet 5.6)
  outputTokens: number
  costCents: number       // Actual API cost in cents
  model: string
  createdAt: timestamp
}
```

## Relationships

- **users → chats**: One-to-many (cascade delete)
- **chats → messages**: One-to-many (cascade delete)
- **users → usageRecords**: One-to-many (cascade delete)
- **users → creditPurchases**: One-to-many (cascade delete)
- **users → messages**: Indirect via chats

## Migrations

- The production migration journal (`drizzle.__drizzle_migrations`) is complete: it records every migration in `lib/db/migrations/meta/_journal.json` (0000-0007, fixed on 2026-10-08; 0008 was applied on production before the deploy workflow migrated).
- A schema change goes through `db:generate` and `db:migrate` against the local database (`.claude/docs/setup.md`). On production the deploy workflow applies it: on every push to `main` (and on Run workflow) its `migrate` job (it runs only from `main`, with no Approve step) lists the pending files, backs the database up (encrypted artifact, 7 days), rehearses the migrations on a restored copy, applies them, and only then the `deploy` job ships the code. `apps/marketing/scripts/deploy-migrate.sh` holds those steps and runs the same against any `DATABASE_URL`.
- Write every migration expand/contract: add the new shape first, and drop the old one only in a later migration, once no deployed code reads it. The previous Worker keeps serving while the migration applies, so it must still work against the new schema. A hand `cf deploy` skips the migrate job: run it first.
- The backup passphrase is the `BACKUP_PASSPHRASE` secret of the `production` Environment. To restore: download the artifact, `gpg --decrypt` it with that passphrase, then `pg_restore --clean --if-exists --no-owner --no-privileges` (schemas `public` and `drizzle`).
- Nobody runs `db:push` against production. It changes the schema without recording a journal row, which is how the journal drifted.
- SQL files that were never in the journal live in `docs/db/legacy-sql/` for reference only.
