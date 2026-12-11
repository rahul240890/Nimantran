import { CATEGORIES, type CategoryId } from "@/lib/categories/catalog";
import { RSVP_QUESTION_IDS, type People, type RsvpQuestionId } from "@/lib/categories/ids";
import type { Category } from "@/lib/categories/schema";
import { FUNCTION_IDS, OCCASION_FUNCTIONS, type FunctionId } from "@/lib/events/functions";
import {
  CARD_LANGUAGES,
  formatCardDate,
  isCardLanguage,
  sameScript,
  type CardLanguage,
} from "@/lib/templates/card-languages";
import { TEMPLATES } from "@/lib/templates/catalog";
import { toCardCopy, type CardCopy } from "@/lib/templates/content";
import { cardSuggestions, followsFaith } from "@/lib/templates/card-suggestions";
import { CARD_OCCASION_SAMPLES, CARD_SAMPLES, SAMPLE_DATE } from "@/lib/templates/story-words";
import { allowsTradition, TRADITIONS } from "@/lib/traditions/catalog";
import { FAITH_SYMBOLS, cardFaith, faithChoosable, type Faith } from "@/lib/traditions/faith";
import type { SymbolId, TraditionPack } from "@/lib/traditions/schema";
import { SLOT_IDS, SLOT_RULES, type SlotId, type TemplateId } from "@/lib/templates/ids";
import type { Template } from "@/lib/templates/schema";
import { suiteFor, suiteHome, suiteSuits, type SuiteId } from "@/lib/suites/catalog";
import { themeMusic } from "@/lib/suites/music";
import type { InviteFormat } from "./formats";
import { noCouplePhotos } from "./couple-photos";
import { noFamily } from "./family";
import { noPages } from "./pages";
import { defaultType } from "./type";
import { FLUTE_URL } from "./music-clip";
import {
  noOpening,
  openingGod,
  openingGods,
  openingStyle,
  type OpeningGod,
  type OpeningStyle,
} from "@/lib/opening/catalog";
import type {
  DraftTradition,
  EventFunction,
  InviteDraft,
  PhotoRef,
  StepErrors,
} from "./draft-checks";

/*
 * An invite being written in the editor. It lives on this device (local storage for the
 * words, IndexedDB for photos) and, once signed in, in the account too: the database
 * stores the same shape and the photos move to storage (Steps 8 and 9).
 *
 * Reading and checking drafts needs the validator, which lives in ./draft-checks.ts, so
 * the guest's page, which only shows a published invite, doesn't download it.
 */

export { FUNCTION_IDS, formatCardDate, type CardLanguage, type FunctionId };
export type { DraftTradition, EventFunction, InviteDraft, PhotoRef, StepErrors };

export const EDITOR_STEPS = [
  "occasion",
  "tradition",
  "design",
  "couple",
  "family",
  "functions",
  "photos",
  "words",
  "music",
  "preview",
] as const;
export type EditorStep = (typeof EDITOR_STEPS)[number];

/** The slots the names section asks for; the card words section has the other lines. */
export const NAME_SLOTS: readonly SlotId[] = ["first", "joiner", "second"];

/** The slots the names and card words sections ask for. Date and venue come from the functions. */
export const COUPLE_SLOTS: readonly SlotId[] = SLOT_IDS.filter(
  (id) => id !== "date" && id !== "venue",
);

export const FUNCTION_RULES = { venue: 70, address: 120, dressCode: 40 } as const;
export const MAX_PHOTOS = 8;

export const noTradition: DraftTradition = {
  id: null,
  symbol: null,
  invocation: "script",
  faith: null,
  wording: {},
};

export const emptyFunction: EventFunction = {
  included: false,
  date: "",
  time: "",
  endTime: "",
  hideTime: false,
  venue: "",
  address: "",
  dressCode: "",
};

