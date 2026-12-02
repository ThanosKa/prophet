import { init } from "@sentry/browser";
import {
  EXTENSION_URLS,
  isAutomatedBrowser,
  isNoise,
  isTranslatedPage,
} from "@/lib/error-noise";
import { ERROR_TRACKING } from "@/lib/error-tracking";
import { recoverFromLoadFailure } from "@/lib/stale-build";

let unloading = false;

const tabStorage = {
  getItem: (key: string) => sessionStorage.getItem(key),
  setItem: (key: string, value: string) => sessionStorage.setItem(key, value),
};

function reloadForNewBuild(): void {
  unloading = true;
  location.reload();
}

function recover(reason: unknown): void {
  recoverFromLoadFailure({
    reason,
    storage: tabStorage,
    now: Date.now(),
    reload: reloadForNewBuild,
  });
}

function watchStaleBuild(): void {
  addEventListener("vite:preloadError", (event) => {
    recover("payload" in event ? event.payload : undefined);
  });
  addEventListener("unhandledrejection", (event) => {
    recover(event.reason);
  });
  addEventListener("error", (event) => {
    recover(event.error);
  });
}

function watchUnload(): void {
  const markUnloading = (): void => {
    unloading = true;
  };
  addEventListener("beforeunload", markUnloading);
  addEventListener("pagehide", markUnloading);
  addEventListener("pageshow", () => {
    unloading = false;
  });
}

watchStaleBuild();

if (ERROR_TRACKING.enabled && !isAutomatedBrowser(navigator)) {
  const { beforeSend } = ERROR_TRACKING;
  watchUnload();
  init({
    ...ERROR_TRACKING,
    tracePropagationTargets: [],
    denyUrls: EXTENSION_URLS,
    beforeSend: (event, hint) => {
      const page = {
        unloading,
        translated: isTranslatedPage(document.documentElement),
      };
      if (isNoise({ event, page })) return null;
      return beforeSend ? beforeSend(event, hint) : event;
    },
    integrations: (defaults) =>
      defaults.filter((integration) => integration.name !== "BrowserSession"),
  });
}
