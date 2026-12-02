import { describe, expect, it, vi } from "vitest";
import { recoverFromLoadFailure } from "./stale-build";

const KEY = "prophet:stale-build-reload";

const chunkFailure = new TypeError(
  "Failed to fetch dynamically imported module: https://prophetchrome.com/_next/static/chunks/DfWVYgV9.js",
);

function memoryStorage(entries: Record<string, string> = {}) {
  const items = new Map(Object.entries(entries));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

describe("recoverFromLoadFailure", () => {
  it("reloads the page when a script of an old build fails to load, and records when", () => {
    const storage = memoryStorage();
    const reload = vi.fn();

    const reloaded = recoverFromLoadFailure({
      reason: chunkFailure,
      storage,
      now: 1_000_000,
      reload,
    });

    expect(reloaded).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem(KEY)).toBe("1000000");
  });

  it("leaves the page alone on an error that is not a failed script load", () => {
    const storage = memoryStorage();
    const reload = vi.fn();

    const reloaded = recoverFromLoadFailure({
      reason: new TypeError(
        "Cannot read properties of undefined (reading 'id')",
      ),
      storage,
      now: 1_000_000,
      reload,
    });

    expect(reloaded).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(storage.getItem(KEY)).toBeNull();
  });

  it("does not reload again within a minute of the last reload, so a chunk that is really gone still reaches error tracking", () => {
    const storage = memoryStorage({ [KEY]: "1000000" });
    const reload = vi.fn();

    const reloaded = recoverFromLoadFailure({
      reason: chunkFailure,
      storage,
      now: 1_059_999,
      reload,
    });

    expect(reloaded).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(storage.getItem(KEY)).toBe("1000000");
  });

  it("reloads again once a minute has passed since the last reload", () => {
    const storage = memoryStorage({ [KEY]: "1000000" });
    const reload = vi.fn();

    const reloaded = recoverFromLoadFailure({
      reason: chunkFailure,
      storage,
      now: 1_060_000,
      reload,
    });

    expect(reloaded).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(storage.getItem(KEY)).toBe("1060000");
  });

  it("does not reload when the browser blocks storage, since nothing could stop a reload loop", () => {
    const blocked = {
      getItem: (): string | null => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
      setItem: (): void => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    };
    const reload = vi.fn();

    const reloaded = recoverFromLoadFailure({
      reason: chunkFailure,
      storage: blocked,
      now: 1_000_000,
      reload,
    });

    expect(reloaded).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
