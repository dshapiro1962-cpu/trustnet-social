// ============================================================================
// Shared invite message builders — WhatsApp body params + email HTML.
// Framing is deliberate: the invite is about the recipient being *trusted*,
// never about "download this app". See the marketing/invite design.
// ============================================================================
import { escapeHtml } from "./channels.ts";

// ---------------------------------------------------------------------------
// Circle-add invite (Type B) — "you've been recognised as trusted"
// ---------------------------------------------------------------------------
export function circleInviteWhatsAppParams(
  inviterName: string,
  circleName: string,
  inviteUrl: string,
): string[] {
  // Maps to template trustnet_invite_v1: {{1}} inviter, {{2}} circle, {{3}} url
  return [inviterName, circleName, inviteUrl];
}

export function circleInviteEmailHtml(opts: {
  inviterName: string;
  circleName: string;
  inviteUrl: string;
}): string {
  const { inviterName, circleName, inviteUrl } = opts;
  return `<!doctype html><html><body style="margin:0;background:#f2f6f3;font-family:-apple-system,Segoe UI,sans-serif;">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
    <div style="background:#0d2b1f;border-radius:12px 12px 0 0;padding:20px 24px;">
      <span style="color:#fff;font-weight:800;font-size:18px;">Trustnet</span>
    </div>
    <div style="background:#fff;border-radius:0 0 12px 12px;padding:28px 24px;">
      <p style="color:#1c2420;font-size:16px;margin:0 0 8px;">
        <b>${escapeHtml(inviterName)}</b> trusts your taste.
      </p>
      <p style="color:#3d4f46;font-size:15px;line-height:1.6;margin:0 0 20px;">
        They added you to their <b>${escapeHtml(circleName)}</b> circle on Trustnet —
        one of the few people they turn to for a recommendation.
      </p>
      <div style="background:#ebf7f1;border-radius:10px;padding:16px 18px;margin-bottom:24px;">
        <p style="color:#1a5235;font-size:14px;line-height:1.6;margin:0;">
          Trustnet is where you keep the recommendations people ask you for — and
          ask your own trusted people back. No ads, no strangers, no algorithm.
        </p>
      </div>
      <a href="${escapeHtml(inviteUrl)}"
         style="display:inline-block;background:#217a4b;color:#fff;text-decoration:none;
                font-weight:600;font-size:15px;padding:13px 28px;border-radius:8px;">
        See what this means →
      </a>
    </div>
    <p style="color:#a8bdaf;font-size:11px;text-align:center;margin-top:16px;">
      You received this because ${escapeHtml(inviterName)} added you to a circle. Trustnet — recommendations from people you trust.
    </p>
  </div></body></html>`;
}

// ---------------------------------------------------------------------------
// Curator-share invite framing (for OG description on public list pages)
// ---------------------------------------------------------------------------
export function curatorShareOgDescription(ownerName: string, itemCount: number): string {
  return `${ownerName}'s hand-picked recommendations — ${itemCount} places they actually trust. See them, then build your own trusted network on Trustnet.`;
}
