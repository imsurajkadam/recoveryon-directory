import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { stableCache } from "@/lib/stable-cache";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { providerId, reviewerName, reviewerRole, rating, title, body: reviewBody } = body;
    
    if (!providerId || !reviewerName || !rating || !reviewBody) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    if (rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating must be 1-5" }, { status: 400 });
    }
    
    const sql = getDatabase();
    if (!sql) return NextResponse.json({ error: "Database unavailable" }, { status: 500 });
    
    await sql`
      insert into reviews (provider_id, reviewer_name, reviewer_role, rating, title, body, status)
      values (${providerId}, ${reviewerName}, ${reviewerRole || 'former_client'}, ${rating}, ${title || null}, ${reviewBody}, 'pending')
    `;
    
    return NextResponse.json({ success: true, message: "Review submitted for moderation" });
  } catch (error) {
    return NextResponse.json({ error: "Failed to submit review" }, { status: 500 });
  }
}

// Every listing page asks for its reviews from the browser, so this used to query Supabase on every page view
// (crawlers that render JavaScript included). Reviews are moderated before they show, so a day's delay is fine:
// each listing's reviews are cached for a day on the server and at Vercel's CDN.
const getApprovedReviews = stableCache(async (providerId: string) => {
  const sql = getDatabase();
  if (!sql) return [];
  try {
    return [...await sql`
      select id, reviewer_name, reviewer_role, rating, title, body, created_at
      from reviews
      where provider_id = ${providerId} and status = 'approved'
      order by created_at desc
      limit 20
    `];
  } catch (error) {
    // No reviews table yet (42P01): there is nothing to show, so cache the empty list too.
    if ((error as { code?: string }).code === "42P01") return [];
    throw error;
  }
}, ["approved-reviews-v1"], { revalidate: 86400, tags: ["reviews"] });

const cdnCache = { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } };

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const providerId = searchParams.get("providerId");
  if (!providerId || !/^[0-9a-f-]{36}$/i.test(providerId)) return NextResponse.json({ error: "providerId required" }, { status: 400 });
  try {
    return NextResponse.json({ reviews: await getApprovedReviews(providerId.toLowerCase()) }, cdnCache);
  } catch (error) {
    console.error("Review lookup failed", error);
    return NextResponse.json({ reviews: [] });
  }
}
