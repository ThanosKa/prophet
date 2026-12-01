import { withSentry } from "@sentry/cloudflare";
import handler from "vinext/server/fetch-handler";
import {
  databaseConnectionString,
  openRequestClient,
  type DatabaseEnv,
} from "@/lib/db/client";
import {
  serveWithRequestDb,
  type WaitUntilContext,
} from "@/lib/db/request-scope";
import { ERROR_TRACKING } from "@/lib/error-tracking";
import { withEdgeHeaders } from "./edge-headers";

type WorkerEnv = DatabaseEnv & NonNullable<Parameters<typeof handler.fetch>[1]>;

const worker = {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: WaitUntilContext,
  ): Promise<Response> {
    const response = await serveWithRequestDb({
      ctx,
      openClient: () => openRequestClient(databaseConnectionString(env)),
      handle: async () => handler.fetch(request, env, ctx),
    });
    return withEdgeHeaders({ request, response });
  },
};

const { enabled, ...errorTrackingOptions } = ERROR_TRACKING;

export default enabled
  ? withSentry(() => errorTrackingOptions, worker)
  : worker;
