// ============================================================================
// POST /functions/v1/accept-invite
// Called right after a user completes signup when they arrived via an invite
// deep link (/join?i={token}). Attributes the invite, links the inviter's
// member row, and returns data for the reciprocal welcome nudge.
// Auth: caller JWT (the newly-created user).
// ============================================================================
import { adminClient, getUserId, json, err, handleOptions } from "../_shared/utils.ts";

interface Body { invite_token: string; }

Deno.serve(async (req) => {
  const pre = handleOptions(req);
  if (pre) return pre;
  if (req.method !== "POST") return err("method_not_allowed", 405);

  const userId = await getUserId(req);
  if (!userId) return err("unauthorized", 401);

  let body: Body;
  try { body = await req.json(); } catch { return err("invalid_json"); }
  if (!body.invite_token) return err("invite_token required");

  const admin = adminClient();

  // Mark accepted, link member row, notify inviter — all in one RPC
  const { data, error } = await admin.rpc("accept_invite_on_signup", {
    p_user_id: userId,
    p_invite_token: body.invite_token,
  });
  if (error) return err("accept_failed", 500);

  // data => { accepted, inviter_id, inviter_name, circle_id, circle_name, invite_type }
  return json(data);
});
