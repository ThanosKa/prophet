import { z } from "zod";
import { cdpCommander } from "./cdp-commander";
import { evaluateResultSchema } from "./cdp-results";
import { snapshotManager } from "./snapshot-manager";
import { tryFillEditor } from "./editor-detector";
import { type BoundingBox } from "./types";
import { logger } from "@/lib/logger";

const UID_ATTRIBUTE = "data-prophet-nodeid";

const coverCheckSchema = z.object({
  isCovered: z.boolean(),
  coveredBy: z.string().optional(),
});
const boundingBoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

const elementReachedSchema = z.object({
  result: z.object({ value: z.boolean() }),
});

function assertElementReached({
  uid,
  evaluated,
}: {
  uid: string;
  evaluated: unknown;
}): void {
  const reached = elementReachedSchema.safeParse(evaluated);
  if (!reached.success || reached.data.result.value) return;
  throw new Error(
    `Element with UID "${uid}" could not be reached, so nothing was done. It may have been removed from the page, or sit inside a frame or component this tool cannot reach. Call take_snapshot again to see the current page.`,
  );
}

export class SmartLocator {
  async click(
    tabId: number,
    uid: string,
    doubleClick: boolean = false,
  ): Promise<void> {
    const node = snapshotManager.getNodeByUid(tabId, uid);
    if (!node) {
      throw new Error(
        `Element with UID "${uid}" not found. The page may have changed - call take_snapshot again.`,
      );
    }

    await this.scrollIntoView(tabId, uid);

    const box = await this.getBoundingBox(tabId, uid);

    if (!box || box.width === 0 || box.height === 0) {
      await this.syntheticClick(tabId, uid, doubleClick);
      return;
    }

    const centerX = box.x + box.width / 2;
    const centerY = box.y + box.height / 2;

    const isCovered = await this.isElementCovered(tabId, uid, centerX, centerY);

    if (isCovered) {
      logger.warn(
        "SmartLocator",
        "Element covered by overlay, using DOM click fallback",
      );
      await this.syntheticClick(tabId, uid, doubleClick);
      return;
    }

    const clickCount = doubleClick ? 2 : 1;

    await cdpCommander.sendCommand(tabId, "Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: centerX,
      y: centerY,
      button: "left",
      clickCount,
    });

    await new Promise((r) => setTimeout(r, 50));

