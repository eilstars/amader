import React from 'react';
import { Pressable, View } from 'react-native';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from '../ui';
import { Icon, K, Mado, S, card } from '../design';
import { focusMembers } from '../starch';
import { sendOnWhatsApp } from '../nudge';
import { GOAL_DINNERS, familyStep, goalWeek, plateLine, todayMeals } from '../week';

/** The parent the family is looking after, from a caregiver's phone. Null on the parent's own phone. */
function useFocus() {
  const store = useStore();
  const person = store.family ? focusMembers(store.family.members)[0] : undefined;
  if (!person || person.id === store.me?.id) return null;
  return person;
}

function Tick({ label, on }: { label: string; on: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 14, backgroundColor: on ? C.leaf : C.white, borderWidth: on ? 0 : 1.5, borderColor: K.line2 }}>
      {on ? <Icon name="check" size={14} color={C.white} /> : null}
      <T w="bold" size={S.small} color={on ? C.white : C.muted}>
        {label}
      </T>
    </View>
  );
}

/**
 * Today at a glance: did they eat, and Mado's line on the newest plate. The relief comes the moment a plate
 * is shared, not on Sunday.
 */
export function TodayCard({ onMeal }: { onMeal: (id: string) => void }) {
  const store = useStore();
  const person = useFocus();
  if (!person) return null;
  const t = todayMeals(store.meals, person.id);
  const hour = new Date().getHours();
  return (
    <View style={[card, { backgroundColor: K.white, gap: 10 }]}>
      <T w="bold" size={S.small} color={C.leaf}>
        {person.name} today
      </T>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Tick label="Breakfast" on={t.breakfast} />
        <Tick label={hour < 12 || t.lunch ? 'Lunch' : 'Lunch not yet'} on={t.lunch} />
        <Tick label={hour < 17 || t.dinner ? 'Dinner' : 'Dinner not yet'} on={t.dinner} />
      </View>
      {t.latest ? (
        <Pressable onPress={() => onMeal(t.latest!.id)} accessibilityRole="button" style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: C.mint, borderRadius: 16, padding: 12 }}>
          <Mado width={44} mood="happy" />
          <T w="medium" size={S.body} color={C.deep} style={{ flex: 1, lineHeight: 22 }}>
            {plateLine(t.latest, person.name)}
          </T>
        </Pressable>
      ) : (
        <T size={S.body} color={C.muted}>
          Nothing shared yet today.
        </T>
      )}
    </View>
  );
}

const DAY = 86_400_000;

/**
 * The big goal: the doctor's plate by the next checkup. Half vegetables on 5 of 7 dinners, reached one step a
 * week, and a plate history the parent can show the doctor. The checkup date gives the family a finish line.
 */
export function GoalCard({ onOpen }: { onOpen: () => void }) {
  const store = useStore();
  const person = useFocus();
  if (!person) return null;
  // A checkup is an optional finish line. The sample family shows one about nine weeks out.
  const date = store.checkupDate ?? (store.session?.demo ? new Date(Date.now() + 63 * DAY).toISOString().slice(0, 10) : null);
  const done = Math.min(GOAL_DINNERS, goalWeek(store.meals, person.id));
  const step = familyStep(store.family);
  const when = date ? new Date(date + 'T12:00:00') : null;
  const weeks = when ? Math.max(0, Math.ceil((when.getTime() - Date.now()) / (7 * DAY))) : 0;
  const set = (months: number) => {
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    store.setCheckupDate(d.toISOString().slice(0, 10));
  };
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" style={[card, { backgroundColor: C.deep, gap: 10 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="bold" size={S.small} color={C.lightGreen}>
          {when ? `Family goal · checkup ${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'Family goal'}
        </T>
        {when ? (
          <T w="bold" size={S.small} color={C.lightGreen}>
            {weeks} weeks left
          </T>
        ) : null}
      </View>
      <T w="bold" size={S.title} color={C.white} style={{ lineHeight: 27 }}>
        The doctor's plate: half vegetables at dinner
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {Array.from({ length: GOAL_DINNERS }, (_, i) => (
          <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: i < done ? C.lightGreen : 'rgba(255,255,255,0.18)' }} />
        ))}
      </View>
      <T w="medium" size={S.small} color={C.white}>
        {person.name}: {done} of {GOAL_DINNERS} dinners this week{step ? ` · step: ${step.title.toLowerCase()}` : ''}
      </T>
      {when ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <T w="medium" size={S.small} color={C.lightGreen}>
            Checkup coming up?
          </T>
          {[1, 3, 6].map((m) => (
            <Pressable key={m} onPress={() => set(m)} accessibilityRole="button" style={{ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)' }}>
              <T w="bold" size={S.small} color={C.white}>
                {m} mo
              </T>
            </Pressable>
          ))}
        </View>
      )}
    </Pressable>
  );
}

/**
 * Until the person looked after joins, the caregiver's home says what it's waiting for and what to do about it,
 * instead of empty cards. Gone the moment they join.
 */
export function WaitingCard() {
  const store = useStore();
  const me = store.me;
  const waiting = (store.family?.members ?? []).filter((m) => m.role === 'parent' && !m.joined && m.id !== me?.id);
  const anyJoined = (store.family?.members ?? []).some((m) => m.role === 'parent' && m.joined && m.id !== me?.id);
  if (!me || me.role === 'parent' || !waiting.length || anyJoined || store.session?.demo) return null;
  const who = waiting[0];
  return (
    <View style={[card, { backgroundColor: K.white, gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Mado width={48} mood="hello" />
        <View style={{ flex: 1 }}>
          <T w="bold" size={S.small} color={C.leaf}>
            Waiting for {who.name}
          </T>
          <T w="bold" size={S.title} style={{ lineHeight: 26 }}>
            {who.name} needs to tap your invite once
          </T>
        </View>
      </View>
      <T size={S.body} color={C.muted}>
        Then {who.name}'s plates show up here the moment they're shared. Most people join after a quick call: "I sent you a link, tap it."
      </T>
      <Pressable
        onPress={() => sendOnWhatsApp(store.inviteFor(who.name))}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26, backgroundColor: C.leaf }}
      >
        <Icon name="whatsapp" size={20} color={C.white} />
        <T w="bold" size={S.body} color={C.white}>
          Send the invite again
        </T>
      </Pressable>
    </View>
  );
}
