import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { BigButton, Icon, IconName, Mado, RoundIcon, S, Sheet, card } from '../design';
import { Key, digits } from '../i18n';
import { PopIn } from '../motion';
import {
  GRAINS,
  STARCHES,
  STOPS,
  StarchId,
  clampAmount,
  halves,
  lastStarch,
  pathOf,
  pathProgress,
  starchById,
  starchOf,
  usualFor,
} from '../starch';
import { AmountArt, FoodArt } from '../starchArt';
import { useStore } from '../store';
import { C } from '../theme';
import { Guess, Photo, Slot } from '../types';
import { T } from '../ui';
import { slotAt } from '../words';
import StarchHelp from './StarchHelp';
import { pickFromGuess } from '../guess';
import { MadoSays, PlateCompare, ShadedPhoto } from '../plate';
import { plateHeadline } from '../plateWords';
import { familyStep, stepDays, weekReport } from '../week';
import { familyStreak } from '../game';
import { DayDots } from '../design';

const SLOTS: Slot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const SLOT_ICON: Record<string, IconName> = { breakfast: 'sun', lunch: 'sun', dinner: 'moon', snack: 'cup' };

/** "2½ handfuls" in the person's language. */
export function amountLabel(t: (k: Key) => string, lang: string, starch: StarchId, amount: number): string {
  const unit = starchById(starch).unit;
  const one = amount <= 1;
  const word = unit === 'hand' ? t(one ? 'hand' : 'hands') : unit === 'piece' ? t(one ? 'piece' : 'pieces') : t(one ? 'slice' : 'slices');
  return `${digits(halves(amount), lang)} ${word}`;
}

/** "Rice, 2½ handfuls" in the person's language. Empty when nothing was recorded. */
export function starchText(t: (k: Key) => string, lang: string, grain: string | null | undefined, amount: number | null | undefined): string {
  const id = starchOf(grain);
  if (!id || amount === null || amount === undefined) return '';
  if (id === 'none' || amount === 0) return t('none');
  return `${t(id as Key)}, ${amountLabel(t, lang, id, amount)}`;
}

/**
 * Starch-first logging: which starch, how much (in halves), and that's it. A photo is optional; when there is one,
 * Mado guesses the starch and amount and the person fixes it right there. Most days it is one tap, because it starts
 * on what they usually have.
 */
