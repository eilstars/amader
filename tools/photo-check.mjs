#!/usr/bin/env node
/**
 * Photo check: how well does Mado guess the starch and the amount on real plates?
 *
 * Runs your labelled photos through the same deployed "recognize-meal" function the app uses,
 * so it tests exactly what families will see. No Anthropic key is needed on your computer.
 *
 * 1. Put 20 to 30 JPEG photos of real plates in one folder (Android photos are JPEG; on iPhone,
 *    send them to yourself on WhatsApp or set Camera > Formats > Most Compatible).
 * 2. In the same folder make labels.csv, one line per photo, with what was really on the plate:
 *
 *      file,starch,amount
 *      dinner1.jpg,rice,2.5
 *      lunch2.jpg,roti,2
 *      breakfast.jpg,bread,1
 *      salad.jpg,none,0
 *
 *    starch is one of rice, roti, bread, noodles, potato, other, none.
 *    amount is in handfuls for rice, noodles, potato and other; pieces for roti; slices for bread. Halves are fine.
 *    An optional fourth column, starch_share, is how much of the plate the starch covers: 0, 25, 50, 75 or 100.
 *    Add it to score the plate split too:   dinner1.jpg,rice,2.5,50
 * 3. Run it with the app's two public Supabase values (the same ones in .env):
 *
 *      EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_ANON_KEY=... node tools/photo-check.mjs path/to/folder
 *
 * It makes a throwaway "Photo check" family to sign in with (the function only reads photos for people
 * with a seat), sends each photo, then prints each guess and a score, and writes results.csv in the folder.
 * The function allows 30 photos per person per day, so a new throwaway family is made for every 30 photos.
 *
 * Comparing models: the function reads RECOGNIZE_MODEL. Run the same folder once per model and keep the
 * cheapest one that passes the ship bar printed at the end:
 *      supabase secrets set RECOGNIZE_MODEL=claude-haiku-5-5   (then run this again)
 * The cost of each run shows in the ai_costs table (see supabase/schema.sql).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { Jimp } from 'jimp';

const STARCHES = ['rice', 'roti', 'bread', 'noodles', 'potato', 'other', 'none'];

function fail(message) {
  console.error(message);
  process.exit(1);
}

const folder = process.argv[2] ? resolve(process.argv[2]) : fail('Give the folder of photos: node tools/photo-check.mjs path/to/folder');
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) fail('Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (the same values the app uses).');

const csv = await readFile(join(folder, 'labels.csv'), 'utf8').catch(() => fail(`No labels.csv in ${folder}.`));
const labels = csv
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !/^file\s*,/i.test(line))
  .map((line, i) => {
    const [file, starch, amount, share] = line.split(',').map((s) => s.trim());
    const s = (starch ?? '').toLowerCase();
    const n = Number(amount);
    const sh = share === undefined || share === '' ? null : Number(share);
    if (!file || !STARCHES.includes(s) || !Number.isFinite(n)) fail(`labels.csv line ${i + 2} should look like: photo.jpg,rice,2.5`);
    if (sh !== null && !(Number.isFinite(sh) && sh >= 0 && sh <= 100)) fail(`labels.csv line ${i + 2}: starch_share should be 0, 25, 50, 75 or 100`);
    return { file, starch: s, amount: n, share: sh };
  });
if (!labels.length) fail('labels.csv has no photos in it.');
if (labels.length > 300) fail('Use at most 300 photos a run.');

// The same shrink the app does before sending: at most 1000 pixels on the long side, JPEG.
async function photoBase64(file) {
  const img = await Jimp.read(join(folder, file));
  img.scaleToFit({ w: 1000, h: 1000 });
  const buf = await img.getBuffer('image/jpeg', { quality: 70 });
  return buf.toString('base64');
}

// Each throwaway family can read 30 photos a day, so a fresh one is made for every 30.
let db = null;
let meId = null;
async function freshFamily() {
  if (db && meId) await db.rpc('delete_me', { p_member: meId }).then(() => undefined, () => undefined);
  db = createClient(url, key, { auth: { persistSession: false } });
  const signIn = await db.auth.signInAnonymously();
  if (signIn.error) fail(`Could not sign in: ${signIn.error.message}. Is anonymous sign-in on in Supabase?`);
  const fam = await db.rpc('create_family', { p_my_name: 'Photo check', p_parent_name: 'Plate', p_goal_food: 'Rice', p_goal_handfuls: 2 });
  if (fam.error) fail(`Could not make the test family: ${fam.error.message}`);
  meId = fam.data.me_id;
}

const rows = [];
for (const [index, label] of labels.entries()) {
  if (index % 30 === 0) await freshFamily();
  let guess = null;
  let note = '';
  try {
    const image = await photoBase64(label.file);
    const { data, error } = await db.functions.invoke('recognize-meal', { body: { image, goal_food: 'Rice', unit: 'handfuls', party: false } });
    if (error) note = error.message;
    else if (data?.limit) note = 'daily limit reached';
    else guess = data?.guess ?? null;
    if (!guess && !note) note = 'no guess (not food, or too unclear)';
  } catch (e) {
    note = e instanceof Error ? e.message : String(e);
  }
  // "Sure" follows the app (src/guess.ts): what Mado isn't sure of is asked, not filled in.
  const sure = guess?.sure ?? { starch: !!guess?.starch, amount: typeof guess?.starchAmount === 'number', shares: !!guess?.parts };
  const gStarch = guess?.starch && sure.starch ? String(guess.starch).toLowerCase() : null;
  const gAmount = gStarch && sure.amount && typeof guess?.starchAmount === 'number' ? guess.starchAmount : null;
  const gShare = guess?.parts && sure.shares ? guess.parts.grain : null;
  const starchRight = gStarch === label.starch;
  const off = gAmount === null ? null : Math.abs(gAmount - label.amount);
  const shareOff = gShare === null || label.share === null ? null : Math.abs(gShare - label.share);
  rows.push({ ...label, gStarch, gAmount, gShare, starchRight, off, shareOff, note, dish: guess?.dish ?? '' });
  console.log(
    `${label.file.padEnd(24)} real ${label.starch} ${label.amount}  guess ${gStarch ?? '-'} ${gAmount ?? '-'}  ${starchRight ? 'starch right' : 'starch WRONG'}${off !== null ? `, off by ${off}` : ''}${note ? `  (${note})` : ''}`,
  );
}

const read = rows.filter((r) => r.gStarch !== null);
const notSure = rows.length - read.length;
const shared = rows.filter((r) => r.shareOff !== null);
const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '-');
const sameStarch = read.filter((r) => r.starchRight && r.off !== null);
const within = (x) => sameStarch.filter((r) => r.off <= x).length;
const meanOff = sameStarch.length ? sameStarch.reduce((a, r) => a + r.off, 0) / sameStarch.length : null;
const over = sameStarch.filter((r) => r.gAmount > r.amount).length;
const under = sameStarch.filter((r) => r.gAmount < r.amount).length;

console.log('\nScore');
console.log(`  Photos read:                    ${read.length} of ${rows.length}`);
console.log(`  Right starch:                   ${pct(read.filter((r) => r.starchRight).length, read.length)}`);
console.log(`  Amount exactly right:           ${pct(within(0), sameStarch.length)}  (of photos with the right starch)`);
console.log(`  Amount within a half:           ${pct(within(0.5), sameStarch.length)}`);
console.log(`  Amount within one:              ${pct(within(1), sameStarch.length)}`);
console.log(`  Average amount off by:          ${meanOff === null ? '-' : meanOff.toFixed(2)}`);
console.log(`  Guessed too much / too little:  ${over} / ${under}`);
console.log(`  Starch share within a quarter:  ${pct(shared.filter((r) => r.shareOff <= 25).length, shared.length)}  (${shared.length} photos had starch_share)`);
console.log(`  "Not sure" (left for a tap):    ${pct(notSure, rows.length)}`);

// The v1 ship bar (Amader v1 launch plan). Every line must pass before families see photo reading.
const share = (n, d) => (d ? n / d : 0);
const bar = [
  ['Right starch 90% or more', share(read.filter((r) => r.starchRight).length, read.length) >= 0.9],
  ['Amount within a half on 70% or more', share(within(0.5), sameStarch.length) >= 0.7],
  ['Starch share within a quarter on 80% or more', shared.length ? share(shared.filter((r) => r.shareOff <= 25).length, shared.length) >= 0.8 : null],
  ['"Not sure" on 15% or fewer', share(notSure, rows.length) <= 0.15],
  ['At least 200 labelled plates', rows.length >= 200],
];
console.log('\nShip bar');
for (const [name, ok] of bar) console.log(`  ${ok === null ? 'NOT SCORED' : ok ? 'PASS' : 'FAIL'}  ${name}`);
const passed = bar.every(([, ok]) => ok === true);
console.log(passed ? '\nThis model passes. Families can see photo reading.' : '\nNot yet. Keep photo reading as a helper the family checks, and try another model or more plates.');

const out = [
  'file,real_starch,real_amount,real_share,guess_starch,guess_amount,guess_share,starch_right,off_by,share_off_by,dish,note',
  ...rows.map((r) => [r.file, r.starch, r.amount, r.share ?? '', r.gStarch ?? '', r.gAmount ?? '', r.gShare ?? '', r.starchRight, r.off ?? '', r.shareOff ?? '', `"${r.dish.replace(/"/g, "'")}"`, `"${r.note.replace(/"/g, "'")}"`].join(',')),
].join('\n');
await writeFile(join(folder, 'results.csv'), out + '\n');
console.log(`\nWrote ${join(folder, 'results.csv')}`);

// Leave the throwaway family so it does not sit in the database.
await db.rpc('delete_me', { p_member: meId }).then(
  () => undefined,
  () => undefined,
);
