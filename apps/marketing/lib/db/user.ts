"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { users, type User } from "@/lib/db/schema";
import { logger } from "@/lib/logger";
import { grantFreeCredits } from "@/lib/credit-grants";
import { eq } from "drizzle-orm";

export async function ensureDbUser() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (user) {
    return user;
  }

  const client = await clerkClient();
  const clerkUser = await client.users.getUser(userId);

  const email = clerkUser.emailAddresses[0]?.emailAddress;
  if (!email) {
    throw new Error("Email not found in Clerk");
  }

  const profile = {
    email,
    firstName: clerkUser.firstName,
    lastName: clerkUser.lastName,
    profileImageUrl: clerkUser.imageUrl,
  };
  const syncedUser =
    (await grantFreeCredits({ id: userId, ...profile })) ??
    (await refreshProfile({ userId, profile }));

  logger.info({ userId }, "User synced to database via ensureDbUser");
  return syncedUser;
}

async function refreshProfile({
  userId,
  profile,
}: {
  userId: string;
  profile: Pick<User, "email" | "firstName" | "lastName" | "profileImageUrl">;
}): Promise<User> {
  const [refreshed] = await db
    .update(users)
    .set({ ...profile, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning();
  if (!refreshed) {
    throw new Error("User upsert returned no row");
  }
  return refreshed;
}
