import { z } from "zod";
import { userSchema } from "@prophet/shared/schemas";
import type { User } from "@prophet/shared/types";

const userResponseSchema = z.object({ data: userSchema.optional() });

export async function fetchAccountUser(): Promise<User | null> {
  const res = await fetch("/api/auth/user");
  const body: unknown = await res.json();
  const parsed = userResponseSchema.safeParse(body);
  return parsed.success ? (parsed.data.data ?? null) : null;
}
