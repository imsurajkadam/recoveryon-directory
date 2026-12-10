import "server-only";

import { claudeChat } from "@/lib/article-pipeline/anthropic";
import { uploadArticleWebp } from "@/lib/r2";

// Article illustrations drawn by Claude. Claude writes an SVG (vector drawing as code); sharp renders it
// to WebP and it is uploaded to R2 like any other article image. No image-generation API is used.

const MAX_SVG_BYTES = 400_000;

function illustrationMessages(input: { title: string; summary?: string; keyword?: string }) {
  const system = [
    "You are an editorial illustrator for TreatmentLane, a calm, trustworthy US directory of addiction and mental health treatment.",
    "You draw by writing a single standalone SVG document. You reply with the SVG markup only: no explanation, no markdown fences.",
  ].join(" ");
  const user = [
    `Draw the hero illustration for the guide titled "${input.title}".`,
    input.keyword ? `Main topic: ${input.keyword}.` : "",
    input.summary ? `What the guide covers: ${input.summary}` : "",
    "",
    "Concept: pick ONE clear visual metaphor for this specific topic (for example a path or road, a bridge, a house, a calendar, a shield, a compass, a checklist on a clipboard, a balance scale, a doorway, a lighthouse, a plant growing, hands offering support, a phone or laptop, a map pin). Make it specific to this guide, not a generic scene.",
    "Style: flat modern editorial vector illustration. Layered simple shapes, soft linear gradients, gentle shadows (semi-transparent shapes), generous empty space, subject centered and readable as a small thumbnail. Polished and professional, like a health-information website hero image.",
    "Palette: warm off-white background #F4EFE6 (a soft gradient to #EAE2D4 is fine), deep navy #1F3A5F, calm teal #2A9D8F, light teal #BFE3DD, soft coral accent #E9967A, sand #D9C7A7. Use these colors only, plus white.",
    "People are optional; if you include any, draw them as simple stylised figures with no facial features.",
    "Strictly NO text, letters, numbers, logos or symbols that read as words. NO pills, capsules, syringes, needles, alcohol bottles, drugs, blood, hospital beds, or distressed people.",
    "",
    "Technical rules:",
    '- Root element: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 1024" width="1536" height="1024">.',
    "- Fill the whole canvas with the background first.",
    "- Use only basic SVG: rect, circle, ellipse, path, polygon, polyline, line, g, defs, linearGradient, radialGradient, stop, clipPath. Transforms and opacity are fine.",
    "- No <text>, <image>, <foreignObject>, <script>, <style> blocks, filters, external links or fonts.",
    "- Aim for 30 to 80 shapes with short path data (round numbers, no decimals). Keep the file under 25 KB.",
  ].filter(Boolean).join("\n");
  return [{ role: "system" as const, content: system }, { role: "user" as const, content: user }];
}

/** Pulls the SVG out of the reply and strips anything that is not plain vector drawing. */
export function cleanSvg(reply: string) {
  const start = reply.indexOf("<svg");
  const end = reply.lastIndexOf("</svg>");
  if (start === -1 || end === -1) throw new Error("Claude reply did not contain an SVG");
  let svg = reply.slice(start, end + "</svg>".length);
  svg = svg
    .replace(/<(script|style|foreignObject|text|image|a)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|foreignObject|text|image|a|use|feImage)\b[^>]*\/>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/\s(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, "");
  if (!/^<svg[^>]*xmlns=/i.test(svg)) svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (Buffer.byteLength(svg) > MAX_SVG_BYTES) throw new Error("SVG too large");
  const shapes = (svg.match(/<(rect|circle|ellipse|path|polygon|polyline|line)\b/gi) || []).length;
  if (shapes < 8) throw new Error(`SVG too simple (${shapes} shapes)`);
  return svg;
}

/**
 * Has Claude draw an illustration for an article, renders it to WebP and uploads it to R2.
 * Returns the public image URL and the Claude cost in USD, or a null URL if anything fails.
 */
export async function createArticleIllustration(
  input: { slug: string; title: string; summary?: string; keyword?: string },
  options: { attempts?: number; timeoutMs?: number } = {},
) {
  let cost = 0;
  for (let attempt = 0; attempt < (options.attempts ?? 1); attempt += 1) {
    try {
      const reply = await claudeChat({ messages: illustrationMessages(input), maxTokens: 10000 }, options.timeoutMs ?? 150_000);
      cost += reply.usage?.cost || 0;
      const svg = cleanSvg(reply.content);
      const url = await uploadArticleWebp(`${input.slug}/${Date.now().toString(36)}-hero`, Buffer.from(svg).toString("base64"));
      if (url) return { url, cost };
      throw new Error("Rendering or upload failed");
    } catch (error) {
      console.error("Article illustration failed", input.slug, attempt, error instanceof Error ? error.message : error);
    }
  }
  return { url: null, cost };
}
