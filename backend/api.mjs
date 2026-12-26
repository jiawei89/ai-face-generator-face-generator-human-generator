// backend/api.mjs — this site's own Worker API: Google sign-in, Stripe
// payments and the contact form, implementing .shipsite/plan/backend-contract.md.
//
// Launch state (free-first, owner decision in owner-accounts.md): Google
// sign-in has no client keys yet and selling is off (PAYMENT_SELLING=off; no
// Stripe products, prices or webhook exist yet), so
//   /api/auth/*              answer the not-configured behavior the contract
//                            fixes and turn themselves on the moment
//                            GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET land on
//                            the Worker;
//   /api/pay/checkout|portal return 503 stripe_not_connected (a browser gets a
//                            redirect or a human page, never raw JSON).
// A later change creates the Stripe products, registers the webhook and flips
// PAYMENT_SELLING=on; nothing here needs rewriting for that.
//
// Every error answer follows the contract for scripts (JSON with the
// contract's error codes) and gives a browser a human page or a redirect —
// a visitor who opens a backend address never lands on raw JSON.

const SESSION_COOKIE = "sid";
const OAUTH_STATE_COOKIE = "gstate";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

// Tier limits, straight from the pricing contract's tier table. The free
// answer follows backend-contract.md's probe sample (0 batch downloads on the
// API; the free product itself keeps its watermark-free 1024px download).
const TIER_LIMITS = {
  free: { monthly_batch_downloads: 0, max_resolution_px: 1024 },
  pro: { monthly_batch_downloads: 50, max_resolution_px: 2048 },
  "pro-annual": { monthly_batch_downloads: 50, max_resolution_px: 2048 },
  studio: { monthly_batch_downloads: 200, max_resolution_px: 2048 },
  "studio-annual": { monthly_batch_downloads: 200, max_resolution_px: 2048 },
  "face-pack": { monthly_batch_downloads: 20, max_resolution_px: 2048 },
};

const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function wantsHtml(request) {
  return (request.headers.get("accept") ?? "").includes("text/html");
}

function redirect(location, status = 302) {
  return new Response(null, { status, headers: { location, "cache-control": "no-store" } });
}

// The human page a browser gets where a script gets JSON. No scripts, one
// paragraph, a way back into the site.
function humanPage(title, message, status) {
  const safeTitle = String(title).replace(/[<>&]/g, "");
  const safeMessage = String(message).replace(/[<>&]/g, "");
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle} – AI Face Generator</title></head><body><h1>${safeTitle}</h1><p>${safeMessage}</p><p><a href="/">Back to the face generator</a> · <a href="/pricing/">Plans and pricing</a></p></body></html>`;
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

// Contract answer for scripts, human page for a browser that navigated here.
function respond(request, data, status = 200) {
  if (status >= 400 && wantsHtml(request)) {
    const titles = {
      400: "That request didn't check out",
      401: "Please sign in first",
      404: "Nothing lives at this address",
      405: "Wrong request type",
      409: "Sign-in isn't connected yet",
      429: "Too many requests",
      502: "The sign-in provider didn't answer",
      503: "Not connected yet",
    };
    const messages = {
      google_auth_not_configured: "Sign-in isn't set up on this site yet. The generator works without an account — no sign-up, no sign-in, everything runs in your browser.",
      stripe_not_connected: "Checkout isn't connected yet, so paid plans can't be bought today. The generator itself is free and needs no account.",
      invalid_state: "That sign-in link expired or was already used. Start again from the site.",
      rate_limited: "Too many requests from your network just now. Wait a minute and try again.",
      invalid_input: "That message didn't check out — check the email address and the text, then send it again.",
      storage_unavailable: "The message couldn't be stored just now. Please try again in a moment.",
      no_customer: "There's no billing account to open yet.",
      not_found: "Nothing lives at this address.",
      intro_unverified: "The first-month discount couldn't be confirmed just now, so checkout was stopped instead of charging the full price. Please try again in a moment.",
      intro_discount_missing: "The first-month discount couldn't be applied just now, so checkout was stopped instead of charging the full price. Please try again in a moment.",
    };
    const key = String(data?.error ?? "");
    return humanPage(titles[status] ?? titles[400] ?? "Request failed", messages[key] ?? "That request didn't check out. Head back to the site and try again.", status);
  }
  return json(data, status);
}

// --- cookies & sessions -----------------------------------------------------

function parseCookies(request) {
  const header = request.headers.get("cookie") ?? "";
  const out = {};
  for (const part of header.split(/;\s*/)) {
    const at = part.indexOf("=");
    if (at > 0) out[part.slice(0, at)] = part.slice(at + 1);
  }
  return out;
}

function sessionCookie(value, maxAge) {
  const secure = maxAge > 0 ? "; Secure" : "; Secure; Max-Age=0";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax${maxAge > 0 ? secure : ""}`;
}

