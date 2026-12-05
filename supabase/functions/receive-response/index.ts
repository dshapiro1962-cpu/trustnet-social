// ============================================================================
// POST /functions/v1/receive-response
// Public (token-authenticated). Called when a member submits the response form.
// No JWT required — the single-use response_token is the credential.
// ============================================================================
import { adminClient, json, err, handleOptions } from "../_shared/utils.ts";
import { enrichOne, embed, enrichmentPatch } from "../_shared/enrich_core.ts";

interface Item {
  rec_name: string;
  rec_note?: string;
  rec_location?: string;
  // The app's answer from Saved sends each saved item's own setting (5 Dec
  // 2026); the answer page sends one choice for the whole answer, below.
  shared_to_network?: boolean;
}

interface Body {
  token: string;
  // One answer, as respond.html has always sent it...
  rec_name?: string;
  rec_note?: string;
  rec_location?: string;
  // ...or several at once (v0.96.0), which is what "answer from my library"
  // sends: each becomes its own answer row from the same person, so the
  // asker's sheet groups them exactly like answers typed one at a time.
  items?: Item[];
  shared_to_network?: boolean;
}

const MAX_ITEMS = 20;

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  if (req.method !== "POST") return err("method_not_allowed", 405);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return err("invalid_json");
  }
  // One shape from here down. The single-answer form is a list of one.
  // (`let`: a typed list is split into separate items below, 5 Dec 2026.)
  const fromList = Array.isArray(body.items) && body.items.length > 0;
  let items: Item[] = (Array.isArray(body.items) && body.items.length
    ? body.items
    : [{ rec_name: body.rec_name ?? "", rec_note: body.rec_note, rec_location: body.rec_location }])
    .filter((it) => (it?.rec_name ?? "").trim())
    .slice(0, MAX_ITEMS);
  if (!body.token || !items.length) return err("token and rec_name required");

  const admin = adminClient();

  // 1. Look up the response row by token
  const { data: qr, error: qrErr } = await admin
    .from("query_responses").select("*").eq("response_token", body.token).single();
  if (qrErr || !qr) return err("invalid_token", 404);

  // 2. Validate token: not used, not expired
  if (qr.token_used) return err("token_already_used", 410);
  if (new Date(qr.token_expires_at) < new Date()) return err("token_expired", 410);

  // 3. Resolve the query + member for context
  const { data: query } = await admin
    .from("queries").select("*").eq("id", qr.query_id).single();
  const { data: member } = qr.member_id
    ? await admin.from("members").select("*").eq("id", qr.member_id).single()
    : { data: null };

  // 3b. A TYPED LIST IS SEVERAL ANSWERS (5 Dec 2026). dan answered "favourite
  // restaurants and places in Paris" by typing seven names into the one box:
  // "Delit, maze de beyrouth, opera 9, musee grevin, ...". It was stored as
  // ONE item, which the filing renamed "Delit" and filed as a restaurant, the
  // other six surviving only in its note - so Saved could find no museum, and
  // "paris restaurants" brought back the whole list as one card.
  // Only a TYPED answer is split, and only when it has a comma, a semicolon or
  // a line break: an answer from Saved arrives as items already, and a saved
  // name with a comma in it ("Hotel X, Paris") must stay whole. splitNames
  // keeps the answer whole whenever it is unsure, so nothing typed is lost.
  if (!fromList && items.length === 1 && /[,;\n]/.test(items[0].rec_name)) {
    const names = await splitNames(Deno.env.get("OPENAI_API_KEY") ?? "", items[0].rec_name.trim());
    if (names.length > 1) {
      const one = items[0];
      items = names.slice(0, MAX_ITEMS).map((n) => ({ rec_name: n, rec_note: one.rec_note, rec_location: one.rec_location }));
    }
  }

  // 4-6. EACH ITEM OF THE ANSWER (v0.96.0)
  //
  // One answer used to be one thing. "Answer from my library" sends several at
  // once, and each becomes its OWN answer row from the same person - which is
  // what the asker's sheet already groups and counts. The first item takes the
  // row this token belongs to; the rest are inserted beside it, each with its
  // own (already spent) token, because response_token is unique and NOT NULL.
  //
  // Nothing below the first write is worth doing if that write failed, so it
  // returns. A LATER item failing is logged and the rest are kept: losing four
  // good answers because the fifth clashed would be worse than the gap.
  const stored: { canonicalId: string | null; name: string }[] = [];
  for (let i = 0; i < items.length; i++) {
    const name = items[i].rec_name.trim();
    const note = items[i].rec_note?.trim() ?? null;
    const loc = items[i].rec_location?.trim() ?? null;

    // Canonical dedup - try to match an existing canonical, else create.
    let canonicalId: string | null = null;
    const { data: matchId } = await admin.rpc("match_canonical", {
      p_name: name,
      p_location: loc,
    });
    if (matchId) {
      canonicalId = matchId as string;
    } else {
      const { data: newCan } = await admin.from("canonicals").insert({
        type: "place", name: name,
        location: loc,
        image_emoji: guessEmoji(name, loc ?? undefined), created_by: query?.sent_by ?? null,
      }).select("id").single();
      canonicalId = newCan?.id ?? null;
    }

    const answer = {
      rec_name: name,
      rec_note: note,
      rec_location: loc,
      rec_emoji: guessEmoji(name, loc ?? undefined),
      canonical_id: canonicalId,
      responded_at: new Date().toISOString(),
      token_used: true,
      send_status: "responded",
      // WHO ELSE MAY SEE IT. Only the asker reads an answer; this flag is read
      // by the suggestion sweep alone, to offer the thing to people in the
      // asker's circles. An item's own setting wins (the app's answer from
      // Saved), then the answer page's one box, and with neither - an older
      // page - it is shared, the default since v0.52.0. Until 5 Dec 2026 neither
      // door sent anything, so every answer was stored as shared.
      shared_to_network: typeof items[i].shared_to_network === "boolean"
        ? items[i].shared_to_network
        : body.shared_to_network !== false,
    };

    if (i === 0) {
      // THE ANSWER ITSELF. Unchecked until v0.73.0, and the function returned
      // success regardless - so a failure here left the reply nowhere, notified
      // the asker from the REQUEST BODY for an answer that was never stored,
      // and showed the answerer the thanks screen. The answerer is a person
      // with no account, no error and no way to tell anyone.
      const { error: respErr } = await admin.from("query_responses")
        .update(answer).eq("response_token", body.token);
      if (respErr) {
        console.error("response_write_failed", body.token, respErr.message);
        // token_used is set BY the statement that just failed, so the token is
        // still unspent and this is genuinely retryable. Say so, and let
        // respond.html put the form back rather than thanking her for nothing.
        return err("response_not_saved: " + respErr.message, 500);
      }
    } else {
      const { error: insErr } = await admin.from("query_responses").insert({
        query_id: qr.query_id,
        member_id: qr.member_id,
        degree: qr.degree ?? 1,
        is_anonymous: qr.is_anonymous ?? false,
        response_token: crypto.randomUUID(),
        token_expires_at: qr.token_expires_at,
        ...answer,
      });
      if (insErr) {
        console.error("extra_answer_write_failed", body.token, name, insErr.message);
        continue;
      }
    }
    stored.push({ canonicalId, name });
  }

  // THE ANSWERER'S OWN NOTIFICATION IS NOW DONE (0046). Nothing marked it
  // before, so it kept a live "Answer" button for ever, and pressing it
  // produced "This link was already used" - measured in dan's inbox 25 Aug.
  // Best-effort: the answer is stored and must stay stored, so a failure here
  // cannot fail the response. Loud, though: the button stays wrong otherwise.
  const { error: nhErr } = await admin.from("notifications")
    .update({ handled_at: new Date().toISOString() })
    .eq("response_token", body.token);
  if (nhErr) console.error("notification_handled_write_failed", body.token, nhErr.message);

  // ── ENRICH EACH ANSWER (v0.59.0) ─────────────────────────────────────────
  // WHY THIS EXISTS: an answer became a canonical here and was NEVER enriched.
  // No kind, no tags, no search document. Consequences, both real: the
  // shared-interest sweep skips it - `if (!kind) continue` - and it is
  // invisible to library search until someone explicitly saves it.
  //
  // ORDER MATTERS: the answer rows are ALREADY WRITTEN above. The responder is
  // a person mid-flow, and losing their reply because a web lookup timed out
  // would be far worse than an unenriched canonical. Best-effort, and it cannot
  // fail the response.
  //
  // The question text goes in, so "asked: good resort for a family week in
  // France" lands in the search document - the question is evidence, the circle
  // is not (product law, v0.37.0).
  //
  // AFTER THE REPLY (5 Dec 2026). Each item's filing is a web search, the AI
  // and Google - seconds each - and the answerer used to wait for all of it
  // before seeing "Sent". With a list split into seven that is half a minute.
  // So the asker is notified and the answerer thanked first, and the filing
  // runs on in the background (EdgeRuntime.waitUntil: the instance keeps
  // running until it finishes). Where that is not offered, it is awaited, as
  // before. An item whose filing is cut off is filed by the asker's app when
  // it is opened (librarianCommit repairs anything with no search document).
  const key = Deno.env.get("OPENAI_API_KEY");
  const fileEach = async () => {
    for (const it of stored) {
      if (!it.canonicalId || !key) continue;
      try {
        const { data: existing } = await admin
          .from("canonicals").select("kind, search_doc").eq("id", it.canonicalId).single();
        // Only enrich what needs it: a matched canonical is usually already done.
        if (!existing?.kind || !existing?.search_doc) {
          const src = items.find((x) => x.rec_name.trim() === it.name);
          const e = await enrichOne(key, {
            name: it.name,
            note: src?.rec_note?.trim() ?? "",
            location: src?.rec_location?.trim() ?? "",
            query_text: query?.text ?? "",
          });
          const vec = await embed(key, e.search_doc);
          const { error: upErr } = await admin.from("canonicals")
            .update(enrichmentPatch(e, vec)).eq("id", it.canonicalId);
          if (upErr) console.error("answer enrichment write failed:", upErr.message);
        }
      } catch (e) {
        console.error("answer enrichment failed (response already saved):", String(e).slice(0, 200));
      }
    }
  };

  // ONE notification, however many things came with the answer.
  if (query) {
    const who = member?.name ?? "Someone";
    const { error: notifErr } = await admin.from("notifications").insert({
      user_id: query.sent_by, type: "query_response",
      title: stored.length > 1 ? "New recommendations" : "New recommendation",
      body: stored.length > 1
        ? `${who} answered with ${stored.length} recommendations`
        : `${who} recommended ${stored[0].name}`,
      query_id: query.id,
      actor_name: member?.name ?? null,
    });
    if (notifErr) console.error("response_notify_failed", query.id, notifErr.message);
  }

  const filing = fileEach().catch((e) => console.error("answer filing failed:", String(e).slice(0, 200)));
  const rt = (globalThis as any).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") rt.waitUntil(filing);
  else await filing;

  return json({
    success: true,
    stored: stored.length,
    answerer_on_trustnet: !!member?.linked_user_id,
  });
});

