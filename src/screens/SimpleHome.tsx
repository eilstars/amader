import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigButton, DayDots, Face, Icon, K, RoundIcon, S, card } from '../design';
import { useStore } from '../store';
import { C } from '../theme';
import { Meal, Member } from '../types';
import { T } from '../ui';
import { daysBetween, sameDay, slotName } from '../words';
import { Key } from '../i18n';
import { stepWords } from '../stepWords';
import { familyStep, stepDays, suggestedStep, weekReport } from '../week';
import { dayKey } from '../starch';
import { MadoSays, MiniPlate } from '../plate';

/** Days of sharing before comments show up in the simple view. */
export const UNLOCK = { comments: 4, quest: 7 };

/** The newest plate someone else shared today, so Mado can mention it. */
function latestFromFamily(meals: Meal[], meId: string, today: Date): Meal | undefined {
  return meals.find((m) => m.memberId !== meId && sameDay(new Date(m.date), today));
}

/**
 * Home for the person the family looks after: one job, said in big words. A green top where Mado talks,
 * the table today as a strip of plates, the family's step, and one big button to snap the plate.
 */
export default function ParentHome({ onAdd, onMe, onMeal, onPerson, onReport }: { onAdd: () => void; onMe: () => void; onMeal: (id: string) => void; onPerson: (id: string) => void; onQuest: () => void; onReport: () => void }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const { family, me, meals, cheers, prefs } = store;
  if (!family || !me) return null;

  const today = new Date();
  const mine = meals.find((m) => m.memberId === me.id && sameDay(new Date(m.date), today));
  const note = cheers.find((c) => c.toId === me.id && !c.mealId && today.getTime() - new Date(c.date).getTime() < 4 * 86_400_000);
  const from = note ? store.member(note.fromId) : undefined;
  const breakEnds = prefs.breakUntil ? new Date(prefs.breakUntil) : null;
  const other = latestFromFamily(meals, me.id, today);
  // Back after a few quiet days: Mado is glad, never asks where they were.
  const lastMine = meals.find((m) => m.memberId === me.id);
  const away = lastMine ? daysBetween(new Date(lastMine.date), today) : 0;
  const otherName = other ? store.member(other.memberId)?.name : undefined;

  const { t } = store;
  const lang = store.prefs.lang ?? 'en';
  const madoLine = store.onBreak
    ? t('madoResting', { day: breakEnds ? breakEnds.toLocaleDateString(lang, { weekday: 'long' }) : '…' })
    : mine
      ? t('madoThanks')
      : away >= 3
        ? t('madoBack')
        : other && otherName
          ? t('madoOtherShared', { name: otherName, meal: other.slot === 'snack' ? t('aSnack') : lang === 'en' ? slotName(other.slot).toLowerCase() : t(other.slot as Key) })
          : t('madoWhenEat');
  const hour = today.getHours();
  const hello = t(hour < 12 ? 'greetMorning' : hour < 17 ? 'greetAfternoon' : 'greetEvening');

  const people: Member[] = [...family.members.filter((m) => m.id !== me.id && m.joined), me];

  return (
    <View style={{ flex: 1, backgroundColor: C.rice }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 150 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={C.leaf}
            onRefresh={async () => {
              setRefreshing(true);
              await store.refresh().catch(() => undefined);
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ backgroundColor: C.deep, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingTop: insets.top + 18, paddingHorizontal: 22, paddingBottom: 26, gap: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={S.body} color={C.lightGreen}>
              {hello}, {me.name}
            </T>
            <RoundIcon name="gear" onPress={onMe} label="Settings" bg="rgba(255,255,255,0.12)" color={C.white} />
          </View>
          <T w="bold" size={48} color={C.white} style={{ lineHeight: 54 }}>
            {mine ? t('sharedToday') : t('didYouEat')}
          </T>
          <MadoSays text={madoLine} mood={mine ? 'happy' : 'hello'} />
        </View>

        <View style={{ paddingHorizontal: 22, paddingTop: 22, gap: 12 }}>
          <T w="bold" size={S.small} color={C.muted} style={{ letterSpacing: 0.5 }}>
            {t('yourTableToday')}
          </T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {people.map((m) => {
              const meal = meals.find((x) => x.memberId === m.id && sameDay(new Date(x.date), today));
              const you = m.id === me.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={meal ? () => onMeal(meal.id) : you ? onAdd : () => onPerson(m.id)}
                  accessibilityRole="button"
                  accessibilityLabel={meal ? `${you ? 'Your' : `${m.name}'s`} ${slotName(meal.slot).toLowerCase()}` : `${you ? 'You' : m.name}, not yet`}
                  style={{ width: 76, alignItems: 'center', gap: 4 }}
                >
                  {meal ? (
                    <View>
                      <MiniPlate meal={meal} size={70} />
                      {meal.hearts.length ? (
                        <View style={{ position: 'absolute', right: -2, top: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name="heart" size={14} color={C.heart} fill={C.heart} />
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <View style={{ width: 68, height: 68, borderRadius: 34, borderWidth: 2.5, borderStyle: 'dashed', borderColor: C.lightGreen, alignItems: 'center', justifyContent: 'center' }}>
                      {you ? <Icon name="camera" size={24} color={C.leaf} /> : <Face member={m} size={34} ring={C.rice} />}
                    </View>
                  )}
                  <T w="bold" size={S.body} numberOfLines={1}>
                    {you ? t('you') : m.name}
                  </T>
                  <T w="semibold" size={S.small} color={meal ? C.leaf : C.muted}>
                    {meal ? (lang === 'en' ? slotName(meal.slot) : t(meal.slot as Key)) : t('notYet')}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ paddingHorizontal: 22, gap: 12, marginTop: 18 }}>
          <StepCard onReport={onReport} />
          {note && from ? (
            <View style={{ backgroundColor: C.pinkSoft, borderRadius: 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Face member={from} size={32} ring={C.pinkSoft} />
              <T size={18} style={{ flex: 1 }}>
                "{note.text}"
              </T>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 22, right: 22, bottom: insets.bottom + 18, gap: 8 }}>
        {store.onBreak ? (
          <>
            <BigButton label={t('shareAnyway')} icon="camera" kind="line" onPress={onAdd} />
            <Pressable onPress={() => store.takeBreak(null)} accessibilityRole="button" hitSlop={8}>
              <T w="bold" size={S.small} color={C.deep} center>
                {t('endBreak')}
              </T>
            </Pressable>
          </>
        ) : (
          <BigButton label={mine ? t('snapAnother') : t('photoFirst')} icon="camera" onPress={onAdd} height={92} size={25} style={{ borderRadius: 32, shadowColor: C.leaf, shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 5 }} />
        )}
      </View>
    </View>
  );
}

/**
 * The family's one step, for the parent. The parent is the one who picks it: a caregiver's suggestion waits
 * here for a yes or a no. Then big words, the week's days, and one tap on days they did it.
 */
function StepCard({ onReport }: { onReport: () => void }) {
  const store = useStore();
  const step = familyStep(store.family);
  const offer = suggestedStep(store.family);
  const me = store.me;
  const { t } = store;
  const lang = store.prefs.lang;
  if (!me) return null;
  if (offer) {
    return (
      <View style={[card, { backgroundColor: K.white, gap: 10 }]}>
        <T w="bold" size={S.small} color={C.leaf}>
          {t('stepSuggested')}
        </T>
        <T w="bold" size={24} style={{ lineHeight: 30 }}>
          {stepWords(offer, lang).title}
        </T>
        <T size={S.body} color={C.deep}>
          {stepWords(offer, lang).how}
        </T>
        <BigButton label={t('stepTry')} icon="check" height={56} size={S.body} onPress={() => store.setStep(offer.id)} />
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Pressable onPress={onReport} accessibilityRole="button" hitSlop={8}>
            <T w="bold" size={S.small} color={C.deep} style={{ textDecorationLine: 'underline' }}>
              {t('stepOthers')}
            </T>
          </Pressable>
          <Pressable onPress={() => store.declineStep()} accessibilityRole="button" hitSlop={8}>
            <T w="bold" size={S.small} color={C.muted} style={{ textDecorationLine: 'underline' }}>
              {step ? t('stepKeep', { step: stepWords(step, lang).title }) : t('stepNotNow')}
            </T>
          </Pressable>
        </View>
      </View>
    );
  }
  if (!step && store.daysShared < 3) {
    // The first days are just for sharing. A step is picked once there's a week to look at.
    return (
      <View style={[card, { backgroundColor: K.white, gap: 4 }]}>
        <T w="bold" size={S.small} color={C.leaf}>
          {t('firstWeek')}
        </T>
        <T w="bold" size={S.title} style={{ lineHeight: 27 }}>
          {t('firstWeekTitle')}
        </T>
        <T size={S.body} color={C.deep}>
          {t('firstWeekSub')}
        </T>
      </View>
    );
  }
  if (!step) {
    return (
      <Pressable onPress={onReport} accessibilityRole="button" style={[card, { backgroundColor: K.white, gap: 6, flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <T w="bold" size={S.small} color={C.leaf}>
            {t('stepPickKicker')}
          </T>
          <T w="bold" size={S.title} style={{ lineHeight: 27 }}>
            {t('stepPickTitle')}
          </T>
        </View>
        <Icon name="next" size={22} color={C.muted} />
      </Pressable>
    );
  }
  const days = weekReport(store.meals, me.id).days;
  const done = stepDays(step, store.meals, store.ticks, me.id, days);
  const today = store.ticks.some((t) => t.memberId === me.id && t.kind === step.id && t.day === dayKey(new Date()));
  return (
    <View style={{ backgroundColor: C.mint, borderRadius: 24, padding: 18, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={S.small} color={C.leaf}>
          {t('stepOurs')}
        </T>
        <Pressable onPress={onReport} accessibilityRole="button" hitSlop={8}>
          <T w="bold" size={S.small} color={C.deep} style={{ textDecorationLine: 'underline' }}>
            {t('myWeek')}
          </T>
        </Pressable>
      </View>
      <T w="bold" size={24} style={{ lineHeight: 30 }}>
        {stepWords(step, lang).title}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <DayDots values={done} size={22} gap={10} />
        <T w="bold" size={S.body} color={C.deep}>
          {t('daysOf7', { n: done.filter(Boolean).length })}
        </T>
      </View>
      <BigButton label={today ? t('doneToday') : stepWords(step, lang).tick} icon="check" kind={today ? 'mint' : 'primary'} height={56} size={S.body} onPress={() => store.tickStep(!today)} />
    </View>
  );
}
