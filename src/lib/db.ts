import "server-only";

import postgres from "postgres";
import { removeEmDashes } from "@/lib/text";

let client: ReturnType<typeof postgres> | null | undefined;

/** Reads a one-dimensional Postgres array in text form, such as {a,"b c",NULL}. */
export function parsePgArray(value: string): (string | null)[] {
  if (value === "{}") return [];
  const out: (string | null)[] = [];
  let i = 1;
  while (i < value.length - 1) {
    if (value[i] === '"') {
      let item = "";
      i += 1;
      while (i < value.length && value[i] !== '"') {
        if (value[i] === "\\") i += 1;
        item += value[i];
        i += 1;
      }
      out.push(item);
      i += 2; // closing quote and comma
    } else {
      const end = value.indexOf(",", i);
      const raw = value.slice(i, end === -1 ? value.length - 1 : end);
      out.push(raw === "NULL" ? null : raw);
      i = end === -1 ? value.length : end + 1;
    }
  }
  return out;
}

function serializePgArray(value: unknown): string {
  if (!Array.isArray(value)) return String(value);
  return `{${value.map((item) => item === null || item === undefined ? "NULL" : `"${String(item).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
}

export function getDatabase() {
  if (client !== undefined) return client;
  const url = process.env.DATABASE_URL;
  // postgres.js normally downloads the database's whole type list (about 380 rows) on every new connection,
  // only to learn how to read array columns. Serverless instances open thousands of connections a day, so
  // that download alone was about 7% of the Supabase egress. The only arrays used here are text[] and varchar[]
  // columns and uuid[] parameters, so they are read and written directly instead (fetch_types: false).
  // Every connection also costs a TLS and login handshake of several KB. A page that misses the cache runs up
  // to eight small lookups at once, and with max 5 each server opened five connections for them; three is
  // plenty for queries that take milliseconds. Query stats on 19 Dec 2026 showed a new connection for about
  // every second cache miss, because crawler misses often arrive more than a minute apart, so idle connections
  // are now kept for four minutes and a warm server reuses them instead of logging in again. Four minutes stays
  // under the common 350-second network idle timeouts, so a kept connection is not silently dropped.
  client = url ? postgres(url, {
    max: 3, prepare: false, connect_timeout: 15, idle_timeout: 240, fetch_types: false,
    types: {
      textArray: { to: 1009, from: [1009, 1015, 2951], serialize: serializePgArray, parse: parsePgArray },
    },
  }) : null;
  return client;
}

export async function createProviderSubmission(input: {
  organizationName: string;
  contactName: string;
  workEmail: string;
  phone: string;
  website: string;
  city: string;
  state: string;
  relationship: string;
  notes: string;
}) {
  const sql = getDatabase();
  if (!sql) return false;
  const clean = removeEmDashes;
  await sql`insert into provider_submissions
    (organization_name, contact_name, work_email, phone, website, city, state, relationship, notes)
    values (${clean(input.organizationName)}, ${clean(input.contactName)}, ${clean(input.workEmail)}, ${clean(input.phone) || null}, ${clean(input.website) || null}, ${clean(input.city)}, ${clean(input.state).toUpperCase()}, ${clean(input.relationship)}, ${clean(input.notes) || null})`;
  return true;
}

export async function createCorrectionRequest(input: {
  providerSlug: string;
  requesterName: string;
  requesterEmail: string;
  details: string;
  sourceUrl: string;
}) {
  const sql = getDatabase();
  if (!sql) return false;
  const clean = removeEmDashes;
  await sql`insert into correction_requests
    (provider_slug, requester_name, requester_email, details, source_url)
    values (${clean(input.providerSlug) || null}, ${clean(input.requesterName)}, ${clean(input.requesterEmail)}, ${clean(input.details)}, ${clean(input.sourceUrl) || null})`;
  return true;
}

export async function createContactInquiry(input: { name: string; email: string; topic: string; message: string }) {
  const sql = getDatabase();
  if (!sql) return false;
  const clean = removeEmDashes;
  await sql`insert into contact_inquiries (name, email, topic, message)
    values (${clean(input.name)}, ${clean(input.email)}, ${clean(input.topic)}, ${clean(input.message)})`;
  return true;
}
