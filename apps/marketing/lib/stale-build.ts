import { isLoadFailure } from "./error-noise";

const LAST_RELOAD_KEY = "prophet:stale-build-reload";
const RELOAD_GUARD_MS = 60_000;

type ReloadStorage = Pick<Storage, "getItem" | "setItem">;

function claimReload({
  storage,
  now,
}: {
  storage: ReloadStorage;
  now: number;
}): boolean {
  try {
    const lastReload = Number(storage.getItem(LAST_RELOAD_KEY));
    if (now - lastReload < RELOAD_GUARD_MS) return false;
    storage.setItem(LAST_RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

export function recoverFromLoadFailure({
  reason,
  storage,
  now,
  reload,
}: {
  reason: unknown;
  storage: ReloadStorage;
  now: number;
  reload: () => void;
}): boolean {
  if (!(reason instanceof Error)) return false;
  if (!isLoadFailure(`${reason.name}: ${reason.message}`)) return false;
  if (!claimReload({ storage, now })) return false;
  reload();
  return true;
}
