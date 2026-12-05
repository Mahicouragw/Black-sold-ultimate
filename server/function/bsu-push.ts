// Black Sword Ultimate — the sender (Supabase Edge Function "bsu-push").
//
// 7.92.0 taught the installed game to ask Google for an address that belongs to
// this app on this phone, and to answer a tap on a notice. This file is the other
// half: the part that actually posts the notice, so one arrives while the game is
// closed.
//
// Three things happen here, and nothing else:
//
//   1. A caller proves it is our own server. Only the bsu-data function holds the
//      service key, so only it can ask for a notice to be sent.
//   2. The service account that the owner pasted into the project's secrets is
//      turned into a short-lived pass (a signed request to Google's token
//      service, kept for about an hour). The pass is never written down.
//   3. One short message per phone is posted to Google's notice service, naming
//      the part of the game the tap should open. An address Google says is dead
//      is forgotten.
//
// The service-account text itself never leaves the project's secrets: it is read
// from the environment, used, and never logged, returned or written to a row.
//
// Written as plain JavaScript so the Node tests can load this same file.

const DEFAULT_PROJECT = 'black-sword-ultimate-43c4d';
const OAUTH_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
/** One notice per phone; a player has at most eight phones (see bsu_008). */
const MAX_PHONES = 8;
const MAX_RECIPIENTS = 5;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-bsu-key',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Max-Age': '86400'
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

const clean = (value) => String(value == null ? '' : value).trim();

/** What a player sees for each kind of waiting thing. */
const NOTICES = {
  friend_requests: { route: 'social-panel', title: (who) => `${who} wants to be friends`, body: () => 'Open the social hub to answer.' },
  guild_invites: { route: 'guild-panel', title: (who) => `${who} invites you to a guild`, body: () => 'Open the guild hall to answer.' },
  combat_group_invites: { route: 'combat-panel', title: (who) => `${who} invites you to fight together`, body: () => 'Open the combat group to answer.' },
  chat_room_invites: { route: 'chat-rooms-panel', title: (who) => `${who} invites you to a chat room`, body: () => 'Open the chat rooms to answer.' },
  messages: { route: 'social-panel', title: (who) => `${who} wrote to you`, body: (row) => preview(row?.body) || 'Open the social hub to read it.' }
};

/** A message preview, on one line and short enough for a phone banner. */
function preview(text) {
  const flat = clean(text).replace(/\s+/g, ' ');
  if (!flat) return '';
  return flat.length > 100 ? `${flat.slice(0, 97)}…` : flat;
}

/** The notice for one stored row, in the player's words. */
export function compose({ table, actor, row }) {
  const shape = NOTICES[table];
  const who = clean(actor) || 'A hero';
  if (!shape) return { title: `${who} is waiting for you`, body: 'Open the game to see.', route: 'notifications-panel' };
  return { title: shape.title(who), body: shape.body(row), route: shape.route };
}

/** The proof notice a player asks for from the settings screen. */
export function proofNotice() {
  return {
    title: 'Notices are working',
    body: 'This is what a notice looks like. Anything waiting for you will arrive the same way.',
    route: 'notifications-panel'
  };
}

/* ------------------------------------------------------------------ the sign-in */

const b64url = (bytes) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** The private key of a service account, as the bytes the browser can import. */
function keyBytes(pem) {
  const body = String(pem || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!body) throw new Error('no key');
  const binary = atob(body);
  return Uint8Array.from(binary, (letter) => letter.charCodeAt(0));
}

/**
 * Reads the service-account text the owner pasted into the project's secrets.
 * Only the three fields that are needed are kept.
 */
export function readAccount(text) {
  let parsed;
  try { parsed = JSON.parse(String(text || '')); } catch { throw new Error('service account is not readable'); }
  const projectId = clean(parsed?.project_id) || DEFAULT_PROJECT;
  const clientEmail = clean(parsed?.client_email);
  const privateKey = String(parsed?.private_key || '');
  if (!clientEmail.includes('@') || !privateKey.includes('PRIVATE KEY')) throw new Error('service account is incomplete');
  return { projectId, clientEmail, privateKey };
}

