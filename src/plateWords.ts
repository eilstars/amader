import { Parts } from './types';
import { Translate, translator } from './i18n';

const EN = translator('en');

/** The doctor's plate (the plate method): half vegetables, a quarter starch, a quarter protein. */
export const DOCTORS_PLATE: Parts = { grain: 25, veg: 50, protein: 25, other: 0 };

/** What to call the starch on screen: "Rice", "Roti"... or a general word when it isn't known. */
export function starchWord(starch: string | null | undefined, t: Translate = EN): string {
  if (!starch || starch === 'None' || starch === 'Other') return t('starchGeneric');
  return starch;
}

/**
 * Mado's one headline about a plate, in words, against the doctor's plate. No numbers: the picture shows the
 * split, this says what it means. Plain words about the plate, never about the person.
 */
export function plateHeadline(parts: Parts, starch: string | null | undefined, t: Translate = EN): string {
  const total = Math.max(1, parts.grain + parts.veg + parts.protein + (parts.other ?? 0));
  const grain = parts.grain / total;
  const veg = parts.veg / total;
  const food = starchWord(starch, t);
  if (veg >= 0.45) return t('headHalfVeg');
  if (grain > 0.5) return t('headStarchMore', { food });
  if (grain >= 0.4) return t('headStarchAlmost', { food });
  if (veg < 0.15) return t('headHardlyVeg');
  return t('headMixed');
}
