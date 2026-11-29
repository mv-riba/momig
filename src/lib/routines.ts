// The gentle exercise library: a fixed template, built into the app (no database table).
// General guidance only, not medical advice. Before launch, a physio or midwife who works with women after
// birth reads these texts once. Wording rules: plain words, no "bounce back", no calories burned, no weight or
// body shape, nothing that sounds like a diagnosis. Every routine screen also ends with "Stop if anything hurts".
//
// Levels: 1 = very gentle (where everyone starts), 2 = gentle, 3 = a little more. She only moves up by choosing
// to. ids are stored with finished routines, so never rename or reuse one; retire it instead.
import type { Level } from './types';

export type Family = 'breathing' | 'neck' | 'stretch' | 'posture' | 'walk' | 'core';
export interface Routine { id: string; family: Family; level: Level; title: string; about: string; minutes: number; steps: string[]; note?: string }

export const FAMILIES: { id: Family; label: string }[] = [
  { id: 'breathing', label: 'Breathing and rest' },
  { id: 'neck', label: 'Neck and shoulders' },
  { id: 'stretch', label: 'Gentle stretches' },
  { id: 'posture', label: 'Posture' },
  { id: 'walk', label: 'Walking' },
  { id: 'core', label: 'Pelvic floor and core' },
];
export const LEVEL_LABEL: Record<Level, string> = { 1: 'Very gentle', 2: 'Gentle', 3: 'A little more' };

const PELVIC_NOTE = 'If you’ve been given different advice about your pelvic floor or tummy muscles, follow that instead.';

