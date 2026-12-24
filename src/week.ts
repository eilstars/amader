import { Family, Meal, Tick } from './types';
import { dayKey } from './starch';

/**
 * The Sunday report: what a parent actually ate this week, read from the plates they shared, and one
 * step the family takes together next week. It shows patterns, never numbers about the body, and never
 * tells anyone to eat less than they need: a skipped meal is something to fix, not a win.
 */

export type StepId = 'veg-first' | 'half-rice' | 'swap-grain' | 'lunch' | 'walk';

/**
 * The three levers a step can pull, from the plate method: eat Less of the starch, Swap it for a slower one,
 * or Add vegetables. "regular" is not a lever on the plate: it is the safety step for someone skipping meals,
 * who must never be offered "less".
 */
export type Lever = 'less' | 'swap' | 'add' | 'regular' | 'move';

export interface Step {
  id: StepId;
  lever: Lever;
  /** Shown everywhere: "Vegetables first at dinner". */
  title: string;
  /** One line on what it means at the table. */
  how: string;
  /** The button a person taps on a day they did it. */
  tick: string;
}

/**
 * The step library. Every title and line here goes to the clinician advisor for sign-off before launch,
 * and nothing is added without that. Steps are about the plate, never about the body.
 */
export const STEPS: Step[] = [
  { id: 'half-rice', lever: 'less', title: 'A little less rice, more dal', how: 'Take one handful less of rice or roti and add dal or sabzi in its place.', tick: 'Less rice, more dal today' },
  { id: 'swap-grain', lever: 'swap', title: 'Swap the rice at dinner', how: 'Brown rice, millet, atta roti, or rice mixed half and half with dal.', tick: 'We swapped the rice' },
  { id: 'veg-first', lever: 'add', title: 'Vegetables first at dinner', how: 'A few bites of sabzi or salad before the rice.', tick: 'We had vegetables first' },
  { id: 'lunch', lever: 'regular', title: 'Lunch every day', how: 'A real lunch, even a small one. No skipping.', tick: 'I ate lunch today' },
  { id: 'walk', lever: 'move', title: 'A short walk after dinner', how: 'Ten minutes. Together, or on a call.', tick: 'We walked after dinner' },
];

/** How each lever is named on screen. */
export const LEVER_WORD: Record<Lever, string> = { less: 'Less', swap: 'Swap', add: 'Add', regular: 'Regular meals', move: 'Move' };

/**
 * The family's step is kept in the family's quest field, so it syncs without a new column:
 * "step:<current>" once the parent has said yes, and "step:<current>/<suggested>" while a caregiver's
 * suggestion waits for the parent. The parent picks; everyone else can only suggest.
 */
const PREFIX = 'step:';

export function stepById(id: string | null | undefined): Step | undefined {
  return STEPS.find((s) => s.id === id);
}

function parts(family: Pick<Family, 'quest'> | null | undefined): [string, string] {
  const q = family?.quest ?? '';
  if (!q.startsWith(PREFIX)) return ['', ''];
  const [cur = '', sug = ''] = q.slice(PREFIX.length).split('/');
  return [cur, sug];
}

/** The step the family is doing now. A suggestion doesn't count until the parent says yes. */
export function familyStep(family: Pick<Family, 'quest'> | null | undefined): Step | undefined {
  return stepById(parts(family)[0]);
}

/** A step a caregiver suggested that the parent hasn't answered yet. */
export function suggestedStep(family: Pick<Family, 'quest'> | null | undefined): Step | undefined {
  const [cur, sug] = parts(family);
  return sug && sug !== cur ? stepById(sug) : undefined;
}

/** The parent's choice: it starts now and clears any waiting suggestion. */
export function stepQuest(id: StepId): string {
  return PREFIX + id;
}

/** A caregiver's suggestion: the current step keeps going until the parent answers. */
export function suggestQuest(family: Pick<Family, 'quest'> | null | undefined, id: StepId): string {
  const cur = parts(family)[0];
  return cur === id ? PREFIX + cur : `${PREFIX}${cur}/${id}`;
}

