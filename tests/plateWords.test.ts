import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plateHeadline, starchWord } from '../src/plateWords';

test('a rice-heavy plate says so in words', () => {
  assert.equal(plateHeadline({ grain: 58, veg: 12, protein: 25, other: 5 }, 'Rice'), 'Rice is more than half');
});

test("half vegetables is the doctor's plate, whatever the starch", () => {
  assert.equal(plateHeadline({ grain: 25, veg: 50, protein: 25, other: 0 }, 'Roti'), "Half vegetables, like the doctor's plate");
});

test('shares that do not add to 100 are read as parts of the whole', () => {
  assert.equal(plateHeadline({ grain: 70, veg: 40, protein: 50, other: 0 }, 'Rice'), 'Rice is almost half');
});

test('an unknown starch gets a general word', () => {
  assert.equal(starchWord(null), 'Rice or roti');
  assert.equal(starchWord('None'), 'Rice or roti');
  assert.equal(plateHeadline({ grain: 30, veg: 5, protein: 65, other: 0 }, undefined), 'Hardly any vegetables');
});