export function defaultFunctions(
  categoryId: CategoryId = "wedding",
): Record<FunctionId, EventFunction> {
  const planned: readonly FunctionId[] = CATEGORIES[categoryId].functions.planned;
  return Object.fromEntries(
    FUNCTION_IDS.map((id) => [id, { ...emptyFunction, included: planned.includes(id) }]),
  ) as Record<FunctionId, EventFunction>;
}

export function newDraft(
  templateId: TemplateId = "marigold",
  categoryId: CategoryId = "wedding",
): InviteDraft {
  return {
    version: 1,
    step: "occasion",
    categoryId,
    templateId,
    content: {},
    functions: defaultFunctions(categoryId),
    photos: [],
    music: { track: "flute", raga: null, playOnOpen: true, clip: null },
    updatedAt: 0,
    remoteId: null,
    slug: null,
    questions: null,
    tradition: noTradition,
    languages: ["en"],
    translation: {},
    suite: null,
    textBox: false,
    type: defaultType,
    couplePhotos: noCouplePhotos,
    blessingPage: true,
    opening: noOpening,
    pageSeconds: null,
    format: "story",
    family: noFamily,
    pages: noPages,
    guide: {},
  };
}

export function draftCategory(draft: InviteDraft): Category {
  return CATEGORIES[draft.categoryId];
}

/** Whose names lead the card: a couple, or one name for a birthday or a party. */
export function draftPeople(draft: InviteDraft): People {
  return draftCategory(draft).people ?? "couple";
}

/**
 * Switches the occasion. The functions it plans are ticked and the rest unticked, but
 * every date, venue and word already typed is kept, so switching back loses nothing.
 * A theme or card painted for another occasion gives way to the new occasion's own.
 */
export function withCategory(draft: InviteDraft, categoryId: CategoryId): InviteDraft {
  if (draft.categoryId === categoryId) return draft;
  const category = CATEGORIES[categoryId];
  const planned: readonly FunctionId[] = category.functions.planned;
  const functions = Object.fromEntries(
    FUNCTION_IDS.map((id) => [id, { ...draft.functions[id], included: planned.includes(id) }]),
  ) as Record<FunctionId, EventFunction>;
  const suite = draft.suite && !suiteSuits(draft.suite, categoryId) ? null : draft.suite;
  const pack =
    draft.tradition.id && allowsTradition(category) ? TRADITIONS[draft.tradition.id] : null;
  const cards: readonly TemplateId[] = [...category.templates, ...(pack?.templates ?? [])];
  const templateId = cards.includes(draft.templateId)
    ? draft.templateId
    : (category.templates[0] ?? draft.templateId);
  return { ...draft, categoryId, functions, suite, templateId };
}

/**
 * Applies a design chosen in the gallery: its occasion, its tradition (or none, for a kind
 * without a pack yet), its page theme and card. The card is written in the tradition's own
 * language, so a Gujarati wedding starts in Gujarati. Every word already typed is kept.
 */
export function withGalleryChoice(
  draft: InviteDraft,
  choice: {
    category: CategoryId | null;
    tradition: TraditionPack["id"] | null;
    suite: SuiteId;
    template: TemplateId | null;
    /** A Scene design opens as one painting; any other design as its story of pages. */
    format?: InviteFormat;
    /** The faith the gallery's kind of wedding belongs to (a Nikah is Muslim). */
    faith?: Faith | null;
  },
  /** The site's language, for a design whose tradition has no language of its own. */
  site: CardLanguage = "en",
): InviteDraft {
  // An old or hand-made link can pair a theme with an occasion it isn't painted for
  const category =
    choice.category && suiteSuits(choice.suite, choice.category)
      ? choice.category
      : choice.category && suiteHome(choice.suite);
  let next = category ? withCategory(draft, category) : draft;
  // The language step comes next, set to the tradition's own language; another design of
  // the same tradition keeps the languages the host already chose
  const languages =
    next.tradition.id === choice.tradition && draft.updatedAt !== 0
      ? next.languages
      : [traditionLanguage(choice.tradition, site)];
  if (next.tradition.id !== choice.tradition) {
    next = { ...next, tradition: { ...noTradition, id: choice.tradition } };
  }
  if (choice.faith !== undefined) {
    next = { ...next, tradition: { ...next.tradition, faith: choice.faith } };
  }
  // Another design opens with its own gate: the one picked for the last design was chosen
  // for that design's look, not this one's (owner, 2026-10-27)
  const templateId = choice.template ?? next.templateId;
  const sameDesign = draft.suite === choice.suite && draft.templateId === templateId;
  return {
    ...next,
    opening: sameDesign ? next.opening : { ...next.opening, style: null },
    suite: choice.suite,
    format: choice.format ?? "story",
    templateId,
    languages,
    // An invite with its names in shows itself in the new design; a new one asks the names
    step: next.content.first?.trim() ? "preview" : "couple",
  };
}

