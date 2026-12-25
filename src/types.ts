import type { PlateItem } from './dishes';
/**
 * 'parent' is the person the family looks after (shown as "cared for").
 * 'child' is anyone looking after them (shown as "caregiver"). The stored words stay
 * the same so older families keep working.
 */
export type Role = 'parent' | 'child';

/** Fasting is shared like a meal, so a fasting day keeps the streak going. */
export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'suhoor' | 'iftar' | 'fasting';

export interface Member {
  id: string;
  name: string;
  role: Role;
  /** Picks one of the avatar colours. */
  tint: number;
  /** False until this person has opened their invite. */
  joined: boolean;
  /** End of a break this person took, so the family reads a quiet week as rest. Null or missing when not resting. */
  restingUntil?: string | null;
}

/**
 * The plate by food group, in hand measures: grains in fists, protein in palms, vegetables in handfuls,
 * fruit in pieces (about a fist), dairy in cups. Fruit and dairy are optional, so older meals still work.
 */
export interface Portions {
  grains: number;
  protein: number;
  veg: number;
  fruit?: number;
  dairy?: number;
}

export interface Meal {
  id: string;
  memberId: string;
  /** ISO time the meal was shared. */
  date: string;
  slot: Slot;
  /** Photo address, or null for "no photo". */
  photo: string | null;
  /** Fists of rice, roti or other grains. 0 is none, 4 means "4 or more", null means not answered. */
  handfuls: number | null;
  /** Palms of fish, meat, eggs, dal or paneer. */
  protein?: number | null;
  /** Handfuls of vegetables or salad. */
  veg?: number | null;
  /** Pieces of fruit (one piece is about a fist). */
  fruit?: number | null;
  /** Cups of milk, yoghurt or lassi. */
  dairy?: number | null;
  /** Ids of the family members who sent a heart. */
  hearts: string[];
  /** What the photo looks like, from food recognition. */
  dish?: string | null;
  parts?: Parts | null;
  /** A few words from the person, like "Nani's khichdi". */
  note?: string | null;
  /** Address of a short voice note, or null. */
  voice?: string | null;
  /** Family members who ate this meal together with the person. */
  withIds?: string[];
  /** Anyone else at the table, in the person's own words ("Shila Auntie"). */
  withOthers?: string | null;
  /** A buffet, wedding or dawat plate. */
  party?: boolean;
  /** The grain on this plate ("Rice", "Naan"). Families mix staples from day to day. */
  grain?: string | null;
  /** Set when this person ate a meal someone else shared ("I ate this too"). Its photo is shown. */
  sameAs?: string | null;
  /** The dishes on the plate, each in its own measure ("Rice, 2 fists"). The food group counts above come from these. */
  items?: PlateItem[] | null;
  /** Started the meal with a few bites of vegetables (only asked once that stop is on the path). */
  vegFirst?: boolean | null;
}

