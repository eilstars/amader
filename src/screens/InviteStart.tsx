import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigButton, Face, Icon, Mado, S, card } from '../design';
import { FadeUp } from '../motion';
import { sendOnWhatsApp } from '../nudge';
import { shareText } from '../share';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from '../ui';
import { spacedCode } from '../words';
import { familyStep } from '../week';

/**
 * The caregiver's first screen after setting the table. Their job is not to share their own plate: it is to
 * bring the person they look after to the table. So this screen does one thing, the invite, and says plainly
 * what happens next, so the empty table that follows makes sense.
 */
export default function InviteStart() {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const family = store.family;
  const me = store.me;
  const [sent, setSent] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [alerts, setAlerts] = useState<boolean | null>(null);
  if (!family || !me) return null;
  // A sibling joining a table where the parent already sits has nobody to invite: welcome them in instead.
  const atTable = family.members.filter((m) => m.role === 'parent' && m.joined && m.id !== me.id);
  if (atTable.length) return <SiblingStart parentName={atTable.map((m) => m.name).join(' and ')} many={atTable.length > 1} />;

  const waiting = family.members.filter((m) => m.role === 'parent' && !m.joined && m.id !== me.id);
  const helpers = family.members.filter((m) => m.role !== 'parent' && !m.joined && m.id !== me.id);
  const first = waiting[0] ?? helpers[0];
  const name = waiting.length === 1 ? waiting[0].name : waiting.length ? 'them' : first?.name ?? 'your family';
  const she = waiting.length === 1 ? waiting[0].name : 'They';
  const allSent = [...waiting, ...helpers].every((m) => sent.includes(m.id));

  async function send(id: string, who: string) {
    await sendOnWhatsApp(store.inviteFor(who)).catch(() => null);
    setSent((s) => (s.includes(id) ? s : [...s, id]));
  }

  async function finish() {
    if (alerts !== null) await store.setFamilyAlerts(alerts).catch(() => undefined);
    // Mado reading plates is asked the first time this person takes a photo, not here: it's about their own plate.
    store.setPrefs({ onboarded: true });
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.rice }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}>
        <View style={{ backgroundColor: C.mint, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: 20, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <T w="bold" size={S.small} color={C.deep}>
              Your table is set, {me.name}
            </T>
            <T w="bold" size={S.display} style={{ lineHeight: 36 }}>
              {first ? `Now bring ${name} to the table` : 'Your table is ready'}
            </T>
          </View>
          <Mado mood="happy" width={84} />
        </View>

        <View style={{ padding: 20, gap: 14, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          <FadeUp delay={100}>
            <View style={[card, { gap: 12 }]}>
              <T w="bold" size={S.small} color={C.leaf}>
                What happens next
              </T>
              <Stepline n={1} text={`${she} taps your link. Nothing to type: the code and name are filled in.`} />
              <Stepline n={2} text={`${she} snaps a plate. Mado reads it, and one tap shares it.`} />
              <Stepline n={3} text="You see it right away. Every Sunday you get their week in plain words, and one small step to suggest." />
            </View>
          </FadeUp>

          {[...waiting, ...helpers].map((m) => (
            <View key={m.id} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <Face member={m} size={44} ring={C.white} />
              <View style={{ flex: 1 }}>
                <T w="bold" size={S.body}>
                  {m.name}
                </T>
                <T size={S.small} color={sent.includes(m.id) ? C.leaf : C.muted}>
                  {sent.includes(m.id) ? 'Invite sent' : m.role === 'parent' ? 'Not here yet' : 'Sibling or helper'}
                </T>
              </View>
              <Pressable
                onPress={() => send(m.id, m.name)}
                accessibilityRole="button"
                accessibilityLabel={`Invite ${m.name} on WhatsApp`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 48, paddingHorizontal: 16, borderRadius: 24, backgroundColor: sent.includes(m.id) ? C.mint : C.leaf }}
              >
                <Icon name="whatsapp" size={20} color={sent.includes(m.id) ? C.deep : C.white} />
                <T w="bold" size={S.small} color={sent.includes(m.id) ? C.deep : C.white}>
                  {sent.includes(m.id) ? 'Again' : 'Invite'}
                </T>
              </Pressable>
            </View>
          ))}

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
            <View>
              <T size={S.small} color={C.muted}>
                Family code
              </T>
              <T w="bold" size={20} style={{ letterSpacing: 3 }}>
                {spacedCode(family.code)}
              </T>
            </View>
            <Pressable
              onPress={async () => {
                const how = await shareText(store.inviteFor(waiting[0]?.name)).catch(() => null);
                if (how === 'copied') setCopied(true);
              }}
              accessibilityRole="button"
              hitSlop={8}
            >
              <T w="bold" size={S.small} color={C.deep} style={{ textDecorationLine: 'underline' }}>
                {copied ? 'Copied' : 'Send another way'}
              </T>
            </Pressable>
          </View>

          <View style={[card, { gap: 10 }]}>
            <T w="bold" size={S.body}>
              Tell me when {waiting.length === 1 ? waiting[0].name : 'family'} shares a plate
            </T>
            {alerts === null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Pressable onPress={() => setAlerts(true)} accessibilityRole="button" style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: C.leaf, alignItems: 'center', justifyContent: 'center' }}>
                  <T w="bold" size={S.body} color={C.white}>
                    Yes, please
                  </T>
                </Pressable>
                <Pressable onPress={() => setAlerts(false)} accessibilityRole="button" hitSlop={10}>
                  <T w="medium" size={S.small} color={C.muted}>
                    Skip
                  </T>
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setAlerts(!alerts)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {alerts ? <Icon name="check" size={18} color={C.leaf} /> : null}
                <T w="bold" size={S.small} color={alerts ? C.leaf : C.muted} style={{ flex: 1 }}>
                  {alerts ? 'On' : 'Skipped'}
                </T>
                <T w="bold" size={S.small} color={C.deep} style={{ textDecorationLine: 'underline' }}>
                  {alerts ? 'Undo' : 'Turn on'}
                </T>
              </Pressable>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 16, gap: 6 }}>
        <BigButton label={allSent || !first ? 'Go to my table' : "I'll invite them later"} kind={allSent || !first ? 'primary' : 'line'} icon="next" onPress={finish} />
      </View>
    </View>
  );
}

