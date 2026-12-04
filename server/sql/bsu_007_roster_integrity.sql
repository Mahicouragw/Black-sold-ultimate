-- --------------------------------------------------------- roster integrity
-- One account, one hero per name.
--
-- A player's roster is a map of slot id → hero. Nothing used to stop the same
-- hero appearing in it twice under two slots: a guest hero carried into the
-- account, or a sign-in that thought the account was empty, wrote a second copy
-- with the same name, the same level and a different location. "My Heroes" then
-- listed the same hero again and again, and the cloud save grew every time the
-- player signed in on another device.
--
-- The roster is now normalised in the database itself, on every write, so this
-- holds for every version of the game that can still talk to it — including a
-- phone that has not updated yet:
--
--   1. Of several slots holding the same hero name, only the furthest-along one
--      is kept (level, then experience, then the time it was saved).
--   2. The kept hero's name is registered in hero_names, so a name is owned by
--      one account and can never be claimed by another player. A name somebody
--      else already owns is left alone rather than taken away from them.
--   3. activeHeroId always points at a hero that still exists in the roster.

create or replace function bsu_social.hero_rank(hero jsonb) returns text
language sql immutable as $$
  select lpad(greatest(coalesce((hero->'player'->>'level')::bigint, 0), 0)::text, 6, '0')
      || lpad(greatest(coalesce((hero->'player'->>'xp')::bigint, 0), 0)::text, 12, '0')
      || lpad(greatest(coalesce((hero->>'savedAt')::bigint, 0), 0)::text, 18, '0');
$$;

create or replace function bsu_social.hero_key(hero jsonb) returns text
language sql immutable as $$
  select lower(btrim(coalesce(hero->'player'->>'name', '')));
$$;

create or replace function bsu_social.tidy_roster() returns trigger
language plpgsql security definer set search_path = bsu_social, pg_temp as $$
declare
  heroes jsonb := coalesce(new.save_data->'heroes', '{}'::jsonb);
  best_slot jsonb := '{}'::jsonb;
  best_rank jsonb := '{}'::jsonb;
  kept jsonb := '{}'::jsonb;
  rec record;
  name_key text;
  rank text;
  slot text;
  active text := new.save_data->>'activeHeroId';
  owner text := new.user_id;
  display text;
begin
  if jsonb_typeof(heroes) is distinct from 'object' then return new; end if;

  -- Pass one: which slot is the furthest-along copy of each name?
  for rec in select h.key as slot, h.value as hero from jsonb_each(heroes) h loop
    name_key := bsu_social.hero_key(rec.hero);
    if name_key = '' then continue; end if;                     -- unnamed: never merged
    rank := bsu_social.hero_rank(rec.hero);
    if best_rank->>name_key is null or rank > (best_rank->>name_key) then
      best_rank := jsonb_set(best_rank, array[name_key], to_jsonb(rank));
      best_slot := jsonb_set(best_slot, array[name_key], to_jsonb(rec.slot));
    end if;
  end loop;

  -- Pass two: keep one copy per name, and keep every unnamed hero.
  for rec in select h.key as slot, h.value as hero from jsonb_each(heroes) h loop
    name_key := bsu_social.hero_key(rec.hero);
    if name_key <> '' and (best_slot->>name_key) <> rec.slot then continue; end if;
    kept := kept || jsonb_build_object(rec.slot, rec.hero);
  end loop;

  -- The active hero must still exist.
  if active is null or not (kept ? active) then
    name_key := bsu_social.hero_key(heroes->active);
    if name_key <> '' and best_slot ? name_key then
      active := best_slot->>name_key;
    else
      select h.key into active from jsonb_each(kept) h order by h.key limit 1;
    end if;
  end if;

  -- A kept hero's name belongs to this account, unless another player owns it.
  for rec in select h.key as slot, h.value as hero from jsonb_each(kept) h loop
    name_key := bsu_social.hero_key(rec.hero);
    if name_key = '' then continue; end if;
    display := btrim(coalesce(rec.hero->'player'->>'name', ''));
    insert into hero_names (normalized_name, owner_id, hero_slot, hero_name)
      values (left(name_key, 40), owner, left(rec.slot, 80), left(display, 40))
      on conflict (normalized_name) do update
        set hero_slot = excluded.hero_slot, hero_name = excluded.hero_name
        where hero_names.owner_id = excluded.owner_id;
  end loop;

  new.save_data := jsonb_set(new.save_data, '{heroes}', kept, true);
  new.save_data := jsonb_set(new.save_data, '{activeHeroId}', coalesce(to_jsonb(active), 'null'::jsonb), true);
  return new;
end $$;

drop trigger if exists tidy_roster on bsu_social.game_saves;
create trigger tidy_roster before insert or update on bsu_social.game_saves
  for each row execute function bsu_social.tidy_roster();

-- One pass over the saves that already exist, so a roster that already holds
-- duplicates is repaired the next time it is read as well as written.
create or replace function bsu_social.tidy_all_rosters() returns integer
language plpgsql security definer set search_path = bsu_social, pg_temp as $$
declare n integer := 0;
begin
  with touched as (
    update game_saves set save_data = save_data where true returning 1
  ) select count(*) into n from touched;
  return n;
end $$;