async function currentSession(env, request) {
  const sid = parseCookies(request)[SESSION_COOKIE];
  if (!sid || !env.DB) return null;
  try {
    return await env.DB.prepare("SELECT id, email, google_sub FROM sessions WHERE id = ? AND expires_at > ?")
      .bind(sid, Date.now())
      .first();
  } catch {
    return null;
  }
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// One session reader for every buyer route: the platform auth module
// (lib/shipsite-auth.mjs) writes shipsite_sessions (token_hash = SHA-256 hex
// of the shipsite_session cookie token, expires_at ISO) while the site's own
// legacy Google callback writes the sessions table. Both stay valid — the
// platform row wins when present, the legacy row keeps existing visitors
// signed in.
async function unifiedSession(env, request) {
  if (!env.DB) return null;
  const cookies = parseCookies(request);
  const platformToken = cookies["shipsite_session"];
  if (platformToken) {
    try {
      const row = await env.DB.prepare("SELECT user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?")
        .bind(await sha256Hex(platformToken))
        .first();
      if (row && new Date(row.expires_at).getTime() > Date.now()) {
        let name = null;
        let picture = null;
        try {
          const identity = await env.DB.prepare("SELECT name, picture FROM shipsite_auth_identities WHERE sub = ?").bind(row.user_sub).first();
          name = identity?.name ?? null;
          picture = identity?.picture ?? null;
        } catch { /* the profile stays anonymous when the identity lookup fails */ }
        return { userSub: row.user_sub, email: row.user_email, name, picture };
      }
    } catch { /* fall through to the legacy session */ }
  }
  const legacy = await currentSession(env, request);
  return legacy ? { userSub: legacy.google_sub, email: legacy.email, name: null, picture: null } : null;
}

// --- signed OAuth state (HMAC with the client secret; ten minutes) ----------

function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecodeJson(segment) {
  const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64 + (b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : ""));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function signState(env, returnTo) {
  const payload = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ n: crypto.randomUUID(), r: returnTo, t: Date.now() })));
  return `${payload}.${await hmacHex(env.GOOGLE_CLIENT_SECRET, payload)}`;
}

async function verifyState(env, state) {
  const at = String(state).lastIndexOf(".");
  if (at <= 0) return null;
  const payload = String(state).slice(0, at);
  const signature = String(state).slice(at + 1);
  if ((await hmacHex(env.GOOGLE_CLIENT_SECRET, payload)) !== signature) return null;
  let parsed;
  try {
    parsed = base64UrlDecodeJson(payload);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed.t !== "number" || Date.now() - parsed.t > OAUTH_STATE_TTL_MS) return null;
  return parsed;
}

// --- rate limiting (isolate-local sliding window) ---------------------------

const rateBuckets = new Map();

function rateLimited(request, scope, limit, windowMs) {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((t) => t > now - windowMs);
  const blocked = hits.length >= limit;
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 5000) rateBuckets.clear();
  return blocked;
}

// --- Stripe -----------------------------------------------------------------

