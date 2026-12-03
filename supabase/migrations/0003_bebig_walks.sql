-- Momig 0003: walks from Bebig (one way: Bebig → Momig). Run once in the SQL editor, after 0002, and before the app
-- version that uses it goes live. Until it has run, walks brought in from Bebig wait on the phone and are retried.
--
--  * A walk from Bebig is an ordinary movement entry of kind 'pram_walk', so Today, Week and small wins count it.
--  * source = 'bebig' marks it. Its move_id is the Bebig entry's own id, so the same walk can never be saved twice,
--    from any of her phones. Nothing is ever written to Bebig.
--  * Entries she logs in Momig have no source (null).
-- Safe to run twice.

alter table public.move_entries add column if not exists source text;

alter table public.move_entries drop constraint if exists move_entries_source_check;
alter table public.move_entries add constraint move_entries_source_check
  check (source is null or (source = 'bebig' and kind = 'pram_walk' and routine_id is null));
