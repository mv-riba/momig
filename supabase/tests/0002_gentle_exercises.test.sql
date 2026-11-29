\set ON_ERROR_STOP 1
-- Checks for 0002_gentle_exercises.sql, on a fresh database after the stub and all migrations.
-- Every line printed should end in "t".
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000c1', 'c@x.fi', '{}');
create function pg_temp.as_user(u text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims', json_build_object('sub', u)::text, false); end $$;
create function pg_temp.blocked(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;

select 'new settings: offer_more off, no notice read' as t, (not offer_more and exercise_notice_at is null) as ok from settings where user_id = '00000000-0000-0000-0000-0000000000c1';

set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
update settings set offer_more = true, exercise_notice_at = now();
select 'she can switch offer_more on and record the notice' as t, (offer_more and exercise_notice_at is not null) as ok from settings;

insert into move_entries (move_id, at, kind, minutes, routine_id, level, feel) values ('44444444-0000-0000-0000-000000000001', now(), 'gentle', 5, 'core-1', 1, 'just_right');
select 'a finished routine is saved' as t, count(*) = 1 as ok from move_entries where routine_id = 'core-1' and level = 1 and feel = 'just_right';
select 'a gentle exercise without a routine is fine' as t, not pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes) values (gen_random_uuid(), now(), 'gentle', 10)$q$) as ok;
select 'old kinds still work' as t, not pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes) values (gen_random_uuid(), now(), 'walk', 10)$q$) as ok;
update move_entries set feel = 'more' where move_id = '44444444-0000-0000-0000-000000000001';
select 'how it felt can be answered later' as t, feel = 'more' as ok from move_entries where move_id = '44444444-0000-0000-0000-000000000001';
select 'level must be 1 to 3' as t, pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, routine_id, level) values (gen_random_uuid(), now(), 'gentle', 5, 'core-1', 4)$q$) as ok;
select 'unknown feeling refused' as t, pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, feel) values (gen_random_uuid(), now(), 'gentle', 5, 'great')$q$) as ok;
select 'routine only on a gentle exercise' as t, pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, routine_id) values (gen_random_uuid(), now(), 'walk', 5, 'walk-1')$q$) as ok;
select 'routine id is a short slug' as t, pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, routine_id) values (gen_random_uuid(), now(), 'gentle', 5, repeat('x', 41))$q$)
  and pg_temp.blocked($q$insert into move_entries (move_id, at, kind, minutes, routine_id) values (gen_random_uuid(), now(), 'gentle', 5, '<script>')$q$) as ok;
reset role;
