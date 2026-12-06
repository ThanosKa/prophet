import { sendToTab } from "@/lib/extension-messages";

export type TabOverlay = {
  release: () => void;
  end: () => void;
};

const activeTabId = () =>
  chrome.tabs
    .query({ active: true, currentWindow: true })
    .then(([tab]) => tab?.id);

const hideOn = (tabId: number) => {
  sendToTab({ tabId, message: { type: "AGENT_INACTIVE" } }).catch(() => {});
};

const showOn = (tabId: number) => {
  sendToTab({ tabId, message: { type: "AGENT_ACTIVE" } }).catch(() => {
    setTimeout(() => {
      sendToTab({ tabId, message: { type: "AGENT_ACTIVE" } }).catch(() => {});
    }, 250);
  });
};

export function showTabOverlay(): TabOverlay {
  let tabId: number | undefined;
  let released = false;

  const onUpdated = (
    updatedTabId: number,
    changeInfo: chrome.tabs.OnUpdatedInfo,
  ) => {
    if (updatedTabId === tabId && changeInfo.status === "complete") {
      showOn(updatedTabId);
    }
  };

  const onActivated = (activeInfo: chrome.tabs.OnActivatedInfo) => {
    const previous = tabId;
    tabId = activeInfo.tabId;
    if (previous && previous !== activeInfo.tabId) hideOn(previous);
    showOn(activeInfo.tabId);
  };

  void activeTabId().then((id) => {
    if (released || !id) return;
    tabId = id;
    showOn(id);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onActivated.addListener(onActivated);
  });

  const release = () => {
    released = true;
    chrome.tabs.onUpdated.removeListener(onUpdated);
    chrome.tabs.onActivated.removeListener(onActivated);
  };

  return {
    release,
    end: () => {
      release();
      if (tabId) {
        hideOn(tabId);
        return;
      }
      void activeTabId().then((id) => {
        if (id) hideOn(id);
      });
    },
  };
}
