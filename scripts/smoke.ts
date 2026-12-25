/**
 * End-to-end smoke test: the app's own Supabase backend (src/backend/supabase.ts), run as several pretend
 * phones against a real Supabase project. It walks the v1 path: set the table, invite, the parent joins and
 * shares a photo, hearts and notes, the weekly step, a break, a stranger and a same-name join refused, a
 * sibling joins, email sign-in on a new phone, a new-phone link, the plan date, download my data, delete.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... [SUPABASE_SERVICE_ROLE_KEY=...] [MAILPIT_URL=...] npm run smoke
 *
 * With MAILPIT_URL (the local email catcher from `supabase start`) the email sign-in is tested too.
 * With SUPABASE_SERVICE_ROLE_KEY the plan date is set the way the store webhook sets it.
 * With BILLING_WEBHOOK_SECRET the deployed billing-webhook function itself is called, as RevenueCat would.
 * Use a test project or a local one: it creates families and sign-ins. It never needs an Anthropic key.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { makeSupabaseBackend } from '../src/backend/supabase';
import type { Backend, Meal } from '../src/types';

const URL = process.env.SUPABASE_URL ?? '';
const ANON = process.env.SUPABASE_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const WEBHOOK_SECRET = process.env.BILLING_WEBHOOK_SECRET ?? '';
const MAILPIT = (process.env.MAILPIT_URL ?? '').replace(/\/+$/, '');
if (!URL || !ANON) {
  console.error('Set SUPABASE_URL and SUPABASE_ANON_KEY.');
  process.exit(2);
}

function phone(): Backend {
  const box = new Map<string, string>();
  return makeSupabaseBackend(URL, ANON, { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v), removeItem: (k) => void box.delete(k) });
}

let failed = 0;
let passed = 0;
async function step(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL  ${name}\n        ${e instanceof Error ? e.message : String(e)}`);
  }
}
function check(cond: unknown, what: string) {
  if (!cond) throw new Error(what);
}
async function refused(fn: () => Promise<unknown>, pattern: RegExp, what: string) {
  try {
    await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    check(pattern.test(msg), `${what}: refused, but with "${msg}"`);
    return;
  }
  throw new Error(`${what}: was allowed`);
}

/** The newest 6-digit code mailed to this address, from the local email catcher. */
async function codeFor(email: string, after: number): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const list = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()) as { messages: { ID: string; Created: string }[] };
    const fresh = list.messages.find((m) => new Date(m.Created).getTime() >= after - 2000);
    if (fresh) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${fresh.ID}`)).json()) as { Text: string; HTML: string };
      const code = /\b(\d{6})\b/.exec(`${msg.Text} ${msg.HTML}`)?.[1];
      if (code) return code;
      throw new Error('The email has no 6-digit code. Add {{ .Token }} to the email template.');
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email reached ${email}`);
}

const photo = { uri: 'smoke.jpg', base64: readFileSync(new globalThis.URL('./smoke-plate.jpg', import.meta.url)).toString('base64'), width: 1200, height: 900 };
const id = () => crypto.randomUUID();

