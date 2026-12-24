import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMyData, myDataFileName } from '../src/myData';
import type { Family, Meal } from '../src/types';

const family: Family = { code: 'ABCDEFGH', goalFood: 'Rice', goalHandfuls: 2, quest: 'step:veg-first', members: [
  { id: 'a', name: 'Ammi', role: 'parent', tint: 0, joined: true },
  { id: 'r', name: 'Rumi', role: 'child', tint: 1, joined: true },
] };
const meal = (id: string, memberId: string): Meal => ({ id, memberId, date: '2026-12-20T20:00:00Z', slot: 'dinner', photo: null, handfuls: 2, hearts: ['r'], withIds: ['r'] });

test('my data holds only my own meals, with names instead of ids, and never the family code', () => {
  const d = buildMyData({ family, meId: 'a', meals: [meal('1', 'a'), meal('2', 'r')], cheers: [
    { id: 'c1', fromId: 'r', toId: 'a', text: 'Proud of you', date: '2026-12-20T21:00:00Z', mealId: null },
    { id: 'c2', fromId: 'r', toId: 'r', text: 'note to self', date: '2026-12-20T21:00:00Z', mealId: null },
  ], ticks: [{ memberId: 'a', day: '2026-12-20', kind: 'veg-first' }, { memberId: 'r', day: '2026-12-20', kind: 'veg-first' }] });
  assert.equal(d.meals.length, 1);
  assert.deepEqual((d.meals[0] as Record<string, unknown>).heartsFrom, ['Rumi']);
  assert.equal(d.notes.length, 1);
  assert.equal(d.notes[0].from, 'Rumi');
  assert.equal(d.ticks.length, 1);
  assert.equal(JSON.stringify(d).includes('ABCDEFGH'), false);
});

test('the file name is safe in any language', () => {
  assert.equal(myDataFileName('আম্মি', new Date('2026-12-24T00:00:00Z')), 'amader-আম্মি-2026-12-24.json');
  assert.equal(myDataFileName('../x', new Date('2026-12-24T00:00:00Z')), 'amader-x-2026-12-24.json');
});
