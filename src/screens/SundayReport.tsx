import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from '../ui';
import { BigButton, DayDots, Face, Icon, K, Mado, Page, S, card } from '../design';
import { focusMembers } from '../starch';
import { LEVER_WORD, StepId, familyStep, reportText, stepById, stepDays, suggestedStep, weekReport } from '../week';
import { sendOnWhatsApp } from '../nudge';

const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** One row of the report: a label, what it means, and the seven days as dots. */
function Row({ label, value, dots, last }: { label: string; value: string; dots: number[]; last?: string }) {
  return (
    <View style={{ paddingVertical: 14, borderTopWidth: 1, borderTopColor: K.line2, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <T w="bold" size={S.body} style={{ flex: 1 }}>
          {label}
        </T>
        <T w="bold" size={S.body} color={C.deep}>
          {value}
        </T>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <DayDots values={dots} size={22} gap={10} />
        {last ? (
          <T size={S.small} color={C.muted}>
            {last}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The Sunday report: the plates a parent shared this week, read into a few plain patterns, and one step
 * for the family to take next. This is the part an adult child pays for: knowing instead of guessing.
 */
export default function SundayReport({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { family, meals, ticks } = store;
  // Everyone plays: the people looked after first, then the rest of the family, me included.
  const focus = family ? focusMembers(family.members) : [];
  const people = family ? [...focus, ...family.members.filter((m) => m.joined && !focus.some((f) => f.id === m.id))] : [];
  const meId = store.me?.id;
  const nameOf = (p: { id: string; name: string }) => (p.id === meId ? 'You' : p.name);
  const [who, setWho] = useState<string | null>(people[0]?.id ?? null);
  const current = familyStep(family);
  const [pick, setPick] = useState<StepId | null>(null);
  const [sent, setSent] = useState(false);
  const waiting = suggestedStep(family);
  const parentName = family?.members.find((m) => m.role === 'parent' && m.joined)?.name ?? 'They';
  const person = people.find((p) => p.id === who) ?? people[0];
  if (!family || !person) return null;

  const r = weekReport(meals, person.id);
  const before = weekReport(meals, person.id, new Date(), 1);
  const chosen = stepById(pick ?? waiting?.id ?? current?.id ?? r.suggest)!;
  const done = current ? stepDays(current, meals, ticks, person.id, r.days) : null;
  const range = `${short(r.days[0])} – ${short(r.days[6])}`;
  // One family number, never a ranking: nobody in the family is scored against anyone else.
  const team = people.map((p) => ({ member: p, w: weekReport(meals, p.id) })).filter((x) => x.w.plates > 0);
  const teamPlates = team.reduce((a, x) => a + x.w.plates, 0);
  const teamVeg = team.reduce((a, x) => a + x.w.veg, 0);
  // The options that fit this week, plus the current step so the family can keep it.
  const options: StepId[] = [...new Set<StepId>([...r.options, ...(waiting ? [waiting.id] : []), ...(current ? [current.id] : [])])];
  const vs = (now: number, then: number) => (before.plates ? `last week ${then}` : undefined);

  return (
    <Page title={person.id === meId ? 'Your week' : `${person.name}'s week`} sub={range} onBack={onBack}>
      <View style={{ paddingHorizontal: 20, gap: 14, marginTop: 16 }}>
        {people.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {people.map((p) => (
              <Pressable key={p.id} onPress={() => setWho(p.id)} accessibilityRole="tab" accessibilityState={{ selected: p.id === person.id }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: p.id === person.id ? C.deep : C.white }}>
                <Face member={p} size={24} ring={p.id === person.id ? C.deep : C.white} />
                <T w="bold" size={S.small} color={p.id === person.id ? C.white : C.deep}>
                  {nameOf(p)}
                </T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={[card, { backgroundColor: C.deep, gap: 6 }]}>
          <T w="bold" size={S.small} color={C.lightGreen}>
            {before.plates ? `From ${r.plates} plates ${person.id === meId ? 'you' : person.name} shared` : `${person.id === meId ? 'Your' : `${person.name}'s`} first week, from ${r.plates} plates`}
          </T>
          <T w="bold" size={28} color={C.white} style={{ lineHeight: 34 }}>
            {r.headline}
          </T>
          {r.also ? (
            <T w="medium" size={S.body} color={C.lightGreen}>
              {r.also}
            </T>
          ) : null}
        </View>

        <View style={[card, { backgroundColor: C.white, paddingTop: 4, paddingBottom: 4 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-start', gap: 10, paddingTop: 10, paddingBottom: 6 }}>
            {r.days.map((d, i) => (
              <T key={i} w="bold" size={12} color={C.muted} center style={{ width: 22 }}>
                {DAY[d.getDay()]}
              </T>
            ))}
          </View>
          <Row label={`Mostly ${r.grain}`} value={`${r.starchy} of ${r.plates}`} dots={r.starchy ? r.dots.starchy : [0, 0, 0, 0, 0, 0, 0]} last={vs(r.starchy, before.starchy) && `last week ${before.starchy} of ${before.plates}`} />
          <Row label="Vegetables on the plate" value={`${r.veg} of ${r.plates}`} dots={r.dots.veg} last={vs(r.veg, before.veg) && `last week ${before.veg} of ${before.plates}`} />
          <Row label="Lunch shared" value={`${r.lunchDays} of 7 days`} dots={r.dots.lunch} last={vs(r.lunchDays, before.lunchDays) && `last week ${before.lunchDays}`} />
        </View>

        {teamPlates > 0 ? (
          <View style={[card, { backgroundColor: C.white, gap: 10 }]}>
            <T w="bold" size={S.small} color={C.leaf}>
              The whole family · vegetables this week
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: C.soft, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round((teamVeg / teamPlates) * 100)}%`, height: 12, backgroundColor: C.leaf }} />
              </View>
              <T w="bold" size={S.body} color={C.deep}>
                {teamVeg} of {teamPlates} plates
              </T>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {team.map((x) => (
                <Face key={x.member.id} member={x.member} size={28} />
              ))}
              <T size={S.small} color={C.muted} style={{ flex: 1, marginLeft: 4 }}>
                {team.length === 1 ? 'shared plates this week' : `${team.length} of you shared plates this week`}
              </T>
            </View>
          </View>
        ) : null}

        {current && done ? (
          <View style={[card, { backgroundColor: C.mint, gap: 8 }]}>
            <T w="bold" size={S.small} color={C.deep}>
              This week's step
            </T>
            <T w="bold" size={S.title}>
              {current.title}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <DayDots values={done} size={22} gap={10} />
              <T w="bold" size={S.body} color={C.deep}>
                {done.filter(Boolean).length} of 7 days
              </T>
            </View>
          </View>
        ) : null}

        <T w="bold" size={S.title} style={{ marginTop: 6 }}>
          {current ? 'Next week, one step' : 'Pick one step for this week'}
        </T>
        <T size={S.body} color={C.muted} style={{ marginTop: -8 }}>
          One change the whole family does together. Just one.
        </T>
        {options.map((id) => {
          const s = stepById(id)!;
          const on = s.id === chosen.id;
          return (
            <Pressable key={s.id} onPress={() => setPick(s.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[card, { backgroundColor: C.white, borderWidth: 2, borderColor: on ? C.leaf : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? C.leaf : K.line2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.leaf : 'transparent' }}>
                {on ? <Icon name="check" size={16} color={C.white} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T w="bold" size={12} color={C.leaf}>
                    {LEVER_WORD[s.lever].toUpperCase()}
                  </T>
                  {s.id === r.suggest ? (
                    <View style={{ backgroundColor: C.mint, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 }}>
                      <T w="bold" size={12} color={C.deep}>
                        Fits this week
                      </T>
                    </View>
                  ) : null}
                </View>
                <T w="bold" size={S.body}>
                  {s.title}
                </T>
                <T size={S.small} color={C.muted}>
                  {s.how}
                </T>
              </View>
            </Pressable>
          );
        })}

        {store.picksStep ? (
          <BigButton
            label={current?.id === chosen.id ? 'Keep this step' : 'Start this step'}
            onPress={() => {
              store.setStep(chosen.id);
              onBack();
            }}
          />
        ) : sent ? (
          <View style={[card, { backgroundColor: C.mint, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <Icon name="check" size={22} color={C.leaf} />
            <T w="medium" size={S.body} color={C.deep} style={{ flex: 1 }}>
              {parentName} will see it at the top of {parentName === 'They' ? 'their' : 'the'} home screen and can say yes, or pick another.
            </T>
          </View>
        ) : (
          <>
            {waiting ? (
              <T size={S.small} color={C.muted}>
                Waiting for {parentName} to answer: {waiting.title.toLowerCase()}.
              </T>
            ) : null}
            <BigButton
              label={current?.id === chosen.id ? 'Keep this step' : `Suggest to ${parentName}`}
              onPress={() => {
                if (current?.id === chosen.id) {
                  onBack();
                  return;
                }
                store.suggestStep(chosen.id);
                setSent(true);
              }}
            />
            <T size={S.small} color={C.muted} center>
              {parentName} picks the step. It's their plate.
            </T>
          </>
        )}
        <BigButton label="Send to my siblings" kind="line" icon="whatsapp" onPress={() => sendOnWhatsApp(reportText(person.name, r, chosen))} />

        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 6 }}>
          <Mado width={40} mood="happy" />
          <T size={S.small} color={C.muted} style={{ flex: 1 }}>
            Read from the photos {person.id === meId ? 'you' : person.name} shared, so it can be off. Patterns, not medical advice. Worth bringing to the next checkup.
          </T>
        </View>
      </View>
    </Page>
  );
}
