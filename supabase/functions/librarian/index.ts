// ============================================================================
// POST /functions/v1/librarian                     engine: librarian-v1
//
// ONE service that turns anything into a well-formed library entry. Replaces
// the four drifting prompts (classify-rec, sheet judge, chat extract, ingest).
//
// The lesson that created it: "Avoriaz 1800" was saved with the word "ski"
// nowhere in it, so it could never be found by "good ski resort for children".
// Context that existed at save time — the question, the circle — was thrown
// away. The Librarian keeps it, in a SEARCH DOCUMENT.
//
// modes:
//  enrich  { name, note?, location?, query_text? }  (circle_name ignored: provenance, not evidence)
//          -> { entity:{name,location,category,tags,search_doc,resolved}, duplicate_of? }
//  commit  { canonical_id, ...same inputs }   -> enriches AND writes to the row
//  backfill{ limit? }                         -> repairs the caller's own library
//
// Auth: caller JWT. Secrets: OPENAI_API_KEY, GOOGLE_PLACES_API_KEY
// ============================================================================
import { adminClient, getUserId, json, err, handleOptions } from "../_shared/utils.ts";

import { norm, enrichOne, embed, enrichmentPatch } from "../_shared/enrich_core.ts";

const ENGINE = "librarian-v1";

Deno.serve(async (req: Request) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  if (req.method !== "POST") return err("method_not_allowed", 405);

  const userId = await getUserId(req);
  if (!userId) return err("unauthorized", 401);

  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return err("openai_key_missing", 500);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return err("invalid_json"); }
  const mode = (body.mode as string) || "enrich";
  const admin = adminClient();

  // ── BACKFILL: repair everything already in the caller's library ──────────
  // ── interest_terms: expand a custom interest name into matchable terms ────
  // "wine" -> winery, wine bar, wine shop, vineyard, יין
  // The user SEES these and confirms before they take effect. Generation is
  // fallible — this same model once produced "hair removal machine" — so the
  // terms are proposed, never applied silently.
  if (mode === "interest_terms") {
    const label = String(body.label || "").trim().slice(0, 40);
    if (!label) return err("label required");
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini", temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content:
              "The user names an INTEREST. List the short noun phrases that would appear as the " +
              "KIND of a thing belonging to that interest — what such a thing IS, not what it is " +
              "about. For \"wine\": winery, wine bar, wine shop, vineyard. For \"gardening\": " +
              "garden centre, nursery, landscaper. Return JSON only: {\"terms\":[\"...\"]}. " +
              "6-12 terms, lowercase, 1-3 words each. Include Hebrew equivalents when the interest " +
              "is likely to be used in Hebrew. NEVER return a term that is a substring of an " +
              "unrelated common word." },
            { role: "user", content: label },
          ],
        }),
      });
      if (!r.ok) return err("openai_" + r.status, 502);
      const c = await r.json();
      const parsed = JSON.parse(c.choices?.[0]?.message?.content ?? "{}");
      const terms = Array.isArray(parsed.terms)
        ? parsed.terms.filter((t: unknown) => typeof t === "string" && String(t).trim().length > 1)
            .map((t: string) => t.toLowerCase().trim()).slice(0, 12)
        : [];
      if (!terms.length) return err("no_terms_generated", 502);
      return json({ engine: ENGINE, mode, label, terms });
    } catch (e) {
      // Surfaced, never swallowed: the caller must be able to say "couldn't do
      // that" rather than silently saving an interest that matches nothing.
      return err("interest_terms_failed: " + String(e).slice(0, 120), 502);
    }
  }

  if (mode === "backfill") {
    const limit = Math.min(Number(body.limit) || 25, 50);
    const offset = Math.max(0, Number(body.offset) || 0);
    const { data: recs } = await admin
      .from("recommendations")
      .select("id, note, query_id, circle_id, canonical_id, canonicals(id, name, location, primary_category, ai_tags, search_doc, google_place_id)")
      .eq("owner_id", userId)
      .limit(200);

    // force:true refreshes entries that ALREADY have a document — needed whenever
    // the enrichment improves, or when a merged comment added new context.
    const force = body.force === true;
    const todo = (recs || [])
      .filter((r: any) => r.canonicals && (force || !r.canonicals.search_doc))
      .slice(offset, offset + limit);
    if (!todo.length) {
      const total = (recs || []).length;
      const done = (recs || []).filter((r: any) => r.canonicals?.search_doc).length;
      return json({ engine: ENGINE, mode, force, repaired: 0, remaining: 0, total, done });
    }

    // context lookup: the QUESTION is evidence and enters the doc.
    // The circle is deliberately NOT fetched — provenance, not evidence.
    const qIds = [...new Set(todo.map((r: any) => r.query_id).filter(Boolean))];
    const qText: Record<string, string> = {};
    if (qIds.length) {
      const { data } = await admin.from("queries").select("id,text").in("id", qIds);
      for (const q of data || []) qText[q.id] = q.text;
    }

    let repaired = 0;
    const samples: { before: string; after: string }[] = [];
    for (const r of todo) {
      const cn = (r as any).canonicals;
      const e = await enrichOne(key, {
        name: cn.name || "", note: (r as any).note || "", location: cn.location || "",
        query_text: (r as any).query_id ? (qText[(r as any).query_id] || "") : "",
        // A refresh keeps the place it already knows rather than searching again.
        place_id: cn.google_place_id || "",
      });
      const vec = await embed(key, e.search_doc);
      const patch = enrichmentPatch(e, vec);   // same builder as commit
      const { error } = await admin.from("canonicals").update(patch).eq("id", cn.id);
      if (!error) {
        repaired++;
        if (samples.length < 5) samples.push({ before: cn.name, after: e.name });
      } else {
        console.error("backfill_update_failed", cn.id, error.message);
      }
    }
    const remaining = force
      ? Math.max(0, (recs || []).length - offset - repaired)
      : Math.max(0, (recs || []).filter((r: any) => r.canonicals && !r.canonicals.search_doc).length - repaired);
    return json({ engine: ENGINE, mode, force, repaired, remaining, samples });
  }

  // ── ENRICH / COMMIT ──────────────────────────────────────────────────────
  const input = {
    name: String(body.name || "").slice(0, 200),
    note: String(body.note || "").slice(0, 800),
    location: String(body.location || "").slice(0, 120),
    query_text: String(body.query_text || "").slice(0, 300),
    // The place the person picked from Google's list (v0.105.0), if any.
    // enrichOne keeps it only when it looks like a place id.
    place_id: String(body.place_id || "").slice(0, 300),
    // ...and Google's types for that place, from the same list (1 Dec 2026).
    // enrichOne reads them only alongside a picked place.
    place_types: Array.isArray(body.place_types)
      ? (body.place_types as unknown[]).filter((t) => typeof t === "string" && /^[a-z_]{2,40}$/.test(t)).slice(0, 8) as string[]
      : [] as string[],
    // circle_name intentionally ABSENT — circles are provenance, not evidence.
    // Clients may still send it; it is ignored. See enrich_core PRODUCT LAW.
  };

  // ── WHO MAY FILE WHAT (29 Nov 2026) ──────────────────────────────────────
  // A commit writes a SHARED row with the service role, so the row decides,
  // not the request: the caller must have made the item, or hold it in their
  // own Saved - which every filing path in the app does (it saves first, then
  // files). And what is filed is the item AS STORED, its name and location,
  // never what the request says they are. Only the person who made an item
  // chooses its place; anyone else's filing keeps the place it already has.
  let commitId: string | null = null;
  if (mode === "commit" && body.canonical_id) {
    const canId = String(body.canonical_id);
    const { data: row, error: rowErr } = await admin.from("canonicals")
      .select("id, name, location, created_by, google_place_id").eq("id", canId).maybeSingle();
    if (rowErr) return err("lookup_failed", 500);
    if (!row) return err("not_found", 404);
    let allowed = row.created_by === userId;
    if (!allowed) {
      const { data: held } = await admin.from("recommendations").select("id")
        .eq("owner_id", userId).eq("canonical_id", canId).limit(1);
      allowed = !!(held && held.length);
    }
    if (!allowed) return err("not_yours", 403);
    input.name = String(row.name || "").slice(0, 200);
    input.location = String(row.location || "").slice(0, 120);
    const asked = input.place_id;
    input.place_id = row.created_by === userId
      ? (asked || row.google_place_id || "")
      : (row.google_place_id || "");
    // Google's types belong to the pick they came with: they count only when
    // the maker sent that pick now, so nobody else can file a shared item as
    // something it is not.
    if (!(row.created_by === userId && asked)) input.place_types = [];
    commitId = canId;
  }
  if (!input.name && !input.query_text) return err("name_or_query_required");

  const e = await enrichOne(key, input);

  // duplicate detection against the caller's existing library
  let duplicate_of: string | null = null;
  const { data: mine } = await admin
    .from("recommendations").select("canonical_id, canonicals(id,name)").eq("owner_id", userId);
  for (const r of mine || []) {
    const cn = (r as any).canonicals;
    if (cn && norm(cn.name) === norm(e.name)) { duplicate_of = cn.id; break; }
  }

  if (commitId) {
    const vec = await embed(key, e.search_doc);
    // ONE definition of what an enrichment writes (enrichmentPatch, v0.59.0).
    // It used to be spelled out here AND in the backfill below, and when
    // receive-response started enriching answers that would have been a THIRD
    // copy. `kind` was already persisted on one path and not another once
    // before; a shared builder makes that impossible.
    const patch = enrichmentPatch(e, vec);
    const { error } = await admin.from("canonicals").update(patch).eq("id", commitId);
    if (error) return err("commit_failed: " + error.message, 500);
  }

  return json({ engine: ENGINE, mode, entity: e, duplicate_of });
});
