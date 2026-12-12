import vm from "node:vm";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";
import type { AXNode, CdpCommander } from "./cdp-commander";

const enable = vi.hoisted(() => vi.fn<CdpCommander["enable"]>());
const sendCommand = vi.hoisted(() => vi.fn<CdpCommander["sendCommand"]>());

vi.mock("./cdp-commander", () => ({
  cdpCommander: { enable, sendCommand },
}));

global.chrome = {
  tabs: {
    get: vi.fn(),
  },
} as any;

const { snapshotManager } = await import("./snapshot-manager");

type FakeElement = {
  getAttribute?: (name: string) => string | null;
  setAttribute?: (name: string, value: string) => void;
};

const callFunctionOnParams = z.object({
  objectId: z.string(),
  functionDeclaration: z.string(),
  arguments: z.array(z.object({ value: z.unknown() })).default([]),
});

function element(attributes: Record<string, string> = {}): FakeElement {
  const values = new Map(Object.entries(attributes));
  return {
    getAttribute: (name) => values.get(name) ?? null,
    setAttribute: (name, value) => {
      values.set(name, value);
    },
  };
}

function servePage(
  axTree: { nodes: AXNode[] },
  elements: Record<number, FakeElement> = {},
): void {
  sendCommand.mockImplementation(async (_tabId, method, params) => {
    if (method === "Accessibility.getFullAXTree") return axTree;
    if (method === "DOM.resolveNode") {
      const { backendNodeId } = z
        .object({ backendNodeId: z.number() })
        .parse(params);
      elements[backendNodeId] ??= element();
      return { object: { objectId: String(backendNodeId) } };
    }
    if (method === "Runtime.callFunctionOn") {
      const call = callFunctionOnParams.parse(params);
      const target = elements[Number(call.objectId)];
      const run: unknown = vm.runInNewContext(`(${call.functionDeclaration})`);
      if (typeof run !== "function") throw new Error("not a function");
      const value: unknown = Reflect.apply(
        run,
        target,
        call.arguments.map((arg) => arg.value),
      );
      return { result: { value } };
    }
    return undefined;
  });
}

