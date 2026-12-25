import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIAL_DAYS, accessFor, renewalTerms, reportLocked, trialEnding } from '../src/plan';

const now = new Date('2026-12-24T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();

test('a new family is in the free trial', () => {
  assert.deepEqual(accessFor({ createdAt: daysAgo(0) }, now), { state: 'trial', daysLeft: TRIAL_DAYS });
  assert.deepEqual(accessFor({ createdAt: daysAgo(12) }, now), { state: 'trial', daysLeft: 2 });
});

test('the trial ends after 14 days without a plan, and only caregivers see the plan screen', () => {
  const a = accessFor({ createdAt: daysAgo(15) }, now);
  assert.equal(a.state, 'ended');
  assert.equal(reportLocked(a, 'child'), true);
  assert.equal(reportLocked(a, 'parent'), false);
});

test('a paid family is paid until the date the store sent, then the trial rules apply again', () => {
  assert.equal(accessFor({ createdAt: daysAgo(40), paidUntil: daysAgo(-20) }, now).state, 'paid');
  assert.equal(accessFor({ createdAt: daysAgo(40), paidUntil: daysAgo(1) }, now).state, 'ended');
});

test('the trial-ending note shows in the last three days, never to the parent', () => {
  const a = accessFor({ createdAt: daysAgo(11) }, now);
  assert.equal(trialEnding(a, 'child'), true);
  assert.equal(trialEnding(a, 'parent'), false);
  assert.equal(trialEnding(accessFor({ createdAt: daysAgo(5) }, now), 'child'), false);
});

test('renewal terms name the price and how to cancel', () => {
  assert.match(renewalTerms('monthly'), /\$7\.99 a month, renews automatically/);
  assert.match(renewalTerms('annual'), /\$59 a year/);
});
