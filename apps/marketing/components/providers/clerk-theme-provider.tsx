"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import { useTheme } from "next-themes";
import { ReactNode } from "react";
import { useMounted } from "@/hooks/use-mounted";

export function ClerkThemeProvider({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const mounted = useMounted();

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <ClerkProvider
      appearance={{
        theme: isDark ? dark : undefined,
      }}
    >
      {children}
    </ClerkProvider>
  );
}
