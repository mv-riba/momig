\set ON_ERROR_STOP 1
-- Checks for 0004_food_db.sql, on a fresh database after the stub and all migrations.
-- Every line printed should end in "t".
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e1', 'e@x.fi', '{}');
create function pg_temp.as_user(u text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claims', json_build_object('sub', u)::text, false); end $$;
create function pg_temp.blocked(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;

select 'new settings start with no favourites' as t, favourite_foods = '[]'::jsonb as ok from settings where user_id = '00000000-0000-0000-0000-0000000000e1';

set role authenticated; select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select 'a USDA food with a portion is saved' as t, not pg_temp.blocked($q$insert into food_entries (food_id, at, name, kcal, source, portion) values (gen_random_uuid(), now(), 'Oatmeal, cooked', 170, 'usda', 'medium')$q$) as ok;
select 'packaged, favourite and repeat sources are fine' as t,
  not pg_temp.blocked($q$insert into food_entries (food_id, at, name, kcal, source) values (gen_random_uuid(), now(), 'Oat bar', 190, 'packaged'), (gen_random_uuid(), now(), 'Toast', 150, 'favourite'), (gen_random_uuid(), now(), 'Toast', 150, 'repeat')$q$) as ok;
select 'old entries without a portion still work' as t, not pg_temp.blocked($q$insert into food_entries (food_id, at, name, kcal, source) values (gen_random_uuid(), now(), 'Apple', 95, 'pick')$q$) as ok;
select 'unknown portion refused' as t, pg_temp.blocked($q$insert into food_entries (food_id, at, name, source, portion) values (gen_random_uuid(), now(), 'Soup', 'usda', 'huge')$q$) as ok;
select 'unknown source refused' as t, pg_temp.blocked($q$insert into food_entries (food_id, at, name, source) values (gen_random_uuid(), now(), 'Soup', 'ai')$q$) as ok;
update settings set favourite_foods = '[{"name": "Porridge", "kcal": 250, "portion": "medium"}]';
select 'she can save favourites' as t, jsonb_array_length(favourite_foods) = 1 as ok from settings;
select 'favourites must be a list' as t, pg_temp.blocked($q$update settings set favourite_foods = '{"name": "x"}'$q$) as ok;
select 'at most 30 favourites' as t, pg_temp.blocked($q$update settings set favourite_foods = (select jsonb_agg(jsonb_build_object('name', 'f' || i, 'kcal', 1)) from generate_series(1, 31) i)$q$) as ok;
select 'no oversized favourites' as t, pg_temp.blocked($q$update settings set favourite_foods = jsonb_build_array(jsonb_build_object('name', repeat('x', 20000)))$q$) as ok;
reset role;
