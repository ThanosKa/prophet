import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import type { MessageParam } from "@anthropic-ai/sdk/resources/messages";
import { db } from "@/lib/db";
import { keepRequestOpenUntil } from "@/lib/db/request-scope";
import { messages } from "@/lib/db/schema";
import { anthropic } from "@/lib/anthropic";
import { AGENT_TOOLS } from "@/lib/agent/tools";
import { AGENT_SYSTEM_PROMPT } from "@/lib/agent/system-prompt";
import {
  buildAgentTools,
  AGENT_TURN_MAX_TOKENS,
  buildOutputConfig,
  buildThinkingConfig,
  shouldUseWebSearch,
} from "@/lib/agent/web-search";
import { estimateInputTokens } from "@/lib/credit-hold";
import { parseJsonBody, readBodyWithinLimit } from "@/lib/request-body";
import type { PartialTurn, TurnBilling } from "@/lib/turn-billing";
import {
  AGENT_ERROR_CODES,
  AGENT_SIZE_LIMITS,
  agentChatRequestSchema,
  DEFAULT_AGENT_MODEL,
  resolveAgentModel,
  RUN_SUPERSEDED_MESSAGE,
  type AgentChatRequest,
} from "@prophet/shared/schemas/agent";
import { sanitizeForLog } from "@prophet/shared/utils";
import { errorMessage } from "@prophet/shared/utils/text";
import { buildAgentMessages } from "@/lib/agent/conversation";
import {
  cachedPrefixTurns,
  toRunRequest,
  type RequestKind,
} from "@/lib/agent/request-kind";
import { lastTurnReason, withLastTurnNotice } from "@/lib/agent/last-turn";
import {
  openRun,
  resumeRun,
  type HistoryRow,
  type RunRequest,
  type TurnEnding,
} from "@/lib/agent/run-record";
import { error, INTERNAL_ERROR_MESSAGE } from "@/types";
import { logger } from "@/lib/logger";
import {
  calculateUsageCostInCredits,
  calculateWebSearchCostInCredits,
} from "@/lib/pricing";
import { devLogger } from "@/lib/dev-logger";
import {
  closingFrames,
  describeTurnError,
  readTurnStream,
  releasedToolCalls,
} from "@/lib/agent/turn-stream";

export type ParsedTurnRequest =
  | { type: "parsed"; data: AgentChatRequest }
  | { type: "invalid"; response: Response };

export async function parseTurnRequest({
  req,
  userId,
}: {
  req: Request;
  userId: string | null;
}): Promise<ParsedTurnRequest> {
  const bounded = await readBodyWithinLimit({
    req,
    maxBytes: AGENT_SIZE_LIMITS.requestBytes,
  });
  if (bounded.status === "too_large") {
    logger.warn({ userId }, "Agent chat request body over the size limit");
    return {
      type: "invalid",
      response: NextResponse.json(
        error({
          message:
            "This request is too large to send. Start a new chat to continue.",
          code: AGENT_ERROR_CODES.requestTooLarge,
        }),
        { status: 413 },
      ),
    };
  }
  const parsed = parseJsonBody(bounded.text);
  if (parsed.status === "invalid") {
    logger.warn({ userId }, "Agent chat request body is not JSON");
    return {
      type: "invalid",
      response: NextResponse.json(
        error({
          message: "Request body must be JSON",
          code: "VALIDATION_ERROR",
        }),
        {
          status: 400,
        },
      ),
    };
  }
  const body = parsed.value;
  const validation = agentChatRequestSchema.safeParse(body);

  if (!validation.success) {
    logger.error(
      {
        userId,
        errors: validation.error.format(),
        body: sanitizeForLog(body),
      },
      "Validation failed for agent chat request",
    );
    return {
      type: "invalid",
      response: NextResponse.json(
        error({
          message: "Invalid request body",
          code: "VALIDATION_ERROR",
          details: validation.error.issues,
        }),
        { status: 400 },
      ),
    };
  }
  return { type: "parsed", data: validation.data };
}

export type TurnRequest = {
  userId: string | null;
  chatId: string;
  data: AgentChatRequest;
  kind: RequestKind;
  signal: AbortSignal;
  receivedAt: number;
};

