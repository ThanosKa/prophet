import { describe, expect, it } from "vitest";
import { parseExtensionMessage } from "./extension-messages";

describe("parseExtensionMessage", () => {
  it("accepts a full EXECUTE_TOOL request", () => {
    expect(
      parseExtensionMessage({
        type: "EXECUTE_TOOL",
        toolName: "click_element",
        toolInput: { ref: "e1" },
        requestId: "req-1",
      }),
    ).toEqual({
      type: "EXECUTE_TOOL",
      toolName: "click_element",
      toolInput: { ref: "e1" },
      requestId: "req-1",
    });
  });

  it("rejects an EXECUTE_TOOL request missing its fields", () => {
    expect(parseExtensionMessage({ type: "EXECUTE_TOOL" })).toBeUndefined();
    expect(
      parseExtensionMessage({
        type: "EXECUTE_TOOL",
        toolName: "x",
        toolInput: null,
        requestId: "r",
      }),
    ).toBeUndefined();
    expect(
      parseExtensionMessage({
        type: "EXECUTE_TOOL",
        toolName: "x",
        toolInput: {},
        requestId: 3,
      }),
    ).toBeUndefined();
  });

  it("accepts the field-less messages by type alone", () => {
    for (const type of [
      "GET_AUTH_TOKEN",
      "AGENT_ABORT",
      "AGENT_ACTIVE",
      "AGENT_INACTIVE",
      "SIGN_OUT",
      "OPEN_SIDE_PANEL",
    ]) {
      expect(parseExtensionMessage({ type, extra: 1 })).toEqual({ type });
    }
  });

  it("rejects non-objects and unknown types", () => {
    expect(parseExtensionMessage(null)).toBeUndefined();
    expect(parseExtensionMessage("EXECUTE_TOOL")).toBeUndefined();
    expect(parseExtensionMessage({})).toBeUndefined();
    expect(parseExtensionMessage({ type: "GET_AGENT_STATE" })).toBeUndefined();
    expect(parseExtensionMessage({ type: "toString" })).toBeUndefined();
  });
});
