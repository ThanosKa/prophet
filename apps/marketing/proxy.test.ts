import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
import { NextFetchEvent } from "next/dist/server/web/spec-extension/fetch-event";
import { matchConfigPattern } from "vinext/config/config-matchers";

vi.mock("@clerk/nextjs/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@clerk/nextjs/server")>();
  return {
    ...actual,
    clerkMiddleware:
      (
        handler: (
          auth: () => Promise<{ userId: null }>,
          req: NextRequest,
        ) => unknown,
      ) =>
      (req: NextRequest) =>
        handler(() => Promise.resolve({ userId: null }), req),
  };
});

const { default: proxy, config } = await import("./proxy");

const APP_DIR = path.resolve(import.meta.dirname, "app");
const READS_SESSION = /\b(auth|currentUser|ensureDbUser)\(/;

function runsProxy(pathname: string): boolean {
  return config.matcher.some(
    (pattern) => matchConfigPattern(pathname, pattern) !== null,
  );
}

function urlOf(file: string): string {
  const segments = path
    .relative(APP_DIR, path.dirname(file))
    .split(path.sep)
    .filter((segment) => segment && !/^\(.*\)$/.test(segment))
    .map((segment) => segment.replace(/^\[+\.*([^\]]+)\]+$/, "$1"));
  return `/${segments.join("/")}`;
}

function sessionReadingRoutes(): string[] {
  return readdirSync(APP_DIR, { recursive: true })
    .map(String)
    .filter((file) => /(^|\/)(page|layout|route)\.tsx?$/.test(file))
    .map((file) => path.join(APP_DIR, file))
    .filter((file) => READS_SESSION.test(readFileSync(file, "utf8")))
    .map(urlOf);
}

describe("proxy matcher", () => {
  it("runs Clerk on every route whose server code reads the session", () => {
    const routes = sessionReadingRoutes();
    expect(routes).toEqual(
      expect.arrayContaining(["/account", "/auth-success", "/api/agent/chat"]),
    );
    for (const route of routes) expect(runsProxy(route), route).toBe(true);
  });

  it("runs on the account, sign-in, sign-up and API routes", () => {
    for (const pathname of [
      "/account",
      "/account/billing",
      "/auth-success",
      "/sign-in",
      "/sign-in/sso-callback",
      "/sign-up",
      "/sign-up/verify-email-address",
      "/api/agent/chat",
      "/api/stripe/webhook",
      "/api/webhooks/clerk",
    ])
      expect(runsProxy(pathname), pathname).toBe(true);
  });

  it("skips the marketing pages, so they can be served prerendered", () => {
    for (const pathname of [
      "/",
      "/pricing",
      "/blog",
      "/blog/some-post",
      "/compare/claude-in-chrome",
      "/faq",
      "/tools/ai-model-comparison",
      "/privacy",
      "/accounts",
    ])
      expect(runsProxy(pathname), pathname).toBe(false);
  });
});

describe("proxy (Clerk middleware)", () => {
  it("answers signed-out API calls with a sign-in-again message the extension can show as is", async () => {
    const request = new NextRequest("http://localhost:3000/api/agent/chat", {
      method: "POST",
    });

    const response = await proxy(
      request,
      new NextFetchEvent({ request, page: "/", context: undefined }),
    );

    expect(response?.status).toBe(401);
    expect(await response?.json()).toEqual({
      error: "Your session has expired. Please sign out and sign in again.",
      code: "UNAUTHORIZED",
    });
  });
});