export async function runTurn({
  request: { userId, chatId, data, kind: requestKind, signal, receivedAt },
  billing,
}: {
  request: TurnRequest;
  billing: TurnBilling;
}): Promise<Response> {
  const { userMessage, runId, image, enableThinking, enableWebSearch } = data;
  const requestedModel = data.model ?? DEFAULT_AGENT_MODEL;
  const model = resolveAgentModel(requestedModel);
  const webSearchEnabled = shouldUseWebSearch(enableWebSearch);
  const { runTurns } = requestKind;
  const isContinuationTurn = requestKind.kind !== "first";

  const unlockedHistory = await db.query.messages.findMany({
    where: eq(messages.chatId, chatId),
    orderBy: (messages, { asc }) => [asc(messages.createdAt)],
  });
  const resumed =
    requestKind.kind === "run"
      ? resumeRun({ history: unlockedHistory, runId: requestKind.runId })
      : undefined;
  if (resumed === null) {
    logger.info({ userId, chatId, runId }, "Continuation of a superseded Run");
    return NextResponse.json(
      error({
        message: RUN_SUPERSEDED_MESSAGE,
        code: AGENT_ERROR_CODES.runSuperseded,
      }),
      { status: 409 },
    );
  }
  const runHistory: HistoryRow[] = resumed ? resumed.history : unlockedHistory;
  const estimatedMessages = buildAgentMessages({
    history: runHistory,
    userMessage,
    image,
    runTurns,
  });
  const tools = buildAgentTools({
    clientTools: AGENT_TOOLS,
    enableWebSearch: webSearchEnabled,
  });
  const estimatePrompt = (promptMessages: MessageParam[]) =>
    estimateInputTokens({
      system: AGENT_SYSTEM_PROMPT,
      tools,
      messages: promptMessages,
    });
  const estimatedPromptTokens = estimatePrompt(estimatedMessages);
  const runEnd = lastTurnReason({
    runTurns,
    hasRunId: runId !== undefined,
    estimatedPromptTokens,
  });
  const estimatedInputTokens = runEnd
    ? estimatePrompt(withLastTurnNotice(estimatedMessages))
    : estimatedPromptTokens;
  const cachedTurns = cachedPrefixTurns(requestKind);
  const cachedPrefixTokens = cachedTurns
    ? estimatePrompt(
        buildAgentMessages({
          history: runHistory,
          userMessage,
          image,
          runTurns: cachedTurns,
        }),
      )
    : 0;
  const restTokens = Math.max(0, estimatedInputTokens - cachedPrefixTokens);

  const billed = await billing({
    model,
    enableThinking,
    webSearchEnabled,
    cachedPrefixTokens,
    restTokens,
    isContinuation: isContinuationTurn,
  });
  if (billed.type === "refused") return billed.response;
  const { hold: turnHold, maxTokens } = billed;
  const { holdCents } = turnHold;
  const maxTokensReducedForBalance = maxTokens < AGENT_TURN_MAX_TOKENS;

  let history: HistoryRow[] = runHistory;
  let runRequest: RunRequest;
  let anthropicMessages: MessageParam[];
  try {
    if (requestKind.kind === "first") {
      const started = await openRun({
        db,
        chatId,
        userMessage: requestKind.userMessage,
      });
      history = started.history;
      runRequest = toRunRequest({
        kind: requestKind,
        from: { opened: started.opening },
      });
    } else {
      runRequest = toRunRequest({
        kind: requestKind,
        from: resumed ? { resumed: resumed.opening } : null,
      });
    }
    const builtMessages = buildAgentMessages({
      history,
      userMessage,
      image,
      runTurns,
    });
    anthropicMessages = runEnd
      ? withLastTurnNotice(builtMessages)
      : builtMessages;
    await devLogger.logRequest(model, anthropicMessages, AGENT_SYSTEM_PROMPT, {
      enableThinking,
    });
  } catch (startError) {
    logger.error(
      { userId, chatId, error: errorMessage(startError) },
      "Failed to start the Turn; returning its hold",
    );
    await turnHold.close({ type: "not_started" });
    return NextResponse.json(
      error({ message: INTERNAL_ERROR_MESSAGE, code: "INTERNAL_ERROR" }),
      { status: 500 },
    );
  }

  logger.debug(
    {
      userId,
      chatId,
      model,
      requestedModel,
      modelAliased: requestedModel !== model,
      webSearchEnabled,
      messageCount: anthropicMessages.length,
      runTurns: runTurns.length,
      runEnd,
      kind: requestKind.kind,
    },
    "Starting agent stream",
  );

  const encoder = new TextEncoder();
  const upstream = new AbortController();
  const abortUpstream = () => upstream.abort();
  signal.addEventListener("abort", abortUpstream, { once: true });
  let clientConnected = !signal.aborted;
  let releaseRequestScope = () => {};
  keepRequestOpenUntil(
    new Promise<void>((resolve) => {
      releaseRequestScope = resolve;
    }),
  );

  const stream = new ReadableStream({
    async start(controller) {
      const send = (frame: string) => {
        if (!clientConnected) return;
        try {
          controller.enqueue(encoder.encode(`data: ${frame}\n\n`));
        } catch {
          clientConnected = false;
        }
      };
      const close = () => {
        if (!clientConnected) return;
        clientConnected = false;
        controller.close();
      };
      const failTurn = (err: unknown) => {
        logger.error(
          {
            error: errorMessage(err),
            userId,
            chatId,
          },
          "Agent streaming error",
        );

        send(JSON.stringify(describeTurnError(err)));

        close();
      };

      let partial: PartialTurn = {
        usageReported: false,
        usage: {
          inputTokens: 0,
          cacheCreationInputTokens: 0,
          cacheReadInputTokens: 0,
          outputTokens: 0,
          webSearchRequests: 0,
        },
        streamedOutput: "",
        text: "",
      };

      try {
        if (!clientConnected)
          throw new Error("Client disconnected before the stream started");

        const thinkingConfig = buildThinkingConfig(enableThinking);
        const outputConfig = buildOutputConfig({ model, enableThinking });
        let streamOpenedAt = Date.now();
        let firstOutputAt: number | null = null;

        const turn = await readTurnStream({
          open: async () => {
            streamOpenedAt = Date.now();
            return anthropic.messages.stream(
              {
                model,
                max_tokens: maxTokens,
                cache_control: { type: "ephemeral" },
                system: [
                  {
                    type: "text",
                    text: AGENT_SYSTEM_PROMPT,
                    cache_control: { type: "ephemeral" },
                  },
                ],
                tools,
                messages: anthropicMessages,
                ...(thinkingConfig && { thinking: thinkingConfig }),
                ...(outputConfig && { output_config: outputConfig }),
              },
              { signal: upstream.signal },
            );
          },
          onFirstOutput: () => {
            firstOutputAt = Date.now();
          },
          sessionFrame: {
            type: "session_created",
            sessionId: chatId,
            ...((runRequest.type === "first" || runRequest.type === "run") && {
              runId: runRequest.opening.id,
            }),
          },
          model,
          send: (frame) => send(JSON.stringify(frame)),
        });
        const streamEndedAt = Date.now();
        partial = turn.partial;
        if (turn.ended === "cut_short") {
          failTurn(turn.error);
          return;
        }

        const { final } = turn;
        const { stopReason } = final;
        const {
          inputTokens,
          cacheCreationInputTokens,
          cacheReadInputTokens,
          outputTokens,
          webSearchRequests,
        } = final.usage;

        const costCents = calculateUsageCostInCredits({
          model,
          usage: final.usage,
        });
        const webSearchCostCents =
          calculateWebSearchCostInCredits(webSearchRequests);

        const isFinalTurn = runEnd !== null || !final.runContinues;

        const ending: TurnEnding =
          stopReason === "refusal"
            ? { type: "refused" }
            : {
                type: "reply",
                text: final.text,
                releasedToolCalls: releasedToolCalls({ final, runEnd }),
              };

        await turnHold.close({
          type: "finished",
          request: runRequest,
          ending,
          usage: final.usage,
          isFinalTurn,
        });

        logger.info(
          {
            userId,
            chatId,
            model,
            enableThinking,
            maxTokens,
            maxTokensReducedForBalance,
            runEnd,
            reserveCents: holdCents,
            costCents,
            inputTokens,
            outputTokens,
            cacheReadInputTokens,
            cacheCreationInputTokens,
            webSearchRequests,
            webSearchCostCents,
            stopReason,
            preStreamMs: streamOpenedAt - receivedAt,
            ttftMs:
              firstOutputAt === null ? null : firstOutputAt - streamOpenedAt,
            streamMs: streamEndedAt - streamOpenedAt,
          },
          "Agent stream completed",
        );

        await devLogger.logResponse(final.text, {
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          cache_read_input_tokens: cacheReadInputTokens,
          cache_creation_input_tokens: cacheCreationInputTokens,
        });

        if (stopReason === "refusal") {
          logger.warn(
            { userId, chatId, model, category: final.refusalCategory },
            "Model declined the request",
          );
        }

        for (const frame of closingFrames({
          final,
          costCents,
          runEnd,
          maxTokensReducedForBalance,
        })) {
          send(JSON.stringify(frame));
        }

        close();
      } catch (err) {
        failTurn(err);
      } finally {
        try {
          signal.removeEventListener("abort", abortUpstream);
          await turnHold.close({
            type: "unfinished",
            request: runRequest,
            partial,
          });
        } finally {
          releaseRequestScope();
        }
      }
    },
    cancel() {
      clientConnected = false;
      abortUpstream();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
