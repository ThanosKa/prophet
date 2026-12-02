import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "prophet-marketing",
    entrypoint: "./worker/index.ts",
    domains: ["prophetchrome.com"],
    workersDev: true,
    compatibilityDate: "2026-11-07",
    compatibilityFlags: ["nodejs_compat", "enable_request_signal"],
    observability: {
      enabled: true,
      logs: { enabled: true, destinations: ["betterstack-prophet"] },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      HYPERDRIVE: bindings.hyperdrive({
        id: "9840e527d3db42df9022a7a8e1f580b6",
        dev: { connectionString: "postgresql://ci:ci@localhost:5432/ci" },
      }),
      ANTHROPIC_API_KEY: bindings.secret(),
      CLERK_SECRET_KEY: bindings.secret(),
      CLERK_WEBHOOK_SECRET: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
      STRIPE_PRICE_EXTRA_CREDITS: bindings.secret(),
      STRIPE_PRICE_PREMIUM: bindings.secret(),
      STRIPE_PRICE_PRO: bindings.secret(),
      STRIPE_PRICE_ULTRA: bindings.secret(),
      STRIPE_SECRET_KEY: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      UPSTASH_REDIS_REST_TOKEN: bindings.secret(),
      UPSTASH_REDIS_REST_URL: bindings.secret(),
    },
  }),
});