export default function StarchLog({ onClose, onPath }: { onClose: () => void; onPath: () => void }) {
  const store = useStore();
  const { t, lang, meals, family } = store;
  const insets = useSafeAreaInsets();
  const me = store.me;
  const meId = me?.id ?? '';
  const [slot, setSlot] = useState<Slot>(() => {
    const s = slotAt(new Date(), store.prefs.times, false);
    return SLOTS.includes(s) ? s : 'dinner';
  });
  const [starch, setStarch] = useState<StarchId>(() => lastStarch(meals, meId) ?? (starchOf(store.goalFood) ?? 'rice'));
  const [amount, setAmount] = useState(() => usualFor(meals, meId, lastStarch(meals, meId) ?? (starchOf(store.goalFood) ?? 'rice')));
  const [vegFirst, setVegFirst] = useState<boolean | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [guess, setGuess] = useState<Guess | null>(null);
  const [looking, setLooking] = useState(false);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // 'tap' is the fallback: pick the starch and amount by hand. The photo is the main way in.
  const [mode, setMode] = useState<'photo' | 'tap'>('photo');
  const [saved, setSaved] = useState<{ grains: number } | null>(null);
  const touched = useRef(false);

  const state = pathOf(family, meId);
  const stop = STOPS[state.level];
  // "Vegetables first?" is asked only while that is the family's step, at dinner, where it counts.
  const familyNow = familyStep(family);
  const askVeg = familyNow?.id === 'veg-first' && slot === 'dinner';
  const usual = usualFor(meals, meId, starch);
  const others = (family?.members ?? []).filter((m) => m.id !== meId && m.joined).map((m) => m.name);
  const askGuess = store.cloud && !store.session?.demo && store.prefs.guessOn === null;

  function pickStarch(id: StarchId) {
    touched.current = true;
    setStarch(id);
    setAmount(id === 'none' ? 0 : usualFor(meals, meId, id));
  }

  function look(at: Photo, justAgreed = false) {
    if (!store.session?.demo && store.prefs.guessOn !== true && !justAgreed) return;
    setLooking(true);
    store
      .recognize(at, { justAgreed })
      .then((found) => {
        setGuess(found);
        // Only what Mado is sure of is filled in. Anything else is left for the person to tap.
        const pick = pickFromGuess(found);
        if (found && pick.starch && !touched.current) {
          setStarch(pick.starch);
          setAmount(pick.amount ?? usualFor(meals, meId, pick.starch));
          store.logEvent('photo_guess');
        }
      })
      .finally(() => setLooking(false));
  }

  async function takePhoto(camera: boolean) {
    setNote(null);
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setNote(t('cameraOff'));
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.length) return;
      // Shrinking also strips where the photo was taken (GPS). If it fails, the original is never used.
      const small = await manipulateAsync(result.assets[0].uri, [{ resize: { width: 1000 } }], { compress: 0.6, format: SaveFormat.JPEG, base64: true });
      const taken = { uri: small.uri, base64: small.base64 ?? null, width: small.width, height: small.height };
      touched.current = false;
      setPhoto(taken);
      look(taken);
    } catch {
      setNote(t('photoFail'));
    }
  }

  async function share() {
    setBusy(true);
    setNote(null);
    const before = pathProgress(meals, meId, state).week[6];
    const picked = guess ? pickFromGuess(guess) : null;
    try {
      const meal = await store.addMeal({
        slot,
        photo,
        portions: null,
        guess,
        grain: starchById(starch).name,
        starchAmount: starch === 'none' ? 0 : amount,
        vegFirst: askVeg ? vegFirst : null,
        chosenBy: picked?.starch && picked.amount !== null && !touched.current ? 'guess' : 'tap',
      });
      // A "fix" is the person changing something Mado was sure of. Filling in what Mado asked about is not a fix.
      if (picked?.starch && (picked.starch !== starch || (picked.amount !== null && picked.amount !== amount))) store.logEvent('photo_fixed');
      const after = pathProgress([meal, ...meals], meId, state).week[6];
      setSaved({ grains: GRAINS.meal + (before !== 'yes' && after === 'yes' && stop !== 'usual' ? GRAINS.dayAtStep : 0) });
    } catch {
      setNote(t('saveFail'));
    } finally {
      setBusy(false);
    }
  }

  if (saved) return <Saved others={others} onClose={onClose} />;

  const pick = guess ? pickFromGuess(guess) : null;
  // After a photo was read (or failed), Mado always says something: its guess, or what to tap.
  const madoSays = looking
    ? t('madoLooking')
    : !photo || store.prefs.guessOn !== true && !store.session?.demo
      ? ''
      : !pick || pick.unsure === 'all'
        ? t('madoUnsure')
        : pick.unsure === 'starch'
          ? t('madoWhichStarch')
          : pick.unsure === 'amount'
            ? t('madoHowMuch')
            : t('madoGuess');
  const slotRow = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {SLOTS.map((s) => (
        <Pressable
          key={s}
          onPress={() => setSlot(s)}
          accessibilityRole="button"
          accessibilityState={{ selected: s === slot }}
          style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: s === slot ? C.leaf : C.white, borderWidth: s === slot ? 0 : 1.5, borderColor: C.line }}
        >
          <Icon name={SLOT_ICON[s]} size={18} color={s === slot ? C.white : C.deep} />
          <T w="bold" size={S.small} color={s === slot ? C.white : C.deep}>
            {t(s as Key)}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  );

  // 1. Before a photo: one job, snap the plate. Tapping it in is a quiet link.
  if (!photo && mode === 'photo') {
    return (
      <View style={{ flex: 1, backgroundColor: C.rice, paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: insets.bottom + 20, gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>{slotRow}</View>
          <RoundIcon name="close" onPress={onClose} label={t('close')} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
          <MadoSays text={t('madoShowMe')} sub={t('showPlateSub')} mood="hello" size={76} />
          {note ? (
            <T size={S.body} color={C.deep}>
              {note}
            </T>
          ) : null}
        </View>
        <BigButton label={t('photoFirst')} icon="camera" onPress={() => takePhoto(true)} height={96} size={24} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6 }}>
          <Pressable onPress={() => takePhoto(false)} accessibilityRole="button" hitSlop={10}>
            <T w="bold" size={S.body} color={C.deep} style={{ textDecorationLine: 'underline' }}>
              {t('choosePhoto')}
            </T>
          </Pressable>
          <Pressable onPress={() => setMode('tap')} accessibilityRole="button" hitSlop={10}>
            <T w="bold" size={S.body} color={C.deep} style={{ textDecorationLine: 'underline' }}>
              {t('orTapIt')}
            </T>
          </Pressable>
        </View>
      </View>
    );
  }

  // 2. Mado read the photo and is sure: the photo with each food shaded, this plate against the doctor's plate,
  // and one button. Anything Mado isn't sure of goes to the tap screen below instead.
  const sureRead = photo && mode === 'photo' && (looking || (guess && pick && pick.unsure === null));
  if (photo && sureRead) {
    const starchName = pick?.starch ? t(pick.starch as Key) : undefined;
    const showSplit = !!guess?.parts && !!pick?.split;
    return (
      <View style={{ flex: 1, backgroundColor: '#2B2622' }}>
        <View style={{ flex: 1, justifyContent: 'center', paddingTop: insets.top }}>
          <ShadedPhoto uri={photo.uri} width={photo.width} height={photo.height} spots={!looking && showSplit ? guess?.spots : []} maxHeight={420} starch={starchName} />
          <View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <RoundIcon name="close" onPress={onClose} label={t('close')} bg="rgba(0,0,0,0.35)" color={C.white} />
            <View style={{ backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 }}>
              <T w="bold" size={S.small} color={C.white}>
                {t(slot as Key)}
              </T>
            </View>
          </View>
        </View>
        <View style={{ backgroundColor: C.rice, borderTopLeftRadius: 32, borderTopRightRadius: 32, marginTop: -28, paddingTop: 22, paddingHorizontal: 20, paddingBottom: insets.bottom + 16, gap: 16 }}>
          {looking ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 20 }}>
              <ActivityIndicator color={C.leaf} />
              <T w="bold" size={S.title}>
                {t('madoLooking')}
              </T>
            </View>
          ) : (
            <>
              <MadoSays text={showSplit && guess ? plateHeadline(guess.parts, starchName, t) : t('madoGuess')} sub={guess?.dish_local || guess?.dish || undefined} />
              {showSplit && guess ? <PlateCompare parts={guess.parts} starch={starchName} /> : null}
            </>
          )}
          {note ? (
            <T size={S.body} color={C.deep}>
              {note}
            </T>
          ) : null}
          <BigButton label={busy ? t('sharing') : t('looksRight')} icon="check" onPress={share} disabled={busy || looking || !me} height={76} size={22} />
          <Pressable onPress={() => setMode('tap')} disabled={looking} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
            <T w="bold" size={S.body} color={C.deep} style={{ textDecorationLine: 'underline' }}>
              {t('fixIt')}
            </T>
          </Pressable>
        </View>
      </View>
    );
  }

  // 3. Tapping it in: with a photo Mado wasn't sure of, without a photo, or to fix a read.
  return (
    <View style={{ flex: 1, backgroundColor: C.rice }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 120, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name={SLOT_ICON[slot] ?? 'sun'} size={28} />
          <T w="bold" size={26} style={{ flex: 1 }}>
            {t(slot as Key)}
          </T>
          <RoundIcon name="close" onPress={onClose} label={t('close')} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SLOTS.map((s) => (
            <Pressable
              key={s}
              onPress={() => setSlot(s)}
              accessibilityRole="button"
              accessibilityState={{ selected: s === slot }}
              style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: s === slot ? C.leaf : C.white, borderWidth: s === slot ? 0 : 1.5, borderColor: C.line }}
            >
              <Icon name={SLOT_ICON[s]} size={18} color={s === slot ? C.white : C.deep} />
              <T w="bold" size={S.small} color={s === slot ? C.white : C.deep}>
                {t(s as Key)}
              </T>
            </Pressable>
          ))}
        </ScrollView>

        {photo ? (
          <View style={[card, { padding: 0, overflow: 'hidden' }]}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 200 }} resizeMode="cover" accessibilityLabel="Your plate" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
              {looking ? <ActivityIndicator color={C.leaf} /> : <Mado width={52} mood="happy" />}
              <T w="bold" size={S.body} style={{ flex: 1 }}>
                {madoSays}
              </T>
              <RoundIcon name="close" onPress={() => { setPhoto(null); setGuess(null); }} label={t('noPhoto')} bg={C.soft} />
            </View>
          </View>
        ) : null}
        {/* The first photo asks before anything leaves the phone for the AI. Until then, and after a no, nothing is sent. */}
        {photo && askGuess ? (
          <View style={[card, { gap: 10 }]}>
            <T w="bold" size={S.body}>
              {t('askGuessTitle')}
            </T>
            <T size={S.small} color={C.muted}>
              {t('askGuessText')}
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <BigButton label={t('noThanks')} kind="line" height={48} size={S.body} onPress={() => store.setGuessOn(false)} style={{ flex: 1 }} />
              <BigButton
                label={t('yes')}
                height={48}
                size={S.body}
                onPress={() => {
                  store.setGuessOn(true);
                  look(photo, true);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}
        {/* The photo is the main way in: one snap, Mado reads it, one tap to share. Tapping it in is the fallback. */}
        {photo ? null : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <BigButton label={t('photoFirst')} icon="camera" onPress={() => takePhoto(true)} style={{ flex: 1 }} height={72} size={19} />
            <RoundIcon name="image" onPress={() => takePhoto(false)} label={t('choosePhoto')} bg={C.mint} size={72} />
          </View>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T w="bold" size={S.title} style={{ flex: 1 }}>
            {photo ? t('whichStarch') : t('orTapIt')}
          </T>
          <Pressable
            onPress={() => {
              setHelp(true);
              store.logEvent('help_opened');
            }}
            accessibilityRole="button"
            accessibilityLabel={t('whatIsStarch')}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}
          >
            <T w="bold" size={26} color={C.deep}>
              ?
            </T>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {STARCHES.filter((s) => s.id !== 'none').map((s) => (
            <StarchTile key={s.id} id={s.id} label={t(s.id as Key)} on={starch === s.id} onPress={() => pickStarch(s.id)} />
          ))}
        </View>
        <Pressable
          onPress={() => pickStarch('none')}
          accessibilityRole="button"
          accessibilityState={{ selected: starch === 'none' }}
          style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderWidth: 3, borderColor: starch === 'none' ? C.leaf : C.white, backgroundColor: starch === 'none' ? C.mint : C.white }]}
        >
          <FoodArt art="none" size={40} />
          <T w="bold" size={S.body}>
            {t('none')}
          </T>
        </Pressable>

        {starch !== 'none' ? (
          <View style={[card, { alignItems: 'center', gap: 8 }]}>
            <PopIn k={`${starch}`}>
              <AmountArt starch={starch} amount={amount} size={52} />
            </PopIn>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <Pressable
                onPress={() => { touched.current = true; setAmount((a) => clampAmount(a - 0.5)); }}
                accessibilityRole="button"
                accessibilityLabel={t('less')}
                style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: C.leaf, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="minus" size={30} color={C.leaf} />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <T w="bold" size={44} color={C.deep} style={{ lineHeight: 50 }}>
                  {digits(halves(amount), lang)}
                </T>
                <T size={S.body} color={C.muted}>
                  {amountLabel(t, lang, starch, amount).split(' ').slice(1).join(' ')}
                </T>
              </View>
              <Pressable
                onPress={() => { touched.current = true; setAmount((a) => clampAmount(a + 0.5)); }}
                accessibilityRole="button"
                accessibilityLabel={t('more')}
                style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.leaf, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="plus" size={30} color={C.white} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => setAmount(usual)}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.mint }}
            >
              <Icon name="repeat" size={20} />
              <T w="bold" size={S.body} color={C.deep}>
                {t('usual')} {digits(halves(usual), lang)}
              </T>
            </Pressable>
          </View>
        ) : null}

        {askVeg ? (
          <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }]}>
            <FoodArt art="sabzi" size={44} />
            <T w="bold" size={18} style={{ flex: 1 }}>
              {t('vegFirstQ')}
            </T>
            <Pressable onPress={() => setVegFirst(true)} accessibilityRole="button" accessibilityLabel={t('yes')} accessibilityState={{ selected: vegFirst === true }} style={round(vegFirst === true)}>
              <Icon name="check" size={24} color={vegFirst === true ? C.white : C.leaf} />
            </Pressable>
            <Pressable onPress={() => setVegFirst(false)} accessibilityRole="button" accessibilityLabel={t('notToday')} accessibilityState={{ selected: vegFirst === false }} style={round(vegFirst === false)}>
              <Icon name="minus" size={22} color={vegFirst === false ? C.white : C.muted} />
            </Pressable>
          </View>
        ) : null}

        {note ? (
          <T size={S.body} color={C.deep}>
            {note}
          </T>
        ) : null}
      </ScrollView>

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
        <BigButton label={busy ? t('sharing') : pick && pick.unsure === null && !touched.current ? t('looksRight') : t('share')} icon="check" onPress={share} disabled={busy || !me} height={64} />
      </View>

      <Sheet visible={help} onClose={() => setHelp(false)} height="92%">
        <StarchHelp onClose={() => setHelp(false)} />
      </Sheet>
    </View>
  );
}

