import type { PlateItem } from '../dishes';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Backend, Cheer, Family, FamilyDish, Guess, Meal, Member, Parts, Role, Slot, Tick, Voice } from '../types';
import { unitWord } from '../words';

const BUCKET = 'meal-photos';
const VOICE = 'meal-voice';

type MemberRow = { id: string; name: string; role: Role; tint: number; joined: boolean; created_at: string; resting_until?: string | null };
type MealRow = {
  id: string;
  member_id: string;
  eaten_at: string;
  slot: Slot;
  photo_url: string | null;
  handfuls: number | null;
  protein: number | null;
  veg: number | null;
  fruit: number | null;
  dairy: number | null;
  dish: string | null;
  parts: Parts | null;
  note: string | null;
  voice_url: string | null;
  with_ids: string[] | null;
  with_others: string | null;
  party: boolean | null;
  grain: string | null;
  items: PlateItem[] | null;
  same_as: string | null;
  veg_first: boolean | null;
  hearts: { member_id: string }[] | null;
};
type CheerRow = { id: string; from_id: string; to_id: string; meal_id: string | null; text: string; created_at: string };

function base64ToBytes(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let out = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = chars.indexOf(clean[i]);
    const b = chars.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? chars.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? chars.indexOf(clean[i + 3]) : -1;
    bytes[out++] = (a << 2) | (b >> 4);
    if (c >= 0) bytes[out++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) bytes[out++] = ((c & 3) << 6) | d;
  }
  return bytes.subarray(0, out);
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/**
 * The real backend. Families on different phones see each other.
 * Nobody makes an account: each phone signs in anonymously, and the
 * database only shows a phone the families it has joined (see supabase/schema.sql).
 */