// THE SPLIT (5 Dec 2026): the separate things named in one typed answer, each
// exactly as typed - or the answer whole, whenever there is any doubt. A plain
// cut at every comma would make "A. Wong, London" two things, and a Hebrew list
// joins its last two items with ו; so a small model reads it, and keepAsTyped
// holds the model to the text.
async function splitNames(key: string, typed: string): Promise<string[]> {
  if (!key) return [typed];
  let names: string[] = [];
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini", temperature: 0, response_format: { type: "json_object" },
        messages: [
          { role: "system", content:
            "Someone answered a request for recommendations by typing into ONE box. Decide whether " +
            "they named ONE thing or SEVERAL separate things (places, restaurants, books, films, " +
            "people, products). Return JSON only: {\"names\":[\"...\"]}. " +
            "Copy each name EXACTLY as it was typed: the same letters, spelling, accents and case. " +
            "Never correct, translate, complete or add a name. " +
            "A town, area or country written after a name (\"A. Wong, London\", \"Mezze, Paris\") is " +
            "WHERE that thing is, not a separate thing: leave it out of the names. " +
            "If they named one thing, return that one name." },
          { role: "user", content: typed },
        ],
      }),
    });
    clearTimeout(timer);
    if (!r.ok) return [typed];
    const c = await r.json();
    const p = JSON.parse(c.choices?.[0]?.message?.content ?? "{}");
    names = Array.isArray(p.names)
      ? p.names.filter((n: unknown) => typeof n === "string").map((n: string) => n.trim()).filter(Boolean)
      : [];
  } catch (_) {
    return [typed];
  }
  return keepAsTyped(typed, names);
}

