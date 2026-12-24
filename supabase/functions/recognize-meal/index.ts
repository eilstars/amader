// Supabase Edge Function: looks at a meal photo and guesses the dish, what is on
// the plate, and roughly how much of the family's goal food there is.
//
// The Anthropic API key lives here on the server (supabase secrets set ANTHROPIC_API_KEY=...).
// It is never shipped inside the app.
//
// Who can call it: only a signed-in phone that has a seat in a family, and at most
// DAILY_LIMIT photos per phone per day. Without these checks anyone holding the app's
// public key could send photos here and run up the AI bill.
//
// Deliberately not medical: no calories, no carbs, no advice. Just what the plate looks like.

import Anthropic from "npm:@anthropic-ai/sdk";
import { z } from "npm:zod";
import { createClient } from "npm:@supabase/supabase-js@2";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk/helpers/zod";

// Which Claude model reads the photos. Pick it with the photo check (tools/photo-check.mjs):
// run the same labelled plates with each model and keep the cheapest one that passes the ship bar.
//   supabase secrets set RECOGNIZE_MODEL=claude-haiku-5-5
// Allowed values are listed below so a typo in the secret can't send photos to an unknown model.
const MODELS = ["claude-opus-5-5", "claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"] as const;
const chosen = Deno.env.get("RECOGNIZE_MODEL") ?? "";
const MODEL: string = (MODELS as readonly string[]).includes(chosen) ? chosen : "claude-opus-5-5";

const DAILY_LIMIT = 30;
// A hard ceiling on photos read per day across everyone, so the bill has a known maximum
// even if someone makes many fake families. Raise it with: supabase secrets set RECOGNIZE_DAILY_TOTAL=5000
const DAILY_TOTAL = Number(Deno.env.get("RECOGNIZE_DAILY_TOTAL") ?? "1000");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// The languages the app offers (src/i18n.ts). Only these names reach the model, so the request can't carry other text.
const LANGUAGE: Record<string, string> = {
  en: "English", bn: "Bengali", hi: "Hindi", ur: "Urdu", pa: "Punjabi", gu: "Gujarati", ta: "Tamil", te: "Telugu", mr: "Marathi",
  ne: "Nepali", si: "Sinhala", es: "Spanish", pt: "Portuguese", fr: "French", ht: "Haitian Creole", vi: "Vietnamese", tl: "Tagalog",
  zh: "Simplified Chinese", "zh-Hant": "Traditional Chinese", ko: "Korean", ja: "Japanese", th: "Thai", id: "Indonesian", ar: "Arabic",
  fa: "Persian", he: "Hebrew", tr: "Turkish", ru: "Russian", uk: "Ukrainian", pl: "Polish", el: "Greek", it: "Italian", de: "German",
  sw: "Swahili", am: "Amharic", so: "Somali", yo: "Yoruba",
};

