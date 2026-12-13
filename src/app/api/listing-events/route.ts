import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase } from "@/lib/db";

export const runtime = "nodejs";

const listingEventSchema = z.object({
  providerId: z.string().uuid(),
  eventType: z.enum(["impression", "click", "call", "website", "directions"]),
});

// Impressions arrive batched: one request per page view instead of one per listing card.
const impressionBatchSchema = z.object({
  providerIds: z.array(z.string().uuid()).min(1).max(60),
  eventType: z.literal("impression"),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const batch = impressionBatchSchema.safeParse(body);
  if (batch.success) {
    const sql = getDatabase();
    if (!sql) return NextResponse.json({ message: "Tracking unavailable" }, { status: 503 });
    try {
      const ids = [...new Set(batch.data.providerIds)];
      await sql.unsafe(
        `insert into listing_events (provider_id, event_type)
         select id, 'impression' from providers
         where id = any($1::uuid[]) and publication_status = 'published'`,
        [ids],
      );
      return NextResponse.json({ ok: true }, { status: 202 });
    } catch {
      return NextResponse.json({ message: "Tracking unavailable" }, { status: 503 });
    }
  }
  const parsed = listingEventSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ message: "Invalid listing event" }, { status: 400 });

  const sql = getDatabase();
  if (!sql) return NextResponse.json({ message: "Tracking unavailable" }, { status: 503 });

  try {
    const rows = await sql`insert into listing_events (provider_id, event_type)
      select id, ${parsed.data.eventType}
      from providers
      where id = ${parsed.data.providerId} and publication_status = 'published'
      returning provider_id`;
    if (!rows.length) return NextResponse.json({ message: "Listing not found" }, { status: 404 });
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch {
    return NextResponse.json({ message: "Tracking unavailable" }, { status: 503 });
  }
}
