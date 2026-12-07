// ============================================================================
// POST /functions/v1/send-rec                  engine: send-rec-v1
// A recommendation to friends who are NOT on Trustnet, delivered BY TRUSTNET:
// by email (Resend) or WhatsApp (an approved Meta template), whichever the
// friend was added with, each carrying that friend's OWN invitation to join.
//
// dan, 6 Dec 2026: "when i send a recommendation to a member of a circle who is
// not on the app he should get it whether by mail or WhatsApp depending how i
// registerd him in the circle and of course he should get an invite". Until
// v0.107.2 the app could only draw a button that opened the SENDER's own mail
// or WhatsApp; on Recommend that button sat below the screen, and dan pressed
// Send four times for Test3 and nothing reached him.
//
// WHATSAPP NEEDS ITS OWN TEMPLATE. Meta lets a business number start a
// conversation only with a template it has approved, and the one we have is
// the question's. Until WA_REC_TEMPLATE names an approved one, a WhatsApp
// friend comes back { ok: false, error: "whatsapp_template_pending" } with the
// invitation already made, and the app falls back to its tap-to-send button.
//
// Auth: caller JWT; RLS-scoped reads prove the item and the members are the
// caller's. Friends already on Trustnet are refused here: the app sends those
// inside the app (send_rec_to_member).
// Body: { rec_id, member_ids: string[] }
// Reply: { engine, results: [{ member_id, channel, ok, error?, invite_url }] }
// ============================================================================
import { userClient, getUserId, json, err, handleOptions } from "../_shared/utils.ts";
import { sendWhatsApp, sendEmail, escapeHtml } from "../_shared/channels.ts";
import { itemLinks, ITEM_LINK_FIELDS, type ItemLink } from "../_shared/item_links.ts";

const ENGINE = "send-rec-v2";
const ORIGIN = "https://trustnetsocial.com";
// One press sends to a circle's worth of people, not a mailing list.
const MAX_PEOPLE = 25;

interface Body {
  rec_id?: string;
  member_ids?: string[];
}