function Stepline({ n, text }: { n: number; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
        <T w="bold" size={S.small} color={C.deep}>
          {n}
        </T>
      </View>
      <T size={S.body} style={{ flex: 1, lineHeight: 22 }}>
        {text}
      </T>
    </View>
  );
}

/**
 * The first screen for a sibling or helper who joins a table the parent already sits at. It says who is
 * here, what they will see, and the one rule that matters: the parent picks the step, others suggest.
 */
function SiblingStart({ parentName, many }: { parentName: string; many: boolean }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [alerts, setAlerts] = useState(true);
  const family = store.family!;
  const me = store.me!;
  const here = family.members.filter((m) => m.joined && m.id !== me.id);
  const step = familyStep(family);
  return (
    <View style={{ flex: 1, backgroundColor: C.rice }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}>
        <View style={{ backgroundColor: C.mint, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T w="bold" size={S.small} color={C.deep}>
                Welcome, {me.name}
              </T>
              <T w="bold" size={S.display} style={{ lineHeight: 36 }}>
                You're at {parentName}'s table
              </T>
            </View>
            <Mado mood="happy" width={84} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {here.map((m) => (
              <View key={m.id} style={{ alignItems: 'center', gap: 2, width: 64 }}>
                <Face member={m} size={44} ring={C.mint} />
                <T w="bold" size={S.small} numberOfLines={1}>
                  {m.name}
                </T>
              </View>
            ))}
          </View>
        </View>
        <View style={{ padding: 20, gap: 14, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          <View style={[card, { gap: 12 }]}>
            <T w="bold" size={S.small} color={C.leaf}>
              What you'll see
            </T>
            <Stepline n={1} text={`${parentName}'s plates as they share them. Send a heart, that's all it takes.`} />
            <Stepline n={2} text={`Every Sunday, ${parentName}'s week in plain words.`} />
            <Stepline n={3} text={`${parentName} ${many ? 'pick' : 'picks'} one small step a week. You can suggest one.`} />
          </View>
          {step ? (
            <View style={[card, { backgroundColor: C.mint, gap: 4 }]}>
              <T w="bold" size={S.small} color={C.deep}>
                This week the family is trying
              </T>
              <T w="bold" size={S.title}>
                {step.title}
              </T>
            </View>
          ) : null}
          <Pressable onPress={() => setAlerts(!alerts)} accessibilityRole="switch" accessibilityState={{ checked: alerts }} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: alerts ? C.leaf : C.line, backgroundColor: alerts ? C.leaf : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {alerts ? <Icon name="check" size={18} color={C.white} /> : null}
            </View>
            <T w="bold" size={S.body} style={{ flex: 1 }}>
              Tell me when {parentName} {many ? 'share' : 'shares'} a plate, and when the week is ready
            </T>
          </Pressable>
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 16 }}>
        <BigButton
          label={many ? 'Go to the table' : `See ${parentName}'s day`}
          icon="next"
          onPress={async () => {
            await store.setFamilyAlerts(alerts).catch(() => undefined);
            store.setPrefs({ onboarded: true });
          }}
        />
      </View>
    </View>
  );
}
