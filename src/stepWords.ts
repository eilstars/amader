import { Step, StepId } from './week';

type Words = Pick<Step, 'title' | 'how' | 'tick'>;

/**
 * The steps in the languages the parent reads. Claude's drafts, to be checked by a native speaker before launch.
 * English lives on the steps themselves (src/week.ts); a missing language falls back to it.
 */
const WORDS: Record<string, Partial<Record<StepId, Words>>> = {
  bn: {
    'half-rice': { title: 'একটু কম ভাত, বেশি ডাল', how: 'এক মুঠ কম ভাত বা রুটি নিন, সেই জায়গায় ডাল বা সবজি নিন।', tick: 'আজ কম ভাত, বেশি ডাল' },
    'swap-grain': { title: 'রাতে ভাত বদলে নিন', how: 'লাল চাল, মিলেট, আটার রুটি, বা অর্ধেক ভাত অর্ধেক ডাল।', tick: 'আমরা ভাত বদলেছি' },
    'veg-first': { title: 'রাতে আগে সবজি', how: 'ভাতের আগে কয়েক লোকমা সবজি বা সালাদ।', tick: 'আমরা আগে সবজি খেয়েছি' },
    lunch: { title: 'প্রতিদিন দুপুরের খাবার', how: 'অল্প হলেও আসল দুপুরের খাবার। বাদ দেবেন না।', tick: 'আজ দুপুরে খেয়েছি' },
    walk: { title: 'রাতের খাবারের পর একটু হাঁটা', how: 'দশ মিনিট। একসাথে, বা ফোনে কথা বলতে বলতে।', tick: 'আমরা খাওয়ার পর হেঁটেছি' },
  },
  hi: {
    'half-rice': { title: 'थोड़ा कम चावल, ज़्यादा दाल', how: 'एक मुट्ठी कम चावल या रोटी लें, उसकी जगह दाल या सब्ज़ी लें।', tick: 'आज कम चावल, ज़्यादा दाल' },
    'swap-grain': { title: 'रात में चावल बदलें', how: 'ब्राउन राइस, बाजरा, आटे की रोटी, या आधा चावल आधी दाल।', tick: 'हमने चावल बदला' },
    'veg-first': { title: 'रात में पहले सब्ज़ी', how: 'चावल से पहले कुछ कौर सब्ज़ी या सलाद।', tick: 'हमने पहले सब्ज़ी खाई' },
    lunch: { title: 'रोज़ दोपहर का खाना', how: 'थोड़ा ही सही, पर असली दोपहर का खाना। छोड़ें नहीं।', tick: 'आज दोपहर का खाना खाया' },
    walk: { title: 'रात के खाने के बाद थोड़ी सैर', how: 'दस मिनट। साथ में, या फ़ोन पर बात करते हुए।', tick: 'हमने खाने के बाद सैर की' },
  },
};

/** A step's title, how-to and tick button, in the person's language when there are words for it. */
export function stepWords(step: Step, lang: string | null | undefined): Words {
  return WORDS[lang ?? 'en']?.[step.id] ?? step;
}
