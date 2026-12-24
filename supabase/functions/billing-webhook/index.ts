// Supabase Edge Function: RevenueCat tells Amader when a family's plan starts, renews or ends.
//
// The app knows a family to the store as "family:<folder id>" (see src/billing.ts), so whichever sibling
// pays, the plan lands on the whole table. This function is the only thing that writes
// families.paid_until and families.plan; phones can read them but never change them (supabase/schema.sql).
//
// Deploy with --no-verify-jwt and set the same secret here and in RevenueCat's webhook settings
// ("Authorization header value"):
//   npx supabase secrets set BILLING_WEBHOOK_SECRET=<a long random string>
// Test purchases from the store sandbox are ignored unless BILLING_ALLOW_SANDBOX=1.

import { createClient } from "npm:@supabase/supabase-js@2";

type RcEvent = {
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  product_id?: string;
  expiration_at_ms?: number | null;
  environment?: string;
};

/** Compares two strings in constant time, so the secret cannot be guessed one letter at a time. */
function same(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The family's folder id from any of the store's names for this buyer. */
function folderOf(e: RcEvent): string | null {
  for (const id of [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? [])]) {
    const m = /^family:(.+)$/.exec(id ?? "");
    if (m && UUID.test(m[1])) return m[1].toLowerCase();
  }
  return null;
}

// Events that carry the plan's current end date. Cancelling keeps the plan until that date, so it counts too.
const DATED = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "CANCELLATION", "EXPIRATION", "BILLING_ISSUE", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT"]);

Deno.serve(async (req) => {
  const secret = Deno.env.get("BILLING_WEBHOOK_SECRET") ?? "";
  const given = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !same(given, secret)) return new Response("no", { status: 401 });
  if (req.method !== "POST") return new Response("POST only", { status: 405 });

  let event: RcEvent;
  try {
    event = ((await req.json()) as { event?: RcEvent }).event ?? {};
  } catch {
    return new Response("bad json", { status: 400 });
  }
  if (event.type === "TEST") return Response.json({ ok: true, test: true });
  if (event.environment === "SANDBOX" && Deno.env.get("BILLING_ALLOW_SANDBOX") !== "1") return Response.json({ ok: true, ignored: "sandbox" });
  if (!event.type || !DATED.has(event.type)) return Response.json({ ok: true, ignored: event.type ?? "none" });

  const folder = folderOf(event);
  if (!folder) return Response.json({ ok: true, ignored: "not a family" });
  // A lifetime grant has no end date: give it a far one rather than leave the family unpaid.
  const until = event.expiration_at_ms ? new Date(event.expiration_at_ms) : new Date("2100-01-01T00:00:00Z");

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error } = await db
    .from("families")
    .update({ paid_until: until.toISOString(), plan: (event.product_id ?? "").slice(0, 80) || null })
    .eq("folder", folder);
  // An error makes RevenueCat retry later, which is what we want for a database hiccup.
  if (error) return new Response(error.message, { status: 500 });
  return Response.json({ ok: true });
});
