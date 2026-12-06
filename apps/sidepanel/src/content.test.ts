import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFakeChrome, settle, type FakeChrome } from "./tests/fake-chrome";

const TAB = { tabId: 7 };

function overlayParts() {
  const root = document.getElementById("prophet-agent-overlay")?.shadowRoot;
  return {
    border: root?.querySelector<HTMLElement>(".viewport-border") ?? null,
    stop: root?.querySelector<HTMLButtonElement>(".pause-button") ?? null,
  };
}

async function loadContentScript({ path }: { path: string }) {
  vi.resetModules();
  document.body.innerHTML = "";
  window.history.pushState({}, "", path);
  const fake = createFakeChrome();
  vi.stubGlobal("chrome", fake.chrome);
  await fake.load({ as: TAB, fn: () => import("./content") });
  return fake;
}

const toTab = ({ fake, message }: { fake: FakeChrome; message: unknown }) =>
  fake.run({
    as: "panel",
    fn: () => chrome.tabs.sendMessage(TAB.tabId, message),
  });

describe("content script message listener", () => {
  let fake: FakeChrome;

  beforeEach(async () => {
    fake = await loadContentScript({ path: "/some/page" });
  });

  it("shows the overlay on AGENT_ACTIVE and answers success", async () => {
    expect(await toTab({ fake, message: { type: "AGENT_ACTIVE" } })).toEqual({
      success: true,
    });

    const { border, stop } = overlayParts();
    expect(border?.style.display).toBe("block");
    expect(stop?.style.display).toBe("block");
    expect(stop?.textContent).toBe("Stop");
  });

  it("hides the overlay on AGENT_INACTIVE and answers success", async () => {
    await toTab({ fake, message: { type: "AGENT_ACTIVE" } });

    expect(await toTab({ fake, message: { type: "AGENT_INACTIVE" } })).toEqual({
      success: true,
    });

    const { border, stop } = overlayParts();
    expect(border?.style.display).toBe("none");
    expect(stop?.style.display).toBe("none");
  });

  it("answers AGENT_INACTIVE without building an overlay that was never shown", async () => {
    expect(await toTab({ fake, message: { type: "AGENT_INACTIVE" } })).toEqual({
      success: true,
    });
    expect(document.getElementById("prophet-agent-overlay")).toBeNull();
  });

  it("sends AGENT_ABORT to the extension and hides the overlay when Stop is clicked", async () => {
    const background = fake.listen({ as: "background" });
    const panel = fake.listen({ as: "panel" });
    await toTab({ fake, message: { type: "AGENT_ACTIVE" } });

    fake.run({ as: TAB, fn: () => overlayParts().stop?.click() });
    await settle();

    expect(background).toEqual([{ type: "AGENT_ABORT" }]);
    expect(panel).toEqual([{ type: "AGENT_ABORT" }]);
    expect(overlayParts().border?.style.display).toBe("none");
    expect(overlayParts().stop?.style.display).toBe("none");
  });

  it("answers nothing to messages it does not handle", async () => {
    for (const message of [
      { type: "ANALYZE_PAGE_SOMETIME" },
      { type: "EXECUTE_TOOL" },
      { type: "SIGN_OUT" },
      null,
    ]) {
      expect(await toTab({ fake, message })).toBeUndefined();
    }
    expect(document.getElementById("prophet-agent-overlay")).toBeNull();
  });

  it("does not wire the Open Prophet button outside /auth-success", async () => {
    const background = fake.listen({ as: "background" });
    const button = document.createElement("button");
    button.setAttribute("data-open-prophet", "");
    document.body.appendChild(button);
    await settle();

    fake.run({ as: TAB, fn: () => button.click() });

    expect(background).toEqual([]);
  });
});

describe("content script on /auth-success", () => {
  it("sends OPEN_SIDE_PANEL when the Open Prophet button is clicked", async () => {
    vi.resetModules();
    document.body.innerHTML = '<button data-open-prophet="">Open</button>';
    window.history.pushState({}, "", "/auth-success");
    const fake = createFakeChrome();
    vi.stubGlobal("chrome", fake.chrome);
    const background = fake.listen({ as: "background" });
    await fake.load({ as: TAB, fn: () => import("./content") });

    fake.run({
      as: TAB,
      fn: () =>
        document
          .querySelector<HTMLButtonElement>("[data-open-prophet]")
          ?.click(),
    });
    await settle();

    expect(background).toEqual([{ type: "OPEN_SIDE_PANEL" }]);
    expect(fake.sent).toContainEqual({
      from: TAB,
      to: "runtime",
      message: { type: "OPEN_SIDE_PANEL" },
    });
  });

  it("wires a button that appears after the page loads", async () => {
    const fake = await loadContentScript({ path: "/auth-success" });
    const background = fake.listen({ as: "background" });

    const button = document.createElement("button");
    button.setAttribute("data-open-prophet", "");
    document.body.appendChild(button);
    await settle();
    fake.run({ as: TAB, fn: () => button.click() });
    await settle();

    expect(background).toEqual([{ type: "OPEN_SIDE_PANEL" }]);
  });
});