export const ROUTINES: Routine[] = [
  // ---- level 1: very gentle ----
  { id: 'breathe-1', family: 'breathing', level: 1, minutes: 3, title: 'Slow breathing',
    about: 'A few calm minutes, sitting or lying down. Fine to do while the baby sleeps on you.',
    steps: [
      'Sit or lie somewhere comfortable. Let your shoulders drop.',
      'Rest one hand on your chest and one on your tummy.',
      'Breathe in gently through your nose and let your tummy rise under your hand.',
      'Breathe out slowly, a little longer than you breathed in.',
      'Keep going for a few minutes. If you feel light-headed, go back to breathing normally.',
    ] },
  { id: 'neck-1', family: 'neck', level: 1, minutes: 4, title: 'Neck and shoulder release',
    about: 'For the stiffness that comes from feeding, carrying and looking down a lot.',
    steps: [
      'Sit tall with your feet flat on the floor.',
      'Roll your shoulders slowly back five times, then forward five times.',
      'Tilt one ear towards your shoulder and stay for three slow breaths. Then the other side.',
      'Gently draw your chin back, as if making a double chin, and let go. Five times.',
      'Stay in a range that feels comfortable. Nothing should pull hard.',
    ] },
  { id: 'stretch-1', family: 'stretch', level: 1, minutes: 5, title: 'Seated stretches',
    about: 'Easy stretches on a chair or the edge of the bed.',
    steps: [
      'Sit near the front of a chair with your feet flat.',
      'Reach both arms up, only as high as feels fine, and take two slow breaths.',
      'Reach one arm up and over to the side, then the other. Three times each way.',
      'Circle each ankle slowly, five times each direction.',
      'Straighten one leg with the heel on the floor and toes up. Sit tall and hold for three breaths. Then the other leg.',
    ] },
  { id: 'posture-1', family: 'posture', level: 1, minutes: 3, title: 'Posture reset',
    about: 'A quick reset after a feed or a long carry.',
    steps: [
      'Stand or sit tall, feet about hip-width apart.',
      'Gently draw your shoulder blades back and down. Hold for three breaths, then relax. Five times.',
      'Let your arms hang and turn your palms to face forwards to open your chest. Hold for three breaths.',
      'Finish with a few slow shoulder rolls.',
    ] },
  { id: 'walk-1', family: 'walk', level: 1, minutes: 10, title: 'A short, easy walk',
    about: 'Indoors or out, with or without the pram.',
    steps: [
      'Walk at an easy pace. You should be able to chat comfortably.',
      'Keep your shoulders relaxed and let your arms swing.',
      'Turn back whenever you like. A walk to the end of the street counts.',
    ] },
  { id: 'core-1', family: 'core', level: 1, minutes: 5, title: 'Pelvic floor and breathing',
    about: 'Gentle squeezes and full relaxing, timed with your breath.', note: PELVIC_NOTE,
    steps: [
      'Lie on your back with your knees bent, or sit upright.',
      'Breathe in and let your tummy and pelvic floor relax.',
      'Breathe out and gently squeeze and lift your pelvic floor, as if holding in wind. Let your lower tummy draw in lightly.',
      'Hold for a couple of seconds, then let go completely. Relaxing matters as much as squeezing.',
      'Repeat up to ten times, with a rest whenever you need one.',
    ] },

  // ---- level 2: gentle ----
  { id: 'stretch-2', family: 'stretch', level: 2, minutes: 7, title: 'Standing stretches',
    about: 'Hold on to a chair or the kitchen counter for balance.',
    steps: [
      'Stand facing a chair or counter with your hands resting on it.',
      'Step one foot back and press the heel down to stretch your calf. Hold for three breaths, then swap.',
      'Stand in a small step, back knee soft, and tuck your bottom under slightly to feel a stretch at the front of the back hip. Hold for three breaths, then swap.',
      'Reach one arm up and over to the side, then the other. Three times each way.',
      'Finish with slow shoulder rolls.',
    ] },
  { id: 'posture-2', family: 'posture', level: 2, minutes: 6, title: 'Wall posture',
    about: 'Uses a wall to help you feel where upright is.',
    steps: [
      'Stand with your back against a wall, feet a small step away from it.',
      'Let your head, shoulders and bottom rest on the wall if they can, without forcing.',
      'Raise your arms to the sides and slide them a little way up and down the wall, slowly. Eight times, in a range that feels easy.',
      'Turn to face the wall, hands on it at shoulder height, and do eight slow, small push-offs.',
    ] },
  { id: 'walk-2', family: 'walk', level: 2, minutes: 20, title: 'A longer walk',
    about: 'A bit more time outside, still at a pace you can chat at.',
    steps: [
      'Start slowly for the first few minutes.',
      'Walk at a steady, comfortable pace. You should still be able to chat.',
      'Choose a route with places to stop or turn back.',
      'Slow down again for the last few minutes.',
    ] },
  { id: 'core-2', family: 'core', level: 2, minutes: 6, title: 'Heel slides',
    about: 'Adds slow leg movement to the pelvic floor breathing.', note: PELVIC_NOTE,
    steps: [
      'Lie on your back with your knees bent and feet flat.',
      'Breathe in and relax. Breathe out and gently lift your pelvic floor.',
      'Keeping that gentle lift, slowly slide one heel along the floor until the leg is nearly straight.',
      'Breathe in as you slide it back. Five times each leg.',
      'Rest between sides, and let everything relax fully at the end.',
    ] },

  // ---- level 3: a little more ----
  { id: 'walk-3', family: 'walk', level: 3, minutes: 30, title: 'A brisker walk',
    about: 'A little warmer and faster, still able to talk.',
    steps: [
      'Walk easily for the first five minutes.',
      'Pick up the pace until you feel a little warmer, but can still talk in full sentences.',
      'Slow down whenever you need to.',
      'Walk easily again for the last five minutes.',
    ] },
  { id: 'core-3', family: 'core', level: 3, minutes: 7, title: 'Gentle bridges',
    about: 'A small lift of the hips, with the pelvic floor breathing.', note: PELVIC_NOTE,
    steps: [
      'Lie on your back with your knees bent and feet flat, hip-width apart.',
      'Breathe out, gently lift your pelvic floor, and raise your hips a little way off the floor.',
      'Breathe in as you lower slowly. Eight times, then rest and repeat once if you like.',
      'If you feel heaviness or pressure low down, stop and mention it to your midwife, doctor or physio.',
    ] },
];

export const routineById = (id: string | null | undefined) => (id ? ROUTINES.find(r => r.id === id) : undefined);
