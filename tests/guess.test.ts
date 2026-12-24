import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickFromGuess } from '../src/guess';
import type { Guess } from '../src/types';

const base: Guess = { dish: 'Rice and dal', parts: { grain: 50, veg: 25, protein: 20, other: 5 }, amount: 2, starch: 'Rice', starchAmount: 2.5 };

test('no read at all asks the person for everything', () => {
  assert.deepEqual(pickFromGuess(null), { starch: null, amount: null, split: false, unsure: 'all' });
});

test('a sure read fills in starch, amount and the plate split', () => {
  const pick = pickFromGuess({ ...base, sure: { starch: true, amount: true, shares: true } });
  assert.deepEqual(pick, { starch: 'rice', amount: 2.5, split: true, unsure: null });
});

test('unsure amount keeps the starch but asks for the amount', () => {
  const pick = pickFromGuess({ ...base, starchAmount: null, sure: { starch: true, amount: false, shares: true } });
  assert.equal(pick.starch, 'rice');
  assert.equal(pick.amount, null);
  assert.equal(pick.unsure, 'amount');
});

test('an unsure amount is never filled in, even when the server sent a number', () => {
  const pick = pickFromGuess({ ...base, sure: { starch: true, amount: false, shares: true } });
  assert.equal(pick.amount, null);
});

test('unsure starch with a sure split asks which starch', () => {
  const pick = pickFromGuess({ ...base, sure: { starch: false, amount: false, shares: true } });
  assert.equal(pick.starch, null);
  assert.equal(pick.split, true);
  assert.equal(pick.unsure, 'starch');
});

test('an unsure split is hidden', () => {
  const pick = pickFromGuess({ ...base, sure: { starch: true, amount: true, shares: false } });
  assert.equal(pick.split, false);
  assert.equal(pick.unsure, null);
});

test('"None" means no starch and an amount of zero', () => {
  const pick = pickFromGuess({ ...base, starch: 'None', starchAmount: null, sure: { starch: true, amount: false, shares: true } });
  assert.equal(pick.starch, 'none');
  assert.equal(pick.amount, 0);
  assert.equal(pick.unsure, null);
});

test('amounts snap to halves and stay in range', () => {
  assert.equal(pickFromGuess({ ...base, starchAmount: 2.3, sure: { starch: true, amount: true, shares: true } }).amount, 2.5);
  assert.equal(pickFromGuess({ ...base, starchAmount: 40, sure: { starch: true, amount: true, shares: true } }).amount !== null, true);
});

test('older servers without "sure" behave as before', () => {
  const pick = pickFromGuess(base);
  assert.equal(pick.starch, 'rice');
  assert.equal(pick.amount, 2.5);
  assert.equal(pick.split, true);
});
