import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigButton, Mado, RoundIcon, S } from '../design';
import { useStore } from '../store';
import { C } from '../theme';
import { T, field } from '../ui';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A new phone, for someone who saved their email: email, then the 6-digit code, then their table. */
export default function EmailSignIn({ onBack, onNoSeat }: { onBack: () => void; onNoSeat: () => void }) {
  const store = useStore();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      const text = e instanceof Error ? e.message : '';
      // The server says "signups not allowed" for an email nobody saved: say it in plain words.
      setError(/not allowed|not found|signup/i.test(text) ? "No seat is saved under that email. Ask your family for a new-phone link instead." : text || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.rice }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 22, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, gap: 18 }} keyboardShouldPersistTaps="handled">
        <RoundIcon name="back" label="Back" onPress={onBack} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <T w="bold" size={S.display} style={{ flex: 1, lineHeight: 38 }}>
            Sign in with your email
          </T>
          <Mado mood="happy" width={76} />
        </View>
        {!sent ? (
          <>
            <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor="#9AA79F" style={field} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" maxLength={120} />
            <BigButton label={busy ? 'Sending...' : 'Send me a code'} disabled={busy || !EMAIL.test(email.trim())} onPress={() => run(async () => (await store.sendSignInCode(email), setSent(true)))} />
          </>
        ) : (
          <>
            <T size={S.body} color={C.deep}>
              We sent a 6-digit code to {email.trim()}.
            </T>
            <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} placeholder="123456" placeholderTextColor="#9AA79F" style={[field, { fontSize: 26, letterSpacing: 8 }]} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
            <BigButton
              label={busy ? 'Pulling up your chair...' : 'Back to my table'}
              disabled={busy || code.length !== 6}
              onPress={() =>
                run(async () => {
                  const ok = await store.signInWithCode(email, code);
                  if (!ok) onNoSeat();
                })
              }
            />
            <BigButton label="Send a new code" kind="line" onPress={() => run(() => store.sendSignInCode(email))} disabled={busy} />
          </>
        )}
        {error ? (
          <T size={S.small} color="#8A2942">
            {error}
          </T>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
