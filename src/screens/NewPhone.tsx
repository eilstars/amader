import React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BigButton, Mado, RoundIcon, S, card } from '../design';
import { C } from '../theme';
import { T } from '../ui';

const STEPS = [
  ['Ask anyone in your family', 'Your son, daughter, or whoever is at your table on Amader.'],
  ['They open Settings', 'The gear at the top, then "New phone?" next to your name.'],
  ['Open their link on this phone', 'All your meals come back. The link works once, for one day.'],
];

/**
 * For someone who had Amader on another phone. Joining again with the family code would give them a second
 * seat and split their meals in two, so the way back is a one-time link from anyone at the table.
 */
export default function NewPhone({ onBack, onJoin, onEmail }: { onBack: () => void; onJoin: () => void; onEmail: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.rice }} contentContainerStyle={{ padding: 22, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, gap: 18 }}>
      <RoundIcon name="back" label="Back" onPress={onBack} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        <T w="bold" size={S.display} style={{ flex: 1, lineHeight: 38 }}>
          Back to your table on a new phone
        </T>
        <Mado mood="happy" width={80} />
      </View>
      <BigButton label="I saved my email: sign in" icon="next" onPress={onEmail} />
      <T w="bold" size={S.small} color={C.muted}>
        DIDN'T SAVE AN EMAIL?
      </T>
      <View style={[card, { backgroundColor: C.white, gap: 16 }]}>
        {STEPS.map(([title, sub], i) => (
          <View key={title} style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
              <T w="bold" size={S.body} color={C.deep}>
                {i + 1}
              </T>
            </View>
            <View style={{ flex: 1 }}>
              <T w="bold" size={S.body}>
                {title}
              </T>
              <T size={S.small} color={C.muted}>
                {sub}
              </T>
            </View>
          </View>
        ))}
      </View>
      <View style={[card, { backgroundColor: C.mint, gap: 6 }]}>
        <T w="bold" size={S.body} color={C.deep}>
          No one else has joined yet?
        </T>
        <T size={S.small} color={C.deep}>
          Then set a new table and send the invite again. Your old plates stay on the old phone.
        </T>
      </View>
      <BigButton label="I have a family code instead" kind="line" onPress={onJoin} />
    </ScrollView>
  );
}