// The preview Worker charges test-mode keys, production charges live keys,
// picked by the environment it runs in — never by which key it happens to find.
function stripeKeyFor(env) {
  const key = env.SHIPSITE_ENVIRONMENT === "preview" ? env.PAYMENT_TEST_SECRET_KEY : env.PAYMENT_SECRET_KEY;
  if (!key) return null;
  return { key, mode: key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test" };
}

async function stripeRequest(key, path, params = null) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: params ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${key}`,
      ...(params ? { "content-type": "application/x-www-form-urlencoded" } : {}),
    },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

function sellingOn(env) {
  return String(env.PAYMENT_SELLING ?? "off").toLowerCase() === "on" && Boolean(stripeKeyFor(env));
}

// Grant a verified payment exactly once: the order row flips to 'granted' and
// the plan row is upserted in one transactional batch, keyed by the Stripe
// session id, so a webhook replay and the buyer's return page cannot both
// grant, and neither can grant twice.
async function grantPlan(env, { stripeSessionId, userSub, tier, amountCents }) {
  const limits = TIER_LIMITS[tier];
  if (!env.DB || !limits || !userSub || !stripeSessionId) return false;
  const existing = await env.DB.prepare("SELECT status FROM orders WHERE stripe_session_id = ?").bind(stripeSessionId).first();
  if (existing?.status === "granted") return true;
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO orders (id, stripe_session_id, user_sub, tier, amount_cents, status, created_at) VALUES (?, ?, ?, ?, ?, 'granted', ?) ON CONFLICT (stripe_session_id) DO UPDATE SET status = 'granted', user_sub = excluded.user_sub",
    ).bind(crypto.randomUUID(), stripeSessionId, userSub, tier, amountCents, now),
    env.DB.prepare(
      "INSERT INTO plans (user_sub, tier, monthly_batch_downloads, max_resolution_px, period_start) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_sub) DO UPDATE SET tier = excluded.tier, monthly_batch_downloads = excluded.monthly_batch_downloads, max_resolution_px = excluded.max_resolution_px, period_start = excluded.period_start",
    ).bind(userSub, tier, limits.monthly_batch_downloads, limits.max_resolution_px, now),
  ]);
  return true;
}

// --- handlers: auth ---------------------------------------------------------

function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function notConfigured(request) {
  if (wantsHtml(request)) return redirect("/?sign_in=google_auth_not_configured", 302);
  return respond(request, { error: "google_auth_not_configured" }, 409);
}

async function handleGoogleStart(request, env) {
  if (!googleReady(env)) return notConfigured(request);
  if (rateLimited(request, "auth-start", 30, 60_000)) return respond(request, { error: "rate_limited" }, 429);
  const url = new URL(request.url);
  // The kit's sign-in anchor names the parameter returnTo; both spellings are
  // accepted so a signed-in visitor always lands back where they started.
  const requested = url.searchParams.get("return_to") ?? url.searchParams.get("returnTo");
  const returnTo = requested?.startsWith("/") ? requested : "/";
  const state = await signState(env, returnTo);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");
  const response = redirect(authUrl.toString(), 302);
  response.headers.set("set-cookie", `${OAUTH_STATE_COOKIE}=${state}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=600`);
  return response;
}

async function handleGoogleCallback(request, env) {
  if (!googleReady(env)) return notConfigured(request);
  if (rateLimited(request, "auth-callback", 30, 60_000)) return respond(request, { error: "rate_limited" }, 429);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || parseCookies(request)[OAUTH_STATE_COOKIE] !== state) {
    return respond(request, { error: "invalid_state" }, 400);
  }
  const verified = await verifyState(env, state);
  if (!verified) return respond(request, { error: "invalid_state" }, 400);

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }).toString(),
  });
  const tokens = await tokenResponse.json().catch(() => null);
  let claims = null;
  try {
    claims = base64UrlDecodeJson(String(tokens?.id_token ?? "").split(".")[1] ?? "");
  } catch {
    claims = null;
  }
  if (!tokenResponse.ok || !tokens?.id_token || !claims || claims.aud !== env.GOOGLE_CLIENT_ID || !claims.sub || !claims.email) {
    return respond(request, { error: "google_exchange_failed" }, 502);
  }

  if (env.DB) {
    const now = Date.now();
    const sid = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE google_sub = ?").bind(claims.sub),
      env.DB.prepare("INSERT INTO sessions (id, email, google_sub, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
        .bind(sid, String(claims.email), String(claims.sub), now, now + SESSION_TTL_MS),
    ]);
  }
  const response = redirect(verified.r ?? "/", 302);
  response.headers.set("set-cookie", sessionCookie(sid, SESSION_TTL_MS / 1000));
  return response;
}

// Session contract (owner-accounts.md): signedIn + user {email, name,
// picture} + plan + subscription, 401 {"signedIn":false} without a session.
async function handleAuthMe(request, env) {
  const session = await unifiedSession(env, request);
  if (!session) return respond(request, { signedIn: false }, 401);
  let tier = null;
  try {
    const plan = await env.DB.prepare("SELECT tier FROM plans WHERE user_sub = ? OR user_sub = ?")
      .bind(session.userSub, String(session.email ?? "").toLowerCase()).first();
    if (plan?.tier && TIER_LIMITS[plan.tier] && plan.tier !== "free") tier = plan.tier;
  } catch { /* no plan row: free */ }
  return respond(request, {
    signedIn: true,
    user: { email: session.email, name: session.name, picture: session.picture },
    plan: tier ?? "free",
    subscription: Boolean(tier),
  });
}

async function handleLogout(request, env) {
  if (rateLimited(request, "logout", 30, 60_000)) return respond(request, { error: "rate_limited" }, 429);
  const cookies = parseCookies(request);
  if (env.DB) {
    const platformToken = cookies["shipsite_session"];
    if (platformToken) {
      try {
        await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?")
          .bind(await sha256Hex(platformToken))
          .run()
          .catch(() => {});
      } catch { /* the cookies are cleared either way */ }
    }
    const sid = cookies[SESSION_COOKIE];
    if (sid) {
      await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run().catch(() => {});
    }
  }
  // A browser navigation leaves for the home page; a fetch gets JSON.
  const response = wantsHtml(request) ? redirect("/", 303) : json({ signedIn: false });
  for (const cookie of [
    "shipsite_session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0",
    "shipsite_session_hint=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`,
  ]) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}

