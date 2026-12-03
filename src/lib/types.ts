// Data model. Mirrors supabase/migrations/0001_init.sql (column names are the same on both sides).

export interface Settings {
  user_id: string;
  track_food: boolean; track_water: boolean; track_move: boolean;
  kcal_goal: number | null;       // her own number; never suggested
  gentle_notes: boolean;          // under/over notes (only with a goal, never with hide_numbers)
  hide_numbers: boolean;          // no calories anywhere
  water_goal: number;             // glasses a day
  glass_ml: number;
  timezone: string;
  onboarded_at: string | null;
  // Gentle exercises (0002). Optional on the device: absent until she changes them or the server sends them.
  offer_more?: boolean;           // "Offer me a little more when I'm ready"; off by default, Momig only ever asks
  exercise_notice_at?: string | null; // when she read the one-time safety notice
  // Food favourites (0004): one tap logs them again. Synced with her settings; up to 30.
  favourite_foods?: FavouriteFood[];
  updated_at: string;
  server_updated_at?: string;
}

interface EntryBase {
  created_by: string;
  at: string;                     // when it happened (UTC ISO)
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  server_updated_at?: string;     // set by the server; absent = never confirmed by the server
}
export type FoodSource = 'manual' | 'recent' | 'pick' | 'usda' | 'packaged' | 'favourite' | 'repeat';
export type Portion = 'small' | 'medium' | 'large';
export interface FoodEntry extends EntryBase {
  food_id: string; name: string; kcal: number | null; source: FoodSource;
  portion?: Portion | null;       // the rough size she picked for a database food (0004); absent otherwise
}
export interface FavouriteFood { name: string; kcal: number | null; portion?: Portion | null }
export const MAX_FAVOURITES = 30;
export interface WaterEntry extends EntryBase { water_id: string; ml: number }
export type MoveKind = 'walk' | 'pram_walk' | 'stretching' | 'postnatal_class' | 'yoga' | 'gentle' | 'other';
export type Feel = 'too_much' | 'just_right' | 'more';
export type Level = 1 | 2 | 3;
export interface MoveEntry extends EntryBase {
  move_id: string; kind: MoveKind; minutes: number;
  // a finished gentle exercise routine (absent on other movement)
  routine_id?: string | null; level?: Level | null; feel?: Feel | null;
  // 'bebig': a walk brought in from Bebig (0003). Its move_id is the Bebig entry's id, so it's never imported twice.
  source?: 'bebig' | null;
}

export type EntryTable = 'food' | 'water' | 'move';
export type EntryOf<T extends EntryTable> = T extends 'food' ? FoodEntry : T extends 'water' ? WaterEntry : MoveEntry;
export const ID_FIELD = { food: 'food_id', water: 'water_id', move: 'move_id' } as const;

export interface Profile { user_id: string; email: string; display_name: string; updated_at?: string }

export const MOVE_KINDS: { value: MoveKind; label: string }[] = [
  { value: 'walk', label: 'Walk' }, { value: 'pram_walk', label: 'Pram walk' }, { value: 'stretching', label: 'Stretching' },
  { value: 'postnatal_class', label: 'Postnatal class' }, { value: 'yoga', label: 'Yoga' }, { value: 'gentle', label: 'Gentle exercise' },
  { value: 'other', label: 'Other' },
];
export const moveLabel = (k: MoveKind) => MOVE_KINDS.find(m => m.value === k)?.label ?? 'Movement';