const Guess = z.object({
  is_food: z.boolean().describe("False if the photo does not show food or a drink."),
  dish: z.string().describe('Short everyday name of the meal, like "Chicken biryani" or "Dal, rice and sabzi". Empty if unsure.'),
  dish_local: z.string().describe("The same dish name in the language the person reads, as a family would say it at home. Same as dish when that language is English. Empty if unsure."),
  grain_percent: z.number().describe("Share of the food that is rice, roti, bread, noodles or other grains, 0 to 100."),
  veg_percent: z.number().describe("Share that is vegetables, dal, beans or salad, 0 to 100."),
  protein_percent: z.number().describe("Share that is fish, meat, eggs, paneer or tofu, 0 to 100."),
  other_percent: z.number().describe("Share that is anything else, such as sweets, fried snacks or sauces, 0 to 100."),
  goal_food_amount: z.number().describe("Rough amount of rice, roti or other grains on the plate in closed fists (one fist is about half a cup), whole number 0 to 4."),
  protein_palms: z.number().describe("Rough amount of fish, meat, eggs, dal, paneer or tofu in palms (palm sized portions), whole number 0 to 4."),
  veg_handfuls: z.number().describe("Rough amount of vegetables, sabzi or salad in open handfuls, whole number 0 to 4."),
  fruit_pieces: z.number().describe("Whole fruits or fist-sized portions of cut fruit visible, whole number 0 to 4. Juice does not count."),
  dairy_cups: z.number().describe("Cups of milk, yoghurt, raita or lassi visible, whole number 0 to 4."),
  items: z.array(z.string()).describe("For a buffet or party plate, a short name for each separate food on it, at most 10. Empty for an ordinary plate."),
  dishes: z
    .array(
      z.object({
        name: z.string().describe('Everyday family name of one dish on the plate, like "Rice", "Masoor dal", "Aloo gobi", "Raita".'),
        kind: z.enum(["base", "main", "side", "sweet", "drink"]).describe("base: rice, roti, bread, noodles, biryani. main: curry, dal, meat, fish, eggs, paneer. side: vegetables, sabzi, salad, raita. sweet: fruit or dessert. drink: chai, lassi, juice."),
        amount: z.number().describe("How much, in this kind's measure: base in closed fists, main in small bowls (katori), side in open handfuls, sweet in pieces, drink in cups. Halves allowed, 0.5 to 4."),
      }),
    )
    .describe("Each separate dish on the plate, at most 10."),
  starch: z
    .enum(["Rice", "Roti", "Bread", "Noodles", "Potato", "Other", "None"])
    .describe("The main starch on the plate. Rice includes biryani, pulao and khichuri. Roti includes naan, paratha, chapati, tortilla, pita, dosa and pizza. Bread is sliced bread, toast, buns and sandwiches. Noodles includes pasta. Potato includes fries and sweet potato. None if there is no starch."),
  starch_amount: z
    .number()
    .describe("How much of that starch is on the plate. For Rice, Noodles, Potato and Other: cupped handfuls, where one cupped handful of cooked rice is about half a cup. For Roti: whole pieces. For Bread: slices. Use halves (0.5, 1, 1.5 ... 6). For starch mixed into a dish like biryani, count only the rice part."),
  confident: z.boolean().describe("False if the photo is too dark, blurry or far away to judge."),
  starch_sure: z.enum(["high", "medium", "low"]).describe("How sure you are about which starch it is. low if it could easily be another starch, is hidden under curry, or you can't see it."),
  amount_sure: z.enum(["high", "medium", "low"]).describe("How sure you are about starch_amount. low if the plate is cut off, piled up, in a bowl you can't see into, or has nothing to judge size by."),
  shares_sure: z.enum(["high", "medium", "low"]).describe("How sure you are about the four percentages. low if dishes are mixed together, stacked, or partly out of the photo."),
  spots: z
    .array(
      z.object({
        group: z.enum(["grain", "veg", "protein"]).describe("grain: rice, roti, bread, noodles, potato. veg: vegetables, sabzi, salad, dal. protein: fish, meat, eggs, paneer, tofu."),
        x: z.number().describe("Center of this food, from the left edge of the photo, 0 to 100 percent of the photo's width."),
        y: z.number().describe("Center of this food, from the top edge of the photo, 0 to 100 percent of the photo's height."),
        w: z.number().describe("Width of the area this food covers, 0 to 100 percent of the photo's width."),
        h: z.number().describe("Height of the area this food covers, 0 to 100 percent of the photo's height."),
      }),
    )
    .describe("Where each food group sits in the photo, one rough area per separate pile, at most 6. Empty if dishes are mixed together or you are not sure where they are."),
});