async function main() {
  console.log(`Smoke test against ${URL}`);
  const rumi = phone();
  let ammi = phone();
  const stranger = phone();
  const tanvir = phone();
  let code = '';
  let rumiId = '';
  let ammiId = '';
  let mealId = '';
  const email = `rumi-${Date.now()}@example.test`;

  await step('caregiver sets the table', async () => {
    const s = await rumi.createFamily({ myName: 'Rumi', parentName: 'Ammi', goalFood: 'Rice', goalHandfuls: 2 });
    code = s.code;
    rumiId = s.meId;
    check(/^[A-Z2-9]{8}$/.test(code), `odd code ${code}`);
    const data = await rumi.load(code);
    check(data?.family.members.length === 2, 'expected Rumi and a seat for Ammi');
    check(data?.family.createdAt && data.family.folder, 'family has a start date and folder for the trial and the store');
  });

  await step('the invite says who sent it and fills in her name', async () => {
    const info = await ammi.inviteInfo(code);
    check(info?.fromName === 'Rumi' && info?.parentName === 'Ammi', JSON.stringify(info));
  });

  await step('the parent joins and takes her seat', async () => {
    const s = await ammi.joinFamily({ code, name: 'Ammi', role: 'parent' });
    ammiId = s.meId;
    const data = await rumi.load(code);
    check(data?.family.members.find((m) => m.id === ammiId)?.joined, 'Ammi shows as joined');
  });

  await step('she shares a plate with a photo, and the family sees it', async () => {
    mealId = id();
    const meal: Meal = { id: mealId, memberId: ammiId, date: new Date().toISOString(), slot: 'dinner', photo: null, handfuls: 2.5, hearts: [], dish: 'Dal, rice and sabzi', grain: 'Rice', parts: { grain: 55, veg: 20, protein: 20, other: 5 } };
    await ammi.addMeal(code, meal, photo, null);
    const seen = (await rumi.load(code))?.meals.find((m) => m.id === mealId);
    check(seen, 'Rumi sees the meal');
    check(seen?.photo && /^https?:/.test(seen.photo), 'with a photo link');
    const res = await fetch(seen!.photo!);
    check(res.ok, `photo link opens (${res.status})`);
  });

  await step('a heart and a note reach her', async () => {
    await rumi.setHeart(mealId, rumiId, true);
    await rumi.sendCheer(code, { id: id(), fromId: rumiId, toId: ammiId, text: 'Looks good, Ammi!', date: new Date().toISOString(), mealId: null });
    const data = await ammi.load(code);
    check(data?.meals.find((m) => m.id === mealId)?.hearts.includes(rumiId), 'heart arrived');
    check(data?.cheers.some((c) => c.text === 'Looks good, Ammi!'), 'note arrived');
  });

  await step('caregiver suggests a step, the parent says yes, and ticks it', async () => {
    await rumi.setQuest(code, 'step:/swap-grain');
    check((await ammi.load(code))?.family.quest === 'step:/swap-grain', 'suggestion arrived');
    await ammi.setQuest(code, 'step:swap-grain');
    await ammi.setTick(code, { memberId: ammiId, day: new Date().toISOString().slice(0, 10), kind: 'swap-grain' }, true);
    const data = await rumi.load(code);
    check(data?.family.quest === 'step:swap-grain' && data.ticks.some((t) => t.memberId === ammiId), 'step and tick seen by family');
  });

  await step('her break shows to the family, capped at two weeks', async () => {
    await ammi.setResting(code, ammiId, new Date(Date.now() + 30 * 86_400_000).toISOString());
    const until = (await rumi.load(code))?.family.members.find((m) => m.id === ammiId)?.restingUntil;
    check(until && new Date(until).getTime() <= Date.now() + 14.01 * 86_400_000, `resting until ${until}`);
    await rumi.setResting(code, ammiId, null);
    check((await rumi.load(code))?.family.members.find((m) => m.id === ammiId)?.restingUntil, 'someone else could not end her break');
    await ammi.setResting(code, ammiId, null);
  });

  await step('a stranger sees nothing', async () => {
    const data = await stranger.load(code).catch(() => null);
    check(!data, 'stranger loaded the family');
  });

  await step('joining again as "Ammi" is refused, so her meals are not split', async () => {
    await refused(() => stranger.joinFamily({ code, name: 'ammi', role: 'parent' }), /SAME_NAME/, 'same-name join');
  });

  await step('a sibling joins with the code', async () => {
    await tanvir.joinFamily({ code, name: 'Tanvir', role: 'child' });
    check((await rumi.load(code))?.family.members.some((m) => m.name === 'Tanvir' && m.joined), 'Tanvir at the table');
  });

  await step('a new-phone link puts the parent back in her seat', async () => {
    const token = await rumi.makeRejoin(code, ammiId);
    const newPhone = phone();
    const s = await newPhone.claimRejoin(token);
    check(s?.meId === ammiId, `got ${JSON.stringify(s)}`);
    check((await newPhone.load(code))?.meals.some((m) => m.id === mealId), 'her meals came with her');
    check(!(await ammi.load(code).catch(() => null)), 'the old phone no longer opens her table');
    ammi = newPhone;
  });

  if (MAILPIT) {
    await step('caregiver saves her email with a code', async () => {
      const t = Date.now();
      // A project that confirms emails sends a code; one that doesn't saves it at once. The app handles both.
      if ((await rumi.saveEmail(email)) === 'code-sent') await rumi.confirmEmail(email, await codeFor(email, t));
      check((await rumi.accountEmail()) === email, 'email saved');
    });
    await step('on a new phone, the email code brings her back to her table', async () => {
      const newPhone = phone();
      const t = Date.now();
      await newPhone.sendSignInCode(email);
      const s = await newPhone.signInWithCode(email, await codeFor(email, t));
      check(s?.code === code && s.meId === rumiId, `got ${JSON.stringify(s)}`);
    });
    await step('an email nobody saved cannot sign in or make an account', async () => {
      await refused(() => phone().sendSignInCode(`nobody-${Date.now()}@example.test`), /.+/, 'unknown email');
    });
  } else console.log('  skip  email sign-in (set MAILPIT_URL to test it)');

  await step('a phone cannot give its family a plan', async () => {
    const box = new Map<string, string>();
    const raw = createClient(URL, ANON, { auth: { storage: { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v), removeItem: (k) => void box.delete(k) } } });
    await raw.auth.signInAnonymously();
    const { error } = await raw.from('families').update({ paid_until: '2099-01-01' }).eq('code', code);
    check(error, 'update was allowed');
  });

  if (WEBHOOK_SECRET) {
    await step('the store webhook refuses a wrong secret', async () => {
      const res = await fetch(`${URL}/functions/v1/billing-webhook`, { method: 'POST', headers: { Authorization: 'Bearer wrong' }, body: '{}' });
      check(res.status === 401, `status ${res.status}`);
    });
    await step('a purchase reaches the webhook, and every phone at the table sees the plan', async () => {
      const folder = (await rumi.load(code))?.family.folder;
      const until = Date.now() + 30 * 86_400_000;
      const res = await fetch(`${URL}/functions/v1/billing-webhook`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${WEBHOOK_SECRET}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: { type: 'INITIAL_PURCHASE', app_user_id: `family:${folder}`, product_id: 'amader_monthly', expiration_at_ms: until, environment: 'SANDBOX' } }),
      });
      check(res.ok, `status ${res.status} ${await res.text()}`);
      const paid = (await ammi.load(code))?.family.paidUntil;
      check(paid && Math.abs(new Date(paid).getTime() - until) < 2000, `paid until ${paid}`);
    });
  } else console.log('  skip  store webhook (set BILLING_WEBHOOK_SECRET to call it)');

  if (SERVICE) {
    await step('the store webhook sets the plan date, and the family sees it', async () => {
      const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
      const until = new Date(Date.now() + 365 * 86_400_000).toISOString();
      const { error } = await admin.from('families').update({ paid_until: until, plan: 'amader_annual' }).eq('code', code);
      check(!error, error?.message ?? '');
      check((await tanvir.load(code))?.family.paidUntil, 'paid date visible');
    });
  } else console.log('  skip  plan date (set SUPABASE_SERVICE_ROLE_KEY to test it)');

  await step('download my data has her meal and the note', async () => {
    const mine = await ammi.exportMine(code, ammiId);
    check(mine.meals.length === 1 && mine.cheers.length >= 1, `meals ${mine.meals.length}, notes ${mine.cheers.length}`);
  });

  await step('she deletes the meal, then the sibling leaves', async () => {
    await ammi.deleteMeal(code, mealId);
    check(!(await rumi.load(code))?.meals.some((m) => m.id === mealId), 'meal gone');
    const data = await tanvir.load(code);
    const me = data?.family.members.find((m) => m.name === 'Tanvir');
    await tanvir.deleteMe(code, me!.id);
    check(!(await rumi.load(code))?.family.members.some((m) => m.name === 'Tanvir'), 'Tanvir gone');
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
