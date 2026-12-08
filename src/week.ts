import { Family, Meal, Tick } from './types';
import { dayKey } from './starch';

/**
 * The Sunday report: what a parent actually ate this week, read from the plates they shared, and one
 * step the family takes together next week. It shows patterns, never numbers about the body, and never
 * tells anyone to eat less than they need: a skipped meal is something to fix, not a win.
 */

export type StepId = 'veg-first' | 'half-rice' | 'lunch' | 'walk';

export interface Step {
  id: StepId;
  /** Shown everywhere: "Vegetables first at dinner". */
  title: string;
  /** One line on what it means at the table. */
  how: string;
  /** The button a person taps on a day they did it. */
  tick: string;
}

export const STEPS: Step[] = [
  { id: 'veg-first', title: 'Vegetables first at dinner', how: 'A few bites of sabzi or salad before the rice.', tick: 'We had vegetables first' },
  { id: 'half-rice', title: 'Half the rice, more dal', how: 'Swap some rice or roti for dal or sabzi.', tick: 'Less rice, more dal today' },
  { id: 'lunch', title: 'Lunch every day', how: 'A real lunch, even a small one. No skipping.', tick: 'I ate lunch today' },
  { id: 'walk', title: 'A short walk after dinner', how: 'Ten minutes. Together, or on a call.', tick: 'We walked after dinner' },
];

/** The family's step is kept in the family's quest field as "step:<id>", so it syncs without a new column. */
const PREFIX = 'step:';

export function stepById(id: string | null | undefined): Step | undefined {
  return STEPS.find((s) => s.id === id);
}

export function familyStep(family: Pick<Family, 'quest'> | null | undefined): Step | undefined {
  const q = family?.quest ?? '';
  return q.startsWith(PREFIX) ? stepById(q.slice(PREFIX.length)) : undefined;
}

export function stepQuest(id: StepId): string {
  return PREFIX + id;
}

/** A plate where rice, roti or another starch is half or more of what Mado saw. */
export function mostlyStarch(m: Meal): boolean {
  if (m.parts) return m.parts.grain >= 50;
  return (m.handfuls ?? 0) >= 3;
}

export function hasVeg(m: Meal): boolean {
  if (m.vegFirst) return true;
  if ((m.veg ?? 0) >= 1) return true;
  return !!m.parts && m.parts.veg >= 20;
}

const realPlate = (m: Meal) => m.slot !== 'snack' && m.slot !== 'fasting';

export interface WeekReport {
  /** The seven days, oldest first, ending today. */
  days: Date[];
  plates: number;
  starchy: number;
  veg: number;
  /** Days with a lunch shared, and days without. */
  lunchDays: number;
  noLunchDays: number;
  /** Per day, for the dot rows: 2 = yes, 0 = no. */
  dots: { starchy: number[]; veg: number[]; lunch: number[]; shared: number[] };
  /** The main grain on the plates this week ("rice"). */
  grain: string;
  /** The one thing the report leads with. */
  headline: string;
  /** The step the report suggests for next week. */
  suggest: StepId;
  /** A second thing worth knowing, when there is one. */
  also: string | null;
}

export function weekReport(meals: Meal[], memberId: string, end = new Date(), back = 0): WeekReport {
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate() - back * 7);
  const days = Array.from({ length: 7 }, (_, i) => new Date(last.getFullYear(), last.getMonth(), last.getDate() - 6 + i));
  const keys = days.map(dayKey);
  const mine = meals.filter((m) => m.memberId === memberId && realPlate(m) && keys.includes(dayKey(new Date(m.date))));
  const on = (pick: (m: Meal) => boolean) => keys.map((k) => (mine.some((m) => dayKey(new Date(m.date)) === k && pick(m)) ? 2 : 0));
  const dots = {
    starchy: on(mostlyStarch),
    veg: on(hasVeg),
    lunch: on((m) => m.slot === 'lunch'),
    shared: on(() => true),
  };
  const plates = mine.length;
  const starchy = mine.filter(mostlyStarch).length;
  const veg = mine.filter(hasVeg).length;
  // Only days they shared something count as "no lunch": a day with nothing shared tells us nothing.
  const sharedDays = dots.shared.filter(Boolean).length;
  const lunchDays = dots.lunch.filter(Boolean).length;
  const noLunchDays = Math.max(0, sharedDays - lunchDays);
  const counts = new Map<string, number>();
  for (const m of mine) if (m.grain) counts.set(m.grain, (counts.get(m.grain) ?? 0) + 1);
  const grain = ([...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'rice').toLowerCase();

  let headline: string;
  let suggest: StepId;
  if (plates === 0) {
    headline = 'No plates shared this week';
    suggest = 'lunch';
  } else if (noLunchDays >= 4) {
    headline = `No lunch on ${noLunchDays} of ${sharedDays} days`;
    suggest = 'lunch';
  } else if (starchy * 2 >= plates) {
    headline = `${starchy} of ${plates} plates were mostly ${grain}`;
    suggest = veg * 2 < plates ? 'veg-first' : 'half-rice';
  } else if (veg * 2 < plates) {
    headline = `Vegetables on ${veg} of ${plates} plates`;
    suggest = 'veg-first';
  } else {
    headline = `A good week: ${veg} of ${plates} plates had vegetables`;
    suggest = 'walk';
  }
  const also = !headline.startsWith('No lunch') && noLunchDays >= 2 ? `No lunch shared on ${noLunchDays} days` : !headline.startsWith('Vegetables') && plates && veg * 2 < plates ? `Vegetables on ${veg} of ${plates} plates` : null;
  return { days, plates, starchy, veg, lunchDays, noLunchDays, dots, grain, headline, suggest, also };
}