export function makeSupabaseBackend(url: string, anonKey: string, storage: { getItem(k: string): Promise<string | null> | string | null; setItem(k: string, v: string): Promise<void> | void; removeItem(k: string): Promise<void> | void } = AsyncStorage): Backend {
  // `storage` is the phone's own storage; the smoke test (scripts/smoke.ts) gives each pretend phone its own.
  const db: SupabaseClient = createClient(url, anonKey, {
    auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  async function signedIn() {
    const { data } = await db.auth.getSession();
    if (data.session) return;
    const { error } = await db.auth.signInAnonymously();
    fail(error);
  }

  // Photos are private. The app asks for short-lived links and reuses them until they are close to running out,
  // so the feed does not reload every picture each time it refreshes.
  const links = new Map<string, { url: string; until: number }>();
  const LINK_SECONDS = 3600;

  /** The saved value is a file path. Older rows saved a full public address, so cut the path out of those. */
  function pathOf(saved: string): string {
    for (const bucket of [BUCKET, VOICE]) {
      const mark = `/${bucket}/`;
      const at = saved.indexOf(mark);
      if (at >= 0) return saved.slice(at + mark.length).split('?')[0];
    }
    return saved;
  }

  async function sign(paths: string[], bucket = BUCKET): Promise<void> {
    const now = Date.now();
    const need = [...new Set(paths)].filter((p) => (links.get(bucket + ':' + p)?.until ?? 0) < now + 5 * 60_000);
    if (!need.length) return;
    const { data } = await db.storage.from(bucket).createSignedUrls(need, LINK_SECONDS);
    (data ?? []).forEach((row) => {
      if (row.path && row.signedUrl) links.set(bucket + ':' + row.path, { url: row.signedUrl, until: now + LINK_SECONDS * 1000 });
    });
  }
  const linkOf = (saved: string | null, bucket = BUCKET) => (saved ? (links.get(bucket + ':' + pathOf(saved))?.url ?? null) : null);

  /** Voice notes are recorded as m4a on phones and webm in browsers. Both are stored under .m4a so the rules can check the name. */
  async function uploadVoice(path: string, voice: Voice) {
    const blob = await (await fetch(voice.uri)).blob();
    const type = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/mp4';
    const up = await db.storage.from(VOICE).upload(path, blob, { contentType: type, upsert: false });
    fail(up.error);
  }

  async function uploadPhoto(path: string, photo: { uri: string; base64: string | null }) {
    const body = photo.base64 ? base64ToBytes(photo.base64) : await (await fetch(photo.uri)).arrayBuffer();
    const up = await db.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg', upsert: false });
    fail(up.error);
  }

  // Each family's photos sit in a folder with a random name, separate from the family code.
  const folders = new Map<string, string>();
  async function folderOf(code: string): Promise<string> {
    const known = folders.get(code);
    if (known) return known;
    const { data, error } = await db.from('families').select('folder').eq('code', code).maybeSingle();
    fail(error);
    if (!data?.folder) throw new Error('We could not find your family table.');
    folders.set(code, data.folder as string);
    return data.folder as string;
  }

  /** Rows from the meals table, with fresh photo and voice links. */
  async function mealsFrom(rows: MealRow[]): Promise<Meal[]> {
    await Promise.all([
      sign(rows.filter((m) => m.photo_url).map((m) => pathOf(m.photo_url as string))),
      sign(rows.filter((m) => m.voice_url).map((m) => pathOf(m.voice_url as string)), VOICE),
    ]);
    return rows.map((m) => ({
      id: m.id,
      memberId: m.member_id,
      date: m.eaten_at,
      slot: m.slot,
      photo: linkOf(m.photo_url),
      protein: m.protein,
      veg: m.veg,
      fruit: m.fruit,
      dairy: m.dairy,
      dish: m.dish,
      parts: m.parts,
      note: m.note,
      voice: linkOf(m.voice_url, VOICE),
      withIds: m.with_ids ?? [],
      withOthers: m.with_others,
      party: !!m.party,
      grain: m.grain,
      items: Array.isArray(m.items) ? m.items : null,
      sameAs: m.same_as,
      vegFirst: m.veg_first,
      // Amounts are stored as numeric so halves fit; some drivers hand them back as text.
      handfuls: m.handfuls === null ? null : Number(m.handfuls),
      hearts: (m.hearts ?? []).map((h) => h.member_id),
    }));
  }

  return {
    mode: 'cloud',

    async createFamily({ myName, parentName, goalFood, goalHandfuls }) {
      await signedIn();
      const { data, error } = await db.rpc('create_family', {
        p_my_name: myName,
        p_parent_name: parentName,
        p_goal_food: goalFood,
        p_goal_handfuls: goalHandfuls,
      });
      fail(error);
      return { code: data.code as string, meId: data.me_id as string };
    },

    async inviteInfo(code) {
      await signedIn();
      const { data, error } = await db.rpc('invite_info', { p_code: code });
      fail(error);
      if (!data) return null;
      return { parentName: (data.parent_name as string) ?? null, fromName: (data.from_name as string) ?? null, waiting: ((data.waiting as string[] | null) ?? []).filter(Boolean), helpers: ((data.helpers as string[] | null) ?? []).filter(Boolean) };
    },

    async addPerson(code, name, role = 'parent') {
      await signedIn();
      const { data, error } = await db.rpc('add_person', { p_code: code, p_name: name, p_role: role });
      fail(error);
      const row = data as MemberRow;
      return { id: row.id, name: row.name, role: row.role, tint: row.tint, joined: row.joined };
    },

    async exportMine(code, meId) {
      await signedIn();
      const [mealRows, cheerRows, tickRows] = await Promise.all([
        db.from('meals').select('id, member_id, eaten_at, slot, photo_url, handfuls, protein, veg, fruit, dairy, dish, parts, note, voice_url, with_ids, with_others, party, grain, same_as, items, veg_first, hearts(member_id)').eq('family_code', code).eq('member_id', meId).order('eaten_at', { ascending: false }),
        db.from('cheers').select('id, from_id, to_id, meal_id, text, created_at').eq('family_code', code).or(`from_id.eq.${meId},to_id.eq.${meId}`).order('created_at', { ascending: false }),
        db.from('ticks').select('member_id, day, kind').eq('family_code', code).eq('member_id', meId),
      ]);
      fail(mealRows.error);
      fail(cheerRows.error);
      fail(tickRows.error);
      return {
        meals: await mealsFrom((mealRows.data ?? []) as unknown as MealRow[]),
        cheers: ((cheerRows.data ?? []) as CheerRow[]).map((c) => ({ id: c.id, fromId: c.from_id, toId: c.to_id, mealId: c.meal_id, text: c.text, date: c.created_at })),
        ticks: ((tickRows.data ?? []) as { member_id: string; day: string; kind: string }[]).map((t) => ({ memberId: t.member_id, day: t.day, kind: t.kind })),
      };
    },

    async accountEmail() {
      const { data } = await db.auth.getUser();
      return data.user?.email ?? null;
    },

    async saveEmail(email) {
      await signedIn();
      // On a phone-only sign-in this links the email to the same user, so every seat it holds stays its own.
      const address = email.trim().toLowerCase();
      const { data, error } = await db.auth.updateUser({ email: address });
      fail(error);
      // Projects that don't confirm emails save it straight away, with no code sent.
      return data.user?.email === address ? 'saved' : 'code-sent';
    },

    async confirmEmail(email, code) {
      const { error } = await db.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email_change' });
      fail(error);
    },

    async sendSignInCode(email) {
      // Never makes a new account: only an email someone saved before can sign in.
      const { error } = await db.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
      fail(error);
    },

    async signInWithCode(email, code) {
      const { error } = await db.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
      fail(error);
      const { data, error: seatError } = await db.rpc('my_seats');
      fail(seatError);
      const seats = (data ?? []) as { code: string; me_id: string }[];
      return seats[0] ? { code: seats[0].code, meId: seats[0].me_id } : null;
    },

    async setResting(_code, meId, until) {
      const { error } = await db.rpc('set_resting', { p_member: meId, p_until: until });
      if (error) throw new Error(error.message);
    },

    async savePushToken(_code, meId, token) {
      await signedIn();
      const { error } = await db.rpc('save_push_token', { p_member: meId, p_token: token });
      fail(error);
    },

    async notifyFamily(_code, event) {
      // Best effort: a meal is saved whether or not the family hears about it right away.
      try {
        await signedIn();
        await db.functions.invoke('notify-family', { body: event.kind === 'meal' ? { meal_id: event.mealId } : { cheer_id: event.cheerId } });
      } catch {
        // ignore
      }
    },

    async joinFamily({ code, name, role }) {
      await signedIn();
      const { data, error } = await db.rpc('join_family', { p_code: code, p_name: name, p_role: role });
      fail(error);
      if (!data) throw new Error('We could not find that family code.');
      return { code: data.code as string, meId: data.me_id as string };
    },

    async load(code) {
      await signedIn();
      const fam = await db.from('families').select('code, goal_food, goal_handfuls, folder, quest, costumes, path, created_at, paid_until').eq('code', code).maybeSingle();
      fail(fam.error);
      if (!fam.data) return null;
      folders.set(code, fam.data.folder as string);
      const mem = await db.from('members').select('id, name, role, tint, joined, created_at, resting_until').eq('family_code', code).order('created_at');
      fail(mem.error);
      const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
      const tickSince = new Date(Date.now() - 21 * 86_400_000).toISOString().slice(0, 10);
      const [mealRows, cheerRows, tickRows, dishRows] = await Promise.all([
        db
          .from('meals')
          .select('id, member_id, eaten_at, slot, photo_url, handfuls, protein, veg, fruit, dairy, dish, parts, note, voice_url, with_ids, with_others, party, grain, same_as, items, veg_first, hearts(member_id)')
          .eq('family_code', code)
          .gte('eaten_at', since)
          .order('eaten_at', { ascending: false }),
        db.from('cheers').select('id, from_id, to_id, meal_id, text, created_at').eq('family_code', code).gte('created_at', since).order('created_at', { ascending: false }),
        db.from('ticks').select('member_id, day, kind').eq('family_code', code).gte('day', tickSince),
        db.from('family_dishes').select('id, added_by, name, parts, created_at').eq('family_code', code).order('created_at', { ascending: false }).limit(300),
      ]);
      fail(tickRows.error);
      const ticks: Tick[] = ((tickRows.data ?? []) as { member_id: string; day: string; kind: string }[]).map((t) => ({ memberId: t.member_id, day: t.day, kind: t.kind }));
      fail(mealRows.error);
      fail(cheerRows.error);
      const members: Member[] = ((mem.data ?? []) as MemberRow[]).map((m) => ({ id: m.id, name: m.name, role: m.role, tint: m.tint, joined: m.joined, restingUntil: m.resting_until ?? null }));
      const family: Family = { code: fam.data.code, members, goalFood: fam.data.goal_food, goalHandfuls: fam.data.goal_handfuls, quest: (fam.data.quest as string | null) ?? null, costumes: (fam.data.costumes as string[] | null) ?? [], path: (fam.data.path as Family['path'] | null) ?? {}, createdAt: fam.data.created_at as string, paidUntil: (fam.data.paid_until as string | null) ?? null, folder: fam.data.folder as string };
      const rows = (mealRows.data ?? []) as unknown as MealRow[];
      const meals = await mealsFrom(rows);
      const cheers: Cheer[] = ((cheerRows.data ?? []) as CheerRow[]).map((c) => ({ id: c.id, fromId: c.from_id, toId: c.to_id, mealId: c.meal_id, text: c.text, date: c.created_at }));
      // Older databases may not have the table yet: then the family simply has no taught dishes.
      const dishes: FamilyDish[] = dishRows.error
        ? []
        : ((dishRows.data ?? []) as { id: string; added_by: string; name: string; parts: FamilyDish['parts']; created_at: string }[]).map((d) => ({ id: d.id, addedBy: d.added_by, name: d.name, parts: Array.isArray(d.parts) ? d.parts : [], date: d.created_at }));
      return { family, meals, cheers, ticks, dishes };
    },

    async setPath(code, memberId, state) {
      await signedIn();
      const { error } = await db.rpc('set_path', { p_code: code, p_member: memberId, p_level: state.level, p_step: state.step, p_since: state.since });
      fail(error);
    },

    async logEvent(code, meId, kind) {
      try {
        await signedIn();
        await db.from('events').insert({ family_code: code, member_id: meId, kind });
      } catch {
        // Measuring the pilot must never get in anyone's way.
      }
    },

    async makeRejoin(code, memberId) {
      await signedIn();
      const { data, error } = await db.rpc('make_rejoin', { p_code: code, p_member: memberId });
      fail(error);
      return String(data);
    },

    async claimRejoin(token) {
      await signedIn();
      const { data, error } = await db.rpc('claim_rejoin', { p_token: token });
      if (error || !data) return null;
      const row = data as { code: string; me_id: string };
      return { code: row.code, meId: row.me_id };
    },

    async setQuest(code, quest) {
      await signedIn();
      const { error } = await db.from('families').update({ quest }).eq('code', code);
      fail(error);
    },

    async addCostume(code, costume) {
      await signedIn();
      const { data, error } = await db.from('families').select('costumes').eq('code', code).maybeSingle();
      fail(error);
      const have = ((data?.costumes as string[] | null) ?? []);
      if (have.includes(costume)) return;
      const up = await db.from('families').update({ costumes: [...have, costume] }).eq('code', code);
      fail(up.error);
    },

    async setTick(code, tick, on) {
      await signedIn();
      if (on) {
        const { error } = await db.from('ticks').insert({ family_code: code, member_id: tick.memberId, day: tick.day, kind: tick.kind });
        if (error && error.code !== '23505') fail(error);
      } else {
        const { error } = await db.from('ticks').delete().eq('member_id', tick.memberId).eq('day', tick.day).eq('kind', tick.kind);
        fail(error);
      }
    },

    async addMeal(code, meal, photo, voice) {
      await signedIn();
      const folder = await folderOf(code);
      let photoPath: string | null = null;
      let voicePath: string | null = null;
      if (photo) {
        photoPath = `${folder}/${meal.id}.jpg`;
        await uploadPhoto(photoPath, photo);
        await sign([photoPath]);
      }
      if (voice) {
        voicePath = `${folder}/${meal.id}.m4a`;
        await uploadVoice(voicePath, voice);
        await sign([voicePath], VOICE);
      }
      const { error } = await db.from('meals').insert({
        id: meal.id,
        family_code: code,
        member_id: meal.memberId,
        eaten_at: meal.date,
        slot: meal.slot,
        photo_url: photoPath,
        handfuls: meal.handfuls,
        protein: meal.protein ?? null,
        veg: meal.veg ?? null,
        fruit: meal.fruit ?? null,
        dairy: meal.dairy ?? null,
        dish: meal.dish ?? null,
        parts: meal.parts ?? null,
        note: meal.note ?? null,
        voice_url: voicePath,
        with_ids: meal.withIds ?? [],
        with_others: meal.withOthers ?? null,
        party: !!meal.party,
        grain: meal.grain ?? null,
        same_as: meal.sameAs ?? null,
        items: meal.items?.length ? meal.items : null,
        veg_first: meal.vegFirst ?? null,
      });
      if (error) {
        // The files went up first. If the meal itself was refused, take them back down so nothing is left without its meal.
        if (photoPath) await db.storage.from(BUCKET).remove([photoPath]).catch(() => undefined);
        if (voicePath) await db.storage.from(VOICE).remove([voicePath]).catch(() => undefined);
      }
      fail(error);
      return { ...meal, photo: photoPath ? (linkOf(photoPath) ?? photo?.uri ?? null) : null, voice: voicePath ? (linkOf(voicePath, VOICE) ?? voice?.uri ?? null) : null };
    },

    async sendCheer(code, cheer) {
      await signedIn();
      const { error } = await db.from('cheers').insert({ id: cheer.id, family_code: code, from_id: cheer.fromId, to_id: cheer.toId, meal_id: cheer.mealId ?? null, text: cheer.text });
      fail(error);
    },

    async addDish(code, dish) {
      await signedIn();
      const { error } = await db.from('family_dishes').insert({ id: dish.id, family_code: code, added_by: dish.addedBy, name: dish.name, parts: dish.parts });
      fail(error);
    },


    async recognize(photo, goalFood, party, lang) {
      if (!photo.base64) return null;
      await signedIn();
      const { data, error } = await db.functions.invoke('recognize-meal', {
        body: { image: photo.base64, goal_food: goalFood, unit: unitWord(goalFood), party: !!party, lang: lang ?? 'en' },
      });
      if (error || !data?.guess) return null;
      return data.guess as Guess;
    },

    async setHeart(mealId, memberId, on) {
      await signedIn();
      if (on) {
        const { error } = await db.from('hearts').insert({ meal_id: mealId, member_id: memberId });
        // 23505 means the heart is already there, which is fine.
        if (error && error.code !== '23505') fail(error);
      } else {
        const { error } = await db.from('hearts').delete().eq('meal_id', mealId).eq('member_id', memberId);
        fail(error);
      }
    },

    async setGoal(code, goalFood, goalHandfuls) {
      await signedIn();
      const { error } = await db.from('families').update({ goal_food: goalFood, goal_handfuls: goalHandfuls }).eq('code', code);
      fail(error);
    },

    async saveExample(example) {
      await signedIn();
      const { error } = await db.from('examples').insert({
        meal_id: example.mealId,
        member_id: example.memberId,
        photo_path: `${await folderOf(example.code)}/${example.mealId}.jpg`,
        goal_food: example.goalFood,
        guess: example.guess,
        handfuls: example.handfuls,
        chosen_by: example.chosenBy,
      });
      if (error && error.code !== '23505') fail(error);
    },

    async removeExamples(meId) {
      await signedIn();
      const { error } = await db.from('examples').delete().eq('member_id', meId);
      fail(error);
    },

    async deleteMeal(code, mealId) {
      await signedIn();
      // The photo goes first. If that fails the meal stays, so nothing is left behind without its owner.
      const folder = await folderOf(code);
      const gone = await db.storage.from(BUCKET).remove([`${folder}/${mealId}.jpg`]);
      fail(gone.error);
      const quiet = await db.storage.from(VOICE).remove([`${folder}/${mealId}.m4a`]);
      fail(quiet.error);
      const { error } = await db.from('meals').delete().eq('id', mealId);
      fail(error);
    },

    async deleteMe(_code, meId) {
      await signedIn();
      const mine = await db.from('meals').select('id, photo_url, voice_url').eq('member_id', meId);
      fail(mine.error);
      const recipes = await db.from('recipes').select('id, photo_url, voice_url').eq('added_by', meId);
      fail(recipes.error);
      const rows = [...(mine.data ?? []), ...(recipes.data ?? [])] as { photo_url: string | null; voice_url: string | null }[];
      const photos = rows.filter((m) => m.photo_url).map((m) => pathOf(m.photo_url as string));
      const voices = rows.filter((m) => m.voice_url).map((m) => pathOf(m.voice_url as string));
      // Files go first, 100 at a time. If any batch fails, stop: the person is told and can try again,
      // instead of being told everything is gone while files remain.
      for (const [bucket, paths] of [[BUCKET, photos], [VOICE, voices]] as const) {
        for (let i = 0; i < paths.length; i += 100) {
          const gone = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
          fail(gone.error);
        }
      }
      const { error } = await db.rpc('delete_me', { p_member: meId });
      fail(error);
      await db.auth.signOut();
    },
  };
}
