import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = resolve(__dirname, "../.env.local");
config({ path: envPath });

if (!process.env.DATABASE_URL) {
  console.error("❌ DATABASE_URL not found in .env.local");
  console.error(`Tried to load from: ${envPath}`);
  console.error("Make sure .env.local exists in apps/marketing/");
  process.exit(1);
}

if (process.env.NODE_ENV === "production") {
  console.error("❌ Cannot run seed script in production!");
  process.exit(1);
}

const databaseHost = new URL(process.env.DATABASE_URL).hostname;
if (databaseHost !== "localhost" && databaseHost !== "127.0.0.1") {
  console.error(
    `❌ Refusing to seed ${databaseHost}: seed only a local database.`,
  );
  console.error(
    "   Start one with `docker compose up -d --wait db` (see .claude/docs/setup.md).",
  );
  process.exit(1);
}

const { db } = await import("@/lib/db/index.js");
const { chats, creditPurchases, messages, usageRecords, users } =
  await import("@/lib/db/schema.js");
const { reserveCredits } = await import("@/lib/credit-reservation.js");
const { TIER_CONFIG, EXTRA_CREDITS } = await import("@/lib/pricing.js");
const { eq, inArray } = await import("drizzle-orm");

const DAY_MS = 24 * 60 * 60 * 1000;

const fixtureUsers = {
  free: {
    id: "seed_free",
    email: "free@seed.local",
    tier: "free",
    creditsRemaining: TIER_CONFIG.free.credits,
    creditsIncluded: TIER_CONFIG.free.credits,
    purchasedCredits: 0,
  },
  subscription: {
    id: "seed_subscription",
    email: "subscription@seed.local",
    tier: "pro",
    creditsRemaining: TIER_CONFIG.pro.credits,
    creditsIncluded: TIER_CONFIG.pro.credits,
    purchasedCredits: 0,
    stripeCustomerId: "cus_seed_subscription",
    stripeSubscriptionId: "sub_seed_subscription",
    stripePriceId: TIER_CONFIG.pro.priceId,
    subscriptionStatus: "active",
    billingPeriodStart: new Date(Date.now() - 10 * DAY_MS),
    billingPeriodEnd: new Date(Date.now() + 20 * DAY_MS),
  },
  purchased: {
    id: "seed_purchased",
    email: "purchased@seed.local",
    tier: "free",
    creditsRemaining: TIER_CONFIG.free.credits,
    creditsIncluded: TIER_CONFIG.free.credits,
    purchasedCredits: EXTRA_CREDITS.credits,
  },
} satisfies Record<string, typeof users.$inferInsert>;

const fixtureUserIds = Object.values(fixtureUsers).map((user) => user.id);
const HOLD_CENTS = 50;

async function seedFixtures() {
  await db.delete(users).where(inArray(users.id, fixtureUserIds));
  await db.insert(users).values(Object.values(fixtureUsers));

  await db.insert(creditPurchases).values({
    stripeCheckoutSessionId: "cs_seed_purchased",
    userId: fixtureUsers.purchased.id,
    credits: EXTRA_CREDITS.credits,
  });

  const [chat] = await db
    .insert(chats)
    .values({
      userId: fixtureUsers.subscription.id,
      title: "Seed: a Run with tool calls",
    })
    .returning();
  if (!chat) throw new Error("Chat insert returned no row");

  const runModel = "claude-sonnet-5-5";
  await db.insert(messages).values([
    {
      chatId: chat.id,
      role: "user",
      content: "Find the pricing page and tell me the cheapest plan.",
      model: runModel,
      createdAt: new Date(Date.now() - 60_000),
    },
    {
      chatId: chat.id,
      role: "assistant",
      content: "The cheapest paid plan is Pro.",
      model: runModel,
      inputTokens: 4200,
      outputTokens: 310,
      costCents: 3,
      toolCalls: JSON.stringify([
        {
          type: "tool_use",
          id: "toolu_seed_1",
          name: "take_snapshot",
          input: {},
        },
        {
          type: "tool_use",
          id: "toolu_seed_2",
          name: "navigate",
          input: { url: "https://example.com/pricing" },
        },
      ]),
      createdAt: new Date(Date.now() - 30_000),
    },
  ]);
  await db.insert(usageRecords).values({
    userId: fixtureUsers.subscription.id,
    inputTokens: 4200,
    outputTokens: 310,
    costCents: 3,
    model: runModel,
  });

  const hold = await reserveCredits({
    db,
    userId: fixtureUsers.subscription.id,
    reserveCents: HOLD_CENTS,
  });
  if (!hold) throw new Error("Seed Hold was refused");

  console.log("✅ Fixture users: Free, Subscription and Purchased credits");
  console.log(
    `✅ ${fixtureUsers.subscription.id}: a chat with a Run record, and an open Hold of ${HOLD_CENTS} Credits`,
  );
}

