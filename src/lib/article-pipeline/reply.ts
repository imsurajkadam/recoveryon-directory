import "server-only";

import { jsonrepair } from "jsonrepair";

// Shared reply shape and JSON parsing for the article pipeline. Every text stage runs on Claude
// (see anthropic.ts and llm.ts); no other AI provider is used.

export type ChatResult = {
  content: string;
  citations: { title?: string; url: string }[];
  images: string[];
  usage: { prompt_tokens?: number; completion_tokens?: number; cost?: number } | null;
};

/** Pulls the first JSON object out of a model reply (tolerates code fences and stray text). */
export function parseJsonReply<T = Record<string, unknown>>(content: string): T {
  const raw = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error(`Model reply had no JSON object: ${raw.slice(0, 200)}`);
  const candidate = raw.slice(start, end + 1);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Models occasionally emit a stray comma or unescaped quote; repair before giving up.
    return JSON.parse(jsonrepair(candidate)) as T;
  }
}
