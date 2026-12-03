// Makes public/foods-usda.json from a USDA FoodData Central CSV download (public domain).
//
//   node --import tsx scripts/usda-foods.mjs <folder with the CSVs> [more folders…]
//
// Use the "Survey (FNDDS)" download (everyday foods and dishes as people eat them, with household portions);
// "SR Legacy" works too and can be added as a second folder. Each folder needs food.csv, food_nutrient.csv and
// food_portion.csv (measure_unit.csv is used if it's there). Only names, kcal per 100 g and one typical portion are kept.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pickPortion, tidyName, toUsdaFile, USDA_ENERGY_IDS, isMainEnergy, notForHer } from '../src/lib/fooddb.ts';

/** Minimal CSV line parser (FDC quotes every field; commas and "" inside quotes). */
export function parseCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur); return out;
}
async function* rows(file) {
  if (!fs.existsSync(file)) return;
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  let head = null;
  for await (const line of rl) {
    if (!line.trim()) continue;
    const cells = parseCsvLine(line.replace(/^﻿/, ''));
    if (!head) { head = cells; continue; }
    yield Object.fromEntries(head.map((h, i) => [h, cells[i]]));
  }
}

export async function convertFolder(dir) {
  const foods = new Map(); // fdc_id → { name }
  for await (const r of rows(path.join(dir, 'food.csv'))) {
    if (!/survey_fndds_food|sr_legacy_food|foundation_food/.test(r.data_type ?? '')) continue;
    foods.set(r.fdc_id, { name: tidyName(r.description ?? ''), kcal100: null, portions: [], type: r.data_type });
  }
  for await (const r of rows(path.join(dir, 'food_nutrient.csv'))) {
    const f = foods.get(r.fdc_id); if (!f || !USDA_ENERGY_IDS.includes(r.nutrient_id)) continue;
    const v = Number(r.amount); if (!Number.isFinite(v)) continue;
    // Energy (1008 / 208) wins over the Atwater values when both are there
    if (f.kcal100 == null || isMainEnergy(r.nutrient_id)) f.kcal100 = v;
  }
  const units = new Map();
  for await (const r of rows(path.join(dir, 'measure_unit.csv'))) units.set(r.id, r.name);
  for await (const r of rows(path.join(dir, 'food_portion.csv'))) {
    const f = foods.get(r.fdc_id); if (f) f.portions.push({ ...r, unit: units.get(r.measure_unit_id) });
  }
  const types = new Set([...foods.values()].map(f => f.type));
  const list = [...foods.values()].filter(f => f.kcal100 != null && f.name && !notForHer(f.name)).map(f => ({ name: f.name, kcal100: f.kcal100, portion: pickPortion(f.portions) }));
  return { list, types: [...types] };
}

const LABEL = { survey_fndds_food: 'FNDDS', sr_legacy_food: 'SR Legacy', foundation_food: 'Foundation Foods' };
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const dirs = process.argv.slice(2);
  if (!dirs.length) { console.error('Usage: node --import tsx scripts/usda-foods.mjs <folder> [folder…]'); process.exit(1); }
  const all = []; const sets = new Set();
  for (const d of dirs) { const { list, types } = await convertFolder(d); all.push(...list); types.forEach(t => sets.add(LABEL[t] ?? t)); }
  const file = toUsdaFile(all, `USDA FoodData Central (${[...sets].join(', ')}), public domain`);
  fs.writeFileSync('public/foods-usda.json', JSON.stringify(file));
  console.log(`public/foods-usda.json: ${file.foods.length} foods, ${(fs.statSync('public/foods-usda.json').size / 1024).toFixed(0)} kB`);
}