// --- handlers: payments -----------------------------------------------------

// Finds this project's active Stripe price for a tier by its metadata tags
// (created by the site's own setup against the pricing contract). Runs in the
// mode of the key it is given: test on the preview, live on production.
async function searchPrice(key, env, tier) {
  const query = `metadata['shipsite_project_id']:'${env.SHIPSITE_PROJECT_ID}' AND metadata['shipsite_tier_id']:'${tier}' AND active:'true'`;
  const search = await stripeRequest(key, `prices/search?query=${encodeURIComponent(query)}&limit=10`);
  if (!search.ok) return null;
  return (search.data?.data ?? []).find((entry) => entry.active !== false && (!entry.currency || entry.currency === "usd")) ?? null;
}

async function handleCheckout(request, env) {
  if (!sellingOn(env)) {
    return wantsHtml(request) ? redirect("/pricing/", 302) : respond(request, { error: "stripe_not_connected" }, 503);
  }
  if (rateLimited(request, "checkout", 20, 60_000)) return respond(request, { error: "rate_limited" }, 429);
  const { key } = stripeKeyFor(env);
  // Guest checkout keeps the sale: a visitor without a session buys straight
  // on Stripe's hosted page (which collects the receipt email); the paid
  // email is matched to the account server-side on return, in the webhook or
  // by a later sign-in with the same address. Nobody must sign in to buy.
  const session = await unifiedSession(env, request);
  const url = new URL(request.url);
  const tier = url.searchParams.get("plan");
  if (!tier || !TIER_LIMITS[tier] || tier === "free") return respond(request, { error: "unknown_plan" }, 400);

  const price = await searchPrice(key, env, tier);
  if (!price) return respond(request, { error: "stripe_not_connected" }, 503);

  // The tier id carries the period; a price tagged with the tier but billing
  // on another period would charge the wrong amount, so it is refused.
  const expectedPeriod = { pro: "month", "pro-annual": "year", studio: "month", "studio-annual": "year", "face-pack": "none" }[tier];
  const actualPeriod = price.type === "recurring" ? price.recurring?.interval ?? "none" : "none";
  if (expectedPeriod !== actualPeriod) return respond(request, { error: "plan_period_mismatch" }, 409);

  const orderId = crypto.randomUUID();
  // The order binds to the buyer before the redirect: the account sub when
  // signed in, else an opaque guest session the browser keeps in a cookie.
  const guestId = session ? null : (parseCookies(request).shipsite_guest || crypto.randomUUID());
  const buyer = session?.userSub ?? guestId;
  const projectMeta = String(env.SHIPSITE_PROJECT_ID ?? "");
  const params = {
    mode: price.type === "recurring" ? "subscription" : "payment",
    success_url: `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${url.origin}/pricing/`,
    "line_items[0][price]": price.id,
    "line_items[0][quantity]": "1",
    "metadata[shipsite_project_id]": projectMeta,
    "metadata[shipsite_tier_id]": tier,
    ...(session
      ? { client_reference_id: session.userSub, "metadata[user_sub]": session.userSub }
      : {}),
    "metadata[order_id]": orderId,
    "custom_text[submit][message]": price.type === "recurring" ? "Cancel anytime." : "One-time purchase; the pack never expires.",
  };
  if (price.type === "recurring") {
    params["subscription_data[metadata][shipsite_project_id]"] = projectMeta;
    params["subscription_data[metadata][shipsite_tier_id]"] = tier;
    params["subscription_data[metadata][order_id]"] = orderId;
    if (session) params["subscription_data[metadata][user_sub]"] = session.userSub;
  } else {
    // One-time purchases carry the same binding on the payment intent.
    params["payment_intent_data[metadata][shipsite_project_id]"] = projectMeta;
    params["payment_intent_data[metadata][shipsite_tier_id]"] = tier;
    params["payment_intent_data[metadata][order_id]"] = orderId;
    if (session) params["payment_intent_data[metadata][user_sub]"] = session.userSub;
  }
  // Intro offer: the $1 first month on Pro is a first-period coupon applied at
  // checkout only when this customer has never paid — a returning or cancelled
  // subscriber always pays the full price from their first invoice on. A guest
  // has no account to check yet, so their intro discount is decided by the
  // first-time rule on the invoice, never granted blindly here. When the
  // coupon itself, the customer's payment history or the session creation
  // cannot be verified, checkout stops with an error instead of silently
  // charging the regular price on an unverified intro. A verified returning
  // buyer (everPaid), a renewal, and annual or one-time plans keep the
  // original full-price session and terms unchanged.
  const introCandidate = Boolean(session) && tier === "pro" && price.type === "recurring" && price.recurring?.interval === "month" && Boolean(env.PAYMENT_INTRO_COUPON);
  let introDiscountPending = false;
  if (introCandidate) {
    const coupon = await stripeRequest(key, `coupons/${encodeURIComponent(String(env.PAYMENT_INTRO_COUPON))}`);
    // The coupon must be real and currently usable; a missing or unreadable
    // coupon never falls through to a full-price session.
    if (!coupon.ok || !coupon.data?.id || coupon.data?.valid === false) return respond(request, { error: "intro_unverified" }, 502);
    const existing = await stripeRequest(key, `customers/search?query=${encodeURIComponent(`email:'${session.email}'`)}&limit=1`);
    // A provider refusal on the customer lookup leaves the first-time status
    // unknown — refuse the intro path rather than guess in either direction.
    if (!existing.ok) return respond(request, { error: "intro_unverified" }, 502);
    const customer = existing.data?.data?.[0];
    let everPaid = false;
    if (customer) {
      const invoices = await stripeRequest(key, `invoices?customer=${encodeURIComponent(customer.id)}&limit=20`);
      if (!invoices.ok) return respond(request, { error: "intro_unverified" }, 502);
      everPaid = (invoices.data?.data ?? []).some((invoice) => invoice.status === "paid" && invoice.amount_paid > 0);
    }
    if (!everPaid) {
      params["discounts[0][coupon]"] = String(env.PAYMENT_INTRO_COUPON);
      introDiscountPending = true;
    }
  }
  const created = await stripeRequest(key, "checkout/sessions", params);
  if (!created.ok || !created.data?.id || !created.data?.url) return respond(request, { error: "stripe_error" }, 502);
  // The session must actually carry the intro discount: if the provider
  // refused or dropped the coupon, this link would charge the full intro
  // price — refuse the session instead of handing the buyer a full-price
  // link, and never retry without the discount.
  if (introDiscountPending && !(Number(created.data.total_details?.amount_discount) > 0)) {
    return respond(request, { error: "intro_discount_missing" }, 502);
  }

  if (env.DB) {
    await env.DB.prepare(
      "INSERT INTO orders (id, stripe_session_id, user_sub, tier, amount_cents, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?) ON CONFLICT (stripe_session_id) DO NOTHING",
    )
      .bind(orderId, created.data.id, buyer, tier, created.data.amount_total ?? 0, Date.now())
      .run()
      .catch(() => {});
  }
  const response = wantsHtml(request) ? redirect(created.data.url, 303) : json({ url: created.data.url });
  // The guest keeps the opaque session the order is bound to, so a later
  // sign-in with the receipt email can still claim the purchase.
  if (guestId) response.headers.set("set-cookie", `shipsite_guest=${guestId}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=31536000`);
  return response;
}