/** A request Google accepts as coming from this service account, for one hour. */
export async function mintAssertion(account, { now = Date.now(), scope = SCOPE } = {}) {
  const seconds = Math.floor(now / 1000);
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(new TextEncoder().encode(JSON.stringify({
    iss: account.clientEmail, scope, aud: OAUTH_URL, iat: seconds, exp: seconds + 3600
  })));
  const key = await crypto.subtle.importKey('pkcs8', keyBytes(account.privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${b64url(new Uint8Array(signature))}`;
}

/**
 * The short-lived pass. Kept for fifty minutes inside this one running copy of
 * the function, then made again; never returned to a caller and never stored.
 */
export function createPass(account, { fetcher = fetch, now = Date.now } = {}) {
  let kept = { pass: '', until: 0 };
  return async function pass() {
    if (kept.pass && now() < kept.until) return kept.pass;
    const at = now();
    const assertion = await mintAssertion(account, { now: at });
    const response = await fetcher(OAUTH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString()
    });
    if (!response.ok) throw new Error('pass ' + response.status);
    const body = await response.json();
    const value = clean(body?.access_token);
    if (!value) throw new Error('no pass');
    const life = Math.max(60, Number(body?.expires_in) || 3600);
    kept = { pass: value, until: at + (life - 600) * 1000 };
    return value;
  };
}

/* -------------------------------------------------------------- the notice */

/** One message for one phone. Data values must be text, so the route is a string. */
export function messageFor({ token, title, body, route }) {
  return {
    token,
    notification: { title: clean(title) || 'Black Sword Ultimate', body: clean(body) },
    data: { route: clean(route) },
    android: { priority: 'high', notification: { sound: 'default', default_vibrate_timings: true } },
    apns: { payload: { aps: { sound: 'default' } } }
  };
}

/** Google answers with the reason an address cannot be used; those are forgotten. */
export function deadAddress(status, body) {
  if (status === 404) return true;
  const text = JSON.stringify(body || {});
  return /UNREGISTERED|INVALID_ARGUMENT|SENDER_ID_MISMATCH/.test(text) || /registration-token-not-registered/i.test(text);
}

/** Posts one notice. Returns what happened, never the address. */
export async function postTo({ fetcher = fetch, projectId, pass, message }) {
  const response = await fetcher(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + pass, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message })
  });
  let body = null;
  try { body = await response.json(); } catch { body = null; }
  return { ok: response.ok, status: response.status, dead: !response.ok && deadAddress(response.status, body) };
}

/* ------------------------------------------------------------------ the handler */

export function createHandler({ account, tokens, forget, name, fetcher = fetch, now = Date.now, key = '' }) {
  // One pass for this running copy: made when it is needed, then kept.
  const pass = account ? createPass(account, { fetcher, now }) : null;
  const allowed = (request) => {
    if (!key) return false;
    const header = request.headers.get('authorization') || '';
    const given = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    return given.length > 0 && given === key;
  };

  return async function handle(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method === 'GET') {
      // A health answer says only whether the sender is ready. With ?check=pass it
      // also says whether Google accepts the service account, which is the one
      // thing that is hard to see from outside. No secret and no player data.
      let asked = '';
      try { asked = new URL(request.url).searchParams.get('check') || ''; } catch (_error) { asked = ''; }
      if (asked !== 'pass') return json({ ok: true, service: 'bsu-push', ready: Boolean(account) });
      if (!pass) return json({ ok: true, service: 'bsu-push', ready: false, google: 'no-account' });
      try { await pass(); return json({ ok: true, service: 'bsu-push', ready: true, google: 'ready' }); }
      catch (_error) { return json({ ok: true, service: 'bsu-push', ready: true, google: 'unreachable' }); }
    }
    if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
    if (!allowed(request)) return json({ ok: false, error: 'not-allowed' }, 401);
    if (!account) return json({ ok: false, error: 'no-service-account' }, 503);

    let body;
    try { body = await request.json(); } catch { return json({ ok: false, error: 'bad-request' }, 400); }
    const who = Array.isArray(body?.to) ? body.to.map(clean).filter(Boolean) : [clean(body?.to)].filter(Boolean);
    const to = who.slice(0, MAX_RECIPIENTS);
    if (!to.length) return json({ ok: false, error: 'no-recipient' }, 400);

    const test = body?.test === true;
    const table = clean(body?.table) || 'friend_requests';
    const row = body?.row && typeof body.row === 'object' ? body.row : {};
    const from = clean(body?.from);

    let notice;
    if (test) notice = proofNotice();
    else {
      let actor = '';
      try { actor = await name(from); } catch { actor = ''; }
      notice = compose({ table, actor, row });
    }

    let found = [];
    try { found = await tokens(to, { test }); } catch { return json({ ok: false, error: 'addresses' }, 502); }
    const phones = (Array.isArray(found) ? found : []).filter((entry) => clean(entry?.token)).slice(0, MAX_RECIPIENTS * MAX_PHONES);
    if (!phones.length) return json({ ok: true, sent: 0, reason: 'no-address' });

    let ticket;
    try { ticket = await pass(); } catch { return json({ ok: false, error: 'pass' }, 502); }

    let sent = 0;
    const lost = [];
    for (const phone of phones) {
      let result;
      try {
        result = await postTo({ fetcher, projectId: account.projectId, pass: ticket, message: messageFor({ ...notice, token: clean(phone.token) }) });
      } catch { continue; }
      if (result.ok) sent += 1;
      else if (result.dead) lost.push(clean(phone.token));
    }
    for (const token of lost) {
      try { await forget(token); } catch { /* the row stays; the next notice tries again */ }
    }
    return json({ ok: true, sent, removed: lost.length, phones: phones.length });
  };
}

/* ------------------------------------------------------------------- deployment */

if (typeof Deno !== 'undefined') {
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
  const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const RAW = Deno.env.get('FCM_SERVICE_ACCOUNT') ?? '';

  let account = null;
  try { account = RAW ? readAccount(RAW) : null; } catch { account = null; }

  // The addresses are reached through three small database entry points, because
  // the table itself is not open to any browser-facing path. Only the service
  // role may call them.
  const ask = async (name, body) => {
    const response = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!response.ok) throw new Error(name + ' ' + response.status);
    return await response.json();
  };

  /** Every address kept for these accounts. Nothing else about a phone is read. */
  const tokens = async (uids) => (uids.length ? await ask('bsu_push_targets', { p_uids: uids }) : []);

  /** One address Google says is dead is forgotten. */
  const forget = async (token) => { await ask('bsu_push_forget', { p_token: token }); };

  /** The writer's name, so the notice says who is waiting. */
  const name = async (uid) => (uid ? clean(await ask('bsu_push_who', { p_uid: uid })) : '');

  Deno.serve(createHandler({ account, tokens, forget, name, key: SERVICE_KEY }));
}
