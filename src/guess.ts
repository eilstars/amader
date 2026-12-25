/**
 * What the app does with Mado's read of a photo. Plain logic, no React, so it can be tested.
 *
 * The reader rates itself on three things separately: which starch, how much, and how the plate splits.
 * Anything it is not sure about is left for the person to tap instead of being filled in with a guess,
 * because a confident wrong answer teaches families to stop trusting the photo.
 */
import type { Guess } from './types';
import { StarchId, clampAmount, starchOf } from './starch';

export type Unsure = 'all' | 'starch' | 'amount' | null;

export interface GuessPick {
  /** Starch to pre-select, or null to leave what the person already has. */
  starch: StarchId | null;
  /** Amount to pre-select, or null to leave it. */
  amount: number | null;
  /** Show the drawn plate split (vegetables, protein, starch). */
  split: boolean;
  /** What Mado should ask the person to tap, or null when the whole read can be trusted. */
  unsure: Unsure;
}

const NOTHING: GuessPick = { starch: null, amount: null, split: false, unsure: 'all' };

export function pickFromGuess(guess: Guess | null | undefined): GuessPick {
  if (!guess) return NOTHING;
  const id = starchOf(guess.starch ?? null);
  // Older servers sent no "sure": then a filled-in answer counts as sure, as before.
  const sureStarch = guess.sure ? guess.sure.starch : !!id;
  const sureAmount = guess.sure ? guess.sure.amount : guess.starchAmount !== null && guess.starchAmount !== undefined;
  const sureShares = guess.sure ? guess.sure.shares : !!guess.parts;

  const starch = sureStarch && id ? id : null;
  let amount: number | null = null;
  if (starch === 'none') amount = 0;
  else if (starch && sureAmount && typeof guess.starchAmount === 'number') amount = clampAmount(guess.starchAmount);

  const split = sureShares && !!guess.parts;
  const unsure: Unsure = !starch ? (split ? 'starch' : 'all') : amount === null ? 'amount' : null;
  return { starch, amount, split, unsure };
}
