// ============================================================================
// place-search — the places Google knows that match what is being typed
// ============================================================================
// The first step of adding something (v0.106.0, dan: "do the three step add"):
// type a name, and the real places it could be come up to pick from, the way
// Nova Circle's "Recommend Spot" does. Picking one gives the item Google's id
// for that place (0064), so it is known exactly - never guessed from a name.
//
// THE KEY STAYS HERE. The app never sees GOOGLE_PLACES_API_KEY; it asks this
// function, and only a signed-in person may ask (every request costs money).
//
// WHAT COMES BACK is what the list shows - the place's id, its name and where it
// is - and Google's types for it, which go with the pick to the enricher (1 Dec
// 2026). Nothing is stored here. What the person keeps is their own choice: the
// app puts the name and the town in fields they can still change.
//
// Auth: caller JWT. Secret: GOOGLE_PLACES_API_KEY.
// ============================================================================
import { getUserId, json, err, handleOptions } from "../_shared/utils.ts";

Deno.serve(async (req: Request) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  if (req.method !== "POST") return err("method_not_allowed", 405);

  const userId = await getUserId(req);
  if (!userId) return err("unauthorized", 401);

  const gkey = Deno.env.get("GOOGLE_PLACES_API_KEY");
  if (!gkey) return err("places_not_configured", 503);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return err("invalid_json"); }

  // Three letters before Google is asked: fewer requests, and a two-letter
  // search answers with nothing anyone meant.
  const q = String(body.q || "").trim().slice(0, 120);
  if (q.length < 3) return json({ places: [] });
  // One session per sheet, so Google bills the typing of one search as one.
  const session = /^[A-Za-z0-9-]{8,64}$/.test(String(body.session || "")) ? String(body.session) : "";

  const url = "https://maps.googleapis.com/maps/api/place/autocomplete/json?input=" + encodeURIComponent(q)
    + (session ? "&sessiontoken=" + session : "") + "&key=" + gkey;
  try {
    const r = await fetch(url);
    if (!r.ok) return err("places_" + r.status, 502);
    const d = await r.json();
    if (d.status && d.status !== "OK" && d.status !== "ZERO_RESULTS") {
      // GOOGLE'S OWN REASON comes back with the refusal (29 Nov: the first
      // live search said only "request denied", which named no cause). Its
      // error_message describes the project or the key's settings, never the
      // key itself - and anything shaped like one is cut out regardless.
      const why = String(d.error_message || "").replace(/AIza[0-9A-Za-z_-]{20,}/g, "[key]").slice(0, 240);
      return err("places_" + String(d.status).toLowerCase() + (why ? ": " + why : ""), 502);
    }
    const places = (d.predictions || []).slice(0, 5).map((p: any) => ({
      place_id: typeof p.place_id === "string" ? p.place_id : "",
      name: String(p.structured_formatting?.main_text || p.description || "").slice(0, 120),
      where: String(p.structured_formatting?.secondary_text || "").slice(0, 160),
      // WHAT GOOGLE SAYS IT IS ("restaurant", "lodging"), so the place that is
      // picked is filed as what it is (1 Dec 2026: Chacoli, picked from this
      // list, was filed as "other" with no kind - the enricher does not look up
      // a picked place again, so these types were its only way to know). They
      // travel with the pick and are never stored.
      types: Array.isArray(p.types)
        ? p.types.filter((t: unknown) => typeof t === "string" && /^[a-z_]{2,40}$/.test(t)).slice(0, 8)
        : [],
    })).filter((p: { place_id: string; name: string }) => p.place_id && p.name);
    return json({ places });
  } catch (_) {
    return err("places_unreachable", 502);
  }
});
