import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CdpCommander } from "./cdp-commander";
import type { snapshotManager } from "./snapshot-manager";
import { SmartLocator } from "./smart-locator";

const sendCommand = vi.hoisted(() => vi.fn<CdpCommander["sendCommand"]>());
const getNodeByUid = vi.hoisted(() =>
  vi.fn<(typeof snapshotManager)["getNodeByUid"]>(),
);

vi.mock("./cdp-commander", () => ({
  cdpCommander: { sendCommand },
}));

vi.mock("./snapshot-manager", () => ({
  snapshotManager: { getNodeByUid },
}));

type SendCommandCall = Parameters<CdpCommander["sendCommand"]>;

function param(call: SendCommandCall, key: string): unknown {
  const params = call[2];
  return params ? Reflect.get(params, key) : undefined;
}

describe("SmartLocator", () => {
  let smartLocator: SmartLocator;

  beforeEach(() => {
    vi.clearAllMocks();
    smartLocator = new SmartLocator();
  });

  describe("click", () => {
    it("throws if node UID not found in snapshot", async () => {
      getNodeByUid.mockReturnValue(undefined);

      await expect(smartLocator.click(1, "invalid-uid")).rejects.toThrow(
        'Element with UID "invalid-uid" not found',
      );
    });

    it("scrolls element into view before clicking", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          result: { value: { x: 100, y: 200, width: 50, height: 30 } },
        })
        .mockResolvedValueOnce({ result: { value: { isCovered: false } } })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined);

      await smartLocator.click(1, "abc123");

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "DOM.scrollIntoViewIfNeeded",
        expect.objectContaining({ backendNodeId: 42 }),
      );
    });

    it("calculates center point from bounding box", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          result: { value: { x: 100, y: 200, width: 50, height: 30 } },
        })
        .mockResolvedValueOnce({ result: { value: { isCovered: false } } })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined);

      await smartLocator.click(1, "abc123");

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Input.dispatchMouseEvent",
        expect.objectContaining({
          type: "mousePressed",
          x: 125,
          y: 215,
        }),
      );
    });

    it("dispatches mousePressed + mouseReleased to center point", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          result: { value: { x: 100, y: 200, width: 50, height: 30 } },
        })
        .mockResolvedValueOnce({ result: { value: { isCovered: false } } })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined);

      await smartLocator.click(1, "abc123");

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Input.dispatchMouseEvent",
        expect.objectContaining({
          type: "mousePressed",
          button: "left",
          clickCount: 1,
        }),
      );

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Input.dispatchMouseEvent",
        expect.objectContaining({
          type: "mouseReleased",
          button: "left",
          clickCount: 1,
        }),
      );
    });

    it("uses clickCount=2 for double-click", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          result: { value: { x: 100, y: 200, width: 50, height: 30 } },
        })
        .mockResolvedValueOnce({ result: { value: { isCovered: false } } })
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined);

      await smartLocator.click(1, "abc123", true);

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Input.dispatchMouseEvent",
        expect.objectContaining({ clickCount: 2 }),
      );
    });

    it("falls back to synthetic click if bounding box is 0x0", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          result: { value: { x: 0, y: 0, width: 0, height: 0 } },
        })
        .mockResolvedValueOnce(undefined);

      await smartLocator.click(1, "abc123");

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Runtime.evaluate",
        expect.objectContaining({
          expression: expect.stringContaining(".click()"),
        }),
      );
    });

    it("fails when the element is gone from the page", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });
      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ result: { value: null } })
        .mockResolvedValueOnce({ result: { value: false } });

      await expect(smartLocator.click(1, "abc123")).rejects.toThrow(
        'Element with UID "abc123" could not be reached',
      );
    });
  });

  describe("fill", () => {
    it("throws if node UID not found", async () => {
      getNodeByUid.mockReturnValue(undefined);

      await expect(smartLocator.fill(1, "invalid-uid", "text")).rejects.toThrow(
        'Element with UID "invalid-uid" not found',
      );
    });

    it("fails without typing when the element is gone from the page", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "textbox",
        name: "Email",
        backendDOMNodeId: 42,
        children: [],
      });
      sendCommand.mockResolvedValue({ result: { value: false } });

      await expect(smartLocator.fill(1, "abc123", "text")).rejects.toThrow(
        'Element with UID "abc123" could not be reached',
      );

      const sent = sendCommand.mock.calls.map((call) => call[1]);
      expect(sent).not.toContain("Input.insertText");
      expect(sent).not.toContain("Input.dispatchKeyEvent");
    });

    it("focuses element before filling", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "textbox",
        name: "Email",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand.mockResolvedValue(undefined);

      await smartLocator.fill(1, "abc123", "test@example.com");

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Runtime.evaluate",
        expect.objectContaining({
          expression: expect.stringContaining(".focus()"),
        }),
      );
    });

    it("selects all text (Cmd+A or Ctrl+A)", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "textbox",
        name: "Email",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand.mockResolvedValue(undefined);

      await smartLocator.fill(1, "abc123", "text");

      const calls = sendCommand.mock.calls;
      const selectAllCalls = calls.filter(
        (call) =>
          call[1] === "Input.dispatchKeyEvent" && param(call, "key") === "a",
      );

      expect(selectAllCalls.length).toBeGreaterThan(0);
    });

    it("inserts text via Input.insertText", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "textbox",
        name: "Email",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand.mockResolvedValue(undefined);

      await smartLocator.fill(1, "abc123", "test@example.com");

      expect(sendCommand).toHaveBeenCalledWith(1, "Input.insertText", {
        text: "test@example.com",
      });
    });

    it("clears field with Backspace if value is empty string", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "textbox",
        name: "Email",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand.mockResolvedValue(undefined);

      await smartLocator.fill(1, "abc123", "");

      const calls = sendCommand.mock.calls;
      const backspaceCalls = calls.filter(
        (call) =>
          call[1] === "Input.dispatchKeyEvent" &&
          param(call, "key") === "Backspace",
      );

      expect(backspaceCalls.length).toBeGreaterThan(0);
    });

    it("dispatches input and change events after filling", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "textbox",
        name: "Email",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand.mockResolvedValue(undefined);

      await smartLocator.fill(1, "abc123", "text");

      const calls = sendCommand.mock.calls;
      const eventCalls = calls.filter(
        (call) =>
          call[1] === "Runtime.evaluate" &&
          String(param(call, "expression")).includes("dispatchEvent"),
      );

      const [firstEventCall] = eventCalls;
      if (!firstEventCall) throw new Error("no dispatchEvent call was made");
      expect(param(firstEventCall, "expression")).toContain(
        "new Event('input'",
      );
      expect(param(firstEventCall, "expression")).toContain(
        "new Event('change'",
      );
    });
  });

  describe("hover", () => {
    it("throws if bounding box not found", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ result: { value: null } });

      await expect(smartLocator.hover(1, "abc123")).rejects.toThrow(
        "Could not get element bounding box",
      );
    });

    it("dispatches mouseMoved to center point", async () => {
      getNodeByUid.mockReturnValue({
        uid: "abc123",
        role: "button",
        name: "Submit",
        backendDOMNodeId: 42,
        children: [],
      });

      sendCommand
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({
          result: { value: { x: 100, y: 200, width: 50, height: 30 } },
        })
        .mockResolvedValueOnce(undefined);

      await smartLocator.hover(1, "abc123");

      expect(sendCommand).toHaveBeenCalledWith(
        1,
        "Input.dispatchMouseEvent",
        expect.objectContaining({
          type: "mouseMoved",
          x: 125,
          y: 215,
        }),
      );
    });
  });

  describe("pressKey", () => {
    it("converts modifier array to bitfield", async () => {
      sendCommand.mockResolvedValue(undefined);

      await smartLocator.pressKey(1, "a", ["ctrl", "shift"]);

      const calls = sendCommand.mock.calls;
      const keyDownCall = calls.find(
        (call) => param(call, "type") === "keyDown",
      );

      expect(keyDownCall).toBeDefined();
      expect(param(keyDownCall!, "modifiers")).toBe(10);
    });

    it("maps special keys to correct keyCodes", async () => {
      sendCommand.mockResolvedValue(undefined);

      await smartLocator.pressKey(1, "Enter", []);

      const calls = sendCommand.mock.calls;
      const keyDownCall = calls.find(
        (call) => param(call, "type") === "keyDown",
      );

      expect(param(keyDownCall!, "code")).toBe("Enter");
    });

    it("maps single chars to KeyA, Digit0 format", async () => {
      sendCommand.mockResolvedValue(undefined);

      await smartLocator.pressKey(1, "a", []);

      const calls = sendCommand.mock.calls;
      const keyDownCall = calls.find(
        (call) => param(call, "type") === "keyDown",
      );

      expect(param(keyDownCall!, "code")).toBe("KeyA");
    });

    it("dispatches keyDown, char, keyUp", async () => {
      sendCommand.mockResolvedValue(undefined);

      await smartLocator.pressKey(1, "a", []);

      const calls = sendCommand.mock.calls;
      const types = calls
        .filter((call) => call[1] === "Input.dispatchKeyEvent")
        .map((call) => param(call, "type"));

      expect(types).toContain("keyDown");
      expect(types).toContain("char");
      expect(types).toContain("keyUp");
    });
  });
});