/** How the family's step is going this week: a day counts if anyone ticked it, or a plate shows it. */
export function stepDays(step: Step, meals: Meal[], ticks: Tick[], memberId: string, days: Date[]): number[] {
  return days.map((d) => {
    const k = dayKey(d);
    if (ticks.some((t) => t.day === k && t.kind === step.id)) return 2;
    const plates = meals.filter((m) => m.memberId === memberId && dayKey(new Date(m.date)) === k);
    if (step.id === 'veg-first' && plates.some((m) => m.slot === 'dinner' && (m.vegFirst || hasVeg(m)))) return 2;
    if (step.id === 'lunch' && plates.some((m) => m.slot === 'lunch')) return 2;
    if (step.id === 'half-rice' && plates.some((m) => m.slot === 'dinner' && !mostlyStarch(m))) return 2;
    return 0;
  });
}

/** The report as a WhatsApp message, for a sibling who isn't on Amader yet. */
export function reportText(name: string, r: WeekReport, step?: Step): string {
  const lines = [
    `${name}'s week on Amader`,
    `${r.headline}.`,
    `Plates shared: ${r.plates}. Vegetables on ${r.veg}. Lunch on ${r.lunchDays} days.`,
  ];
  if (step) lines.push(`This week we're trying: ${step.title.toLowerCase()}.`);
  return lines.join('\n');
}

const SLOT_WORD: Partial<Record<Meal['slot'], string>> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'a snack', suhoor: 'suhoor', iftar: 'iftar' };

/**
 * Mado's one line on a plate, for the family the moment it is shared: what it was, and how the plate splits.
 * Plain words about the plate, never about the person.
 */
export function plateLine(m: Meal, name: string): string {
  const slot = SLOT_WORD[m.slot] ?? 'a meal';
  const what = m.dish ? `: ${m.dish.charAt(0).toLowerCase()}${m.dish.slice(1)}` : '';
  const grain = (m.grain ?? 'rice').toLowerCase();
  let split = '';
  if (m.parts) {
    const s = m.parts.grain >= 50 ? `mostly ${grain}` : m.parts.grain >= 25 ? `some ${grain}` : `a little ${grain}`;
    const v = m.parts.veg >= 40 ? 'lots of vegetables' : m.parts.veg >= 15 ? 'some vegetables' : 'almost no vegetables';
    split = ` ${s.charAt(0).toUpperCase()}${s.slice(1)}, ${v}.`;
  } else if (m.handfuls !== null && m.handfuls !== undefined) {
    split = m.handfuls ? ` About ${m.handfuls} handful${m.handfuls === 1 ? '' : 's'} of ${grain}.` : ` No ${grain}.`;
  }
  return `${name} had ${slot}${what}.${split}`;
}

/** Today's main meals for one person, for the "today at a glance" line. */
export function todayMeals(meals: Meal[], memberId: string, now = new Date()) {
  const k = dayKey(now);
  const mine = meals.filter((m) => m.memberId === memberId && dayKey(new Date(m.date)) === k && m.slot !== 'fasting');
  const has = (s: Meal['slot']) => mine.some((m) => m.slot === s);
  const latest = [...mine].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  const plates = mine.filter((m) => m.slot !== 'snack');
  return { breakfast: has('breakfast'), lunch: has('lunch'), dinner: has('dinner'), latest, plates: plates.length, veg: plates.filter(hasVeg).length };
}

/**
 * The big goal: the doctor's plate (half vegetables) on 5 of 7 dinners, by the next checkup.
 * A dinner counts when vegetables are close to half the plate.
 */
export const GOAL_DINNERS = 5;
export function doctorsPlate(m: Meal): boolean {
  if (m.parts) return m.parts.veg >= 35;
  return (m.veg ?? 0) >= 2 || (!!m.vegFirst && (m.veg ?? 0) >= 1);
}
export function goalWeek(meals: Meal[], memberId: string, now = new Date()): number {
  const days = Array.from({ length: 7 }, (_, i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return new Set(meals.filter((m) => m.memberId === memberId && m.slot === 'dinner' && doctorsPlate(m) && days.includes(dayKey(new Date(m.date)))).map((m) => dayKey(new Date(m.date)))).size;
}
