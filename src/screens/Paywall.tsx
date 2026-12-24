import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigButton, Icon, RoundIcon, S, card } from '../design';
import { buy, restore, storePrices } from '../billing';
import { PLANS, PlanId, renewalTerms } from '../plan';
import { focusMembers } from '../starch';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from '../ui';
import { MadoSays } from '../plate';
import { SaveSeatCard } from './SaveSeat';

/**
 * The plan screen, for whoever looks after the parent. It says what stays free (plates and hearts, for
 * everyone, always), what the plan keeps (the Sunday report and the weekly step), and the price with its
 * renewal terms right by the button. The parent never sees this screen.
 */
export default function Paywall({ onDone }: { onDone: () => void }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<PlanId>('annual');
  const [prices, setPrices] = useState<Partial<Record<PlanId, string>>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [thanks, setThanks] = useState(false);
  const family = store.family;
  const folder = family?.folder ?? null;
  const parent = family ? focusMembers(family.members).find((m) => m.id !== store.me?.id) : undefined;
  const name = parent?.name ?? 'your family';
  const access = store.access;

  useEffect(() => {
    if (folder) storePrices(folder).then(setPrices);
  }, [folder]);

  async function go(job: () => Promise<{ ok: boolean; cancelled?: boolean; message?: string }>) {
    if (!folder) {
      setNote('Plans are for families that are online. The sample family is free.');
      return;
    }
    setBusy(true);
    setNote(null);
    const r = await job();
    setBusy(false);
    if (r.ok) {
      setThanks(true);
      // The store tells our server in a few seconds; pull the new date so the report opens.
      setTimeout(() => store.refresh().catch(() => undefined), 4000);
    } else if (!r.cancelled) setNote(r.message ?? null);
  }

  if (thanks || access.state === 'paid') {
    const until = access.state === 'paid' ? access.until : null;
    return (
      <View style={{ flex: 1, backgroundColor: C.rice, paddingTop: insets.top + 12, paddingHorizontal: 22, paddingBottom: insets.bottom + 20, gap: 18 }}>
        <RoundIcon name="close" label="Close" onPress={onDone} />
        <View style={{ flex: 1, justifyContent: 'center', gap: 16 }}>
          <MadoSays text={thanks ? 'Thank you! The whole family is covered.' : 'Your family has the plan'} sub={until ? `Renews or ends on ${until.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. Manage it in your phone's subscription settings.` : 'It can take a minute to show everywhere.'} size={72} />
        </View>
        <BigButton label="Done" onPress={onDone} />
      </View>
    );
  }

  const ended = access.state === 'ended';
  return (
    <View style={{ flex: 1, backgroundColor: C.rice }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={{ backgroundColor: C.deep, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 12, paddingHorizontal: 22, paddingBottom: 24, gap: 14 }}>
          <RoundIcon name="close" label="Close" onPress={onDone} bg="rgba(255,255,255,0.12)" color={C.white} />
          <T w="bold" size={S.small} color={C.lightGreen}>
            {ended ? 'THE FREE TRIAL HAS ENDED' : `${access.state === 'trial' ? access.daysLeft : 0} DAYS LEFT IN THE FREE TRIAL`}
          </T>
          <T w="bold" size={32} color={C.white} style={{ lineHeight: 38 }}>
            Keep getting {name}'s Sunday
          </T>
          <MadoSays text={`Plates and hearts stay free for everyone. ${name === 'your family' ? 'They' : name} never sees a price.`} size={56} />
        </View>

        <View style={{ padding: 20, gap: 14 }}>
          <View style={[card, { backgroundColor: C.white, gap: 12 }]}>
            {[
              `${name}'s week every Sunday, in plain words`,
              'Suggest one small step each week, right from the report',
              'One plan for the whole table. Siblings don\u2019t pay again.',
            ].map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Icon name="check" size={20} color={C.leaf} />
                <T size={S.body} style={{ flex: 1 }}>
                  {line}
                </T>
              </View>
            ))}
          </View>

          {(['annual', 'monthly'] as PlanId[]).map((id) => {
            const p = PLANS[id];
            const on = plan === id;
            return (
              <Pressable key={id} onPress={() => setPlan(id)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[card, { backgroundColor: C.white, borderWidth: 2, borderColor: on ? C.leaf : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? C.leaf : C.line, backgroundColor: on ? C.leaf : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={16} color={C.white} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <T w="bold" size={S.body}>
                    {id === 'annual' ? 'Yearly' : 'Monthly'}
                  </T>
                  <T size={S.small} color={C.muted}>
                    {id === 'annual' ? `${p.perMonth} a month, billed once a year` : 'Billed every month'}
                  </T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T w="bold" size={S.title}>
                    {prices[id] ?? p.price}
                  </T>
                  {id === 'annual' ? (
                    <View style={{ backgroundColor: C.mint, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 }}>
                      <T w="bold" size={12} color={C.deep}>
                        Save 38%
                      </T>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          })}

          <BigButton label={busy ? 'Opening the store...' : 'Start the plan'} disabled={busy} onPress={() => go(() => buy(folder!, plan))} />
          {busy ? <ActivityIndicator color={C.leaf} /> : null}
          {note ? (
            <T size={S.small} color={C.deep} w="semibold">
              {note}
            </T>
          ) : null}
          <T size={12} color={C.muted} center>
            {renewalTerms(plan).replace(PLANS[plan].price, prices[plan] ?? PLANS[plan].price)}
          </T>
          <Pressable onPress={() => go(() => restore(folder!))} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
            <T w="bold" size={S.small} color={C.deep} style={{ textDecorationLine: 'underline' }}>
              Bought it before? Restore
            </T>
          </Pressable>
          <SaveSeatCard why="Save your email too, so a new phone finds your table and your plan." />
        </View>
      </ScrollView>
    </View>
  );
}
