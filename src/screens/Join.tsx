import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SameNameError, useStore } from '../store';
import { C } from '../theme';
import { Role } from '../types';
import { Row, Soft, T, field } from '../ui';
import { BigButton, Mado, Pill, RoundIcon } from '../design';
import { PolicyLinks } from '../legal';
import { CODE_LENGTH, cleanCode, spacedCode } from '../words';

/** The whole setup for the person being looked after: a code, a name that is usually already filled in, one button. */
export default function Join({ onBack, onJoined, onNewPhone }: { onBack: () => void; onJoined: () => void; onNewPhone: () => void }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState(store.pendingCode ?? '');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('parent');
  const [from, setFrom] = useState<string | null>(null);
  // Seats saved for people the family looks after. With more than one, they tap their own name.
  const [waiting, setWaiting] = useState<string[]>([]);
  // Seats saved for siblings or helpers.
  const [helpers, setHelpers] = useState<string[]>([]);
  const [unknown, setUnknown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when someone with this name already sits at the table: probably them, on a new phone.
  const [taken, setTaken] = useState<string | null>(null);

  // Once the code is complete, look up who sent it and fill in the name for them.
  useEffect(() => {
    let live = true;
    setUnknown(false);
    setFrom(null);
    if (code.length < CODE_LENGTH || !store.cloud) return;
    store
      .inviteInfo(code)
      .then((info) => {
        if (!live) return;
        if (!info) {
          setUnknown(true);
          return;
        }
        setFrom(info.fromName);
        setWaiting(info.waiting);
        setHelpers(info.helpers ?? []);
        if (info.parentName) {
          setName((current) => current || info.parentName || '');
        } else {
          setRole('child');
          if (info.helpers?.length === 1) setName((current) => current || info.helpers?.[0] || '');
        }
      })
      .catch((e) => {
        if (live && e instanceof Error && /wait an hour/i.test(e.message)) setError(e.message);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const canGo = code.length === CODE_LENGTH && name.trim().length > 0 && !busy && !unknown;

  async function go() {
    setBusy(true);
    setError(null);
    try {
      await store.joinFamily({ code, name: name.trim(), role });
      onJoined();
    } catch (e) {
      if (e instanceof SameNameError) {
        setTaken(e.who);
        setBusy(false);
        return;
      }
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.rice }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, gap: 18 }} keyboardShouldPersistTaps="handled">
        <RoundIcon name="back" label="Back" onPress={onBack} />
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flex: 1, gap: 6 }}>
            <T w="bold" size={28}>
              {from ? `${from} set a seat for you` : name.trim() ? `Welcome, ${name.trim()}` : 'Come, sit'}
            </T>
            <T color={C.muted} size={16}>
              Share what you eat with one photo. Your family shares theirs too.
            </T>
          </View>
          <Mado mood="happy" width={84} />
        </Row>

        <View style={{ gap: 6 }}>
          <T w="semibold" size={15} color="#3B4B42">
            Family code
          </T>
          <TextInput
            value={spacedCode(code)}
            onChangeText={(t) => setCode(cleanCode(t))}
            placeholder="8 letters"
            placeholderTextColor="#9AA79F"
            style={[field, { fontSize: 24, letterSpacing: 4, height: 62 }]}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={CODE_LENGTH + 1}
          />
          {unknown ? (
            <T color="#8A2942" size={15}>
              We can't find that code. Check it with your family.
            </T>
          ) : null}
        </View>

        <View style={{ gap: 6 }}>
          <T w="semibold" size={15} color="#3B4B42">
            What your family calls you
          </T>
          {waiting.length + helpers.length > 1 ? (
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {waiting.map((w) => (
                <Pill key={w} label={`I'm ${w}`} on={name === w && role === 'parent'} onPress={() => (setName(w), setRole('parent'))} />
              ))}
              {helpers.map((w) => (
                <Pill key={`h-${w}`} label={`I'm ${w}`} on={name === w && role === 'child'} onPress={() => (setName(w), setRole('child'))} />
              ))}
            </Row>
          ) : null}
          <TextInput value={name} onChangeText={(v) => (setName(v), setTaken(null))} placeholder="Ammi" placeholderTextColor="#9AA79F" style={field} autoCapitalize="words" maxLength={24} />
        </View>

        <View style={{ gap: 8 }}>
          <T w="semibold" size={15} color="#3B4B42">
            Which fits you?
          </T>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Pill icon="heart" label="My family looks after me" on={role === 'parent'} onPress={() => setRole('parent')} />
            <Pill icon="people" label="I'm a caregiver" on={role === 'child'} onPress={() => setRole('child')} />
          </Row>
        </View>

        <Soft>
          <T size={15} color={C.muted}>
            Only your family sees your plates. Amader asks you before any photo is read by an AI. You can delete everything any time.
          </T>
        </Soft>

        {taken ? (
          <View style={{ backgroundColor: C.mint, borderRadius: 20, padding: 16, gap: 8 }}>
            <T w="bold" size={18} color={C.deep}>
              {taken} is already at this table
            </T>
            <T size={15} color={C.deep}>
              New phone? Ask your family for a new-phone link and all your meals come back. Someone else called {taken}? Add a word to your name, like "{taken} Khala".
            </T>
            <BigButton label="How to get my link" kind="line" onPress={onNewPhone} height={52} />
          </View>
        ) : null}
        {error ? (
          <T color="#8A2942" size={14}>
            {error}
          </T>
        ) : null}
        <BigButton label={busy ? 'Pulling up a chair...' : 'Agree and join'} disabled={!canGo} onPress={go} />
        <T center color={C.muted} size={12}>
          By tapping Agree and join you confirm you're 18 or older, agree to share your meals with this family, and agree to the <PolicyLinks />. Amader isn't a medical device and doesn't give medical advice.
        </T>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
