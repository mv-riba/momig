-- Momig 0002: gentle exercises (part of Movement). Run once in the SQL editor, after 0001_init.sql,
-- and before the app version that uses it goes live.
--
--  * A finished routine is an ordinary movement entry of kind 'gentle', so Today, Week and small wins count it.
--    It also records which routine (routine_id, from the app's built-in list), its level (1–3) and, if she
--    answered, how it felt ('too_much' | 'just_right' | 'more'). All three are optional: a gentle exercise
--    logged by hand has none of them.
--  * settings.offer_more: "Offer me a little more when I'm ready". Off by default; the app only ever asks.
--  * settings.exercise_notice_at: when she read the one-time safety notice before her first routine.
-- Safe to run twice.

alter table public.move_entries drop constraint if exists move_entries_kind_check;
alter table public.move_entries add constraint move_entries_kind_check
  check (kind in ('walk', 'pram_walk', 'stretching', 'postnatal_class', 'yoga', 'gentle', 'other'));

alter table public.move_entries
  add column if not exists routine_id text,
  add column if not exists level smallint,
  add column if not exists feel text;

alter table public.move_entries drop constraint if exists move_entries_routine_check;
alter table public.move_entries add constraint move_entries_routine_check check (
  (routine_id is null or (kind = 'gentle' and routine_id ~ '^[a-z0-9-]{1,40}$'))
  and (level is null or level between 1 and 3)
  and (feel is null or feel in ('too_much', 'just_right', 'more'))
);

alter table public.settings
  add column if not exists offer_more boolean not null default false,
  add column if not exists exercise_notice_at timestamptz;