// THE RULE THE MODEL CANNOT BREAK. A name it returns counts only if it is IN
// what was typed (any case), and is stored as it was typed. And nothing typed
// may be lost: once every kept name is taken out, what is left must be only
// separators and joining words. Fewer than two names, or anything left over,
// and the answer is kept whole - exactly what happened before the split.
function keepAsTyped(typed: string, names: string[]): string[] {
  let rest = typed;
  let restLow = typed.toLowerCase();
  const kept: string[] = [];
  for (const n of names) {
    const k = n.toLowerCase();
    const at = restLow.indexOf(k);
    if (!k || k.length > 120 || at < 0) continue;
    if (kept.some((x) => x.toLowerCase() === k)) continue;
    kept.push(rest.slice(at, at + k.length).trim());
    rest = rest.slice(0, at) + " " + rest.slice(at + k.length);
    restLow = restLow.slice(0, at) + " " + restLow.slice(at + k.length);
  }
  const left = restLow.split(/[\s,;:.&+\/|()"'׳״–—-]+/)
    .filter((w) => w && !/^(and|or|also|ו|או|גם|et|y)$/.test(w));
  return kept.length > 1 && left.length === 0 ? kept : [typed];
}

function guessEmoji(name: string, location?: string): string {
  const s = (name + " " + (location ?? "")).toLowerCase();
  const map: [string, string][] = [
    ["restaurant", "🍽️"], ["cafe", "☕"], ["bar", "🍷"], ["wine", "🍷"],
    ["hotel", "🏨"], ["book", "📖"], ["film", "🎬"], ["movie", "🎬"],
    ["museum", "🏛️"], ["doctor", "👩‍⚕️"], ["dr ", "👩‍⚕️"], ["dr.", "👩‍⚕️"],
    ["dentist", "🦷"], ["gym", "🏋️"], ["plumber", "🔧"], ["clinic", "🏥"],
  ];
  for (const [k, e] of map) if (s.includes(k)) return e;
  return "📌";
}