function round(on: boolean) {
  return { width: 52, height: 52, borderRadius: 26, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: on ? C.leaf : C.white, borderWidth: on ? 0 : 2, borderColor: C.steel };
}

function StarchTile({ id, label, on, onPress }: { id: StarchId; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={[card, { width: '31%', height: 104, padding: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: on ? C.leaf : C.white, backgroundColor: on ? C.mint : C.white }]}
    >
      <FoodArt art={id} size={56} />
      <T w="bold" size={S.body}>
        {label}
      </T>
    </Pressable>
  );
}

/**
 * After sharing: who will see it, the family's points, and how this week's step is going, so every plate
 * ties back to the one thing the family is working on. Nothing else to learn here.
 */
function Saved({ others, onClose }: { others: string[]; onClose: () => void }) {
  const store = useStore();
  const { t, meals, ticks, family } = store;
  const insets = useSafeAreaInsets();
  const meId = store.me?.id ?? '';
  const step = familyStep(family);
  const done = step ? stepDays(step, meals, ticks, meId, weekReport(meals, meId).days) : null;
  // The family streak: days in a row everyone at the table shared something. Freezes keep it through a missed day.
  const streak = familyStreak(meals, (family?.members ?? []).filter((m) => m.joined).map((m) => m.id));
  useEffect(() => {
    // Close by itself after a while, so a parent who puts the phone down comes back to the home screen.
    const timer = setTimeout(onClose, 20_000);
    return () => clearTimeout(timer);
  }, [onClose]);
  return (
    <View style={{ flex: 1, backgroundColor: C.rice, alignItems: 'center', paddingTop: insets.top + 36, paddingHorizontal: 20, gap: 16 }}>
      <PopIn k="saved">
        <Mado width={170} mood="happy" />
      </PopIn>
      <T w="bold" size={S.display} center>
        {t('sharedTitle')}
      </T>
      {others.length ? (
        <T size={S.body} color={C.muted} center>
          {t('willSee', { names: others.join(', ') })}
        </T>
      ) : null}
      {streak > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.mint, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 8 }}>
          <Icon name="sparkle" size={22} color={C.leaf} />
          <T w="bold" size={20} color={C.deep}>
            {t('familyDays', { n: streak })}
          </T>
        </View>
      ) : null}
      {step && done ? (
        <View style={[card, { width: '100%', gap: 10 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <T w="bold" size={S.body} style={{ flex: 1 }}>
              {step.title}
            </T>
            <T w="bold" size={S.small} color={C.deep}>
              {done.filter(Boolean).length} of 7
            </T>
          </View>
          <DayDots values={done} size={22} gap={10} />
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      <View style={{ width: '100%', gap: 10, paddingBottom: insets.bottom + 16 }}>
        <BigButton label={t('done')} icon="check" onPress={onClose} height={60} />
      </View>
    </View>
  );
}

/** The last seven days, oldest first: green done, dashed freeze, grey missed, ringed today. */
export function WeekDots({ week, size = 32 }: { week: ('yes' | 'no' | 'freeze' | 'none' | 'today')[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: size < 32 ? 4 : 0 }}>
      {week.map((d, i) => (
        <View
          key={i}
          accessibilityLabel={d}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: d === 'yes' ? C.leaf : d === 'freeze' ? C.mint : d === 'no' ? C.steel : C.white,
            borderWidth: d === 'freeze' ? 2 : d === 'today' || d === 'none' ? 2 : 0,
            borderStyle: d === 'freeze' ? 'dashed' : 'solid',
            borderColor: d === 'freeze' ? C.leaf : C.steel,
          }}
        />
      ))}
    </View>
  );
}

/** How Mado read the plate, as the plate doctors teach: starch, vegetables, protein. Shares, not grams. */
function PlateSplit({ parts }: { parts: NonNullable<Guess['parts']> }) {
  const rows = [
    { label: 'Rice, roti or bread', value: parts.grain, color: '#E9DFC4' },
    { label: 'Vegetables', value: parts.veg, color: C.leaf },
    { label: 'Protein', value: parts.protein, color: '#C98B5B' },
  ];
  const total = Math.max(1, rows.reduce((a, r) => a + r.value, 0) + (parts.other ?? 0));
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: C.soft }}>
        {rows.map((r) => (
          <View key={r.label} style={{ flex: r.value / total, backgroundColor: r.color }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {rows.map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.color }} />
            <T w="medium" size={S.small} color={C.deep}>
              {r.label} {Math.round((r.value / total) * 100)}%
            </T>
          </View>
        ))}
      </View>
      <T size={12} color={C.muted}>
        {parts.grain >= 50 ? 'Rice or roti is more than half of this plate.' : 'The doctor\'s plate is half vegetables, a quarter each of the rest.'}
      </T>
    </View>
  );
}
