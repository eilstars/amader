import React, { useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resting, useStore } from '../store';
import { reportLocked, trialEnding } from '../plan';
import { C } from '../theme';
import { Meal, Member } from '../types';
import { T } from '../ui';
import { CostumeArt } from '../costumes';
import { familyStreak } from '../game';
import { sendOnWhatsApp } from '../nudge';
import { BigButton, Chip, DayDots, Face, Icon, K, Mado, River, S, card } from '../design';
import { MiniPlate, PlatePie } from '../plate';
import { dayName, daysBetween, greeting, sameDay } from '../words';
import { shareText } from '../share';
import { PILOT } from '../pilot';
import { focusMembers } from '../starch';
import { familyStep, plateLine, stepDays, suggestedStep, weekReport } from '../week';
import { WaitingCard } from './Today';

/** Today's newest plate for a person, if they shared one. */
export function todaysPlate(meals: ReturnType<typeof useStore>['meals'], id: string) {
  const today = new Date();
  return meals.find((m) => m.memberId === id && sameDay(new Date(m.date), today)) ?? null;
}

/** The quest header: the river, Mado, and this week's costume. Light ground so Mado always shows. */
export function QuestHeader({ onOpen, big }: { onOpen: () => void; big?: boolean }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 480) - 40;
  const q = store.quest;
  const joined = (store.family?.members ?? []).filter((m) => m.joined);
  const streak = familyStreak(store.meals, joined.map((m) => m.id));
  if (!store.questLive || !q) {
    return (
      <View style={{ backgroundColor: C.mint, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Mado width={88} />
        <View style={{ flex: 1 }}>
          <T w="bold" size={S.title} style={{ lineHeight: 26 }}>
            Quests start when someone joins
          </T>
          <T w="medium" size={S.small} color={C.deep}>
            Then Mado swims for all of you.
          </T>
        </View>
      </View>
    );
  }
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${q.quest.name}, ${q.done} of ${q.goal}. Open the quest`} style={{ backgroundColor: C.mint, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          {big ? (
            <T w="medium" size={S.small} color={C.deep}>
              {greeting()}, {store.me?.name}
            </T>
          ) : (
            <T w="bold" size={S.title} style={{ lineHeight: 26 }}>
              {q.quest.name}
            </T>
          )}
          {big ? null : (
            <T w="bold" size={S.small} color={C.deep}>
              {q.finished ? `Done! ${q.done} together` : `${q.done} of ${q.goal} together`} · {q.quest.costumeName.toLowerCase()} on Sunday
            </T>
          )}
        </View>
        {streak > 1 && !big ? <Chip text={`${streak} days in a row`} icon="check" /> : null}
      </View>
      <River done={q.done} goal={q.goal} width={w} goalArt={<CostumeArt id={q.quest.costume} size={34} />} />
      {big ? (
        <T w="bold" size={S.small} color={C.deep}>
          {q.quest.name}: {q.finished ? 'done! Mado won.' : q.done * 2 >= q.goal ? 'Mado is halfway there.' : `${q.done} of ${q.goal} together.`}
        </T>
      ) : null}
    </Pressable>
  );
}

/**
 * Home for the person looking after the family: the table seen from above. Each seat is a person;
 * an empty plate means they haven't shared yet. Tap a plate to open it, tap an empty seat to nudge.
 */
/** The Sunday report, folded into one card on the home screen: the week's headline and the family's step. */
export function ReportCard({ onOpen }: { onOpen: () => void }) {
  const store = useStore();
  const person = store.family ? focusMembers(store.family.members)[0] : undefined;
  if (!person || person.id === store.me?.id) return null;
  const r = weekReport(store.meals, person.id);
  const step = familyStep(store.family);
  const offer = suggestedStep(store.family);
  const done = step ? stepDays(step, store.meals, store.ticks, person.id, r.days).filter(Boolean).length : 0;
  const sunday = new Date().getDay() === 0;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" style={[card, { backgroundColor: K.white, gap: 6 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T w="bold" size={S.small} color={C.leaf}>
          {sunday ? `${person.name}'s Sunday report` : `${person.name}'s week so far`}
        </T>
        <Icon name="next" size={18} color={C.muted} />
      </View>
      <T w="bold" size={S.title} style={{ lineHeight: 27 }}>
        {r.headline}
      </T>
      {r.also ? (
        <T w="medium" size={S.small} color={C.muted}>
          {r.also}
        </T>
      ) : null}
      {offer ? (
        <T w="medium" size={S.small} color={C.deep}>
          Waiting for {person.name} to say yes: {offer.title.toLowerCase()}
        </T>
      ) : step ? (
        <T w="medium" size={S.small} color={C.deep}>
          This week: {step.title.toLowerCase()} · {done} of 7 days
        </T>
      ) : (
        <T w="medium" size={S.small} color={C.deep}>
          {store.picksStep ? 'Pick one step for the family to try' : `Suggest one small step for ${person.name}`}
        </T>
      )}
    </Pressable>
  );
}

/** The three main meals, as tiles: what the person shared at each, or that it hasn't come yet. */
function MealTiles({ person, onMeal }: { person: Member; onMeal: (id: string) => void }) {
  const { meals } = useStore();
  const today = new Date();
  const hour = today.getHours();
  const slots: { slot: Meal['slot']; label: string; by: number }[] = [
    { slot: 'breakfast', label: 'Breakfast', by: 11 },
    { slot: 'lunch', label: 'Lunch', by: 16 },
    { slot: 'dinner', label: 'Dinner', by: 22 },
  ];
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {slots.map(({ slot, label, by }) => {
        const meal = meals.find((m) => m.memberId === person.id && m.slot === slot && sameDay(new Date(m.date), today));
        const late = !meal && hour >= by;
        return (
          <Pressable
            key={slot}
            disabled={!meal}
            onPress={meal ? () => onMeal(meal.id) : undefined}
            accessibilityRole={meal ? 'button' : 'text'}
            accessibilityLabel={`${label}: ${meal ? 'shared' : late ? 'not shared' : 'not yet'}`}
            style={{ flex: 1, backgroundColor: meal ? C.white : 'rgba(255,255,255,0.5)', borderRadius: 22, paddingVertical: 12, alignItems: 'center', gap: 6, borderWidth: meal ? 0 : 1.5, borderColor: C.lightGreen, borderStyle: meal ? 'solid' : 'dashed' }}
          >
            {meal ? (
              <MiniPlate meal={meal} size={58} />
            ) : (
              <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' }}>
                <T w="bold" size={S.small} color={C.muted}>
                  {late ? 'Not shared' : 'Not yet'}
                </T>
              </View>
            )}
            <T w="bold" size={S.small} color={meal ? C.deep : C.muted}>
              {label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * When the person looked after goes quiet. Never "she missed meals": plates can wait. The card offers a plain
 * hello that isn't about food, and a way back in for the most common real cause, a new or reset phone.
 */
/** True when the quiet or resting card takes the place of today's meal tiles. */
function quietOrResting(person: Member, meals: Meal[]): boolean {
  if (todaysPlate(meals, person.id)) return false;
  if (resting(person)) return true;
  const last = meals.find((m) => m.memberId === person.id);
  return !!last && daysBetween(new Date(last.date), new Date()) >= 2;
}

function QuietCard({ person }: { person: Member }) {
  const store = useStore();
  const [note, setNote] = useState<string | null>(null);
  const last = store.meals.find((m) => m.memberId === person.id);
  const today = new Date();
  if (todaysPlate(store.meals, person.id)) return null;
  if (resting(person)) {
    const until = new Date(person.restingUntil!);
    return (
      <View style={{ backgroundColor: C.white, borderRadius: 22, padding: 16, gap: 4 }}>
        <T w="bold" size={S.title}>
          {person.name} is resting until {daysBetween(today, until) > 6 ? until.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : dayName(until)}
        </T>
        <T size={S.body} color={C.muted}>
          No reminders for {person.name} till then. The streak waits too.
        </T>
      </View>
    );
  }
  // Only after two quiet days, and only once they have shared before: a new arrival gets time to start.
  if (!last) return null;
  const quiet = daysBetween(new Date(last.date), today);
  if (quiet < 2) return null;
  return (
    <View style={{ backgroundColor: C.white, borderRadius: 22, padding: 16, gap: 10 }}>
      <T w="bold" size={S.title} style={{ lineHeight: 26 }}>
        {person.name} hasn't shared since {quiet > 6 ? 'last week' : dayName(new Date(last.date))}
      </T>
      <T size={S.body} color={C.muted}>
        No need to ask about food. A hello is enough.
      </T>
      <BigButton label="Send a hello" icon="whatsapp" onPress={() => sendOnWhatsApp(`Hi ${person.name}, thinking of you. How was your day?`)} height={54} />
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={async () => {
          try {
            const how = await shareText(await store.rejoinLink(person.id));
            setNote(how === 'copied' ? 'Link copied. Send it to them.' : 'Sent. The link works once, for one day.');
          } catch {
            setNote("We couldn't make a link. Check the connection and try again.");
          }
        }}
      >
        <T w="bold" size={S.small} color={C.deep} style={{ textDecorationLine: 'underline' }}>
          New phone or logged out? Send a way back in
        </T>
      </Pressable>
      {note ? (
        <T w="semibold" size={S.small} color={C.leaf}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

/** The newest plate from the person looked after, Mado's line on it, and one way to answer: a heart. */
function LatestPlate({ person, onMeal }: { person: Member; onMeal: (id: string) => void }) {
  const store = useStore();
  const meal = store.meals.find((m) => m.memberId === person.id && sameDay(new Date(m.date), new Date()));
  if (!meal || !store.me) return null;
  const hearted = meal.hearts.includes(store.me.id);
  return (
    <View style={[card, { backgroundColor: C.white, gap: 12 }]}>
      <Pressable onPress={() => onMeal(meal.id)} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {meal.photo ? <Image source={{ uri: meal.photo }} style={{ width: 76, height: 76, borderRadius: 18 }} accessibilityLabel="The plate" /> : <MiniPlate meal={meal} size={76} />}
        <View style={{ flex: 1, gap: 2 }}>
          <T w="bold" size={S.small} color={C.leaf}>
            Mado
          </T>
          <T w="semibold" size={S.body} style={{ lineHeight: 22 }}>
            {plateLine(meal, person.name)}
          </T>
        </View>
      </Pressable>
      <BigButton label={hearted ? 'Heart sent' : `Send ${person.name} a heart`} icon="heart" kind={hearted ? 'line' : 'pink'} onPress={() => store.toggleHeart(meal.id)} height={56} />
    </View>
  );
}

/** The week so far, on one dark card that opens the Sunday report. */
function WeekCard({ person, onOpen }: { person: Member; onOpen: () => void }) {
  const store = useStore();
  const r = weekReport(store.meals, person.id);
  const step = familyStep(store.family);
  const offer = suggestedStep(store.family);
  const done = step ? stepDays(step, store.meals, store.ticks, person.id, r.days) : null;
  const sunday = new Date().getDay() === 0;
  const locked = reportLocked(store.access, store.me?.role);
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" style={{ backgroundColor: C.deep, borderRadius: 28, padding: 20, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={S.small} color={C.lightGreen}>
          {sunday ? `${person.name}'S WEEK IS READY` : 'THIS WEEK SO FAR'}
        </T>
        <Icon name="next" size={20} color={C.lightGreen} />
      </View>
      <T w="bold" size={24} color={C.white} style={{ lineHeight: 30 }}>
        {locked ? `${person.name}'s week is ready to read` : r.headline}
      </T>
      {locked ? (
        <View style={{ alignSelf: 'flex-start', backgroundColor: C.white, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 }}>
          <T w="bold" size={S.body} color={C.deep}>
            Start the family plan
          </T>
        </View>
      ) : offer ? (
        <T w="medium" size={S.body} color={C.lightGreen}>
          Waiting for {person.name} to say yes: {offer.title.toLowerCase()}
        </T>
      ) : step && done ? (
        <View style={{ gap: 6 }}>
          <T w="medium" size={S.body} color={C.lightGreen}>
            {step.title} · {done.filter(Boolean).length} of 7 days
          </T>
          <DayDots values={done} size={20} gap={8} dark />
        </View>
      ) : (
        <View style={{ alignSelf: 'flex-start', backgroundColor: C.white, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 }}>
          <T w="bold" size={S.body} color={C.deep}>
            {store.picksStep ? 'Pick one step' : 'Suggest one step'}
          </T>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Home for the person looking after the family. It leads with the person they worry about: today's meals,
 * the newest plate and a heart to send, then the week. The rest of the family sits in a strip below.
 */
export default function Home({ onAdd, onMeal, onPerson, onQuest, onRecap, onReport, onPlan }: { onAdd: () => void; onMeal: (id: string) => void; onPerson: (id: string) => void; onQuest: () => void; onRecap: () => void; onReport: () => void; onPlan: () => void }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const { family, me, meals, cheers } = store;
  if (!family || !me) return null;

  const focus = focusMembers(family.members).find((m) => m.id !== me.id);
  const parent = focus && focus.joined ? focus : undefined;
  const joined = family.members.filter((m) => m.joined);
  const streak = familyStreak(meals, joined.map((m) => m.id));
  const others = family.members.filter((m) => m.id !== me.id && m.id !== parent?.id);
  const today = new Date();
  const note = cheers.find((c) => c.toId === me.id && !c.mealId && today.getTime() - new Date(c.date).getTime() < 4 * 86_400_000);
  const from = note ? store.member(note.fromId) : undefined;
  const mine = todaysPlate(meals, me.id);

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 130 }}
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
      <View style={{ backgroundColor: C.mint, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T w="medium" size={S.small} color={C.deep}>
              {greeting()}, {me.name}
            </T>
            <T w="bold" size={S.display} style={{ lineHeight: 38 }} numberOfLines={1}>
              {parent ? `${parent.name} today` : 'Your table'}
            </T>
          </View>
          {streak > 1 ? <Chip text={`${streak} days in a row`} icon="check" /> : null}
        </View>
        <WaitingCard />
        {parent ? <QuietCard person={parent} /> : null}
        {parent && !quietOrResting(parent, meals) ? <MealTiles person={parent} onMeal={onMeal} /> : null}
      </View>

      <View style={{ paddingHorizontal: 20, gap: 14, marginTop: 18 }}>
        {parent ? <LatestPlate person={parent} onMeal={onMeal} /> : null}
        {note && from ? (
          <View style={{ backgroundColor: C.pinkSoft, borderRadius: 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Face member={from} size={30} ring={C.pinkSoft} />
            <T size={S.body} style={{ flex: 1 }}>
              "{note.text}"
            </T>
          </View>
        ) : null}
        {parent ? <WeekCard person={parent} onOpen={onReport} /> : null}
        {trialEnding(store.access, me.role) && store.access.state === 'trial' ? (
          <Pressable onPress={onPlan} accessibilityRole="button" style={{ backgroundColor: C.white, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: C.lightGreen }}>
            <View style={{ flex: 1 }}>
              <T w="bold" size={S.body}>
                {store.access.daysLeft} {store.access.daysLeft === 1 ? 'day' : 'days'} left in the free trial
              </T>
              <T size={S.small} color={C.muted}>
                Plates stay free. The plan keeps {parent ? `${parent.name}'s` : 'the'} Sunday report coming.
              </T>
            </View>
            <Icon name="next" size={20} color={C.leaf} />
          </Pressable>
        ) : null}

        <T w="bold" size={S.small} color={C.muted} style={{ letterSpacing: 0.5, marginTop: 4 }}>
          THE FAMILY TODAY
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {[me, ...others].map((m) => {
            const meal = todaysPlate(meals, m.id);
            const you = m.id === me.id;
            return (
              <Pressable
                key={m.id}
                onPress={meal ? () => onMeal(meal.id) : you ? onAdd : !m.joined ? () => sendOnWhatsApp(store.inviteFor(m.name)) : () => onPerson(m.id)}
                accessibilityRole="button"
                style={{ width: 72, alignItems: 'center', gap: 4, opacity: m.joined || you ? 1 : 0.6 }}
              >
                {meal ? (
                  <MiniPlate meal={meal} size={60} />
                ) : (
                  <View style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderStyle: 'dashed', borderColor: C.lightGreen, alignItems: 'center', justifyContent: 'center' }}>
                    {you ? <Icon name="camera" size={22} color={C.leaf} /> : <Face member={m} size={30} ring={C.rice} />}
                  </View>
                )}
                <T w="bold" size={S.small} numberOfLines={1}>
                  {you ? 'You' : m.name}
                </T>
                <T size={12} color={C.muted}>
                  {meal ? 'Shared' : you ? 'Snap yours' : m.joined ? 'Not yet' : 'Invite'}
                </T>
              </Pressable>
            );
          })}
        </View>
        {!mine ? <BigButton label="Snap my plate too" icon="camera" kind="line" onPress={onAdd} /> : null}
      </View>
    </ScrollView>
  );
}
