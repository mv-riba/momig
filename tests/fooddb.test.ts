// Food databases: search, rough portions, the USDA converter and Open Food Facts results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchFoods, portionOf, portionText, pickPortion, toUsdaFile, fromUsdaFile, displayName, type DbFood } from '../src/lib/fooddb.ts';
import { fromOff } from '../src/lib/off.ts';
// @ts-ignore: a plain .mjs script
import { convertFolder, parseCsvLine } from '../scripts/usda-foods.mjs';

const f = (name: string, kcal100 = 100, portion: DbFood['portion'] = null): DbFood => ({ name, kcal100, portion, from: 'usda' });
const foods = [f('Banana bread, homemade, with nuts'), f('Banana, raw'), f('Bread, white'), f('Egg, whole, boiled'), f('Oatmeal, regular or quick, made with milk'), f('Yogurt, Greek, plain')];

test('every word she types must start a word of the name; the plain food comes first', () => {
  assert.deepEqual(searchFoods(foods, 'banana').map(x => x.name), ['Banana, raw', 'Banana bread, homemade, with nuts']);
  assert.deepEqual(searchFoods(foods, 'bananas').map(x => x.name)[0], 'Banana, raw', 'plurals fold');
  assert.deepEqual(searchFoods(foods, 'greek yog').map(x => x.name), ['Yogurt, Greek, plain']);
  assert.deepEqual(searchFoods(foods, 'eggs').map(x => x.name), ['Egg, whole, boiled']);
  assert.deepEqual(searchFoods(foods, 'oat milk').map(x => x.name), ['Oatmeal, regular or quick, made with milk']);
  assert.deepEqual(searchFoods(foods, '  '), []);
  assert.deepEqual(searchFoods(foods, 'pizza'), []);
});

test('British words find USDA’s American ones, and the generic food comes first', () => {
  const us = [f('Oatmeal, NFS'), f('Oatmeal, multigrain'), f('Yogurt, NFS'), f('Shrimp, NFS'), f('Potato chips, NFS'), f('Crisp, apple'), f('Bread, white'), f('Bread, white, toasted'), f('French toast, plain'),
    f('Fish, salmon, NFS'), f('Fish, salmon, raw'), f('Salmon salad'), f('Egg foo yung, NFS'), f('Egg, whole, boiled')];
  const names = (q: string) => searchFoods(us, q).map(x => x.name);
  assert.equal(names('porridge')[0], 'Oatmeal, NFS');
  assert.equal(names('yoghurt')[0], 'Yogurt, NFS');
  assert.equal(names('prawns')[0], 'Shrimp, NFS');
  assert.deepEqual(names('crisps'), ['Potato chips, NFS'], 'not the apple crisp pudding');
  assert.deepEqual(names('toast'), ['Bread, white, toasted']);
  assert.deepEqual(names('french toast'), ['French toast, plain']);
  assert.equal(names('toast with butter')[0], 'Bread, white, toasted', 'no match for every word: the first word');
  assert.equal(names('salmon')[0], 'Fish, salmon, NFS');
  assert.equal(names('egg')[0], 'Egg, whole, boiled', 'a dish’s NFS doesn’t win over the food');
  assert.equal(displayName('Fish, salmon, NFS'), 'Fish, salmon');
  assert.equal(displayName('Bread, reduced calorie, white or NFS, toasted'), 'Bread, reduced calorie, white or unspecified, toasted');
});

test('rough portions: small 0.6×, medium the typical portion, large 1.5×; kcal rounded to 5', () => {
  const oats = f('Oatmeal', 102, { label: 'a typical portion', grams: 240 });
  assert.deepEqual(portionOf(oats, 'medium'), { grams: 240, kcal: 245 });
  assert.deepEqual(portionOf(oats, 'small'), { grams: 144, kcal: 145 });
  assert.deepEqual(portionOf(oats, 'large'), { grams: 360, kcal: 365 });
  assert.equal(portionText(oats, 'medium'), 'about 240 g');
  const banana = f('Banana', 89, { label: '1 medium', grams: 118 });
  assert.equal(portionText(banana, 'medium'), 'about 1 medium (118 g)');
  assert.equal(portionText(banana, 'large'), 'about 177 g');
  assert.deepEqual(portionOf(f('Unknown', 250), 'medium'), { grams: 100, kcal: 250 }, 'no typical portion: 100 g');
  assert.equal(portionOf(f('Oil', 900, { label: 'bottle', grams: 1000 }), 'large').kcal, 5000, 'never more than Momig stores');
});

