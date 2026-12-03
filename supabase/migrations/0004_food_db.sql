-- Momig 0004: food database, rough portions, favourites and repeats. Run once in the SQL editor, after 0003, and
-- before the app version that uses it goes live. Safe to run twice.
--
--  * food_entries.source: where the name and estimate came from. New: 'usda' (the built-in USDA FoodData Central
--    list), 'packaged' (Open Food Facts), 'favourite' (one tap on a favourite), 'repeat' ("Again today?").
--  * food_entries.portion: the rough size she picked for a database food ('small' | 'medium' | 'large'), else null.
--  * settings.favourite_foods: her favourites, newest first: [{ "name", "kcal", "portion" }], up to 30.

alter table public.food_entries drop constraint if exists food_entries_source_check;
alter table public.food_entries add constraint food_entries_source_check
  check (source in ('manual', 'recent', 'pick', 'usda', 'packaged', 'favourite', 'repeat'));

alter table public.food_entries add column if not exists portion text;
alter table public.food_entries drop constraint if exists food_entries_portion_check;
alter table public.food_entries add constraint food_entries_portion_check check (portion is null or portion in ('small', 'medium', 'large'));

alter table public.settings add column if not exists favourite_foods jsonb not null default '[]'::jsonb;
alter table public.settings drop constraint if exists settings_favourite_foods_check;
alter table public.settings add constraint settings_favourite_foods_check check (
  jsonb_typeof(favourite_foods) = 'array'
  and jsonb_array_length(favourite_foods) <= 30
  and pg_column_size(favourite_foods) <= 12000
);
