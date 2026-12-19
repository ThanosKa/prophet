import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { error, SESSION_EXPIRED_MESSAGE } from "@/types";

const isPublicRoute = createRouteMatcher([
  "/api/webhooks/clerk(.*)",
  "/api/stripe/webhook",
  "/api/agent/chat/dev",
]);

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) {
    return NextResponse.next();
  }

  if (req.nextUrl.pathname.startsWith("/api/")) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        error({ message: SESSION_EXPIRED_MESSAGE, code: "UNAUTHORIZED" }),
        { status: 401 },
      );
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/account/:path*",
    "/auth-success",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/(api|trpc)(.*)",
  ],
};
