-- 7.93.0 — the phone's own address, kept with the account.
--
-- 7.92.0 gave the installed game an address from Google: one long string that
-- belongs to this app on this phone. Until now that address was only kept on the
-- device, so the game could hear a notice arrive but nobody else could send one.
--
-- This file keeps the address with the account, so that a friend request, a
-- guild invitation, a room invitation or a message can reach the player while the
-- game is closed. Three rules:
--
--   - the address is written only by the player it belongs to (`need()` is the
--     verified sign-in, never the request body);
--   - one phone keeps one row, and one account keeps at most eight phones, so a
--     player who changes phones does not collect stale addresses;
--   - the table itself stays closed. It has rules on and no policies, so only the
--     service role — the sender — can read it. A player can write their own row
--     through this function and can read nothing.

-- ------------------------------------------------------------------ the table
-- 8.17.0 — the table this file has always used and never made.
--
-- Every function below reads and writes `bsu_social.push_devices`, and nothing
-- anywhere created it. On a database built from these files the first statement
-- of this migration therefore failed outright — "relation push_devices does not
-- exist" — so `rpc_register_push` was never installed, the game's call to keep
-- the phone's address was answered with "function register_push is not
-- available", and no notice could ever be sent to a closed game. That is the
-- whole of "notices only arrive while the game is open".
--
-- The table is closed by construction: it lives in the private schema, it has
-- row level security on and *no policies at all*, and every privilege is taken
-- away from the browser-facing roles. The only readers are the security-definer
-- functions in this file (the player writing their own row) and the
-- `public.bsu_push_targets` entry point, which only the service role may call.
create table if not exists bsu_social.push_devices (
  -- One row per address: the id is a one-way code of the address itself, so two
  -- phones with the same address cannot appear twice.
  id text primary key check (length(id) between 1 and 64),
  uid text not null check (length(uid) between 1 and 128),
  token text not null check (length(token) between 20 and 4096),
  platform text check (platform is null or length(platform) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table bsu_social.push_devices enable row level security;
do $$
declare name text;
begin
  foreach name in array array['anon', 'authenticated', 'bsu_player'] loop
    if exists (select 1 from pg_roles where rolname = name) then
      execute format('revoke all on bsu_social.push_devices from %I', name);
    end if;
  end loop;
end $$;

create index if not exists push_devices_uid_idx on bsu_social.push_devices(uid);
create unique index if not exists push_devices_token_idx on bsu_social.push_devices(token);

-- ------------------------------------------------------------------ remember
-- The game hands over the address it was given, once, after the player has
-- already agreed to receive notices. Nothing here asks anything of the player.
create or replace function bsu_social.rpc_register_push(a jsonb) returns jsonb
language plpgsql security definer set search_path = bsu_social, pg_temp as $$
declare me text := need(); tok text := btrim(coalesce(a->>'token', ''));
  where_from text := left(btrim(coalesce(a->>'platform', 'android')), 20);
  row_id text;
begin
  -- An address is a long unbroken string of letters, digits, colons, dashes and
  -- underscores. Anything else is not an address and is not kept.
  if length(tok) not between 20 and 4096 or tok !~ '^[A-Za-z0-9_:.-]+$' then
    return jsonb_build_object('__error', 'This phone could not be reached for notices.');
  end if;
  row_id := md5(tok);
  insert into push_devices(id, uid, token, platform)
    values (row_id, me, tok, nullif(where_from, ''))
    on conflict (id) do update
      set uid = excluded.uid, token = excluded.token, platform = excluded.platform,
          updated_at = now(), last_seen_at = now();
  -- The same phone may have been used by an older account: that older account
  -- must stop hearing from us, so no other row on this account keeps the address.
  delete from push_devices where token = tok and uid <> me;
  -- Eight phones are enough for one player; the oldest beyond that is forgotten.
  delete from push_devices where uid = me and id not in (
    select id from push_devices where uid = me order by updated_at desc, id limit 8);
  return jsonb_build_object('saved', true);
end $$;

-- -------------------------------------------------------------------- forget
-- Signing out, or turning notices off, takes the address away again.
create or replace function bsu_social.rpc_forget_push(a jsonb) returns jsonb
language plpgsql security definer set search_path = bsu_social, pg_temp as $$
declare me text := need(); tok text := btrim(coalesce(a->>'token', ''));
begin
  if tok = '' then
    delete from push_devices where uid = me;
  else
    delete from push_devices where uid = me and token = tok;
  end if;
  return jsonb_build_object('forgotten', true);
end $$;

-- ----------------------------------------------------------------- the proof
-- "Show me that this works." The database cannot reach the notice service, so it
-- only answers whether this account has anywhere to be reached. The server
-- function that does the sending reads that answer and sends one notice.
create or replace function bsu_social.rpc_push_test(a jsonb) returns jsonb
language plpgsql security definer set search_path = bsu_social, pg_temp as $$
declare me text := need();
begin
  if not exists (select 1 from push_devices where uid = me) then
    return jsonb_build_object('__error', 'This phone has not been asked for an address yet. Open the installed game and turn notices on first.');
  end if;
  return jsonb_build_object('requested', true, 'uid', me);
end $$;

revoke all on function bsu_social.rpc_register_push(jsonb) from public, anon, authenticated;
revoke all on function bsu_social.rpc_forget_push(jsonb) from public, anon, authenticated;
revoke all on function bsu_social.rpc_push_test(jsonb) from public, anon, authenticated;

-- ------------------------------------------------------------- the sender's door
-- The sender is a separate server function and the table is closed to every
-- browser-facing path, so it reaches an address through these three small entry
-- points and nothing else. Only the service role may call them: no player and no
-- browser can read an address back out.
create or replace function public.bsu_push_targets(p_uids text[])
returns table(uid text, token text)
language sql security definer set search_path = bsu_social, pg_temp as $$
  select d.uid, d.token
    from push_devices d
   where d.uid = any(coalesce(p_uids, array[]::text[]))
   order by d.updated_at desc;
$$;
revoke all on function public.bsu_push_targets(text[]) from public, anon, authenticated;
grant execute on function public.bsu_push_targets(text[]) to service_role;

create or replace function public.bsu_push_forget(p_token text)
returns jsonb
language sql security definer set search_path = bsu_social, pg_temp as $$
  with gone as (delete from push_devices where token = coalesce(p_token, '') returning 1)
  select jsonb_build_object('forgotten', (select count(*) from gone));
$$;
revoke all on function public.bsu_push_forget(text) from public, anon, authenticated;
grant execute on function public.bsu_push_forget(text) to service_role;

create or replace function public.bsu_push_who(p_uid text)
returns text
language sql security definer set search_path = bsu_social, pg_temp as $$
  select left(btrim(coalesce((select display_name from profiles where id = p_uid), '')), 40);
$$;
revoke all on function public.bsu_push_who(text) from public, anon, authenticated;
grant execute on function public.bsu_push_who(text) to service_role;