/**
 * The card language a tradition is usually written in; for none (or one written in a
 * language cards don't offer), the fallback: English, or the site's language when given.
 */
export function traditionLanguage(
  id: TraditionPack["id"] | null,
  fallback: CardLanguage = "en",
): CardLanguage {
  const language = id ? TRADITIONS[id].language : fallback;
  return isCardLanguage(language) ? language : fallback;
}

/**
 * Follows another tradition, starting from its own symbol and suggesting its own language
 * for the card; the family's wording is kept.
 */
export function withTradition(
  draft: InviteDraft,
  id: TraditionPack["id"] | null,
  site: CardLanguage = "en",
): InviteDraft {
  if (draft.tradition.id === id) return draft;
  return {
    ...draft,
    // A Hindu pack's wording is Hindu: the faith follows it again
    tradition: { ...draft.tradition, id, symbol: null, faith: id ? null : draft.tradition.faith },
    languages: [traditionLanguage(id, site)],
  };
}

/**
 * A new invite is written in the site's language (owner, 2026-10-23: a Gujarati visitor's
 * new invites all began in English), until the host picks a tradition or a language, or
 * writes anything.
 */
export function withSiteLanguage(draft: InviteDraft, site: string): InviteDraft {
  if (!isCardLanguage(site) || draft.updatedAt !== 0 || draft.tradition.id !== null) return draft;
  if (Object.keys(draft.content).length > 0 || draft.languages.length !== 1) return draft;
  return draft.languages[0] === site ? draft : { ...draft, languages: [site] };
}

/**
 * Functions in the order the editor lists them: the occasion's own first (with a
 * wedding's, the tradition's own too), then the rest, each list in the order they happen.
 */
export function functionOrder(draft: InviteDraft): {
  suggested: FunctionId[];
  more: FunctionId[];
} {
  const category = draftCategory(draft);
  const pack = draft.categoryId === "wedding" ? draftTradition(draft) : null;
  const own: readonly FunctionId[] = [...category.functions.suggested, ...(pack?.functions ?? [])];
  const suggested = FUNCTION_IDS.filter((id) => own.includes(id));
  // A save-the-date announces one date; a wedding's occasions can add any wedding function,
  // and a birthday, anniversary or party the other parties
  const family = category.group === "wedding-journey";
  const more =
    category.schedule === "date-only"
      ? []
      : FUNCTION_IDS.filter(
          (id) => !suggested.includes(id) && OCCASION_FUNCTIONS.includes(id) !== family,
        );
  return { suggested, more };
}

/** The planned functions in the editor's order, so a form doesn't move while its date is typed. */
export function plannedFunctions(draft: InviteDraft): FunctionId[] {
  const { suggested, more } = functionOrder(draft);
  return [...suggested, ...more].filter((id) => draft.functions[id].included);
}

/**
 * When a function sorts: its date, then its start time. A function without a time comes
 * first on its day (it takes the whole day), and one without a date comes last.
 */
export function whenKey(date: string | null, time: string | null): string {
  return date ? `${date} ${time ?? ""}` : "~";
}

/**
 * The planned functions in the order they happen, by date and then time, whatever order
 * the host added them in: an engagement dated before the wedding is shown first. Ties keep
 * the editor's order.
 */