test('the typical portion: FNDDS “Quantity not specified”, else the first listed', () => {
  assert.deepEqual(pickPortion([{ seq_num: '2', portion_description: '1 cup', gram_weight: '240' }, { seq_num: '3', portion_description: 'Quantity not specified', gram_weight: '245' }]), { label: 'a typical portion', grams: 245 });
  assert.deepEqual(pickPortion([{ seq_num: '2', portion_description: '1 cup, sliced', gram_weight: '150' }, { seq_num: '1', portion_description: '1 medium', gram_weight: '118' }]), { label: '1 medium', grams: 118 });
  assert.deepEqual(pickPortion([{ seq_num: '1', amount: '1', unit: 'cup', modifier: 'sliced', gram_weight: '150' }]), { label: '1 cup sliced', grams: 150 });
  assert.equal(pickPortion([{ seq_num: '1', gram_weight: '0' }]), null);
});

test('CSV lines with quotes and commas', () => {
  assert.deepEqual(parseCsvLine('"1","Banana, raw","a ""b"" c",""'), ['1', 'Banana, raw', 'a "b" c', '']);
});

test('the USDA converter keeps FNDDS and SR Legacy foods with energy, skips branded, dedupes names', async () => {
  const { list } = await convertFolder('tests/fixtures/usda');
  const file = toUsdaFile(list, 'USDA FoodData Central (test), public domain');
  const names = file.foods.map(x => x[0]);
  assert.ok(names.includes('Banana, raw') && names.includes('Bananas, raw') && names.includes('Water, tap'));
  assert.ok(!names.some(n => /Branded/.test(n)), 'branded foods are left to Open Food Facts');
  assert.ok(!names.includes('No energy listed'));
  assert.ok(names.includes('Soup, vegetable'), 'FNDDS files store energy under its nutrient number, 208');
  assert.ok(!names.includes('Baby food, apples'), 'foods for babies are left out');
  const oats = fromUsdaFile(file).find(x => x.name.startsWith('Oatmeal'))!;
  assert.deepEqual([oats.kcal100, oats.portion], [102, { label: 'a typical portion', grams: 240 }]);
  const sr = file.foods.find(x => x[0] === 'Bananas, raw')!;
  assert.deepEqual(sr, ['Bananas, raw', 89, '1 cup sliced', 150], 'Energy (1008) wins over Atwater; SR unit names used');
  const twice = toUsdaFile([...list, ...list], 'x');
  assert.equal(twice.foods.length, file.foods.length, 'the same name only once');
});

test('Open Food Facts results: kcal per 100 g, serving as the portion, brand; nothing without calories', () => {
  assert.deepEqual(fromOff({ product_name: 'Oat bar', brands: 'Brand A, Brand B', nutriments: { 'energy-kcal_100g': 410 }, serving_quantity: 40, serving_size: '1 bar (40 g)' }),
    { name: 'Oat bar', kcal100: 410, portion: { label: '1 bar (40 g)', grams: 40 }, brand: 'Brand A', from: 'packaged' });
  assert.equal(fromOff({ product_name: 'Juice', nutriments: { energy_100g: 418.4 } })!.kcal100, 100, 'kJ only → kcal');
  assert.equal(fromOff({ product_name: 'Mystery', nutriments: {} }), null);
  assert.equal(fromOff({ product_name: '', nutriments: { 'energy-kcal_100g': 100 } }), null);
  assert.equal(fromOff({ product_name: 'Bad', nutriments: { 'energy-kcal_100g': 5000 } }), null);
});
