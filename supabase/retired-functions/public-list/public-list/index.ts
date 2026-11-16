// ============================================================================
// GET /functions/v1/public-list?u={handle}&s={slug}
// Public. Server-renders a curator's shared list as a beautiful HTML page
// with Open Graph tags (so links unfurl nicely in WhatsApp/iMessage/Instagram).
// Returns only whitelisted fields of the recs in the list — never the owner's
// full library.
// ============================================================================
import { adminClient, handleOptions } from "../_shared/utils.ts";
import { escapeHtml } from "../_shared/channels.ts";
import { curatorShareOgDescription } from "../_shared/invites.ts";

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;

  const url = new URL(req.url);
  const handle = url.searchParams.get("u");
  const slug = url.searchParams.get("s");
  const appUrl = Deno.env.get("APP_URL") ?? "https://app.trustnet.com";

  if (!handle || !slug) return htmlResponse(notFoundPage(appUrl), 404);

  const admin = adminClient();

  // 1. Resolve owner by handle
  const { data: owner } = await admin
    .from("users").select("id, name, avatar, avatar_color, location")
    .ilike("handle", handle).single();
  if (!owner) return htmlResponse(notFoundPage(appUrl), 404);

  // 2. Resolve the list
  const { data: list } = await admin
    .from("public_lists").select("*")
    .eq("owner_id", owner.id).ilike("slug", slug).eq("is_public", true).single();
  if (!list) return htmlResponse(notFoundPage(appUrl), 404);

  // 3. Fetch the whitelisted rec fields — either explicit rec_ids or a whole circle
  let recsQuery = admin
    .from("recommendations")
    .select("id, note, rating, tags, canonicals(name, category, location, image_emoji)")
    .eq("owner_id", owner.id);
  if (list.rec_ids && list.rec_ids.length > 0) {
    recsQuery = recsQuery.in("id", list.rec_ids);
  } else if (list.circle_id) {
    recsQuery = recsQuery.eq("circle_id", list.circle_id);
  }
  const { data: recs } = await recsQuery.order("rating", { ascending: false });
  const items = recs ?? [];

  // 4. Bump view count (fire and forget)
  admin.rpc("bump_list_views", { p_list_id: list.id });

  // 5. Render
  const pageUrl = `${appUrl}/u/${encodeURIComponent(handle)}/${encodeURIComponent(slug)}`;
  return htmlResponse(renderListPage({
    ownerName: owner.name,
    ownerAvatar: owner.avatar ?? owner.name.slice(0, 2).toUpperCase(),
    ownerColor: owner.avatar_color ?? "#217A4B",
    title: list.title,
    description: list.description ?? "",
    items,
    pageUrl,
    appUrl,
  }));
});

function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

// deno-lint-ignore no-explicit-any
function renderListPage(o: any): string {
  const ogDesc = curatorShareOgDescription(o.ownerName, o.items.length);
  const itemsHtml = o.items.map((r: any) => {
    const c = r.canonicals ?? {};
    const stars = "★".repeat(r.rating ?? 0) + "☆".repeat(5 - (r.rating ?? 0));
    const tags = (r.tags ?? []).slice(0, 3)
      .map((t: string) => `<span class="tag">#${escapeHtml(t)}</span>`).join("");
    return `<div class="rec">
      <div class="rec-emoji">${escapeHtml(c.image_emoji ?? "📌")}</div>
      <div class="rec-body">
        <div class="rec-name">${escapeHtml(c.name ?? "")}</div>
        <div class="rec-cat">${escapeHtml(c.category ?? "")}${c.location ? " · " + escapeHtml(c.location) : ""}</div>
        ${r.rating ? `<div class="rec-stars">${stars}</div>` : ""}
        ${r.note ? `<div class="rec-note">${escapeHtml(r.note)}</div>` : ""}
        ${tags ? `<div class="rec-tags">${tags}</div>` : ""}
      </div>
    </div>`;
  }).join("");

  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(o.title)} — by ${escapeHtml(o.ownerName)} on Trustnet</title>
