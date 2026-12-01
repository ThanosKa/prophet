const REQUIRED_PUBLIC_KEYS = [
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_CLERK_SIGN_IN_URL",
  "NEXT_PUBLIC_CLERK_SIGN_UP_URL",
  "NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL",
  "NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL",
] as const;

type BuildEnv = Record<string, string | undefined>;

export function publicBuildEnvProblems(env: BuildEnv): string[] {
  const problems: string[] = REQUIRED_PUBLIC_KEYS.filter(
    (key) => !env[key],
  ).map((key) => `${key} is not set`);
  const clerkKey = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (
    clerkKey &&
    !clerkKey.startsWith("pk_live_") &&
    env.ALLOW_CLERK_TEST_KEY !== "1"
  ) {
    problems.push(
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not a live key (pk_live_...)",
    );
  }
  return problems;
}

export function requirePublicBuildEnv({
  env = process.env,
}: { env?: BuildEnv } = {}): {
  name: string;
  configResolved: (config: {
    command: "build" | "serve";
    mode: string;
  }) => void;
} {
  return {
    name: "prophet:require-public-build-env",
    configResolved(config) {
      if (config.command !== "build" || config.mode !== "production") return;
      const problems = publicBuildEnvProblems(env);
      if (problems.length === 0) return;
      throw new Error(
        `Production build stopped: ${problems.join("; ")}. ` +
          "Put the values in apps/marketing/.env.production.local (see .env.example) and build again.",
      );
    },
  };
}