describe("SnapshotManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("takeSnapshot", () => {
    it("enables Accessibility and DOM domains", async () => {
      const mockAxTree = { nodes: [] };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      sendCommand.mockResolvedValue(mockAxTree);

      await snapshotManager.takeSnapshot(1);

      expect(enable).toHaveBeenCalledWith(1, "Accessibility");
      expect(enable).toHaveBeenCalledWith(1, "DOM");
    });

    it("fetches full AX tree", async () => {
      const mockAxTree = { nodes: [] };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      sendCommand.mockResolvedValue(mockAxTree);

      await snapshotManager.takeSnapshot(1);

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Accessibility.getFullAXTree",
      );
    });

    it("filters out ignored nodes", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: true,
            role: { value: "button" },
            backendDOMNodeId: 1,
          },
          {
            nodeId: "2",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 2,
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);

      expect(snapshot.idToNode.size).toBe(1);
    });

    it("filters out nodes without backendDOMNodeId", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "button" },
          },
          {
            nodeId: "2",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 2,
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);

      expect(snapshot.idToNode.size).toBe(1);
    });

    it("includes INTERACTIVE_ROLES", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 1,
            name: { value: "Submit" },
          },
          {
            nodeId: "2",
            ignored: false,
            role: { value: "textbox" },
            backendDOMNodeId: 2,
            name: { value: "Email" },
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);

      expect(snapshot.idToNode.size).toBe(2);
    });

    it("excludes statictext and inlinebox roles", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "StaticText" },
            backendDOMNodeId: 1,
            name: { value: "Some text" },
          },
          {
            nodeId: "2",
            ignored: false,
            role: { value: "InlineBox" },
            backendDOMNodeId: 2,
            name: { value: "Inline" },
          },
          {
            nodeId: "3",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 3,
            name: { value: "Submit" },
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);

      expect(snapshot.idToNode.size).toBe(1);
    });

    it("keeps the uid an element already carries", async () => {
      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);
      servePage(
        {
          nodes: [
            {
              nodeId: "1",
              ignored: false,
              role: { value: "button" },
              backendDOMNodeId: 1,
              name: { value: "Submit" },
            },
          ],
        },
        { 1: element({ "data-prophet-nodeid": "Keep1234" }) },
      );

      const snapshot = await snapshotManager.takeSnapshot(1);

      expect([...snapshot.idToNode.keys()]).toEqual(["Keep1234"]);
    });

    it("writes a new uid onto the element and reuses it on the next snapshot", async () => {
      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);
      const button = element();
      servePage(
        {
          nodes: [
            {
              nodeId: "1",
              ignored: false,
              role: { value: "button" },
              backendDOMNodeId: 1,
              name: { value: "Submit" },
            },
          ],
        },
        { 1: button },
      );

      const first = await snapshotManager.takeSnapshot(1);
      const second = await snapshotManager.takeSnapshot(1);

      const [uid] = first.idToNode.keys();
      expect(uid).toMatch(/^[A-Za-z0-9]{8}$/);
      expect(button.getAttribute?.("data-prophet-nodeid")).toBe(uid);
      expect([...second.idToNode.keys()]).toEqual([uid]);
    });

    it("gives a uid to a node that cannot hold the attribute", async () => {
      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);
      servePage(
        {
          nodes: [
            {
              nodeId: "1",
              ignored: false,
              role: { value: "ListMarker" },
              backendDOMNodeId: 1,
              name: { value: "• " },
            },
          ],
        },
        { 1: {} },
      );

      const snapshot = await snapshotManager.takeSnapshot(1);

      expect(snapshot.idToNode.size).toBe(1);
    });

    it("reads or writes each uid in one call and releases the objects together", async () => {
      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);
      servePage({
        nodes: [1, 2, 3].map((id) => ({
          nodeId: String(id),
          ignored: false,
          role: { value: "button" },
          backendDOMNodeId: id,
          name: { value: `Button ${id}` },
        })),
      });

      await snapshotManager.takeSnapshot(1);

      const methods = sendCommand.mock.calls.map(([, method]) => method);
      expect(methods.filter((m) => m === "DOM.resolveNode")).toHaveLength(3);
      expect(
        methods.filter((m) => m === "Runtime.callFunctionOn"),
      ).toHaveLength(3);
      expect(methods.filter((m) => m === "Runtime.releaseObject")).toEqual([]);
      expect(methods.at(-1)).toBe("Runtime.releaseObjectGroup");
    });

    it("stores snapshot in cache", async () => {
      const mockAxTree = { nodes: [] };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      sendCommand.mockResolvedValue(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);

      const cached = snapshotManager.getSnapshot(1);
      expect(cached).toBe(snapshot);
    });
  });

  describe("getSnapshot", () => {
    it("returns undefined for non-existent snapshot", () => {
      const snapshot = snapshotManager.getSnapshot(999);
      expect(snapshot).toBeUndefined();
    });
  });

  describe("getNodeByUid", () => {
    it("returns node by UID", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 1,
            name: { value: "Submit" },
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);

      const actualUid = Array.from(snapshot.idToNode.keys())[0];

      expect(snapshot.idToNode.size).toBeGreaterThan(0);
      if (actualUid === undefined) throw new Error("snapshot has no nodes");

      const node = snapshotManager.getNodeByUid(1, actualUid);

      expect(node).toBeDefined();
      expect(node?.role).toBe("button");
      expect(node?.name).toBe("Submit");
    });

    it("returns undefined for non-existent UID", () => {
      const node = snapshotManager.getNodeByUid(1, "nonexistent");
      expect(node).toBeUndefined();
    });

    it("returns undefined for non-existent tabId", () => {
      const node = snapshotManager.getNodeByUid(999, "Ab12Cd3E");
      expect(node).toBeUndefined();
    });
  });

  describe("clearSnapshot", () => {
    it("removes snapshot from cache", async () => {
      const mockAxTree = { nodes: [] };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      sendCommand.mockResolvedValue(mockAxTree);

      await snapshotManager.takeSnapshot(1);
      expect(snapshotManager.getSnapshot(1)).toBeDefined();

      snapshotManager.clearSnapshot(1);
      expect(snapshotManager.getSnapshot(1)).toBeUndefined();
    });
  });

  describe("formatSnapshotAsText", () => {
    it("includes page title and URL", async () => {
      const mockAxTree = { nodes: [] };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com/page",
        title: "Example Page",
      } as any);

      sendCommand.mockResolvedValue(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);
      const text = snapshotManager.formatSnapshotAsText(snapshot);

      expect(text).toContain("Page: Example Page");
      expect(text).toContain("URL: https://example.com/page");
    });

    it("includes uid, role, and name", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 1,
            name: { value: "Submit" },
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);
      const text = snapshotManager.formatSnapshotAsText(snapshot);

      expect(text).toMatch(/uid=\w+ button "Submit"/);
    });

    it("includes value if present", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "textbox" },
            backendDOMNodeId: 1,
            name: { value: "Email" },
            value: { value: "test@example.com" },
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);
      const text = snapshotManager.formatSnapshotAsText(snapshot);

      expect(text).toContain('value="test@example.com"');
    });

    it("includes flags: focused, disabled, checked, selected", async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "checkbox" },
            backendDOMNodeId: 1,
            name: { value: "Agree" },
            properties: [
              { name: "checked", value: { value: true } },
              { name: "focused", value: { value: true } },
            ],
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      const snapshot = await snapshotManager.takeSnapshot(1);
      const text = snapshotManager.formatSnapshotAsText(snapshot);

      expect(text).toContain("[focused, checked]");
    });
  });

  describe("searchSnapshot", () => {
    beforeEach(async () => {
      const mockAxTree = {
        nodes: [
          {
            nodeId: "1",
            ignored: false,
            role: { value: "button" },
            backendDOMNodeId: 1,
            name: { value: "Submit Form" },
          },
          {
            nodeId: "2",
            ignored: false,
            role: { value: "textbox" },
            backendDOMNodeId: 2,
            name: { value: "Email Address" },
            value: { value: "user@example.com" },
          },
          {
            nodeId: "3",
            ignored: false,
            role: { value: "link" },
            backendDOMNodeId: 3,
            name: { value: "Contact Us" },
          },
        ] as AXNode[],
      };

      vi.mocked(chrome.tabs.get).mockResolvedValue({
        url: "https://example.com",
        title: "Example",
      } as any);

      servePage(mockAxTree);

      await snapshotManager.takeSnapshot(1);
    });

    it("finds nodes by name (case-insensitive)", () => {
      const results = snapshotManager.searchSnapshot(1, "submit");

      expect(results.length).toBe(1);
      expect(results[0]?.name).toBe("Submit Form");
    });

    it("finds nodes by role", () => {
      const results = snapshotManager.searchSnapshot(1, "textbox");

      expect(results.length).toBe(1);
      expect(results[0]?.role).toBe("textbox");
    });

    it("finds nodes by value", () => {
      const results = snapshotManager.searchSnapshot(1, "example.com");

      expect(results.length).toBe(1);
      expect(results[0]?.value).toContain("example.com");
    });

    it("returns empty array for non-matching query", () => {
      const results = snapshotManager.searchSnapshot(1, "nonexistent");

      expect(results).toEqual([]);
    });

    it("returns empty array for non-existent tabId", () => {
      const results = snapshotManager.searchSnapshot(999, "submit");

      expect(results).toEqual([]);
    });

    it("performs partial matching", () => {
      const results = snapshotManager.searchSnapshot(1, "Contact");

      expect(results.length).toBe(1);
      expect(results[0]?.name).toBe("Contact Us");
    });
  });
});