/** The parent says "not this one": the suggestion goes away and the current step stays. */
export function declineQuest(family: Pick<Family, 'quest'> | null | undefined): string | null {
  const cur = parts(family)[0];
  return cur ? PREFIX + cur : null;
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
  /** The same headline as a translation key and its numbers, for languages other than English. */
  head: { key: 'wkNone' | 'wkThin' | 'wkNoLunch' | 'wkStarchy' | 'wkVeg' | 'wkGood'; vars: Record<string, string | number> };
  /** The step the report suggests for next week: the first of `options`. */
  suggest: StepId;
  /**
   * The steps that fit this week, best first, at most three. The person being looked after picks one.
   * Built by rules (see stepOptions), never by the AI, so the clinician can check every path.
   */
  options: StepId[];
  /** A second thing worth knowing, when there is one. */
  also: string | null;
}

/** Fewer plates than this in a week and the report says so, instead of reading a pattern into two photos. */
export const THIN_WEEK = 3;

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

  // Days the white-rice dinner showed up, for the Swap lever. "Rice" is what families log; brown rice is logged as Other.
  const riceDinnerDays = new Set(mine.filter((m) => m.slot === 'dinner' && (m.grain ?? '').toLowerCase() === 'rice').map((m) => dayKey(new Date(m.date)))).size;
  const options = stepOptions({ plates, starchy, veg, noLunchDays, riceDinnerDays });
  const suggest = options[0];

  let headline: string;
  const head: WeekReport['head'] =
    plates === 0 ? { key: 'wkNone', vars: {} }
    : plates < THIN_WEEK ? { key: 'wkThin', vars: { n: plates } }
    : noLunchDays >= 4 ? { key: 'wkNoLunch', vars: { a: noLunchDays, b: sharedDays } }
    : starchy * 2 >= plates ? { key: 'wkStarchy', vars: { a: starchy, n: plates, grain } }
    : veg * 2 < plates ? { key: 'wkVeg', vars: { a: veg, n: plates } }
    : { key: 'wkGood', vars: { a: veg, n: plates } };
  if (plates === 0) headline = 'No plates shared this week';
  else if (plates < THIN_WEEK) headline = `Just ${plates} ${plates === 1 ? 'plate' : 'plates'} this week, not enough to see a pattern`;
  else if (noLunchDays >= 4) headline = `No lunch on ${noLunchDays} of ${sharedDays} days`;
  else if (starchy * 2 >= plates) headline = `${starchy} of ${plates} plates were mostly ${grain}`;
  else if (veg * 2 < plates) headline = `Vegetables on ${veg} of ${plates} plates`;
  else headline = `A good week: ${veg} of ${plates} plates had vegetables`;
  const also = plates < THIN_WEEK ? null : !headline.startsWith('No lunch') && noLunchDays >= 2 ? `No lunch shared on ${noLunchDays} days` : !headline.startsWith('Vegetables') && plates && veg * 2 < plates ? `Vegetables on ${veg} of ${plates} plates` : null;
  return { days, plates, starchy, veg, lunchDays, noLunchDays, dots, grain, headline, head, suggest, options, also };
}

/**
 * The rules that pick next week's step options. Order matters: the first is the one the report suggests.
 *
 * 1. Skipping meals comes first, and then "less" is never offered: eating less is not the goal for someone under-eating.
 * 2. Mostly-starch plates on half or more of plates: Less.
 * 3. White rice at dinner on 4 or more days: Swap.
 * 4. Vegetables on fewer than half the plates: Add. Ranked first when vegetables are the bigger gap.
 * 5. Nothing to fix: a walk, plus Add to keep the habit, so there is always a choice.
 */
export function stepOptions(w: { plates: number; starchy: number; veg: number; noLunchDays: number; riceDinnerDays: number }): StepId[] {
  const out: StepId[] = [];
  if (w.plates === 0) return ['lunch', 'veg-first'];
  const skipping = w.noLunchDays >= 4;
  if (skipping) out.push('lunch');
  const starchHeavy = w.starchy * 2 >= w.plates;
  const vegLow = w.veg * 2 < w.plates;
  // Vegetables first when they are the bigger gap: adding is easier than taking away.
  if (vegLow && (!starchHeavy || w.plates - w.veg > w.starchy)) out.push('veg-first');
  if (starchHeavy && !skipping) out.push('half-rice');
  if (w.riceDinnerDays >= 4) out.push('swap-grain');
  if (vegLow && !out.includes('veg-first')) out.push('veg-first');
  if (!out.length) out.push('walk', 'veg-first');
  return out.slice(0, 3);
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
    // A swap can't be seen reliably in a photo (brown rice looks like rice), so it only counts when ticked.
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