    await cdpCommander.sendCommand(tabId, "Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: centerX,
      y: centerY,
      button: "left",
      clickCount,
    });
  }

  private async isElementCovered(
    tabId: number,
    uid: string,
    x: number,
    y: number,
  ): Promise<boolean> {
    try {
      const result = evaluateResultSchema.parse(
        await cdpCommander.sendCommand(tabId, "Runtime.evaluate", {
          expression: `
          (function() {
            const target = document.querySelector('[${UID_ATTRIBUTE}="${uid}"]');
            if (!target) return { isCovered: false, reason: 'target_not_found' };
            
            const topElement = document.elementFromPoint(${x}, ${y});
            if (!topElement) return { isCovered: false, reason: 'no_element_at_point' };
            
            // Check if topElement is the target or a descendant of target
            if (topElement === target) return { isCovered: false };
            if (target.contains(topElement)) return { isCovered: false };
            
            // Check if target contains the topElement (topElement is inside target)
            if (topElement.contains(target)) return { isCovered: false };
            
            // Element is covered by something else
            return { 
              isCovered: true, 
              coveredBy: topElement.tagName,
              coveredByClass: topElement.className
            };
          })()
        `,
          returnByValue: true,
        }),
      );

      if (result.exceptionDetails) {
        return false;
      }

      const value = coverCheckSchema.safeParse(result.result.value);
      if (!value.success) return false;

      if (value.data.isCovered && value.data.coveredBy) {
        logger.warn(
          "SmartLocator",
          `Element covered by <${value.data.coveredBy}>`,
        );
      }

      return value.data.isCovered;
    } catch {
      return false;
    }
  }

  async fill(tabId: number, uid: string, value: string): Promise<void> {
    const node = snapshotManager.getNodeByUid(tabId, uid);
    if (!node) {
      throw new Error(
        `Element with UID "${uid}" not found. The page may have changed - call take_snapshot again.`,
      );
    }

    await this.scrollIntoView(tabId, uid);

    const filledViaEditor = await tryFillEditor({ tabId, uid, value });
    if (filledViaEditor) {
      logger.log("SmartLocator", "Filled via editor API");
      await this.dispatchInputEvents(tabId, uid, value);
      return;
    }

    await this.focusElement(tabId, uid);
    await this.selectAll(tabId);

    if (value) {
      await cdpCommander.sendCommand(tabId, "Input.insertText", {
        text: value,
      });
    } else {
      await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "Backspace",
        code: "Backspace",
      });
      await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Backspace",
        code: "Backspace",
      });
    }

    await this.dispatchInputEvents(tabId, uid, value);
  }

  async hover(tabId: number, uid: string): Promise<void> {
    const node = snapshotManager.getNodeByUid(tabId, uid);
    if (!node) {
      throw new Error(
        `Element with UID "${uid}" not found. The page may have changed - call take_snapshot again.`,
      );
    }

    await this.scrollIntoView(tabId, uid);

    const box = await this.getBoundingBox(tabId, uid);

    if (!box) {
      throw new Error("Could not get element bounding box");
    }

    const centerX = box.x + box.width / 2;
    const centerY = box.y + box.height / 2;

    await cdpCommander.sendCommand(tabId, "Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: centerX,
      y: centerY,
    });
  }

  async pressKey(
    tabId: number,
    key: string,
    modifiers: Array<"ctrl" | "alt" | "shift" | "meta"> = [],
  ): Promise<void> {
    let modifierFlags = 0;
    if (modifiers.includes("alt")) modifierFlags |= 1;
    if (modifiers.includes("ctrl")) modifierFlags |= 2;
    if (modifiers.includes("meta")) modifierFlags |= 4;
    if (modifiers.includes("shift")) modifierFlags |= 8;

    const keyCode = this.getKeyCode(key);
    const virtualKeyCode = this.getVirtualKeyCode(key);

    await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code: keyCode,
      modifiers: modifierFlags,
      windowsVirtualKeyCode: virtualKeyCode,
      nativeVirtualKeyCode: virtualKeyCode,
    });

    if (key.length === 1 && modifierFlags === 0) {
      await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
        type: "char",
        text: key,
        key,
        code: keyCode,
      });
    }

    await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code: keyCode,
      modifiers: modifierFlags,
      windowsVirtualKeyCode: virtualKeyCode,
      nativeVirtualKeyCode: virtualKeyCode,
    });
  }

  private async scrollIntoView(tabId: number, uid: string): Promise<void> {
    const node = snapshotManager.getNodeByUid(tabId, uid);
    if (!node?.backendDOMNodeId) return;

    try {
      await cdpCommander.sendCommand(tabId, "DOM.scrollIntoViewIfNeeded", {
        backendNodeId: node.backendDOMNodeId,
      });
    } catch {
      await cdpCommander.sendCommand(tabId, "Runtime.evaluate", {
        expression: `
          (function() {
            const el = document.querySelector('[${UID_ATTRIBUTE}="${uid}"]');
            if (el) {
              el.scrollIntoView({ behavior: 'instant', block: 'center' });
            }
          })()
        `,
        awaitPromise: false,
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  private async getBoundingBox(
    tabId: number,
    uid: string,
  ): Promise<BoundingBox | null> {
    const result = evaluateResultSchema.parse(
      await cdpCommander.sendCommand(tabId, "Runtime.evaluate", {
        expression: `
        (function() {
          const el = document.querySelector('[${UID_ATTRIBUTE}="${uid}"]');
          if (!el) return null;
          const rect = el.getBoundingClientRect();
          return {
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height
          };
        })()
      `,
        returnByValue: true,
      }),
    );

    if (result.exceptionDetails || !result.result.value) {
      return null;
    }

    const box = boundingBoxSchema.safeParse(result.result.value);
    return box.success ? box.data : null;
  }

  private async focusElement(tabId: number, uid: string): Promise<void> {
    const evaluated = await cdpCommander.sendCommand(
      tabId,
      "Runtime.evaluate",
      {
        expression: `
        (function() {
          const el = document.querySelector('[${UID_ATTRIBUTE}="${uid}"]');
          if (!el) return false;

          el.focus();
          return true;
        })()
      `,
        awaitPromise: false,
        returnByValue: true,
      },
    );
    assertElementReached({ uid, evaluated });

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  private async selectAll(tabId: number): Promise<void> {
    const isMac = navigator.platform.toLowerCase().includes("mac");
    const modifier = isMac ? 4 : 2;

    await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "a",
      code: "KeyA",
      modifiers: modifier,
    });

    await cdpCommander.sendCommand(tabId, "Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "a",
      code: "KeyA",
      modifiers: modifier,
    });
  }

  private async dispatchInputEvents(
    tabId: number,
    uid: string,
    _value: string,
  ): Promise<void> {
    await cdpCommander.sendCommand(tabId, "Runtime.evaluate", {
      expression: `
        (function() {
          const el = document.querySelector('[${UID_ATTRIBUTE}="${uid}"]');
          if (!el) return;

          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        })()
      `,
      awaitPromise: false,
    });
  }

  private async syntheticClick(
    tabId: number,
    uid: string,
    doubleClick: boolean,
  ): Promise<void> {
    const evaluated = await cdpCommander.sendCommand(
      tabId,
      "Runtime.evaluate",
      {
        expression: `
        (function() {
          const el = document.querySelector('[${UID_ATTRIBUTE}="${uid}"]');
          if (!el) return false;

          el.click();
          ${doubleClick ? 'el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));' : ""}
          return true;
        })()
      `,
        awaitPromise: false,
        returnByValue: true,
      },
    );
    assertElementReached({ uid, evaluated });
  }

  private getKeyCode(key: string): string {
    const keyMap: Record<string, string> = {
      Enter: "Enter",
      Tab: "Tab",
      Escape: "Escape",
      Backspace: "Backspace",
      Delete: "Delete",
      ArrowUp: "ArrowUp",
      ArrowDown: "ArrowDown",
      ArrowLeft: "ArrowLeft",
      ArrowRight: "ArrowRight",
      Home: "Home",
      End: "End",
      PageUp: "PageUp",
      PageDown: "PageDown",
      Space: "Space",
      " ": "Space",
    };

    if (keyMap[key]) {
      return keyMap[key];
    }

    if (key.length === 1) {
      const code = key.toUpperCase();
      if (code >= "A" && code <= "Z") {
        return `Key${code}`;
      }
      if (code >= "0" && code <= "9") {
        return `Digit${code}`;
      }
    }

    return key;
  }

  private getVirtualKeyCode(key: string): number {
    const virtualKeyMap: Record<string, number> = {
      Enter: 13,
      Tab: 9,
      Escape: 27,
      Backspace: 8,
      Delete: 46,
      ArrowUp: 38,
      ArrowDown: 40,
      ArrowLeft: 37,
      ArrowRight: 39,
      Home: 36,
      End: 35,
      PageUp: 33,
      PageDown: 34,
      Space: 32,
      " ": 32,
    };

    if (virtualKeyMap[key] !== undefined) {
      return virtualKeyMap[key];
    }

    if (key.length === 1) {
      const code = key.toUpperCase();
      if (code >= "A" && code <= "Z") {
        return code.charCodeAt(0);
      }
      if (code >= "0" && code <= "9") {
        return code.charCodeAt(0);
      }
    }

    return 0;
  }
}

export const smartLocator = new SmartLocator();
