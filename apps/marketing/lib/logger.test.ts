import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

async function workerLogger() {
  vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" });
  vi.resetModules();
  const { logger } = await import("./logger");
  return logger;
}

function consoleSpies() {
  return {
    log: vi.spyOn(console, "log").mockImplementation(() => {}),
    warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
    error: vi.spyOn(console, "error").mockImplementation(() => {}),
  };
}

const loggedLineSchema = z
  .object({ msg: z.string().optional(), error: z.unknown() })
  .passthrough();

function loggedLine(line: unknown) {
  return loggedLineSchema.parse(JSON.parse(String(line)));
}

describe("logger on the Workers runtime", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("writes each log call to the console as one JSON line", async () => {
    const consoleOut = consoleSpies();
    const logger = await workerLogger();

    logger.info({ userId: "user_1" }, "Turn finished");

    expect(consoleOut.log).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(consoleOut.log.mock.calls[0]?.[0]))).toMatchObject(
      {
        level: "info",
        userId: "user_1",
        msg: "Turn finished",
      },
    );
  });

  it("files errors at console error level and warnings at warn level, where Workers Logs can filter them", async () => {
    const consoleOut = consoleSpies();
    const logger = await workerLogger();

    logger.error(
      { userId: "user_1" },
      "Failed to settle credit reservation; hold kept",
    );
    logger.fatal("Worker cannot start");
    logger.warn("Rate limit exceeded for agent chat");

    expect(
      consoleOut.error.mock.calls.map(([line]) => loggedLine(line).msg),
    ).toEqual([
      "Failed to settle credit reservation; hold kept",
      "Worker cannot start",
    ]);
    expect(
      consoleOut.warn.mock.calls.map(([line]) => loggedLine(line).msg),
    ).toEqual(["Rate limit exceeded for agent chat"]);
    expect(consoleOut.log).not.toHaveBeenCalled();
  });
});

describe("logger", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("keeps the message and stack of an Error logged under `error`", async () => {
    const consoleOut = consoleSpies();
    const logger = await workerLogger();

    logger.error(
      {
        error: new Error("No signatures found matching the expected signature"),
      },
      "Webhook signature verification failed",
    );

    const line = loggedLine(consoleOut.error.mock.calls[0]?.[0]);
    expect(line.error).toMatchObject({
      type: "Error",
      message: "No signatures found matching the expected signature",
    });
    expect(line.error).toHaveProperty(
      "stack",
      expect.stringContaining("No signatures found"),
    );
  });

  it("leaves a string logged under `error` as it is", async () => {
    const consoleOut = consoleSpies();
    const logger = await workerLogger();

    logger.error({ error: "connection refused" }, "Agent streaming error");

    expect(loggedLine(consoleOut.error.mock.calls[0]?.[0]).error).toBe(
      "connection refused",
    );
  });
});

describe("logger error tracking", () => {
  afterEach(() => {
    vi.doUnmock("./error-tracking");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("reports error and fatal lines to error tracking, and nothing below them", async () => {
    consoleSpies();
    const reportErrorLog = vi.fn();
    vi.doMock("./error-tracking", () => ({ reportErrorLog }));
    const logger = await workerLogger();
    const error = new Error("connection refused");

    logger.info({ userId: "user_1" }, "Turn finished");
    logger.warn("Rate limit exceeded for agent chat");
    logger.error({ error }, "Failed to fetch chats");
    logger.fatal("Worker cannot start");

    expect(reportErrorLog.mock.calls).toEqual([
      [[{ error }, "Failed to fetch chats"]],
      [["Worker cannot start"]],
    ]);
  });
});
