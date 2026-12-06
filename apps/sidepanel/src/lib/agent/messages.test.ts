import { describe, expect, it } from "vitest";
import { isExecuteToolRequest } from "./messages";

describe("background message guards", () => {
  it("accepts a full EXECUTE_TOOL request", () => {
    expect(
      isExecuteToolRequest({
        type: "EXECUTE_TOOL",
        toolName: "click_element",
        toolInput: { ref: "e1" },
        requestId: "req-1",
      }),
    ).toBe(true);
  });

  it("rejects an EXECUTE_TOOL request missing its fields", () => {
    expect(isExecuteToolRequest({ type: "EXECUTE_TOOL" })).toBe(false);
    expect(
      isExecuteToolRequest({
        type: "EXECUTE_TOOL",
        toolName: "x",
        toolInput: null,
        requestId: "r",
      }),
    ).toBe(false);
    expect(
      isExecuteToolRequest({
        type: "EXECUTE_TOOL",
        toolName: "x",
        toolInput: {},
        requestId: 3,
      }),
    ).toBe(false);
  });

  it("rejects non-objects and other message types", () => {
    expect(isExecuteToolRequest(null)).toBe(false);
    expect(isExecuteToolRequest("EXECUTE_TOOL")).toBe(false);
    expect(isExecuteToolRequest({ type: "GET_AUTH_TOKEN" })).toBe(false);
  });
});
