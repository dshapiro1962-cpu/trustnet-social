// ============================================================================
// _shared/item_links.ts — THE WAYS TO REACH A THING, on the server (v0.107.3)
//
// dan, 6 Dec 2026: "every answer or recommendation should give the user as
// much info as possible ... an item with no connectivity is practically
// worthless." The app draws these with tnItemLinks (web/index.html); a page
// the server feeds (the shared list, get-collection) and a message it sends
// (the email to a friend, send-rec) cannot run the app's code, so this is the
// same rule in the server's language. item-links-sim runs BOTH over the same
// items and fails if they give different links - change one, change both.
//
// MORE WAYS, NEVER FEWER:
//   - its own website, when known, first;
//   - a book: Amazon. Something you buy: Find to buy. A person: LinkedIn;
//   - a place - or something nothing says is not one: Google Maps, on Google's
//     own place when we know its id; Booking when it is somewhere to stay;
//   - Google, always, last.
// What says a thing is NOT a place still holds: ski boots get no map and no
// Booking. The kind vocabulary is enrich_core's, which interest-sim holds equal
// to the app's mirror.
// ============================================================================
import { interestsForKind } from "./enrich_core.ts";

export interface ItemLink { key: string; label: string; url: string }

const PLACE_INTERESTS = ["restaurant", "bar", "cafe", "hotel", "destination", "shop"];
// Words people really search with, when there is no town and no tag. The
// internal drawers ("hobbies", "other") never go into a search.
const SEARCH_WORDS: Record<string, number> = { dining: 1, travel: 1, healthcare: 1, professional: 1, culture: 1 };

// Somewhere you would stay: a town, a region, an island, a resort.
function isStayWord(kind: string): boolean {
  const k = " " + String(kind || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  return ["city", "town", "village", "region", "island", "resort", "country",
    "עיר", "כפר", "אי"].some((w) => k.indexOf(" " + w + " ") >= 0);
}

// `can` is a canonicals row (snake_case) or the app's shape (camelCase).
// deno-lint-ignore no-explicit-any
export function itemLinks(can: any, moreTags?: string[] | null): ItemLink[] {
  if (!can) return [];
  const name = String(can.name || "").trim();
  if (!name) return [];
  const loc = String(can.location || "").trim();
  const placeId = String(can.googlePlaceId || can.google_place_id || "");
  const kind = String(can.kind || "");
  const cat = String(can.primaryCategory || can.primary_category || "");
  const tags: string[] = ([] as unknown[]).concat(can.aiTags || can.ai_tags || [], moreTags || []).map(String);
  const located = !!(loc || placeId);
  // What it is: its kind; with no kind, what its name and tags say. A guess
  // from the name never outranks a kind.
  let ints = interestsForKind(kind);
  if (!ints.length) ints = interestsForKind(name + " " + tags.join(" "));
  const has = (i: string) => ints.indexOf(i) > -1;
  const stayWord = isStayWord(kind);
  const book = has("book") || can.type === "content" || (!ints.length && cat === "culture" && !located);
  const gear = has("product") || (has("ski") && !located && !stayWord);
  const person = has("doctor") || has("service") || has("tradesperson") || (!ints.length && cat === "professional");
  const place = located || (!gear && PLACE_INTERESTS.some(has)) || (!ints.length && !book && !person);
  const stay = has("hotel") || stayWord || (has("ski") && located);
  const withPlace = encodeURIComponent(name + (loc ? " " + loc : ""));
  const out: ItemLink[] = [];
  const site = can.websiteUrl || can.website_url;
  if (site) out.push({ key: "web", label: "Website", url: String(site) });
  if (book) {
    out.push({ key: "amazon", label: "Find on Amazon", url: "https://www.amazon.com/s?k=" + encodeURIComponent(name) });
  } else {
    if (gear) out.push({ key: "buy", label: "Find to buy", url: "https://www.google.com/search?q=" + encodeURIComponent(name) + "&tbm=shop" });
    if (person) {
      const li = can.linkedinUrl || can.linkedin_url;
      out.push(li ? { key: "linkedin", label: "LinkedIn", url: String(li) }
        : { key: "linkedin", label: "LinkedIn search", url: "https://www.linkedin.com/search/results/all/?keywords=" + encodeURIComponent(name) });
    }
    if (place && !gear) {
      if (stay) out.push({ key: "booking", label: "Find on Booking", url: "https://www.booking.com/searchresults.html?ss=" + withPlace });
      const gu = can.googleUrl || can.google_url;
      out.push({ key: "maps", label: "Google Maps", url: gu ? String(gu)
        : "https://www.google.com/maps/search/?api=1&query=" + withPlace + (placeId ? "&query_place_id=" + encodeURIComponent(placeId) : "") });
    }
  }
  const disambig = loc || tags[0] || (SEARCH_WORDS[cat] ? cat : "");
  out.push({ key: "google", label: "Search Google", url: "https://www.google.com/search?q=" + encodeURIComponent(name + (disambig ? " " + disambig : "")) });
  return out;
}

// The columns itemLinks reads, for a select that embeds or loads a canonical.
export const ITEM_LINK_FIELDS = "name, location, kind, type, primary_category, ai_tags, website_url, google_url, linkedin_url, google_place_id";
