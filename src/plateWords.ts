import { Parts } from './types';

/** The doctor's plate (the plate method): half vegetables, a quarter starch, a quarter protein. */
export const DOCTORS_PLATE: Parts = { grain: 25, veg: 50, protein: 25, other: 0 };

/** What to call the starch on screen: "Rice", "Roti"... or a general word when it isn't known. */
export function starchWord(starch: string | null | undefined): string {
  if (!starch || starch === 'None' || starch === 'Other') return 'Rice or roti';
  return starch;
}

/**
 * Mado's one headline about a plate, in words, against the doctor's plate. No numbers: the picture shows the
 * split, this says what it means. Plain words about the plate, never about the person.
 */
export function plateHeadline(parts: Parts, starch: string | null | undefined): string {
  const total = Math.max(1, parts.grain + parts.veg + parts.protein + (parts.other ?? 0));
  const grain = parts.grain / total;
  const veg = parts.veg / total;
  const word = starchWord(starch);
  if (veg >= 0.45) return "Half vegetables, like the doctor's plate";
  if (grain > 0.5) return `${word} is more than half`;
  if (grain >= 0.4) return `${word} is almost half`;
  if (veg < 0.15) return 'Hardly any vegetables';
  return 'A mixed plate';
}