<meta name="description" content="${escapeHtml(ogDesc)}">
<meta property="og:title" content="${escapeHtml(o.title)} — by ${escapeHtml(o.ownerName)}">
<meta property="og:description" content="${escapeHtml(ogDesc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${escapeHtml(o.pageUrl)}">
<meta property="og:site_name" content="Trustnet">
<meta name="twitter:card" content="summary">
<style>
  :root{--green:#217A4B;--green-dark:#0D2B1F;--slate:#3D4F46;--slate-light:#7A9086;--bg:#F2F6F3;}
  *{box-sizing:border-box;margin:0;padding:0;}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:var(--bg);color:var(--slate);line-height:1.5;}
  .wrap{max-width:640px;margin:0 auto;padding:0 16px 64px;}
  .hero{background:var(--green-dark);color:#fff;padding:36px 24px 28px;margin:0 -16px 24px;text-align:center;}
  .brand{font-size:13px;font-weight:700;letter-spacing:1px;opacity:0.7;text-transform:uppercase;margin-bottom:20px;}
  .avatar{width:56px;height:56px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:20px;color:#fff;margin-bottom:12px;}
  .owner{font-size:14px;opacity:0.85;margin-bottom:4px;}
  .title{font-size:24px;font-weight:800;letter-spacing:-0.5px;}
  .desc{font-size:14px;opacity:0.8;margin-top:8px;max-width:440px;margin-left:auto;margin-right:auto;}
  .count{font-size:12px;color:var(--slate-light);margin-bottom:16px;}
  .rec{background:#fff;border:1px solid #E5EDE8;border-radius:12px;padding:16px 18px;margin-bottom:10px;display:flex;gap:14px;align-items:flex-start;}
  .rec-emoji{font-size:26px;line-height:1;width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:var(--bg);border-radius:10px;flex-shrink:0;}
  .rec-body{flex:1;min-width:0;}
  .rec-name{font-size:15px;font-weight:700;color:#1c2420;}
  .rec-cat{font-size:12px;color:var(--slate-light);margin-bottom:4px;}
  .rec-stars{font-size:12px;color:#E8A020;margin-bottom:6px;}
  .rec-note{font-size:13px;color:var(--slate);line-height:1.6;}
  .rec-tags{margin-top:8px;display:flex;gap:4px;flex-wrap:wrap;}
  .tag{font-size:10px;padding:2px 8px;border-radius:10px;background:#E5EDE8;color:var(--slate-light);}
  .cta{background:linear-gradient(135deg,#EBF7F1,#fff);border:1px solid #C6EDD9;border-radius:16px;padding:28px 24px;text-align:center;margin-top:24px;}
  .cta-title{font-size:18px;font-weight:800;color:var(--green-dark);margin-bottom:8px;}
  .cta-body{font-size:14px;color:var(--slate);margin-bottom:20px;line-height:1.6;}
  .cta-btn{display:inline-block;background:var(--green);color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 32px;border-radius:8px;}
  .foot{text-align:center;font-size:11px;color:var(--slate-light);margin-top:32px;}
</style>
</head><body>
  <div class="wrap">
    <div class="hero">
      <div class="brand">Trustnet</div>
      <div class="avatar" style="background:${escapeHtml(o.ownerColor)}">${escapeHtml(o.ownerAvatar)}</div>
      <div class="owner">${escapeHtml(o.ownerName)}${o.location ? " · " + escapeHtml(o.location) : ""}</div>
      <div class="title">${escapeHtml(o.title)}</div>
      ${o.description ? `<div class="desc">${escapeHtml(o.description)}</div>` : ""}
    </div>
    <div class="count">${o.items.length} recommendation${o.items.length !== 1 ? "s" : ""}</div>
    ${itemsHtml || '<div style="text-align:center;padding:40px;color:#7a9086;">This list is empty.</div>'}
    <div class="cta">
      <div class="cta-title">Recommendations from people you trust</div>
      <div class="cta-body">Trustnet is where you keep the recommendations people ask you for — and ask your own trusted people back. No ads, no strangers, no algorithm.</div>
      <a class="cta-btn" href="${escapeHtml(o.appUrl)}">Build your trusted network →</a>
    </div>
    <div class="foot">Trustnet — recommendations from people you actually trust</div>
  </div>
</body></html>`;
}

function notFoundPage(appUrl: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>List not found — Trustnet</title>
<style>body{font-family:-apple-system,sans-serif;background:#F2F6F3;color:#3D4F46;text-align:center;padding:80px 20px;}
a{color:#217A4B;font-weight:600;text-decoration:none;}</style></head>
<body><div style="font-size:48px;">🔍</div>
<h1 style="margin:16px 0 8px;">List not found</h1>
<p style="color:#7A9086;">This list may have been made private or removed.</p>
<p style="margin-top:24px;"><a href="${escapeHtml(appUrl)}">Go to Trustnet →</a></p>
</body></html>`;
}
