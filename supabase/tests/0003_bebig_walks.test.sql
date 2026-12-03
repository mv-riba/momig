\set ON_ERROR_STOP 1
-- Checks for 0003_bebig_walks.sql, on a fresh database after the stub and all migrations.
-- Every line printed should end in "t".
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000d1', 'd@x.fi', '{}');
create function pg_temp.as_user(u text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims', json_build_object('sub', u)::text, false); end $$;
create function pg_temp.blocked(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;

set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
insert into move_entries (move_id, at, kind, minutes, source) values ('55555555-0000-0000-0000-000000000001', now() - interval '1 hour', 'pram_walk', 30, 'bebig');
select 'a walk from Bebig is saved as a pram walk' as t, count(*) = 1 as ok from move_entries where source = 'bebig' and kind = 'pram_walk';
select 'the same Bebig walk can’t be saved twice' as t, pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, source) values ('55555555-0000-0000-0000-000000000001', now(), 'pram_walk', 30, 'bebig')$q$) as ok;
select 'an upsert of the same walk updates it' as t, not pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, source) values ('55555555-0000-0000-0000-000000000001', now() - interval '1 hour', 'pram_walk', 45, 'bebig') on conflict (move_id) do update set minutes = excluded.minutes$q$) as ok;
select 'minutes updated' as t, minutes = 45 as ok from move_entries where move_id = '55555555-0000-0000-0000-000000000001';
select 'entries she logs in Momig have no source' as t, not pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes) values (gen_random_uuid(), now(), 'walk', 10)$q$) as ok;
select 'only "bebig" is a known source' as t, pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, source) values (gen_random_uuid(), now(), 'pram_walk', 10, 'other')$q$) as ok;
select 'a walk from Bebig is always a pram walk, never a routine' as t,
  pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, source) values (gen_random_uuid(), now(), 'yoga', 10, 'bebig')$q$) as ok;
reset role;
