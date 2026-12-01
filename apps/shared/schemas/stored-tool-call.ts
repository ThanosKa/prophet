import { z } from "zod";

export const storedToolCallSchema = z.object({
  type: z.literal("tool_use"),
  id: z.string(),
  name: z.string(),
  input: z.record(z.unknown()),
  isError: z.boolean().optional(),
});

export type StoredToolCall = z.infer<typeof storedToolCallSchema>;

export function readStoredToolCalls(value: unknown): StoredToolCall[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    const parsed = storedToolCallSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export function parseStoredToolCalls(column: string | null): StoredToolCall[] {
  if (column === null) return [];
  try {
    return readStoredToolCalls(JSON.parse(column));
  } catch {
    return [];
  }
}
