# Database Seed Script

Generate fake chat data for testing pagination and UI development.

## Quick Start

Seed a local database only: the script refuses any `DATABASE_URL` host but `localhost` or `127.0.0.1`.

```bash
docker compose up -d --wait db                  # from the repo root
pnpm db:migrate
pnpm -F @prophet/marketing db:seed
```

It first creates three users with fixed ids:

- `seed_free`: the Free grant only
- `seed_subscription`: a Pro plan with Subscription credits, a chat with a Run record (tool calls and a usage record), and an open Hold of 50 Credits
- `seed_purchased`: the Free grant plus Purchased credits and their `credit_purchases` row

The sample chats below go to `seed_free`, or to `SEED_USER_ID` when it names a user in the database.

This will create:

- ✅ **25 total chats** (5 with conversations, 20 empty with titles)
- ✅ **360 total messages** across 5 conversations (50-100 messages each)
- ✅ **Realistic Q&A format** from mock LLM conversations
- ✅ **Random timestamps** (spread over 30-60 days)
- ✅ **Token counts and costs** for messages

## What Gets Created

### Chats with Long Conversations (5)

1. Building a React App (60 messages)
2. TypeScript Best Practices (80 messages)
3. API Design Patterns (100 messages)
4. Database Performance (50 messages)
5. Testing Strategies (70 messages)

### Empty Chats with Titles (20)

- Docker Containers
- CI/CD Pipeline Setup
- Authentication Best Practices
- Microservices Architecture
- WebSocket Implementation
- ... and 15 more

## Reset Seed Data

To remove all seed data:

```bash
pnpm -F @prophet/marketing db:seed:reset
```

## Testing Pagination

### Chat Pagination

With 25 chats and a page size of 15:

- **Page 1**: Shows 15 most recent chats
- **Page 2**: Shows remaining 10 chats
- **Load More**: Scroll to bottom of chat list to load older chats

### Message Pagination

Each conversation has 50-100 messages with a page size of 50:

- **Initial load**: Shows 50 most recent messages
- **Load Older**: Scroll to top of chat to load older messages
- **Test scrolling**: API Design Patterns has 100 messages (2 pages)

## Customization

Edit `apps/marketing/scripts/seed.ts` to:

- Change the number of chats
- Add more conversation templates
- Modify message content
- Adjust timestamps

## Production Safety

❌ **Local only** - script exits when `NODE_ENV` is production or the database host is not `localhost` / `127.0.0.1`

✅ **Only affects the seed users and SEED_USER_ID** - other users' data is untouched

✅ **Idempotent** - running multiple times deletes old seed data first

## Example Output

```bash
$ pnpm db:seed

✅ Fixture users: Free, Subscription and Purchased credits
✅ seed_subscription: a chat with a Run record, and an open Hold of 50 Credits
🌱 Starting seed...
📍 User: free@seed.local (seed_free)
🧹 Cleaning up existing data...
✅ Created: Building a React App (60 messages)
✅ Created: TypeScript Best Practices (80 messages)
✅ Created: API Design Patterns (100 messages)
✅ Created: Database Performance (50 messages)
✅ Created: Testing Strategies (70 messages)

✨ Seed complete!
📊 Created 25 chats and 360 messages

💡 To remove seed data: pnpm db:seed:reset
```
