import { Cheer, Family, Meal, Tick } from './types';

/**
 * "Download my data": everything Amader keeps about one person, in a plain file they can open or move
 * elsewhere. Their own meals, notes they sent or got, their step ticks, and who is at the table. Photos come
 * as links, which work for an hour, so the file itself stays small.
 */
export interface MyData {
  app: 'Amader';
  exportedAt: string;
  me: { name: string; role: string };
  family: { members: { name: string; role: string; joined: boolean }[]; goalFood: string; step: string | null };
  meals: Omit<Meal, 'memberId' | 'hearts' | 'withIds'>[] & object[];
  notes: { from: string; to: string; text: string; date: string; onMeal: boolean }[];
  ticks: Omit<Tick, 'memberId'>[];
}

export function buildMyData(input: { family: Family; meId: string; meals: Meal[]; cheers: Cheer[]; ticks: Tick[]; now?: Date }): MyData {
  const { family, meId } = input;
  const name = (id: string) => family.members.find((m) => m.id === id)?.name ?? 'Someone who left';
  const me = family.members.find((m) => m.id === meId);
  return {
    app: 'Amader',
    exportedAt: (input.now ?? new Date()).toISOString(),
    me: { name: me?.name ?? '', role: me?.role ?? '' },
    family: {
      members: family.members.map((m) => ({ name: m.name, role: m.role, joined: m.joined })),
      goalFood: family.goalFood,
      step: family.quest ?? null,
    },
    meals: input.meals
      .filter((m) => m.memberId === meId)
      .map(({ memberId: _m, hearts, withIds, ...rest }) => ({ ...rest, heartsFrom: hearts.map(name), ateWith: (withIds ?? []).map(name) })),
    notes: input.cheers
      .filter((c) => c.fromId === meId || c.toId === meId)
      .map((c) => ({ from: name(c.fromId), to: name(c.toId), text: c.text, date: c.date, onMeal: !!c.mealId })),
    ticks: input.ticks.filter((t) => t.memberId === meId).map(({ memberId: _m, ...rest }) => rest),
  };
}

export function myDataFileName(name: string, now = new Date()): string {
  const safe = name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'me';
  return `amader-${safe}-${now.toISOString().slice(0, 10)}.json`;
}