export function includedFunctions(draft: InviteDraft): FunctionId[] {
  const key = (id: FunctionId) => whenKey(draft.functions[id].date, draft.functions[id].time);
  return plannedFunctions(draft).sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

/**
 * The function the card itself announces: the occasion's own (the roka for a roka invite),
 * else the wedding, else the first one planned.
 */
export function mainFunction(draft: InviteDraft): FunctionId | null {
  const primary = draftCategory(draft).functions.primary;
  if (draft.functions[primary].included) return primary;
  if (draft.functions.wedding.included) return "wedding";
  return includedFunctions(draft)[0] ?? null;
}

/** Whether the occasion needs a start time, or only a date and a city. */
export function needsTime(draft: InviteDraft): boolean {
  return draftCategory(draft).schedule === "full";
}

/**
 * The time guests see for a function: its start ("HH:mm"), or empty when the occasion has no
 * times or the host chose to keep this one's time off the invitation.
 */
export function shownTime(draft: InviteDraft, kind: FunctionId): string {
  const fn = draft.functions[kind];
  return needsTime(draft) && !fn.hideTime ? fn.time : "";
}

/** The music the invite's design plays before the host picks any: its theme's, else its card's. */
export function designMusic(draft: InviteDraft): Template["music"] {
  const theme = suiteFor({
    suite: draft.suite,
    tradition: draft.tradition.id,
    templateId: draft.templateId,
    category: draft.categoryId,
  });
  return themeMusic(theme) ?? TEMPLATES[draft.templateId].music;
}

/** Designs with their music, kept so the same choice gives the same object to memos. */
const withMusic = new Map<string, Template>();

/** The design with the host's music choice applied. */
export function draftTemplate(draft: InviteDraft): Template {
  const template = TEMPLATES[draft.templateId];
  const own = designMusic(draft);
  const { raga, track } = draft.music;
  // Every design plays the flute song unless the host chose a raga (owner, 2026-11-03).
  // Another raga is played its own way, not with this design's instrument or tempo
  const music =
    track === "flute"
      ? { ...own, clip: FLUTE_URL, loop: true }
      : !raga || raga === own.raga
        ? own
        : { raga };
  if (music === template.music) return template;
  const id = `${template.id}:${JSON.stringify(music)}`;
  let found = withMusic.get(id);
  if (!found) {
    found = { ...template, music };
    withMusic.set(id, found);
  }
  return found;
}

/** The pack this invite follows, if its occasion takes one and the family's faith is its own. */
export function draftTradition(draft: InviteDraft): TraditionPack | null {
  const { id } = draft.tradition;
  if (!id || !allowsTradition(draftCategory(draft))) return null;
  // The packs are Hindu (and Modern): a Sikh, Muslim, Christian or Jain card leaves them aside
  return OTHER_FAITHS.includes(draftFaith(draft)) ? null : TRADITIONS[id];
}

/** Faiths whose wording no Hindu tradition pack gives. */
const OTHER_FAITHS: readonly Faith[] = ["sikh", "muslim", "christian", "jain"];

/** The faith the card's religious wording follows (src/lib/traditions/faith.ts). */
export function draftFaith(draft: InviteDraft): Faith {
  return cardFaith(draft.categoryId, draft.tradition.id, draft.tradition.faith);
}

/** The faith the opening's gods follow, and whether the family chose it. */
const godFaith = (draft: InviteDraft) => ({
  faith: draftFaith(draft),
  chosen: draft.tradition.faith !== null,
});

/** The gods and symbols the opening offers this family (opening/catalog.ts). */
export function draftOpeningGods(draft: InviteDraft): readonly OpeningGod[] {
  const { faith, chosen } = godFaith(draft);
  return openingGods(faith, chosen);
}

/**
 * The opening the guest sees on this theme, as a Scene or as pages: the host's pick, else
 * the design's own where it suits the occasion and the family's faith (opening/catalog.ts).
 */
export function draftOpeningStyle(
  draft: InviteDraft,
  suite: SuiteId,
  scene: boolean,
): OpeningStyle {
  return openingStyle(draft.opening, suite, scene, draft.categoryId, {
    template: draft.templateId,
    faith: draftFaith(draft),
  });
}

/** The opening the design brings when the host hasn't picked one: its theme's or gate's own. */
export function draftOwnOpening(draft: InviteDraft, suite: SuiteId, scene: boolean): OpeningStyle {
  return draftOpeningStyle({ ...draft, opening: { ...draft.opening, style: null } }, suite, scene);
}

/** The god or symbol over the guest's opening, if the occasion and the faith allow it. */
export function draftOpeningGod(draft: InviteDraft): OpeningGod | null {
  return openingGod(draft.opening, draft.categoryId, godFaith(draft));
}

/**
 * The symbols the card's top can take: the pack's own first, then the rest of its faith's
 * (faith.ts). None on a card with no religious lines, or on an occasion without them.
 */
export function symbolOptions(draft: InviteDraft): readonly SymbolId[] {
  const faith = draftFaith(draft);
  if (faith === "none") return [];
  const pack = draftTradition(draft);
  return pack
    ? [...new Set([...pack.symbols.options, ...FAITH_SYMBOLS[faith]])]
    : FAITH_SYMBOLS[faith];
}

/**
 * The sacred symbol on the card: the family's pick, else the pack's own, else the own
 * symbol of a faith the family chose (a Khanda, a cross). A Hindu card without a pack shows
 * none until one is picked, as it always has.
 */
export function draftSymbol(draft: InviteDraft): SymbolId | null {
  const options = symbolOptions(draft);
  const { symbol, faith: chosen } = draft.tradition;
  if (options.length === 0 || symbol === "none") return null;
  if (symbol && options.includes(symbol)) return symbol;
  const pack = draftTradition(draft);
  if (pack) return pack.symbols.default;
  const faith = draftFaith(draft);
  return chosen && faith !== "hindu" ? (options[0] ?? null) : null;
}

/**
 * Wording the tradition gives the card, under the host's own: the invocation as the
 * blessing line, and a wedding's door words. The second language's card writes the
 * invocation in its own way: in English letters for English, else in its script.
 */
export function traditionWording(
  draft: InviteDraft,
  language: CardLanguage = cardLanguages(draft)[0],
): Partial<Record<SlotId, string>> {
  const pack = draftTradition(draft);
  if (!pack) return {};
  const wording: Partial<Record<SlotId, string>> = {};
  const chosen = draft.tradition.invocation;
  const mode =
    chosen === "off" || !isSecondLanguage(draft, language)
      ? chosen
      : language === "en"
        ? "latin"
        : "script";
  // A card in another script than the tradition's (a Gujarati family's Tamil card) writes
  // the invocation and gate words the way that language's own cards do
  const own = language === "en" || sameScript(pack.language, language);
  const local = own ? pack : languagePack(language);
  const invocation = mode === "script" ? local?.invocation : pack.invocation;
  // A family that wants no religious lines gets the occasion's own plain blessing instead
  if (draftFaith(draft) !== "none") {
    wording.blessing = invocation && mode !== "off" ? invocation[mode] : "";
  }
  if (pack.doors && draft.categoryId === "wedding") {
    // A Hindi card's gates say शुभ विवाह; only its English side says Shubh Vivah
    const doors =
      language === "en"
        ? pack.doors.latin
        : (local?.doors?.native ?? cardSamplesDoors(language) ?? pack.doors.native);
    wording.doorLeft = doors[0];
    wording.doorRight = doors[1];
  }
  return wording;
}

/** What the tradition calls the wedding's auspicious time, when it has a name for it. */
export function muhuratName(
  draft: InviteDraft,
  id: FunctionId,
): { native: string; latin: string } | null {
  return id === "wedding" ? (draftTradition(draft)?.muhurat ?? null) : null;
}

/** The pack whose own language this is, for the words that language's cards carry. */
export function languagePack(language: CardLanguage): TraditionPack | null {
  if (language === "en") return null;
  return Object.values(TRADITIONS).find((pack) => pack.language === language) ?? null;
}

function cardSamplesDoors(language: CardLanguage): readonly [string, string] | null {
  if (language === "en") return null;
  const { doorLeft, doorRight } = CARD_SAMPLES[language];
  return doorLeft && doorRight ? [doorLeft, doorRight] : null;
}

/**
 * The card's languages, main first: any of the card languages, whatever the tradition, as
 * the host chose them on the language step.
 */
export function cardLanguages(draft: InviteDraft): [CardLanguage, ...CardLanguage[]] {
  const [first, ...rest] = draft.languages.filter(
    (language, i, all) =>
      (CARD_LANGUAGES as readonly string[]).includes(language) && all.indexOf(language) === i,
  );
  return first ? [first, ...rest.slice(0, 1)] : ["en"];
}

function isSecondLanguage(draft: InviteDraft, language: CardLanguage): boolean {
  const languages = cardLanguages(draft);
  return languages.length === 2 && language === languages[1];
}

/** The local name of a ceremony in this invite's tradition, if it has one. */
export function ceremonyName(
  draft: InviteDraft,
  id: FunctionId,
): { native: string; latin: string } | null {
  return draftTradition(draft)?.ceremonies[id] ?? null;
}

/** The host's words for one of the card's languages; the second repeats the main where empty. */
function hostWording(draft: InviteDraft, language: CardLanguage): Partial<Record<SlotId, string>> {
  if (!isSecondLanguage(draft, language)) return draft.content;
  const translated = Object.entries(draft.translation).filter(([, value]) => value?.trim());
  return { ...draft.content, ...Object.fromEntries(translated) };
}

/**
 * The words the card draws, in one of its languages (the main one unless asked). The
 * host's wording fills the slots; the date and venue come from the main function; anything
 * not written yet shows the design's sample, so the preview always looks finished.
 */
export function draftCopy(
  draft: InviteDraft,
  language: CardLanguage = cardLanguages(draft)[0],
): CardCopy {
  const template = TEMPLATES[draft.templateId];
  const content: Partial<Record<SlotId, string>> = {};
  const words = hostWording(draft, language);
  const second = isSecondLanguage(draft, language);
  const tradition = traditionWording(draft, language);
  // Untyped slots preview in the card's own language: the occasion's and the design's
  // samples are English, so other languages use their own sample wording instead
  const samples = language === "en" ? draftCategory(draft).wording : cardSamples(draft, language);
  // Samples bless the Hindu way (Shri Ganeshaya Namah): a wedding or a puja of another faith,
  // or with no religious lines, starts with its own, as does another faith's festival in an
  // Indian language. A birthday's "Happy birthday" and an English festival greeting stay.
  const faith = draftFaith(draft);
  const chosenWording = faithChoosable(draft.categoryId) && followsFaith(draft.categoryId);
  const ownFaith = faith !== "hindu" && (chosenWording || (faith !== "none" && language !== "en"));
  for (const id of COUPLE_SLOTS) {
    // The tradition's wording in the second language beats the main card's typed words
    const own = second ? draft.translation[id]?.trim() || undefined : draft.content[id];
    const value =
      own ??
      tradition[id] ??
      words[id] ??
      (ownFaith && id === "blessing" ? undefined : samples[id]) ??
      localBlessing(draft, template, id, language);
    if (value !== undefined) content[id] = value;
  }
  if (language !== "en") {
    content.date = formatCardDate(SAMPLE_DATE, language).slice(0, SLOT_RULES.date.maxLength);
    content.venue = samples.venue;
  }
  const main = mainFunction(draft);
  if (main) {
    const fn = draft.functions[main];
    if (fn.date) {
      content.date = formatCardDate(fn.date, language).slice(0, SLOT_RULES.date.maxLength);
    }
    if (fn.venue.trim()) content.venue = fn.venue.slice(0, SLOT_RULES.venue.maxLength);
  }
  // A card led by one name has no second name and nothing to join them
  if (draftPeople(draft) === "one") {
    content.joiner = "";
    content.second = "";
  }
  const copy = toCardCopy(template, content);
  // The invocation belongs on the card even when the design has no blessing line
  const ownBlessing = second
    ? draft.translation.blessing?.trim() || undefined
    : draft.content.blessing;
  const blessing = ownBlessing ?? tradition.blessing ?? (second ? words.blessing : undefined);
  if (blessing !== undefined) copy.blessing = blessing.trim();
  copy.symbol = draftSymbol(draft);
  return copy;
}

/**
 * A design's sample blessing is English and Hindu ("Shri Ganeshaya Namah"), so a card in
 * another language starts with the occasion's own blessing in its script instead (॥ श्री
 * गणेशाय नमः ॥, जय श्री कृष्ण), a card of another faith with that faith's own (Bismillah,
 * Ik Onkar), and a design without a blessing line keeps none unless the faith opens with one.
 */
function localBlessing(
  draft: InviteDraft,
  template: Template,
  id: SlotId,
  language: CardLanguage,
): string | undefined {
  if (id !== "blessing") return undefined;
  const faith = draftFaith(draft);
  if (language === "en" && faith === "hindu") return undefined;
  // A faith that opens with its own invocation (Bismillah on a Nikah card) keeps it even
  // on a design whose sample left the line empty rather than bless the Hindu way
  const invokes = faith !== "hindu" && faith !== "none";
  if (!invokes && !sampleOf(template, "blessing").trim()) return "";
  return cardSuggestions(draft.categoryId, language, "blessing", faith)[0] ?? "";
}

/** The wording a slot starts with: the occasion's, else the design's sample. */
export function sampleOf(template: Template, id: SlotId, category?: Category): string {
  return category?.wording[id] ?? template.slots.find((slot) => slot.id === id)?.sample ?? "";
}

/** A slot's starting wording in the card's main language (the samples are English). */
function languageSample(draft: InviteDraft, template: Template, id: SlotId): string {
  const main = cardLanguages(draft)[0];
  // The field starts where the card does: another faith's blessing is its own
  if (id === "blessing" && draftFaith(draft) !== "hindu") {
    return localBlessing(draft, template, id, main) ?? "";
  }
  return main === "en"
    ? sampleOf(template, id, draftCategory(draft))
    : (cardSamples(draft, main)[id] ?? "");
}

/** The sample wording in a language other than English, for this occasion. */
function cardSamples(
  draft: InviteDraft,
  language: Exclude<CardLanguage, "en">,
): Partial<Record<SlotId, string>> {
  const own = CARD_OCCASION_SAMPLES[draft.categoryId as keyof typeof CARD_OCCASION_SAMPLES];
  return { ...CARD_SAMPLES[language], ...own?.[language] };
}

/** What a couple field holds: the host's words, or the starting wording for optional slots. */
export function coupleValue(draft: InviteDraft, template: Template, id: SlotId): string {
  return (
    draft.content[id] ??
    (SLOT_RULES[id].required
      ? ""
      : (traditionWording(draft)[id] ?? languageSample(draft, template, id)))
  );
}

/**
 * Questions a host can add to the RSVP. Every reply already has room for a note, so the
 * "message" question isn't offered separately.
 */
export const ASKABLE_QUESTIONS = RSVP_QUESTION_IDS.filter((id) => id !== "message");

/**
 * The questions this invite's RSVP asks, in a fixed order. A new invite asks none: the reply
 * itself is enough, and the host ticks food, stay or pickup only if they need them (owner,
 * 2026-11-03). A saved or published invite keeps the questions stored with it.
 */
export function draftQuestions(draft: InviteDraft): RsvpQuestionId[] {
  const chosen: readonly RsvpQuestionId[] = draft.questions ?? [];
  return ASKABLE_QUESTIONS.filter((id) => chosen.includes(id));
}
