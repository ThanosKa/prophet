import { z } from "zod";
import { runEndSchema, type RunEnd } from "@prophet/shared/schemas/agent";
import { type StoredToolCall } from "@prophet/shared/schemas/stored-tool-call";

export type ReportedUsage = {
  inputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
  outputTokens: number;
  costCents: number;
};

export type ClosingUsage = ReportedUsage & {
  webSearchRequests: number;
  webSearchCostCents: number;
};

export type Citation = { url: string; title: string; citedText: string };

export type TurnFrame =
  | { type: "session_created"; sessionId: string; runId?: string }
  | { type: "content_delta"; delta: string }
  | { type: "thinking_delta"; delta: string }
  | { type: "web_search_start"; toolUseId: string; query: string }
  | {
      type: "web_search_results";
      toolUseId: string;
      sources: Array<{ url: string; title: string; pageAge: string | null }>;
    }
  | { type: "web_search_error"; toolUseId: string; errorCode: string }
  | { type: "metrics_update"; metrics: ReportedUsage }
  | { type: "tool_use"; toolUse: StoredToolCall }
  | { type: "citations"; citations: Citation[] }
  | {
      type: "execution_complete";
      stopReason: string | null;
      finalOutput: string;
      metrics: ClosingUsage;
    }
  | {
      type: "done";
      stopReason: string | null;
      usage: ClosingUsage;
      citations: Citation[];
      contentBlocks: unknown[];
      maxTokensReducedForBalance: boolean;
      runEnd?: RunEnd;
    }
  | {
      type: "error";
      error: string;
      code?: string;
      details?: Record<string, unknown>;
    };

export type FrameOf<T extends TurnFrame["type"]> = Extract<
  TurnFrame,
  { type: T }
>;

export type StreamedToolUse = {
  type?: unknown;
  id: string;
  name: string;
  input: Record<string, unknown>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function isStreamedToolUse(value: unknown): value is StreamedToolUse {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isRecord(value.input)
  );
}

const tolerant = <T extends z.ZodTypeAny>(schema: T) =>
  schema.optional().catch(undefined);

const frame = <const T extends TurnFrame["type"], S extends z.ZodRawShape>({
  type,
  fields,
}: {
  type: T;
  fields: S;
}) => z.object({ type: z.literal(type), ...fields });

const metricsSchema = z.object({
  inputTokens: z.number(),
  cacheCreationInputTokens: z.number().optional(),
  cacheReadInputTokens: z.number().optional(),
  outputTokens: z.number(),
  costCents: z.number().optional(),
  durationMs: z.number().optional(),
  webSearchRequests: z.number().optional(),
  webSearchCostCents: z.number().optional(),
});

const usageSchema = metricsSchema.omit({ durationMs: true });

const readFrameSchema = z.discriminatedUnion("type", [
  frame({
    type: "session_created",
    fields: {
      sessionId: tolerant(z.string()),
      runId: tolerant(z.string().uuid()),
    },
  }),
  frame({ type: "content_delta", fields: { delta: tolerant(z.string()) } }),
  frame({ type: "thinking_delta", fields: { delta: tolerant(z.string()) } }),
  frame({
    type: "tool_use",
    fields: {
      toolUse: z
        .unknown()
        .transform((value) => (isStreamedToolUse(value) ? value : undefined)),
    },
  }),
  frame({
    type: "metrics_update",
    fields: { metrics: tolerant(metricsSchema) },
  }),
  frame({
    type: "execution_complete",
    fields: {
      finalOutput: tolerant(z.string()),
      metrics: tolerant(metricsSchema),
    },
  }),
  frame({
    type: "done",
    fields: {
      stopReason: tolerant(z.string().nullable()),
      usage: tolerant(usageSchema),
      contentBlocks: z
        .unknown()
        .transform((value) => (Array.isArray(value) ? value : undefined)),
      maxTokensReducedForBalance: tolerant(z.boolean()),
      runEnd: tolerant(runEndSchema),
    },
  }),
  frame({
    type: "error",
    fields: {
      error: tolerant(z.string()),
      code: tolerant(z.string()),
      details: z.unknown(),
    },
  }),
]);

export type ReadFrame = z.infer<typeof readFrameSchema>;

function readFrame(payload: string): ReadFrame | null {
  try {
    const parsed = readFrameSchema.safeParse(JSON.parse(payload));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function* readFrames({
  reader,
  signal,
}: {
  reader: ReadableStreamDefaultReader<Uint8Array>;
  signal?: AbortSignal;
}): AsyncGenerator<ReadFrame> {
  const decoder = new TextDecoder();
  let buffer = "";
  let fullyRead = false;

  const cancelBody = () => {
    reader.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancelBody, { once: true });

  try {
    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (signal?.aborted) return;
        throw error;
      }
      const { done, value } = chunk;
      if (done) {
        fullyRead = true;
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = readFrame(line.slice(6));
          if (data) yield data;
        }
      }
    }

    if (buffer.startsWith("data: ")) {
      const data = readFrame(buffer.slice(6));
      if (data) yield data;
    }
  } finally {
    signal?.removeEventListener("abort", cancelBody);
    if (!fullyRead) {
      await reader.cancel().catch(() => {});
    }
    reader.releaseLock();
  }
}
