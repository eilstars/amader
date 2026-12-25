# Amader v1: how people move through the app

Two people, two phones. The caregiver (adult child, the one who pays) sets things up. The person they look
after (the parent) shares plates. Every screen should answer "what do I do next?" for the person holding it.

## 1. Caregiver's first five minutes

1. Pick a language.
2. Welcome: "Set a family table".
3. Who are you looking after? Name + relation (more than one person is allowed).
4. What do they call you? Optional siblings. 18+ and terms.
5. **Bring Ammi to the table** (`InviteStart`): what happens next in 3 lines, a WhatsApp invite per person,
   the family code, and one question: tell me when Ammi shares a plate. Ends on Home, not the camera.
6. Home, before Ammi joins: a "Waiting for Ammi" card with "Send the invite again". The table shows
   "1 of 2 at the table".

## 2. Parent's first five minutes

1. Taps the WhatsApp link. Language.
2. Join: code and name already filled in. "Agree and join".
3. Three questions (Mado reads plates, teach Mado, reminders). Each needs a yes or skip.
4. "Share my first plate" opens the plate screen. "Snap my plate" is the big button; tapping it in is the fallback.
5. Mado reads the photo. Only what Mado is sure of is filled in; the rest says "tap it below".
6. Shared: who will see it, the family streak, and this week's step if there is one. "Done" goes home.
7. Home (simple view): "Your first week: just share your plates" until 3 days of plates.

## 3. Every day

- Parent: reminder "Did you eat?" > plate screen > shared > home. If there is a step, one tap on "We had
  vegetables first" (or the plate counts it by itself).
- Caregiver: "Ammi just shared lunch" > Home shows Ammi today with Mado's line > tap the plate > heart.

## 4. Every Sunday

1. 6 PM note on the caregiver's phone: "Ammi's week is ready" (if they said yes to family notes). The parent
   gets "Your week is in" if reminders are on.
2. Caregiver opens the report: the week in plain words, the family total, and up to 3 steps that fit
   (Less, Swap, Add, picked by rules).
3. Caregiver taps **Suggest to Ammi**. The parent picks the step; nobody picks for them.
4. Parent's home shows "Your family suggests a step" with "Let's try it", "See other steps", or keep the
   current one. The parent can also open "My week" and pick a step themselves.
5. The new step shows on both homes, on the shared screen after each plate, and in the next report.

## Rules for any new screen

- One main button, and it is the next step in this file.
- Nothing empty: if a card has nothing to show yet, say what it is waiting for and what to do.
- One progress system: the family's weekly step (plus the family streak). No second path or points to learn.

## Hard cases (round 4)

- **Parent goes quiet.** After two days with no plate, the caregiver's home swaps the meal tiles for one card: "Ammi hasn't shared since Sunday. No need to ask about food. A hello is enough." with a WhatsApp hello that doesn't mention food, and "New phone or logged out? Send a way back in" (the new-phone link). When the parent comes back, Mado says "Welcome back! Nothing to catch up on. Just today."
- **Parent takes a break.** The break is now saved on her seat (`members.resting_until`, at most 14 days, only she can set it), so the family sees "Ammi is resting until Monday" instead of worrying.
- **Thin week.** Under 3 plates, the Sunday report says "Just 2 plates this week, not enough to see a pattern" and skips the pattern cards.
- **Sibling joins a table the parent already sits at.** They get "You're at Ammi's table": who is here, what they'll see, the step running now, "Ammi picks, you can suggest", and alerts on. Not the invite screen.
- **New phone.** The first screen has "Had Amader on another phone?", which explains the new-phone link. Joining again with the same name as someone already at the table is refused by the server (`SAME_NAME`), so meals are never split across two seats, and the join screen points to the link.

## Languages and your data (round 6)

- The parent's screens are in Bangla and Hindi: home, plate screen, step card, their own Sunday story, and the step choice. After their story, the parent goes straight to a simple step choice, with no table of numbers to read.
- Mado writes the dish name in the parent's language on their plate screen (`dish_local`). The family keeps the English name, so siblings can read it.
- Caregiver screens and the caregiver's full report stay in English for now: adult children read English. Translating them is the next language step.
- Settings > Download my data saves a JSON file with your own meals, notes sent or received, step ticks, and who is at the table. It uses names, never ids or the family code. Photos come as links that work for an hour.
