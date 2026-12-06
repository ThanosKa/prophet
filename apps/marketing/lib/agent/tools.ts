import type { Tool } from "@anthropic-ai/sdk/resources/messages";
import { z } from "zod/v4";
import { TOOL_CATALOGUE } from "@prophet/shared/schemas/tool-catalogue";

const PROPERTY_KEYS = ["type", "enum", "description"] as const;

function propertySchema(schema: z.core.JSONSchema._JSONSchema) {
  if (typeof schema === "boolean") return schema;
  return Object.fromEntries(
    PROPERTY_KEYS.flatMap((key) =>
      schema[key] === undefined ? [] : [[key, schema[key]]],
    ),
  );
}

function inputSchema(input: z.ZodObject): Tool["input_schema"] {
  const json = z.toJSONSchema(input, { io: "input" });
  return {
    type: "object",
    properties: Object.fromEntries(
      Object.entries(json.properties ?? {}).map(([key, schema]) => [
        key,
        propertySchema(schema),
      ]),
    ),
    required: json.required ?? [],
  };
}

export const AGENT_TOOLS: Tool[] = Object.entries(TOOL_CATALOGUE).map(
  ([name, { description, input }]) => ({
    name,
    description,
    input_schema: inputSchema(input),
  }),
);
