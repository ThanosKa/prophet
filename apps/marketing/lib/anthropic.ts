import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODELS } from "@prophet/shared/schemas/agent";

export { CLAUDE_MODELS };

if (!process.env.ANTHROPIC_API_KEY) {
  throw new Error("ANTHROPIC_API_KEY environment variable is not set");
}

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});