async function handlePayReturn(request, env) {
  if (!sellingOn(env)) return respond(request, { error: "stripe_not_connected" }, 503);
  const { key } = stripeKeyFor(env);
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId) return respond(request, { error: "invalid_request" }, 400);
  const retrieved = await stripeRequest(key, `checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (!retrieved.ok || !retrieved.data) return respond(request, { error: "stripe_error" }, 502);

  const paid =
    retrieved.data.payment_status === "paid" ||
    (retrieved.data.mode === "subscription" && ["active", "trialing", "past_due"].includes(retrieved.data.status));
  let status = "pending_webhook";
  if (paid) {
    const granted = await grantPlan(env, {
      stripeSessionId: retrieved.data.id,
      // Verified server-side retrieval decides the buyer: the account sub when
      // one was bound at checkout, else the receipt email Stripe collected —
      // never a grant inferred from the return URL alone.
      userSub:
        retrieved.data.client_reference_id ??
        retrieved.data.metadata?.user_sub ??
        (String(retrieved.data.customer_details?.email ?? "").toLowerCase() || null),
      tier: retrieved.data.metadata?.shipsite_tier_id ?? null,
      amountCents: retrieved.data.amount_total ?? 0,
    });
    if (granted) status = "active";
  }
  if (wantsHtml(request)) return redirect(`/?payment=${encodeURIComponent(status)}`, 302);
  return json({ status });
}

async function handleWebhook(request, env) {
  const raw = await request.text();
  const secret = env.PAYMENT_WEBHOOK_SECRET;
  const header = request.headers.get("stripe-signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((piece) => piece.split("=").map((s) => s.trim())).map(([k, ...v]) => [k, v.join("=")]));
  if (!secret || !parts.t || !parts.v1) return json({ error: "invalid_signature" }, 400);
  const expected = await hmacHex(secret, `${parts.t}.${raw}`);
  if (!timingSafeEqual(expected, parts.v1) || Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) {
    return json({ error: "invalid_signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_signature" }, 400);
  }
  const outcome = await fulfillStripeEvent(event, env);
  if (!outcome) {
    // Never acknowledge an event whose grant failed: Stripe retries it.
    return json({ error: "store_failed" }, 500);
  }
  return json(outcome);
}

const fulfilledTablesReady = new WeakMap();
async function ensureFulfilledTable(db) {
  let pending = fulfilledTablesReady.get(db);
  if (!pending) {
    pending = db.prepare("CREATE TABLE IF NOT EXISTS shipsite_fulfilled_events (event_id TEXT PRIMARY KEY, fulfilled_at_ms INTEGER NOT NULL)").run().catch(() => {});
    fulfilledTablesReady.set(db, pending);
  }
  return pending;
}

// Shared fulfillment for an ALREADY VERIFIED Stripe event: the site's own
// webhook (Stripe-Signature checked above) and the platform relay (verified
// by handleShipsiteRelay) both land here — no signature or relay-secret
// check inside. Returns { received: true } only after the DB writes commit,
// false on failure (the caller answers 5xx so the sender retries). Dedupe is
// by Stripe event id (shipsite_fulfilled_events, shared by both entry
// points) and by business effect (grantPlan upserts keyed by the checkout
// session id), so a replay through either path grants once.
export async function fulfillStripeEvent(event, env) {
  if (!env.DB) return false;
  const eventId = typeof event?.id === "string" ? event.id : null;
  const type = event?.type;
  if (eventId) {
    await ensureFulfilledTable(env.DB);
    try {
      const seen = await env.DB.prepare("SELECT event_id FROM shipsite_fulfilled_events WHERE event_id = ?").bind(eventId).first();
      if (seen) return { received: true, duplicate: true };
    } catch { /* a missing table still grants below; grantPlan dedupes by session */ }
  }
  try {
    if (type === "checkout.session.completed") {
      const object = event.data?.object ?? {};
      // Project ownership: a shared payment account can deliver another
      // site's checkout event. One tagged with a different project id is
      // acknowledged (recorded so it is not retried) without any grant here.
      const metaProject = object.metadata?.shipsite_project_id;
      const otherProject = Boolean(metaProject) && metaProject !== String(env.SHIPSITE_PROJECT_ID ?? "");
      if (!otherProject) {
        await grantPlan(env, {
          stripeSessionId: object.id,
          // The signed webhook decides the buyer: the bound account sub, else
          // the receipt email Stripe collected — never an inferred identity.
          userSub:
            object.client_reference_id ??
            object.metadata?.user_sub ??
            (String(object.customer_details?.email ?? "").toLowerCase() || null),
          tier: object.metadata?.shipsite_tier_id ?? null,
          amountCents: object.amount_total ?? 0,
        });
      }
    } else if (type === "customer.subscription.deleted") {
      // A cancelled subscription ends the plan, for the account sub when it
      // was bound at checkout and else for the paid email on the customer.
      const object = event.data?.object ?? {};
      let owner = object.metadata?.user_sub ?? null;
      let ownerEmail = null;
      const { key } = stripeKeyFor(env);
      if (key && object.customer && typeof object.customer === "string") {
        const customer = await stripeRequest(key, `customers/${encodeURIComponent(object.customer)}`);
        ownerEmail = customer.ok ? String(customer.data?.email ?? "").toLowerCase() || null : null;
      }
      if (!owner) owner = ownerEmail;
      if (owner || ownerEmail) {
        await env.DB.prepare("DELETE FROM plans WHERE user_sub = ? OR user_sub = ?")
          .bind(owner ?? ownerEmail, ownerEmail ?? owner)
          .run()
          .catch(() => {});
      }
    }
    if (eventId) {
      await env.DB.prepare("INSERT INTO shipsite_fulfilled_events (event_id, fulfilled_at_ms) VALUES (?, ?)")
        .bind(eventId, Date.now())
        .run()
        .catch(() => {});
    }
  } catch {
    return false;
  }
  return { received: true };
}

async function handlePlan(request, env) {
  const session = await unifiedSession(env, request);
  const tier = session && env.DB
    ? (await env.DB.prepare("SELECT tier, monthly_batch_downloads, max_resolution_px FROM plans WHERE user_sub = ? OR user_sub = ?").bind(session.userSub, String(session.email ?? "").toLowerCase()).first().catch(() => null))
    : null;
  const limits = tier && TIER_LIMITS[tier.tier] ? tier : { tier: "free", ...TIER_LIMITS.free };
  return json({
    tier: limits.tier,
    monthly_batch_downloads: limits.monthly_batch_downloads,
    max_resolution_px: limits.max_resolution_px,
  });
}

async function handlePortal(request, env) {
  if (!sellingOn(env)) {
    return wantsHtml(request) ? redirect("/pricing/", 302) : respond(request, { error: "stripe_not_connected" }, 503);
  }
  const { key } = stripeKeyFor(env);
  const session = await unifiedSession(env, request);
  if (!session) {
    if (googleReady(env)) return redirect("/api/auth/google/start?return_to=%2Fapi%2Fpay%2Fportal", 302);
    return notConfigured(request);
  }
  const customers = await stripeRequest(key, `customers/search?query=${encodeURIComponent(`email:'${session.email}'`)}&limit=1`);
  const customer = (customers.data?.data ?? [])[0];
  if (!customers.ok || !customer) return respond(request, { error: "no_customer" }, 404);
  const origin = new URL(request.url).origin;
  const portal = await stripeRequest(key, "billing_portal/sessions", { customer: customer.id, return_url: `${origin}/pricing/` });
  if (!portal.ok || !portal.data?.url) return respond(request, { error: "stripe_error" }, 502);
  return wantsHtml(request) ? redirect(portal.data.url, 303) : json({ url: portal.data.url });
}

// A guest buys with the receipt email; once they sign in with that same
// address this looks the newest granted order up server-side and moves the
// plan onto the session's own sub. The order row — not a return URL — is the
// only thing that grants here.
async function restorePlanFor(env, session) {
  const email = String(session.email ?? "").toLowerCase();
  const existing = await env.DB.prepare("SELECT tier FROM plans WHERE user_sub = ? OR user_sub = ?")
    .bind(session.userSub, email).first().catch(() => null);
  if (existing?.tier && existing.tier !== "free") return true;
  const order = await env.DB.prepare(
    "SELECT tier FROM orders WHERE status = 'granted' AND (user_sub = ? OR user_sub = ?) ORDER BY created_at DESC LIMIT 1",
  ).bind(session.userSub, email).first().catch(() => null);
  if (!order?.tier || !TIER_LIMITS[order.tier] || order.tier === "free") return false;
  const limits = TIER_LIMITS[order.tier];
  await env.DB.prepare(
    "INSERT INTO plans (user_sub, tier, monthly_batch_downloads, max_resolution_px, period_start) VALUES (?, ?, ?, ?, ?) " +
      "ON CONFLICT (user_sub) DO UPDATE SET tier = excluded.tier, monthly_batch_downloads = excluded.monthly_batch_downloads, " +
      "max_resolution_px = excluded.max_resolution_px, period_start = excluded.period_start",
  ).bind(session.userSub, order.tier, limits.monthly_batch_downloads, limits.max_resolution_px, Date.now()).run();
  return true;
}

async function handleRestore(request, env) {
  if (!sellingOn(env)) {
    return wantsHtml(request) ? redirect("/pricing/", 302) : respond(request, { error: "stripe_not_connected" }, 503);
  }
  const session = await unifiedSession(env, request);
  if (!session) {
    if (googleReady(env)) return redirect("/api/auth/google/start?return_to=%2Fapi%2Fpay%2Frestore", 302);
    return notConfigured(request);
  }
  if (!env.DB) return respond(request, { error: "storage_unavailable" }, 500);
  let restored = false;
  try {
    restored = await restorePlanFor(env, session);
  } catch {
    restored = false;
  }
  return wantsHtml(request) ? redirect(`/pricing/?restore=${restored ? "granted" : "none"}`, 302) : json({ restored });
}

async function handleStatus(request, env) {
  const stripe = stripeKeyFor(env);
  const tiers = Object.keys(TIER_LIMITS).filter((tier) => tier !== "free");
  // products: the ids checkout actually charges with, looked up live in this
  // Worker's mode; the tier ids are the fallback while nothing is found yet.
  let products = tiers;
  if (stripe) {
    const found = await Promise.all(tiers.map((tier) => searchPrice(stripe.key, env, tier)));
    const ids = found.filter(Boolean).map((price) => price.id);
    if (ids.length) products = ids;
  }
  return json({
    keysBound: Boolean(stripe),
    mode: stripe ? stripe.mode : "setup",
    selling: sellingOn(env),
    project: String(env.SHIPSITE_PROJECT_ID ?? "") || null,
    products,
  });
}

// --- handler: contact form --------------------------------------------------

async function handleContact(request, env) {
  if (!env.DB) return respond(request, { error: "storage_unavailable" }, 500);
  if (rateLimited(request, "contact", 5, 60 * 60_000)) return respond(request, { error: "rate_limited" }, 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return respond(request, { error: "invalid_input" }, 400);
  }
  const name = String(body?.name ?? "").trim().slice(0, 200);
  const email = String(body?.email ?? "").trim();
  const message = String(body?.message ?? "").trim();
  if (!CONTACT_EMAIL_RE.test(email) || message.length < 2 || message.length > 10_000) {
    return respond(request, { error: "invalid_input" }, 400);
  }
  // The contact contract (owner-accounts.md): id "msg_" + 16 lowercase hex,
  // path = the page the form was sent from, payload = one JSON object with
  // name, email and message (plus any other field the form carries),
  // created_at = an ISO timestamp. The inbox report reads these columns.
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = "msg_" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  let path = String(body?.path ?? "").trim();
  if (!path.startsWith("/") || path.startsWith("//")) {
    try { path = new URL(request.url).pathname; } catch { path = "/contact/"; }
  }
  const payload = JSON.stringify({ name, email, message });
  try {
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, path, payload, new Date().toISOString())
      .run();
  } catch {
    return respond(request, { error: "storage_unavailable" }, 500);
  }
  return json({ ok: true });
}

// --- handler: site event record ---------------------------------------------

// Server-side-only event names: only the Worker's own code writes these
// (with an "evs_" id, straight into the table); a browser report of one is
// refused with 400 and stores nothing (owner-accounts.md).
const SERVER_ONLY_EVENTS = new Set([
  "purchase",
  "refund",
  "paid_task",
  // Settled only by backend/trial-task.mjs from reliable server evidence; a
  // browser report is refused below and stores nothing.
  "trial_task",
  "checkout_started",
  "checkout_completed",
  "checkout_expired",
  "payment_failed",
]);
const EVENT_NAME_RE = /^[a-z][a-z0-9_]{1,39}$/;

async function handleEvent(request, env) {
  if (!env.DB) return respond(request, { error: "storage_unavailable" }, 500);
  if (rateLimited(request, "event", 240, 60 * 60_000)) return respond(request, { error: "rate_limited" }, 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return respond(request, { error: "invalid_input" }, 400);
  }
  const name = String(body?.name ?? "");
  if (!EVENT_NAME_RE.test(name) || SERVER_ONLY_EVENTS.has(name)) {
    return respond(request, { error: "invalid_input" }, 400);
  }
  let path = String(body?.path ?? "").trim().slice(0, 256);
  if (!path.startsWith("/") || path.startsWith("//")) {
    try { path = new URL(request.url).pathname; } catch { path = "/"; }
  }
  const props = body?.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  const sid = String(body?.sid ?? "").trim().slice(0, 64);
  // The event contract (owner-accounts.md): id "evt_" + 16 lowercase hex,
  // occurred_at = an ISO timestamp. The kit's own probe marks ride in props.
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = "evt_" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, name, path, JSON.stringify(props).slice(0, 1024), new Date().toISOString(), sid)
      .run();
  } catch {
    return respond(request, { error: "storage_unavailable" }, 500);
  }
  return json({ ok: true }, 202);
}

// --- router -----------------------------------------------------------------

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handleApiRequest(request, env) {
  const { pathname } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  switch (route) {
    case "GET /api/auth/config":
      return json({ sign_in_ready: googleReady(env) });
    case "GET /api/auth/google/start":
      return handleGoogleStart(request, env);
    case "GET /api/auth/google/callback":
      return handleGoogleCallback(request, env);
    case "GET /api/auth/me":
      return handleAuthMe(request, env);
    case "POST /api/auth/logout":
      return handleLogout(request, env);
    case "GET /api/pay/checkout":
      return handleCheckout(request, env);
    case "GET /api/pay/return":
      return handlePayReturn(request, env);
    case "POST /api/pay/webhook":
      return handleWebhook(request, env);
    case "GET /api/pay/plan":
      return handlePlan(request, env);
    case "GET /api/pay/portal":
      return handlePortal(request, env);
    case "GET /api/pay/restore":
      return handleRestore(request, env);
    case "GET /api/pay/status":
      return handleStatus(request, env);
    case "POST /api/_site/contact":
      return handleContact(request, env);
    case "POST /api/_site/events":
      // The measurement kit (and the site's own analytics helper) reports page
      // and tool events here; nothing must 404, whatever the kit posts.
      return handleEvent(request, env);
    default: {
      if (!pathname.startsWith("/api/")) return respond(request, { error: "not_found" }, 404);
      if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/pay/") || pathname.startsWith("/api/_site/")) {
        return respond(request, { error: "method_not_allowed" }, 405);
      }
      return respond(request, { error: "not_found" }, 404);
    }
  }
}
