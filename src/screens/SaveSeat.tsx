import React, { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { BigButton, Icon, S, card } from '../design';
import { useStore } from '../store';
import { C } from '../theme';
import { T, field } from '../ui';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Keep your seat": saves an email to this sign-in, so a new phone gets back to the table without anyone
 * else's help. Two steps, email then the 6-digit code sent there. No password, nothing else to remember.
 */
export function SaveSeatCard({ why }: { why?: string }) {
  const store = useStore();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!store.cloud || store.session?.demo) return null;

  if (store.email) {
    return (
      <View style={[card, { backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
        <Icon name="check" size={22} color={C.leaf} />
        <View style={{ flex: 1 }}>
          <T w="bold" size={S.body}>
            Your seat is saved
          </T>
          <T size={S.small} color={C.muted}>
            On a new phone, sign in with {store.email}.
          </T>
        </View>
      </View>
    );
  }

  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[card, { backgroundColor: C.white, gap: 10 }]}>
      <T w="bold" size={S.body}>
        Keep your seat
      </T>
      <T size={S.small} color={C.muted}>
        {why ?? 'Add your email, so a new phone gets you straight back to the table. No password.'}
      </T>
      {!sent ? (
        <>
          <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor="#9AA79F" style={field} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" maxLength={120} />
          <BigButton
            label={busy ? 'Sending...' : 'Send me a code'}
            disabled={busy || !EMAIL.test(email.trim())}
            onPress={() => run(async () => setSent((await store.saveEmail(email)) === 'code-sent'))}
            height={54}
          />
        </>
      ) : (
        <>
          <T size={S.small} color={C.deep}>
            We sent a 6-digit code to {email.trim()}.
          </T>
          <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} placeholder="123456" placeholderTextColor="#9AA79F" style={[field, { fontSize: 24, letterSpacing: 6 }]} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
          <BigButton label={busy ? 'Checking...' : 'Save my seat'} disabled={busy || code.length !== 6} onPress={() => run(() => store.confirmEmail(email, code))} height={54} />
        </>
      )}
      {busy ? <ActivityIndicator color={C.leaf} /> : null}
      {error ? (
        <T size={S.small} color="#8A2942">
          {error}
        </T>
      ) : null}
    </View>
  );
}