/** Rough share of the plate, in percent. */
/** Where one food group sits on a photo: its center and size, in percent of the photo's width and height. */
export interface Spot {
  group: 'grain' | 'veg' | 'protein';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Parts {
  grain: number;
  veg: number;
  protein: number;
  other: number;
}

/** What food recognition thinks is in a photo. */
export interface Guess {
  dish: string;
  /** The dish name in the language the person reads, for their own plate screen. The family keeps `dish`. */
  dish_local?: string;
  parts: Parts;
  /** Rough fists of grains, 0 to 4, or null when the photo was unclear. */
  amount: number | null;
  /** Rough palms of protein and handfuls of vegetables, when the model could tell. */
  protein?: number | null;
  veg?: number | null;
  fruit?: number | null;
  dairy?: number | null;
  /** For a party plate: each thing on it. */
  items?: string[];
  /** Each dish Mado sees, with its kind and amount in that kind's measure. */
  dishes?: PlateItem[];
  /** True when this is canned sample data, not a real reading of the photo. */
  sample?: boolean;
  /** The starch Mado sees ("Rice", "Roti"...), or "None". Starch-first logging uses only this and the amount below. */
  starch?: string | null;
  /** How much of it, in that starch's measure (handfuls, pieces or slices), in halves. Null when unsure. */
  starchAmount?: number | null;
  /** Which parts of the read Mado is sure of. Missing from older servers. See src/guess.ts. */
  sure?: { starch: boolean; amount: boolean; shares: boolean };
  /** Rough areas of each food group on the photo, in percent of its width and height, to shade on it. */
  spots?: Spot[];
}

/** A note from one family member to another: "You're doing great, Ammi!" */
export interface Cheer {
  id: string;
  fromId: string;
  toId: string;
  text: string;
  date: string;
  /** The meal it was sent on, if any. A note on a meal shows under it as a comment. */
  mealId?: string | null;
}

/**
 * A dish the family taught Amader: what goes into it, by rough share.
 * Lets any home dish ("Nani's khichuri", "jollof", "pho") be judged by what's in it, not by its name.
 */
export interface FamilyDish {
  id: string;
  addedBy: string;
  name: string;
  /** Foods from the food database, with a share of 1 (a little), 2 (some) or 3 (a lot). */
  parts: { food: string; share: number }[];
  date: string;
}

/** One labelled photo for improving recognition. Only saved for people who turned sharing on. */
export interface Example {
  mealId: string;
  memberId: string;
  code: string;
  goalFood: string;
  guess: Guess | null;
  handfuls: number | null;
  chosenBy: ChosenBy;
}
export type ChosenBy = 'guess' | 'tap' | 'hand';

export interface Family {
  code: string;
  members: Member[];
  /** The main grain the family eats. Rice by default. */
  goalFood: string;
  /** Fists of grains that feel right for one meal. */
  goalHandfuls: number;
  /** This week's family quest, if someone picked one. Otherwise the app picks by week. */
  quest?: string | null;
  /** Mado's costumes the family has earned by finishing quests, oldest first. */
  costumes?: string[];
  /** Each looked-after person's place on their path, by member id. See src/starch.ts. */
  path?: Record<string, { level: number; step: number | null; since: string }>;
  /** When the table was set: the free trial counts from here. */
  createdAt?: string | null;
  /** The plan is paid until this date. Only the store webhook sets it. See src/plan.ts. */
  paidUntil?: string | null;
  /** The family's random folder id, also the name the store knows the family by. Never the join code. */
  folder?: string | null;
}

/** A real-life quest tick a photo can't show, like "we walked after dinner". */
export interface Tick {
  memberId: string;
  /** Local date, YYYY-MM-DD. */
  day: string;
  kind: string;
}

export interface Session {
  code: string;
  meId: string;
  /** True when the made-up sample family is loaded. */
  demo?: boolean;
}

export interface Photo {
  uri: string;
  base64: string | null;
  /** Size in pixels, so shading can be placed on the photo exactly. */
  width?: number;
  height?: number;
}

/** A recorded voice note waiting to be sent. */
export interface Voice {
  uri: string;
  /** Length in seconds. */
  seconds: number;
}

export type NewMeal = {
  slot: Slot;
  photo: Photo | null;
  portions: Portions | null;
  guess?: Guess | null;
  chosenBy?: ChosenBy;
  note?: string;
  voice?: Voice | null;
  withIds?: string[];
  withOthers?: string;
  party?: boolean;
  grain?: string;
  sameAs?: string | null;
  /** The dishes, when the person logged them as dishes. */
  items?: PlateItem[] | null;
  vegFirst?: boolean | null;
  /** Starch-first: the amount of the starch named in grain, in its own measure. Portions can then be null. */
  starchAmount?: number | null;
};

/** Things the pilot measures that the meals table can't show on its own. */
export type PilotEvent = 'open' | 'photo_guess' | 'photo_fixed' | 'help_opened';

/** Everything the app needs from a server. Two versions exist: on this phone only, and Supabase. */
export interface Backend {
  mode: 'local' | 'cloud';
  createFamily(input: { myName: string; parentName: string; goalFood: string; goalHandfuls: number; myRole?: Role }): Promise<Session>;
  /** Looks up an invite code before joining. Null if the code is unknown. */
  inviteInfo(code: string): Promise<{ parentName: string | null; fromName: string | null; waiting: string[]; helpers?: string[] } | null>;
  joinFamily(input: { code: string; name: string; role: Role }): Promise<Session>;
  /** Adds another person the family looks after. They get their own seat and join with the same code. */
  addPerson(code: string, name: string, role?: Role): Promise<Member>;
  /** Saves this phone's push address so the family can tell it when someone eats or comments. */
  savePushToken(code: string, meId: string, token: string | null): Promise<void>;
  /** Everything this person shared, with no date limit, for "Download my data". */
  exportMine(code: string, meId: string): Promise<{ meals: Meal[]; cheers: Cheer[]; ticks: Tick[] }>;
  /** The email this sign-in is saved under, or null while it is a phone-only sign-in. */
  accountEmail(): Promise<string | null>;
  /**
   * Saves an email to this sign-in. 'code-sent' when a 6-digit code went there to confirm it (the usual case);
   * 'saved' when the project skips confirming emails and it is saved at once.
   */
  saveEmail(email: string): Promise<'code-sent' | 'saved'>;
  /** Confirms the code from saveEmail. */
  confirmEmail(email: string, code: string): Promise<void>;
  /** On a new phone: sends a sign-in code to an email saved before. */
  sendSignInCode(email: string): Promise<void>;
  /** Signs in with that code and returns the newest table this person sits at. */
  signInWithCode(email: string, code: string): Promise<Session | null>;
  /** Starts (an end date) or ends (null) a break for this person's own seat. */
  setResting(code: string, meId: string, until: string | null): Promise<void>;
  /** Asks the server to tell the rest of the family about a meal or a comment. Never throws. */
  notifyFamily(code: string, event: { kind: 'meal'; mealId: string } | { kind: 'comment'; cheerId: string }): Promise<void>;
  load(code: string): Promise<{ family: Family; meals: Meal[]; cheers: Cheer[]; ticks: Tick[]; dishes?: FamilyDish[] } | null>;
  setQuest(code: string, quest: string | null): Promise<void>;
  /** Adds a costume the family just earned. Safe to call twice. */
  addCostume(code: string, costume: string): Promise<void>;
  setTick(code: string, tick: Tick, on: boolean): Promise<void>;
  addMeal(code: string, meal: Meal, photo: Photo | null, voice: Voice | null): Promise<Meal>;
  /** Looks at a photo and guesses what is on the plate. Null when it cannot tell or is not available. */
  recognize(photo: Photo, goalFood: string, party?: boolean, lang?: string): Promise<Guess | null>;
  setHeart(mealId: string, memberId: string, on: boolean): Promise<void>;
  sendCheer(code: string, cheer: Cheer): Promise<void>;
  /** Saves what goes into a dish the food database doesn't know, for the whole family. */
  addDish(code: string, dish: FamilyDish): Promise<void>;
  setGoal(code: string, goalFood: string, goalHandfuls: number): Promise<void>;
  /** Keeps a photo and the person's own answer to help improve recognition. Only called after they opted in. */
  saveExample(example: Example): Promise<void>;
  /** Takes back everything this person shared to improve recognition. */
  removeExamples(meId: string): Promise<void>;
  /** Removes one of this person's own meals and its photo. */
  deleteMeal(code: string, mealId: string): Promise<void>;
  /** Removes this person's meals and photos. */
  deleteMe(code: string, meId: string): Promise<void>;
  /** Saves where someone is on their path. Anyone in the family can move it, like the quest. */
  setPath(code: string, memberId: string, state: { level: number; step: number | null; since: string }): Promise<void>;
  /** Notes something the pilot measures. Never throws and never holds anything up. */
  logEvent(code: string, meId: string, kind: PilotEvent): Promise<void>;
  /** A one-day link that lets someone who lost or changed phones take their own seat back. */
  makeRejoin(code: string, memberId: string): Promise<string>;
  /** Uses that link on the new phone. Null when it is wrong or too old. */
  claimRejoin(token: string): Promise<Session | null>;
}
