import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from '../ui';
import { BigButton, DayDots, Face, Icon, K, Mado, Page, S, card } from '../design';
import { focusMembers } from '../starch';
import { LEVER_WORD, THIN_WEEK, StepId, familyStep, reportText, stepById, stepDays, suggestedStep, weekReport } from '../week';
import { sendOnWhatsApp } from '../nudge';
import { reportLocked } from '../plan';
import { stepWords } from '../stepWords';
import { Key, Translate, digits } from '../i18n';

/** The week's main grain in the person's language, when there's a word for it. */
function grainWord(grain: string, t: Translate): string {
  return t(grain as Key) || grain;
}
import Paywall from './Paywall';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GROUP, MadoSays, PlatePie } from '../plate';
import { familyStreak } from '../game';
import { Meal } from '../types';

const NO_PARTS = { grain: 0, veg: 0, protein: 0, other: 100 };

/**
 * The week told as four short cards, one fact each, tap to go on. It ends on the step for next week, so
 * the story always leads somewhere: the parent picks, everyone else suggests.
 */
function Story({ name, you, plates, streak, r, before, step, done, onDone, onClose }: {
  name: string; you: boolean; plates: Meal[]; streak: number; r: ReturnType<typeof weekReport>; before: ReturnType<typeof weekReport>;
  step: ReturnType<typeof familyStep>; done: number[] | null; onDone: () => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const { t, prefs } = useStore();
  const lang = prefs.lang ?? 'en';
  const headline = lang === 'en' ? r.headline : t(r.head.key, { ...r.head.vars, grain: grainWord(r.grain, t) });
  const thin = r.plates < THIN_WEEK;
  const all: { kicker: string; big: string; line: string; body?: React.ReactNode }[] = [
    {
      kicker: t('stThisWeek'),
      big: digits(String(r.plates), lang),
      line: lang === 'en' ? `${r.plates === 1 ? 'plate' : 'plates'} ${you ? 'you' : name} shared` : you ? t('stPlatesYou') : t('stPlatesName', { name }),
      body:
        r.plates < THIN_WEEK ? (
          <T w="bold" size={S.title} color={C.lightGreen} center>
            {t('stThin')}
          </T>
        ) : streak > 1 ? (
          <T w="bold" size={S.title} color={C.lightGreen} center>
            {t('familyDays', { n: streak })}
          </T>
        ) : null,
    },
    {
      kicker: t('stLooked'),
      big: '',
      line: headline,
      body: (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
            {plates.slice(0, 15).map((m) => (
              <PlatePie key={m.id} parts={m.parts ?? NO_PARTS} size={56} ring="rgba(255,255,255,0.85)" />
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 14 }}>
            {(['grain', 'veg', 'protein'] as const).map((g) => (
              <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: GROUP[g].color }} />
                <T w="semibold" size={S.small} color={C.white}>
                  {g === 'grain' ? (lang === 'en' ? r.grain.charAt(0).toUpperCase() + r.grain.slice(1) : grainWord(r.grain, t)) : t(GROUP[g].key)}
                </T>
              </View>
            ))}
          </View>
        </View>
      ),
    },
    {
      kicker: t('stVeg'),
      big: t('stOf', { a: r.veg, b: r.plates }),
      line: t('stVegLine'),
      body: before.plates ? <T w="bold" size={S.title} color={C.lightGreen} center>{t('stLastWeek', { a: before.veg, b: before.plates })}</T> : null,
    },
    step && done
      ? {
          kicker: t('stStep'),
          big: t('daysOf7', { n: done.filter(Boolean).length }),
          line: lang === 'en' ? `days of ${step.title.toLowerCase()}` : t('stStepLine', { step: stepWords(step, lang).title }),
          body: <View style={{ alignItems: 'center' }}><DayDots values={done} size={26} gap={10} dark /></View>,
        }
      : {
          kicker: t('stLunch'),
          big: t('daysOf7', { n: r.lunchDays }),
          line: t('stLunchLine'),
        },
  ];
  // A thin week shows the count and the step, not patterns read from two photos.
  const cards = thin ? [all[0], all[3]] : all;
  const c = cards[i];
  const next = () => (i + 1 < cards.length ? setI(i + 1) : onDone());
  return (
    <View style={{ flex: 1, backgroundColor: C.deep, paddingTop: insets.top + 10, paddingBottom: insets.bottom + 20, paddingHorizontal: 22 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {cards.map((_, k) => (
          <View key={k} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= i ? C.white : 'rgba(255,255,255,0.25)' }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
        <T w="bold" size={S.body} color={C.lightGreen}>
          {you ? t('stYourWeek') : `${name}'s week`}
        </T>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}>
          <Icon name="close" size={26} color={C.white} />
        </Pressable>
      </View>
      <Pressable onPress={next} accessibilityRole="button" accessibilityLabel={`${c.big} ${c.line}. Tap to go on`} style={{ flex: 1, justifyContent: 'center', gap: 18 }}>
        <T w="bold" size={S.small} color={C.lightGreen} center style={{ letterSpacing: 1 }}>
          {c.kicker}
        </T>
        {c.big ? (
          <T w="bold" size={84} color={C.white} center style={{ lineHeight: 92 }}>
            {c.big}
          </T>
        ) : null}
        <T w="bold" size={c.big ? 26 : 30} color={C.white} center style={{ lineHeight: c.big ? 32 : 38 }}>
          {c.line}
        </T>
        {c.body}
      </Pressable>
      {i === cards.length - 1 ? (
        <BigButton label={t('stNext')} icon="next" kind="mint" onPress={onDone} height={68} />
      ) : (
        <View style={{ gap: 12 }}>
          <MadoSays text={t('stTapNext')} size={52} />
          <Pressable onPress={onDone} accessibilityRole="button" hitSlop={8}>
            <T w="bold" size={S.body} color={C.lightGreen} center style={{ textDecorationLine: 'underline' }}>
              {t('stSkip')}
            </T>
          </Pressable>
        </View>
      )}
    </View>
  );
}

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
  const [told, setTold] = useState(false);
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

  // After the free trial, the report waits for the family plan. Never for the parent: it's their own week.
  if (reportLocked(store.access, store.me?.role)) return <Paywall onDone={onBack} />;
  const weekPlates = meals.filter((m) => m.memberId === person.id && new Date(m.date) >= r.days[0]).sort((x, y) => (x.date < y.date ? -1 : 1));
  if (!told && r.plates > 0) {
    const joined = family.members.filter((m) => m.joined).map((m) => m.id);
    return <Story name={person.name} you={person.id === meId} plates={weekPlates} streak={familyStreak(meals, joined)} r={r} before={before} step={current} done={done} onDone={() => setTold(true)} onClose={onBack} />;
  }

  // The parent, after their own story, just picks. The numbers were in the story; no table of rows to read.
  if (person.id === meId && store.me?.role === 'parent' && store.picksStep) {
    return (
      <StepPick
        options={options}
        suggest={r.suggest}
        current={current?.id ?? null}
        initial={chosen.id}
        onAgain={r.plates > 0 ? () => setTold(false) : null}
        onPick={(id) => {
          store.setStep(id);
          onBack();
        }}
        onClose={onBack}
      />
    );
  }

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
          {store.picksStep ? (current ? 'Next week, one step' : 'Pick one step for this week') : `Suggest one step for ${parentName}`}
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

/** The parent's step choice, in their language: a few big cards and one button. */
function StepPick({ options, suggest, current, initial, onAgain, onPick, onClose }: { options: StepId[]; suggest: StepId; current: StepId | null; initial: StepId; onAgain: (() => void) | null; onPick: (id: StepId) => void; onClose: () => void }) {
  const { t, prefs } = useStore();
  const insets = useSafeAreaInsets();
  const [pick, setPick] = useState<StepId>(initial);
  const lang = prefs.lang;
  return (
    <View style={{ flex: 1, backgroundColor: C.rice }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 120, gap: 14 }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={{ alignSelf: 'flex-end' }}>
          <Icon name="close" size={26} color={C.deep} />
        </Pressable>
        <MadoSays text={t('pkTitle')} sub={t('pkSub')} size={64} />
        {options.map((id) => {
          const s = stepById(id)!;
          const w = stepWords(s, lang);
          const on = id === pick;
          return (
            <Pressable key={id} onPress={() => setPick(id)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[card, { backgroundColor: C.white, borderWidth: 2.5, borderColor: on ? C.leaf : 'transparent', gap: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: on ? C.leaf : K.line2, backgroundColor: on ? C.leaf : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={18} color={C.white} /> : null}
                </View>
                <T w="bold" size={22} style={{ flex: 1, lineHeight: 28 }}>
                  {w.title}
                </T>
              </View>
              <T size={S.body} color={C.deep} style={{ marginLeft: 38 }}>
                {w.how}
              </T>
              {id === suggest ? (
                <View style={{ marginLeft: 38, alignSelf: 'flex-start', backgroundColor: C.mint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 2 }}>
                  <T w="bold" size={13} color={C.deep}>
                    {t('pkFits')}
                  </T>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {onAgain ? (
          <Pressable onPress={onAgain} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
            <T w="bold" size={S.body} color={C.deep} style={{ textDecorationLine: 'underline' }}>
              {t('pkAgain')}
            </T>
          </Pressable>
        ) : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 16 }}>
        <BigButton label={pick === current ? t('pkKeep') : t('pkStart')} icon="check" height={72} size={22} onPress={() => onPick(pick)} />
      </View>
    </View>
  );
}
