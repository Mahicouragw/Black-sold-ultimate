-- Black Sword Ultimate: self-test for the notices that arrive with the game closed.
--
-- 8.17.0 — the table this needed and never had.
--
-- `bsu_008_push_devices.sql` used `bsu_social.push_devices` in every function and
-- nothing anywhere created it, so on a database built from these files the
-- migration stopped at its first statement and `rpc_register_push` was never
-- installed. The game kept asking the account to remember the phone's address and
-- the account kept answering "function register_push is not available" — which is
-- why notices arrived only while the game was open.
--
-- This file makes that impossible to miss again. Running it plays through the whole
-- way round with made-up players and returns {"passed": n, "failed": [names]}:
--
--   select bsu_social.push_selftest();
--
-- Everything it writes is rolled back before it returns, so it is safe to run on
-- the live database. It checks the table, its closure, and the four actions the
-- game calls: keep the address, prove it, forget it, and read the addresses for
-- one account as the sender does.

create or replace function bsu_social.push_chk(res jsonb, name text, cond boolean) returns jsonb
language sql as $$ select coalesce(res, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('n', name, 'ok', coalesce(cond, false))) $$;

create or replace function bsu_social.push_selftest() returns jsonb
language plpgsql set search_path = bsu_social, public, pg_temp as $$
declare
  a text := 'zz-push-a'; b text := 'zz-push-b';
  res jsonb := '[]'; r jsonb; n int; crash text;
  ok_token text := repeat('Tok-', 8);            -- 32 characters, an address-shaped string
  phones jsonb;
begin
  begin
    -- the table itself
    res := push_chk(res, 'the addresses have somewhere to live',
      to_regclass('bsu_social.push_devices') is not null);
    res := push_chk(res, 'the columns the game writes exist',
      (select count(*) from information_schema.columns
        where table_schema = 'bsu_social' and table_name = 'push_devices'
          and column_name in ('id', 'uid', 'token', 'platform', 'created_at', 'updated_at', 'last_seen_at')) = 7);
    res := push_chk(res, 'the table is closed to every browser-facing request',
      (select relrowsecurity from pg_class where oid = to_regclass('bsu_social.push_devices'))
      and (select count(*) from pg_policies where schemaname = 'bsu_social' and tablename = 'push_devices') = 0);
    res := push_chk(res, 'a player cannot read the addresses', not has_table_privilege('authenticated', 'bsu_social.push_devices', 'select'));

    -- keeping an address
    perform set_config('bsu.uid', '', true);
    begin
      r := rpc_register_push(jsonb_build_object('token', ok_token, 'platform', 'android'));
      res := push_chk(res, 'an address is not kept for nobody', false);
    exception when others then
      res := push_chk(res, 'an address is not kept for nobody', sqlerrm = 'Please sign in first.');
    end;
    perform set_config('bsu.uid', a, true);
    r := rpc_register_push(jsonb_build_object('token', ok_token, 'platform', 'android'));
    res := push_chk(res, 'an address is kept for the signed-in player', r->>'saved' = 'true');
    res := push_chk(res, 'the same address twice is still one row',
      (select count(*) from push_devices where uid = a) = 1);
    r := rpc_register_push(jsonb_build_object('token', 'has spaces and is not an address'));
    res := push_chk(res, 'an address that is not an address is refused', r ? '__error');

    -- the proof the settings screen asks for
    r := rpc_push_test('{}'::jsonb);
    res := push_chk(res, 'the account can be reached, and says so', r->>'requested' = 'true');

    -- the sender's door
    select count(*) into n from public.bsu_push_targets(array[a]::text[]);
    res := push_chk(res, 'the sender reads the addresses for one account', n = 1);
    select count(*) into n from public.bsu_push_targets(array[b]::text[]);
    res := push_chk(res, 'the sender reads nothing for an account with no phone', n = 0);

    -- a phone that changes hands stops hearing from the old account
    perform set_config('bsu.uid', b, true);
    r := rpc_register_push(jsonb_build_object('token', ok_token, 'platform', 'android'));
    res := push_chk(res, 'a phone used by another account belongs to the newest',
      (select count(*) from push_devices where token = ok_token and uid = b) = 1
      and (select count(*) from push_devices where token = ok_token and uid = a) = 0);

    -- eight phones are enough
    for n in 1..10 loop
      r := rpc_register_push(jsonb_build_object('token', 'Phone-' || lpad(n::text, 3, '0') || repeat('x', 24), 'platform', 'android'));
    end loop;
    res := push_chk(res, 'one account keeps at most eight phones', (select count(*) from push_devices where uid = b) = 8);

    -- forgetting
    r := rpc_forget_push('{}'::jsonb);
    res := push_chk(res, 'turning notices off forgets every phone of this account',
      r->>'forgotten' = 'true' and (select count(*) from push_devices where uid = b) = 0);

    -- a browser cannot post a notice on its own
    res := push_chk(res, 'only the sender may post a notice',
      not has_function_privilege('authenticated', 'public.bsu_push_targets(text[])', 'execute'));

    raise exception 'bsu-push-selftest-rollback';
  exception when others then
    if sqlerrm <> 'bsu-push-selftest-rollback' then crash := sqlstate || ' ' || sqlerrm; end if;
  end;
  select coalesce(jsonb_agg(row_to_json(p)), '[]'::jsonb) into phones
    from push_devices p where p.uid like 'zz-push-%';
  return jsonb_build_object(
    'passed', (select count(*) from jsonb_array_elements(res) x where (x->>'ok')::boolean),
    'failed', (select coalesce(jsonb_agg(x->>'n'), '[]'::jsonb) from jsonb_array_elements(res) x where not (x->>'ok')::boolean),
    'crash', crash,
    'left_behind', jsonb_array_length(phones));
end $$;

revoke all on function bsu_social.push_selftest() from public, anon, authenticated;
