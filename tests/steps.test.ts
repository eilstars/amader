import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, stepOptions, weekReport } from '../src/week';
import type { Meal } from '../src/types';

const w = (o: Partial<Parameters<typeof stepOptions>[0]>) => stepOptions({ plates: 10, starchy: 0, veg: 10, noLunchDays: 0, riceDinnerDays: 0, ...o });

test('every step has a lever and a title', () => {
  for (const s of STEPS) assert.ok(s.lever && s.title && s.how && s.tick);
});

test('someone skipping lunch is offered lunch first and never "less"', () => {
  const opts = w({ noLunchDays: 5, starchy: 8, veg: 2 });
  assert.equal(opts[0], 'lunch');
  assert.ok(!opts.includes('half-rice'));
});

test('mostly-starch plates with vegetables already there offer Less', () => {
  assert.equal(w({ starchy: 7, veg: 6 })[0], 'half-rice');
});

test('when vegetables are the bigger gap, Add comes before Less', () => {
  const opts = w({ starchy: 5, veg: 1 });
  assert.equal(opts[0], 'veg-first');
  assert.ok(opts.includes('half-rice'));
});

test('white rice at dinner most days offers Swap', () => {
  assert.ok(w({ starchy: 6, veg: 6, riceDinnerDays: 5 }).includes('swap-grain'));
  assert.ok(!w({ starchy: 6, veg: 6, riceDinnerDays: 3 }).includes('swap-grain'));
});

test('a good week still gives a choice', () => {
  assert.deepEqual(w({}), ['walk', 'veg-first']);
});

test('never more than three options, never a duplicate', () => {
  const opts = w({ noLunchDays: 4, starchy: 9, veg: 1, riceDinnerDays: 6 });
  assert.ok(opts.length <= 3);
  assert.equal(new Set(opts).size, opts.length);
});

test('no plates shared asks for a regular lunch', () => {
  assert.equal(w({ plates: 0, veg: 0 })[0], 'lunch');
});

test('weekReport reads a real week into options', () => {
  const end = new Date(2026, 11, 20, 21);
  const meals: Meal[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(2026, 11, 20 - i, 20);
    meals.push({ id: `d${i}`, memberId: 'ammi', date: d.toISOString(), slot: 'dinner', photo: null, handfuls: 3, hearts: [], grain: 'Rice', parts: { grain: 60, veg: 10, protein: 25, other: 5 } });
    meals.push({ id: `l${i}`, memberId: 'ammi', date: new Date(2026, 11, 20 - i, 13).toISOString(), slot: 'lunch', photo: null, handfuls: 2, hearts: [], grain: 'Roti', parts: { grain: 40, veg: 40, protein: 20, other: 0 } });
  }
  const r = weekReport(meals, 'ammi', end);
  assert.equal(r.plates, 14);
  assert.equal(r.suggest, r.options[0]);
  assert.ok(r.options.includes('swap-grain'), `options were ${r.options}`);
});

import { declineQuest, familyStep, suggestQuest, suggestedStep, stepQuest } from '../src/week';

test('the parent picks: a suggestion waits and does not change the current step', () => {
  let fam = { quest: stepQuest('veg-first') };
  fam = { quest: suggestQuest(fam, 'swap-grain') };
  assert.equal(familyStep(fam)?.id, 'veg-first');
  assert.equal(suggestedStep(fam)?.id, 'swap-grain');
  assert.ok(fam.quest.length <= 40);
  fam = { quest: stepQuest(suggestedStep(fam)!.id) };
  assert.equal(familyStep(fam)?.id, 'swap-grain');
  assert.equal(suggestedStep(fam), undefined);
});

test('a suggestion with no step yet, and saying no to it', () => {
  let fam: { quest: string | null } = { quest: null };
  fam = { quest: suggestQuest(fam, 'lunch') };
  assert.equal(familyStep(fam), undefined);
  assert.equal(suggestedStep(fam)?.id, 'lunch');
  fam = { quest: declineQuest(fam) };
  assert.equal(fam.quest, null);
  assert.equal(suggestedStep(fam), undefined);
});

test('suggesting the step already running is not a suggestion', () => {
  const fam = { quest: suggestQuest({ quest: stepQuest('walk') }, 'walk') };
  assert.equal(fam.quest, 'step:walk');
  assert.equal(suggestedStep(fam), undefined);
});

test('the longest pair of step ids fits the 40 character column', () => {
  const ids = ['half-rice', 'swap-grain', 'veg-first', 'lunch', 'walk'] as const;
  for (const a of ids) for (const b of ids) assert.ok(suggestQuest({ quest: stepQuest(a) }, b).length <= 40);
});

test('a thin week says so instead of reading a pattern into two plates', async () => {
  const { weekReport } = await import('../src/week');
  const now = new Date();
  const meal = (h: number) => ({ id: String(h), memberId: 'a', date: new Date(now.getTime() - h * 3_600_000).toISOString(), slot: 'dinner' as const, photo: null, handfuls: 3, hearts: [], parts: { grain: 70, veg: 5, protein: 20, other: 5 } });
  const r = weekReport([meal(1), meal(30)], 'a', now);
  assert.equal(r.plates, 2);
  assert.match(r.headline, /^Just 2 plates this week/);
  assert.equal(r.also, null);
  assert.deepEqual(r.head, { key: 'wkThin', vars: { n: 2 } });
});
