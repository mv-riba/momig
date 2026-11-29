// Today's gentle moment: which routine to suggest, at which level. Pure and unit-tested.
// The pace is hers: the level is the one she last chose to do. "Too much" quietly steps the suggestion down;
// nothing ever steps it up on its own. With "Offer me a little more" on and her last answer "Could do a bit
// more", Momig *offers* one routine a level up next to the usual suggestion. She decides.
import { ROUTINES, type Routine } from './routines';
import type { Level, MoveEntry } from './types';

/** Her finished routines, newest first. */
export const routinesDone = (move: MoveEntry[]) => move.filter(m => m.kind === 'gentle' && m.routine_id && m.level).sort((a, b) => b.at.localeCompare(a.at));

/** The level to suggest: the level of her latest routine, one lower if it felt like too much; 1 to start with. */
export function currentLevel(move: MoveEntry[]): Level {
  const last = routinesDone(move)[0];
  if (!last) return 1;
  const lv = last.level as Level;
  return (last.feel === 'too_much' ? Math.max(1, lv - 1) : lv) as Level;
}

/** Small stable hash, so the suggestion stays the same all day on every phone. */
const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** The suggestion for a day. `offset` is how many times she tapped "Another one". */
export function dailyPick(dayKey: string, level: Level, offset = 0, list: Routine[] = ROUTINES): Routine {
  const at = list.filter(r => r.level === level);
  const pool = at.length ? at : list.filter(r => r.level === 1);
  return pool[(hash(dayKey) + offset) % pool.length];
}

/** A routine one level up, offered (never chosen for her) when she asked for that and said the last one felt easy. */
export function offerUp(move: MoveEntry[], offerMore: boolean | undefined, dayKey: string, list: Routine[] = ROUTINES): Routine | null {
  if (!offerMore) return null;
  const last = routinesDone(move)[0];
  if (!last || last.feel !== 'more' || !last.level || last.level >= 3) return null;
  const up = (last.level + 1) as Level;
  const sameFamily = list.find(r => r.level === up && r.family === list.find(x => x.id === last.routine_id)?.family);
  return sameFamily ?? (list.some(r => r.level === up) ? dailyPick(dayKey, up, 0, list) : null);
}
