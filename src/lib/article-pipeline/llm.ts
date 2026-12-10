import "server-only";

import { CLAUDE_MODEL, claudeChat, claudeConfigured, ClaudeError } from "@/lib/article-pipeline/anthropic";
import type { ChatResult } from "@/lib/article-pipeline/reply";

// Every text stage (research, write, check, link) runs on Claude through the Anthropic API.
// There is no fallback provider: if Claude is unavailable the step waits and retries later.

type Stage = "research" | "write" | "check" | "link";
type Message = { role: "system" | "user" | "assistant"; content: string };

const CLAUDE_LIMITS: Record<Stage, { maxTokens: number; webSearch?: number }> = {
  research: { maxTokens: 8000, webSearch: 6 },
  write: { maxTokens: 20000 },
  check: { maxTokens: 6000 },
  link: { maxTokens: 2500 },
};

// Set once Claude says the key or credits are no longer usable, so the rest of this run stops early.
let claudeDown = false;

/** True while Claude can be called (key configured and not refused during this run). */
export function usingClaude() {
  return claudeConfigured() && !claudeDown;
}

/** The second argument is kept for call-site compatibility; only Claude's own limits are used. */
export async function pipelineChat(
  stage: Stage,
  messages: Message[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _options?: Record<string, unknown>,
): Promise<ChatResult & { model: string }> {
  if (!usingClaude()) throw new ClaudeError("Claude is not available (ANTHROPIC_API_KEY missing or refused)", 0, true);
  try {
    const reply = await claudeChat({ messages, ...CLAUDE_LIMITS[stage] });
    if (!reply.content.trim()) throw new Error(`Claude returned an empty reply (${stage})`);
    return { ...reply, model: CLAUDE_MODEL };
  } catch (error) {
    if (error instanceof ClaudeError && error.unavailable) claudeDown = true;
    throw error;
  }
}