const SYSTEM = `You look at a photo of a home meal and describe what is on the plate for a family meal-sharing app.
Many of the families are South Asian, so expect dishes like biryani, khichdi, dal, sabzi, roti, paratha, curry, raita and mithai, and name them the way a family would.
List each dish the way a family would name it, with its kind and amount. Curries often hold dairy, dal or vegetables cooked in; name the dish, not its ingredients.
Most important: name the main starch on the plate and how much of it there is, in cupped handfuls (loose starch like rice), pieces (roti, naan, tortilla, pizza slices) or slices (bread). Halves are fine. Be careful and realistic about amount: compare with the plate size (a dinner plate is about 25 cm across).
Also estimate portions by food group: grains in closed fists (about half a cup each), protein in palms, vegetables in open handfuls, fruit in pieces, dairy in cups.
If the user says it is a party or buffet plate, list each separate food in items.
The four percentages describe the food you can see and should add up to about 100.
For spots, give a rough area for each separate pile of grain, vegetables or protein, so the app can shade it on the photo. Leave spots empty rather than guess where something is.
Be honest about uncertainty: if you cannot tell, set confident to false rather than guessing, and rate each of starch_sure, amount_sure and shares_sure on its own. The family fixes a low-confidence answer with one tap, so a wrong answer said confidently is worse than an honest "low".
Never mention calories, carbohydrates, blood sugar, health or advice.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    // Supabase puts these two in every function. The service key never leaves the server.
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await admin.auth.getUser(token);
    const user = who?.user;
    if (!user) return json({ error: "Please open the app again." }, 401);
    const seats = await admin.from("members").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (seats.error || !seats.count) return json({ error: "Join a family first." }, 403);
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const used = await admin.from("recognitions").select("user_id", { count: "exact", head: true }).eq("user_id", user.id).gte("at", since);
    if (used.error) return json({ error: "Something went wrong." }, 500);
    if ((used.count ?? 0) >= DAILY_LIMIT) return json({ guess: null, limit: true });
    const all = await admin.from("recognitions").select("user_id", { count: "exact", head: true }).gte("at", since);
    if (all.error) return json({ error: "Something went wrong." }, 500);
    if ((all.count ?? 0) >= DAILY_TOTAL) return json({ guess: null, limit: true });
    const noted = await admin.from("recognitions").insert({ user_id: user.id });
    if (noted.error) return json({ error: "Something went wrong." }, 500);

    const { image, goal_food, unit, party, lang } = await req.json();
    const language = (typeof lang === "string" && LANGUAGE[lang]) || "English";
    if (typeof image !== "string" || image.length < 100) return json({ error: "No photo was sent." }, 400);
    // About 3 MB of photo. The app shrinks photos well below this before sending.
    if (image.length > 4_200_000) return json({ error: "That photo is too large." }, 413);
    // These two go into the question the model reads, so only plain words are let through.
    const plain = (value: unknown, fallback: string) =>
      typeof value === "string" && /^[\p{L} ]{1,30}$/u.test(value) ? value : fallback;
    const food = plain(goal_food, "Rice");
    const measure = plain(unit, "handfuls");

    const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the function's secrets
    let response;
    try {
      response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(Guess) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
            {
              type: "text",
              text: `The family's main grain is ${food}, counted in ${measure}. ${party === true ? "This is a buffet or party plate. " : ""}The person reads ${language}. What is on this plate?`,
            },
          ],
        },
      ],
      });
    } catch (error) {
      // A reply that didn't fit the shape is treated as "could not tell", never as a crash.
      if (error instanceof SyntaxError) return json({ guess: null });
      throw error;
    }

    // What one photo cost, added to a daily total per model with no person or family in it,
    // so the AI bill per family can be watched (see ai_costs in schema.sql). A failed note is ignored.
    await admin.rpc("note_ai_cost", { p_model: MODEL, p_in: response.usage.input_tokens ?? 0, p_out: response.usage.output_tokens ?? 0 });

    // The model can decline a photo, or fail to fill the shape. Both mean "could not tell".
    const guess = response.stop_reason === "end_turn" ? response.parsed_output : null;
    if (!guess || !guess.is_food) return json({ guess: null });
    const sure = {
      starch: guess.confident && guess.starch_sure !== "low",
      amount: guess.confident && guess.amount_sure !== "low",
      shares: guess.confident && guess.shares_sure !== "low",
    };

    const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
    return json({
      guess: {
        dish: guess.dish.trim().slice(0, 60),
        dish_local: (guess.dish_local || guess.dish).trim().slice(0, 60),
        parts: {
          grain: clamp(guess.grain_percent),
          veg: clamp(guess.veg_percent),
          protein: clamp(guess.protein_percent),
          other: clamp(guess.other_percent),
        },
        amount: guess.confident ? Math.max(0, Math.min(4, Math.round(guess.goal_food_amount))) : null,
        protein: guess.confident ? Math.max(0, Math.min(4, Math.round(guess.protein_palms))) : null,
        veg: guess.confident ? Math.max(0, Math.min(4, Math.round(guess.veg_handfuls))) : null,
        fruit: guess.confident ? Math.max(0, Math.min(4, Math.round(guess.fruit_pieces))) : null,
        dairy: guess.confident ? Math.max(0, Math.min(4, Math.round(guess.dairy_cups))) : null,
        items: guess.items.map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 10),
        dishes: guess.confident
          ? guess.dishes
              .map((d) => ({ name: d.name.trim().slice(0, 40), kind: d.kind, amount: Math.max(0.5, Math.min(4, Math.round(d.amount * 2) / 2)) }))
              .filter((d) => d.name)
              .slice(0, 10)
          : [],
        starch: guess.starch,
        starchAmount: sure.amount ? Math.max(0, Math.min(6, Math.round(guess.starch_amount * 2) / 2)) : null,
        // Rough areas to shade on the photo, only when Mado is sure of the plate's shares.
        spots: sure.shares
          ? guess.spots
              .slice(0, 6)
              .map((p) => ({ group: p.group, x: clamp(p.x), y: clamp(p.y), w: Math.max(4, clamp(p.w)), h: Math.max(4, clamp(p.h)) }))
          : [],
        confident: guess.confident,
        sure,
      },
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "Busy right now. Try again in a moment." }, 429);
    if (error instanceof Anthropic.APIError) return json({ error: "The photo could not be read." }, 502);
    return json({ error: "Something went wrong." }, 500);
  }
});