async function getUserId(): Promise<{ id: string; email: string }> {
  if (process.env.SEED_USER_ID && !process.env.SEED_USER_ID.includes("xxx")) {
    const user = await db.query.users.findFirst({
      where: eq(users.id, process.env.SEED_USER_ID),
    });
    if (user) {
      return { id: user.id, email: user.email };
    }
    console.warn(
      `⚠️ SEED_USER_ID ${process.env.SEED_USER_ID} not found, using ${fixtureUsers.free.id}`,
    );
  }
  return { id: fixtureUsers.free.id, email: fixtureUsers.free.email };
}

const qaTemplates = [
  {
    q: "How do I get started with React?",
    a: "Great question! To get started with React, you'll need Node.js installed. Then run `npx create-react-app my-app` to create a new React project. React is a JavaScript library for building user interfaces, particularly single-page applications.",
  },
  {
    q: "What are hooks?",
    a: "Hooks are functions that let you use React features like state and lifecycle methods in functional components. The most common hooks are `useState` for managing state and `useEffect` for side effects like data fetching or subscriptions.",
  },
  {
    q: "Should I use `any` in TypeScript?",
    a: "It's best to avoid `any` in TypeScript as it defeats the purpose of type safety. Instead, use `unknown` for truly unknown types, or define proper interfaces/types. If you must use it temporarily, add a `// @ts-expect-error` comment explaining why.",
  },
  {
    q: "What's the difference between REST and GraphQL?",
    a: "REST uses multiple endpoints with standard HTTP methods (GET, POST, PUT, DELETE), while GraphQL uses a single endpoint where clients specify exactly what data they need. REST can lead to over-fetching or under-fetching, while GraphQL lets clients request precisely the data they need in a single query.",
  },
  {
    q: "When should I use GraphQL?",
    a: "GraphQL is great when you have complex data requirements, multiple client types (web, mobile, etc.) that need different data, or when you want to avoid multiple round trips. However, REST is simpler for basic CRUD operations and has better caching with HTTP.",
  },
  {
    q: "How do I optimize PostgreSQL queries?",
    a: "Key strategies: 1) Add indexes on frequently queried columns, 2) Use EXPLAIN ANALYZE to understand query plans, 3) Avoid N+1 queries with JOINs or batch loading, 4) Use connection pooling, 5) Consider materialized views for complex aggregations.",
  },
  {
    q: "What's the testing pyramid?",
    a: "The testing pyramid suggests having: lots of unit tests (fast, isolated), fewer integration tests (test modules working together), and even fewer E2E tests (slow, brittle). The idea is that unit tests catch most bugs quickly, while E2E tests validate critical user flows.",
  },
  {
    q: "How do I implement authentication?",
    a: "There are several approaches: 1) Session-based auth with cookies, 2) Token-based auth with JWT, 3) OAuth 2.0 for third-party login, 4) Passwordless with magic links or OTP. For SaaS apps, consider using Clerk or Auth0 to handle the complexity.",
  },
  {
    q: "What are React Server Components?",
    a: "React Server Components (RSC) let you write components that render on the server and stream to the client. They can directly access databases and APIs without exposing credentials. Next.js 13+ uses RSC by default in the App Router.",
  },
  {
    q: "How do I handle errors in async/await?",
    a: "Wrap async calls in try/catch blocks. For React, use error boundaries to catch rendering errors. For API routes, return proper HTTP status codes. Consider using libraries like `neverthrow` for functional error handling.",
  },
  {
    q: "What's the difference between SSR and SSG?",
    a: "SSR (Server-Side Rendering) generates HTML on each request. SSG (Static Site Generation) generates HTML at build time. Use SSR for dynamic content, SSG for static pages. Next.js supports both plus ISR (Incremental Static Regeneration).",
  },
  {
    q: "How do I optimize bundle size?",
    a: "Use code splitting with dynamic imports, tree shaking to remove unused code, analyze bundle with webpack-bundle-analyzer, lazy load images and components, and use production builds which minify code automatically.",
  },
  {
    q: "What are Web Vitals?",
    a: "Core Web Vitals are Google's metrics for user experience: LCP (Largest Contentful Paint) measures loading, FID (First Input Delay) measures interactivity, CLS (Cumulative Layout Shift) measures visual stability. Aim for green scores in all three.",
  },
  {
    q: "How do I implement caching?",
    a: "Client-side: use React Query or SWR for data caching. Server-side: use Redis for session/data caching. HTTP: use Cache-Control headers. Database: use query result caching. CDN: cache static assets at the edge.",
  },
  {
    q: "What's the difference between useMemo and useCallback?",
    a: "`useMemo` memoizes a computed value, `useCallback` memoizes a function. Use `useMemo` for expensive calculations, `useCallback` to prevent child re-renders when passing callbacks as props. Both take a dependency array.",
  },
];

