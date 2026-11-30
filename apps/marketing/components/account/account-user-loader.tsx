"use client";

import { useMountEffect } from "@/hooks/use-mount-effect";
import { fetchAccountUser } from "@/lib/fetch-account-user";
import type { User } from "@prophet/shared/types";

export function AccountUserLoader({
  onLoaded,
}: {
  onLoaded: (user: User) => void;
}) {
  useMountEffect(() => {
    fetchAccountUser()
      .then((user) => {
        if (user) onLoaded(user);
      })
      .catch(() => undefined);
  });
  return null;
}