// The same 32 hex characters the app makes (newInviteToken), which is what
// create_personal_invite accepts.
function newInviteToken(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

// EVERY WAY TO REACH IT (v0.107.3): the telephone, then the same links every
// screen of the app shows (item_links.ts). It was one Maps link.
function linkButtons(links: ItemLink[], phone: string): string {
  const pill = "display:inline-block;margin:0 6px 6px 0;padding:7px 13px;border-radius:999px;background:#ffffff;border:1px solid #c9d6ce;color:#217a4b;font-size:13px;font-weight:600;text-decoration:none;";
  return (phone ? `<a href="tel:${escapeHtml(phone)}" style="${pill}">&#9742; ${escapeHtml(phone)}</a>` : "")
    + links.map((l) => `<a href="${escapeHtml(l.url)}" style="${pill}">${escapeHtml(l.label)}</a>`).join("");
}

function recEmailHtml(o: { sender: string; name: string; location: string; note: string; links: ItemLink[]; phone: string; inviteUrl: string }): string {
  return `<!doctype html><html><body style="margin:0;background:#f2f6f3;font-family:-apple-system,Segoe UI,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="background:#0d2b1f;border-radius:12px 12px 0 0;padding:20px 24px;">
      <span style="color:#fff;font-weight:800;font-size:18px;">Trustnet</span>
    </div>
    <div style="background:#fff;border-radius:0 0 12px 12px;padding:28px 24px;">
      <p style="color:#1c2420;font-size:15px;margin:0 0 16px;"><b>${escapeHtml(o.sender)}</b> recommends this to you:</p>
      <div style="background:#f2f6f3;border-left:3px solid #217a4b;border-radius:6px;padding:14px 16px;margin-bottom:20px;">
        <div style="color:#1c2420;font-size:17px;font-weight:700;">${escapeHtml(o.name)}</div>
        ${o.location ? `<div style="color:#5c6f66;font-size:14px;margin-top:2px;">${escapeHtml(o.location)}</div>` : ""}
        ${o.note ? `<div style="color:#3d4f46;font-size:15px;font-style:italic;margin-top:10px;">"${escapeHtml(o.note)}"</div>` : ""}
        <div style="margin-top:12px;">${linkButtons(o.links, o.phone)}</div>
      </div>
      ${o.inviteUrl ? `<p style="color:#1c2420;font-size:15px;margin:0 0 14px;">I keep my recommendations on Trustnet. Join me there:</p>
      <a href="${escapeHtml(o.inviteUrl)}" style="display:inline-block;background:#217a4b;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 28px;border-radius:8px;">Join ${escapeHtml(o.sender.split(/\s+/)[0] || "them")} on Trustnet</a>
      <p style="color:#7a9086;font-size:12px;margin-top:14px;word-break:break-all;">${escapeHtml(o.inviteUrl)}</p>` : ""}
    </div>
    <p style="color:#a8bdaf;font-size:11px;text-align:center;margin-top:16px;">
      Trustnet — recommendations from people you trust. ${escapeHtml(o.sender)} sent you this.
    </p>
  </div></body></html>`;
}

Deno.serve(async (req: Request) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  if (req.method !== "POST") return err("method_not_allowed", 405);

  const userId = await getUserId(req);
  if (!userId) return err("unauthorized", 401);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return err("invalid_json");
  }
  const ids = Array.isArray(body.member_ids) ? body.member_ids.filter((x) => typeof x === "string" && x) : [];
  if (!body.rec_id || !ids.length) return err("rec_id and member_ids required");
  if (ids.length > MAX_PEOPLE) return err("too_many_people");

  const supa = userClient(req); // RLS-scoped: only the caller's own rows come back

  const { data: rec } = await supa.from("recommendations")
    .select("id, owner_id, note, tags, canonical_id").eq("id", body.rec_id).single();
  if (!rec || rec.owner_id !== userId) return err("not_your_item", 403);
  const { data: can } = await supa.from("canonicals")
    .select(ITEM_LINK_FIELDS + ", phone").eq("id", rec.canonical_id).single();
  if (!can || !can.name) return err("item_not_found", 404);
  const { data: me } = await supa.from("users").select("name").eq("id", userId).single();
  const sender = (me && me.name ? String(me.name).trim() : "") || "A friend";

  const { data: rows } = await supa.from("members")
    .select("id, owner_id, name, contact_method, contact_value, linked_user_id, is_external_source").in("id", ids);
  const byId: Record<string, any> = {};
  (rows || []).forEach((m: any) => { byId[m.id] = m; });

  const name = String(can.name);
  const location = String(can.location || "");
  const note = String(rec.note || "").trim();
  const links = itemLinks(can, rec.tags || []);
  const phone = String(can.phone || "").trim();
  // The one link a WhatsApp template carries when there is no invitation.
  const link = (links.find((l) => l.key === "maps") || links[links.length - 1]).url;

  const results = [];
  for (const id of ids) {
    const m = byId[id];
    if (!m || m.owner_id !== userId || m.is_external_source) { results.push({ member_id: id, ok: false, error: "not_your_member" }); continue; }
    const channel = m.contact_method;
    if (m.linked_user_id) { results.push({ member_id: id, channel, ok: false, error: "on_trustnet" }); continue; }
    if ((channel !== "email" && channel !== "whatsapp") || !m.contact_value) {
      results.push({ member_id: id, channel, ok: false, error: "no_contact" }); continue;
    }

    // THEIR OWN INVITATION (0059), made as the caller so its rules hold: only
    // for your own member. A link that cannot be made never stops the
    // recommendation (v0.106.2): it goes without one.
    let inviteUrl = "";
    const token = newInviteToken();
    try {
      const { data: got, error: invErr } = await supa.rpc("create_personal_invite", { p_member_id: m.id, p_token: token });
      if (got === token) inviteUrl = ORIGIN + "/i/" + token;
      else if (invErr) console.error("create_personal_invite failed", invErr.message);
    } catch (e) {
      console.error("create_personal_invite threw", String(e));
    }

    let sent: { ok: boolean; error?: string };
    if (channel === "email") {
      sent = await sendEmail(m.contact_value, sender + " recommends " + name,
        recEmailHtml({ sender, name, location, note, links, phone, inviteUrl }));
    } else {
      // Read here, not at the top, so setting the secret takes effect without a redeploy.
      const template = Deno.env.get("WA_REC_TEMPLATE") || "";
      sent = template
        ? await sendWhatsApp(m.contact_value, template, [sender, name + (location ? " · " + location : ""), inviteUrl || link])
        : { ok: false, error: "whatsapp_template_pending" };
    }
    if (!sent.ok) console.error("send_rec_failed", channel, sent.error);
    results.push({ member_id: id, channel, ok: sent.ok, error: sent.ok ? undefined : sent.error, invite_url: inviteUrl });
  }

  return json({ engine: ENGINE, results });
});