function generateLongConversation({
  title,
  messageCount,
}: {
  title: string;
  messageCount: number;
}) {
  const msgs: Array<{ role: "user" | "assistant"; content: string }> = [];
  let qaIndex = 0;

  for (let i = 0; i < messageCount / 2; i++) {
    const qa = qaTemplates[qaIndex % qaTemplates.length];
    if (!qa) {
      throw new Error("qaTemplates is empty");
    }
    msgs.push({ role: "user", content: qa.q });
    msgs.push({ role: "assistant", content: qa.a });
    qaIndex++;
  }

  return { title, messages: msgs };
}

const mockConversations = [
  generateLongConversation({ title: "Building a React App", messageCount: 60 }),
  generateLongConversation({
    title: "TypeScript Best Practices",
    messageCount: 80,
  }),
  generateLongConversation({ title: "API Design Patterns", messageCount: 100 }),
  generateLongConversation({ title: "Database Performance", messageCount: 50 }),
  generateLongConversation({ title: "Testing Strategies", messageCount: 70 }),
];

async function seed() {
  await seedFixtures();
  const { id: seedUserId, email } = await getUserId();

  console.log("🌱 Starting seed...");
  console.log(`📍 User: ${email} (${seedUserId})`);
  console.log("");

  console.log("🧹 Cleaning up existing data...");
  await db.delete(chats).where(eq(chats.userId, seedUserId));

  let totalChats = 0;
  let totalMessages = 0;

  for (const conv of mockConversations) {
    const [chat] = await db
      .insert(chats)
      .values({
        userId: seedUserId,
        title: conv.title,
        updatedAt: new Date(
          Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000,
        ),
      })
      .returning();

    if (!chat) {
      throw new Error("Chat insert returned no row");
    }

    totalChats++;

    for (const msg of conv.messages) {
      await db.insert(messages).values({
        chatId: chat.id,
        role: msg.role,
        content: msg.content,
        model: "claude-sonnet-4-20250514",
        inputTokens:
          msg.role === "user" ? Math.floor(msg.content.length / 4) : 0,
        outputTokens:
          msg.role === "assistant" ? Math.floor(msg.content.length / 4) : 0,
        costCents:
          msg.role === "assistant" ? Math.floor(msg.content.length / 40) : 0,
      });
      totalMessages++;
    }

    console.log(`✅ Created: ${chat.title} (${conv.messages.length} messages)`);
  }

  const additionalTitles = [
    "Docker Containers",
    "CI/CD Pipeline Setup",
    "Authentication Best Practices",
    "Microservices Architecture",
    "WebSocket Implementation",
    "Redis Caching Strategy",
    "Rate Limiting Patterns",
    "OAuth 2.0 Flow",
    "Git Workflow",
    "Code Review Tips",
    "Debugging Techniques",
    "Performance Optimization",
    "Security Headers",
    "CORS Configuration",
    "Environment Variables",
    "Logging Best Practices",
    "Error Handling Patterns",
    "State Management",
    "Component Architecture",
    "API Versioning",
  ];

  for (const title of additionalTitles) {
    await db.insert(chats).values({
      userId: seedUserId,
      title,
      updatedAt: new Date(
        Date.now() - Math.random() * 60 * 24 * 60 * 60 * 1000,
      ),
    });
    totalChats++;
  }

  console.log("");
  console.log("✨ Seed complete!");
  console.log(`📊 Created ${totalChats} chats and ${totalMessages} messages`);
  console.log("");
  console.log("💡 To remove seed data: pnpm db:seed:reset");
}

async function reset() {
  const { id: seedUserId, email } = await getUserId();

  console.log("🧹 Resetting seed data...");
  console.log(`📍 User: ${email} (${seedUserId})`);
  console.log("");

  await db.delete(chats).where(eq(chats.userId, seedUserId));
  await db.delete(users).where(inArray(users.id, fixtureUserIds));

  console.log("✅ Seed data removed");
  console.log("   (Messages were cascade deleted)");
}

const command = process.argv[2];

if (command === "reset") {
  reset()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Reset failed:", err);
      process.exit(1);
    });
} else {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Seed failed:", err);
      process.exit(1);
    });
}
