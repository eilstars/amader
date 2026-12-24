import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, images } from './theme';
import { T } from './ui';
import { S } from './design';
import { Meal, Parts, Spot } from './types';
import { Icon } from './design';
import { DOCTORS_PLATE } from './plateWords';
import { useStore } from './store';
import { Key } from './i18n';

/** One color per food group, the same on the photo, the plates and the key. */
export const GROUP = {
  grain: { color: '#F2C14E', label: 'Rice', key: 'rice' },
  veg: { color: '#2E9B4F', label: 'Vegetables', key: 'grpVeg' },
  protein: { color: '#C8542B', label: 'Protein', key: 'grpProtein' },
} as const satisfies Record<string, { color: string; label: string; key: Key }>;

const RIM = '#C9D1CC';
const INNER = '#EEF1EE';

function slice(cx: number, r: number, from: number, to: number): string {
  // Angles in turns (0 to 1), clockwise from the top.
  const pt = (t: number) => [cx + r * Math.sin(t * 2 * Math.PI), cx - r * Math.cos(t * 2 * Math.PI)];
  const [x1, y1] = pt(from);
  const [x2, y2] = pt(to);
  return `M${cx} ${cx} L${x1} ${y1} A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`;
}

/** A steel plate, its food drawn as shares: starch, vegetables, protein. */
export function PlatePie({ parts, size = 96, ring = RIM }: { parts: Parts; size?: number; ring?: string }) {
  const c = size / 2;
  const r = size * 0.39;
  const groups = [
    { v: parts.grain, color: GROUP.grain.color },
    { v: parts.veg, color: GROUP.veg.color },
    { v: parts.protein, color: GROUP.protein.color },
  ];
  const total = groups.reduce((a, g) => a + g.v, 0);
  let at = 0;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={c} cy={c} r={c - 1} fill={ring} />
      <Circle cx={c} cy={c} r={c * 0.8} fill={INNER} />
      {total > 0
        ? groups.map((g, i) => {
            if (g.v <= 0) return null;
            const from = at;
            at += g.v / total;
            if (g.v / total > 0.999) return <Circle key={i} cx={c} cy={c} r={r} fill={g.color} />;
            return <Path key={i} d={slice(c, r, from, at)} fill={g.color} />;
          })
        : null}
    </Svg>
  );
}

/** This plate next to the doctor's plate, with one key. The only measure the person sees. */
export function PlateCompare({ parts, starch }: { parts: Parts; starch?: string }) {
  const { t } = useStore();
  return (
    <View accessible accessibilityLabel="This plate next to the doctor's plate, which is half vegetables" style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 26 }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <PlatePie parts={parts} size={96} />
          <T w="bold" size={S.body}>
            {t('thisPlate')}
          </T>
        </View>
        <T w="semibold" size={S.body} color={C.muted}>
          {t('vs')}
        </T>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <PlatePie parts={DOCTORS_PLATE} size={96} ring={C.lightGreen} />
          <T w="bold" size={S.body} color={C.leaf}>
            {t('doctorsPlate')}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16 }}>
        {(['grain', 'veg', 'protein'] as const).map((g) => (
          <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: GROUP[g].color }} />
            <T w="semibold" size={S.small} color={C.deep}>
              {g === 'grain' && starch ? starch : t(GROUP[g].key)}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * A photo with soft, see-through shading over each food group and a small label on each. The box keeps the
 * photo's own shape, so a spot in percent lands where Mado saw it. Shown only when Mado is sure of the plate.
 */
export function ShadedPhoto({ uri, width, height, spots, maxHeight, starch }: { uri: string; width?: number; height?: number; spots?: Spot[]; maxHeight: number; starch?: string }) {
  const { t } = useStore();
  const ratio = width && height ? width / height : 4 / 3;
  return (
    <View style={{ width: '100%', maxHeight, aspectRatio: ratio, alignSelf: 'center' }}>
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityLabel="Your plate" />
      {(spots ?? []).map((s, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${Math.max(0, s.x - s.w / 2)}%`,
            top: `${Math.max(0, s.y - s.h / 2)}%`,
            width: `${s.w}%`,
            height: `${s.h}%`,
            borderRadius: 999,
            backgroundColor: GROUP[s.group].color,
            opacity: 0.45,
          }}
        />
      ))}
      {(spots ?? []).map((s, i) => (
        <View key={`l${i}`} pointerEvents="none" style={{ position: 'absolute', left: `${s.x}%`, top: `${s.y}%`, transform: [{ translateX: -34 }, { translateY: -13 }], width: 68, alignItems: 'center' }}>
          <View style={{ backgroundColor: 'rgba(27,42,34,0.75)', borderRadius: 13, paddingHorizontal: 10, paddingVertical: 2 }}>
            <T w="bold" size={13} color={C.white} numberOfLines={1}>
              {s.group === 'grain' && starch ? starch : s.group === 'veg' ? t('grpVegShort') : t(GROUP[s.group].key)}
            </T>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Mado says something: Mado in a light circle, and a speech bubble. Works on light and dark grounds. */
export function MadoSays({ text, sub, mood = 'happy', size = 64 }: { text: string; sub?: string; mood?: 'happy' | 'hello'; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
        <Image source={mood === 'hello' ? images.madoHello : images.madoHappy} style={{ width: size * 0.8, height: size * 0.58 }} resizeMode="contain" accessibilityLabel="Mado" />
      </View>
      <View style={{ flex: 1, backgroundColor: C.white, borderRadius: 20, borderBottomLeftRadius: 4, paddingHorizontal: 16, paddingVertical: 11, shadowColor: C.deep, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
        <T w="bold" size={20} style={{ lineHeight: 25 }}>
          {text}
        </T>
        {sub ? (
          <T size={S.small} color={C.muted} style={{ lineHeight: 19 }}>
            {sub}
          </T>
        ) : null}
      </View>
    </View>
  );
}

/** A shared meal as a small plate: its split when Mado read one, otherwise a plain plate with a tick. */
export function MiniPlate({ meal, size }: { meal: Pick<Meal, 'parts'>; size: number }) {
  if (meal.parts) return <PlatePie parts={meal.parts} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: RIM, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size * 0.8, height: size * 0.8, borderRadius: size * 0.4, backgroundColor: INNER, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={size * 0.36} color={C.leaf} />
      </View>
    </View>
  );
}
