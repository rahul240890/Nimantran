import { describe, expect, it } from "vitest";
import {
  ceremonyName,
  cardLanguages,
  coupleValue,
  draftCopy,
  draftOpeningGod,
  draftOpeningGods,
  draftOpeningStyle,
  draftOwnOpening,
  draftSymbol,
  draftTemplate,
  draftTradition,
  functionOrder,
  includedFunctions,
  mainFunction,
  muhuratName,
  plannedFunctions,
  newDraft,
  symbolOptions,
  traditionLanguage,
  withCategory,
  withGalleryChoice,
  withSiteLanguage,
  withTradition as followTradition,
  type InviteDraft,
} from "./draft";
import { FLUTE_URL } from "./music-clip";
import { CATEGORIES } from "@/lib/categories/catalog";
import { TEMPLATES } from "@/lib/templates/catalog";
import type { OpeningGod } from "@/lib/opening/catalog";
import type { Faith } from "@/lib/traditions/faith";
import type { SymbolId } from "@/lib/traditions/schema";
import { draftProblems, parseDraft, stepErrors } from "./draft-checks";

function complete(): InviteDraft {
  const draft = newDraft("rose");
  return {
    ...draft,
    content: { first: "Aditya", second: "Priya" },
    functions: {
      ...draft.functions,
      wedding: {
        ...draft.functions.wedding,
        date: "2027-02-14",
        time: "18:30",
        venue: "Taj Falaknuma, Hyderabad",
      },
    },
  };
}

describe("invite draft", () => {
  it("starts with the wedding planned and nothing else", () => {
    const draft = newDraft();
    expect(mainFunction(draft)).toBe("wedding");
    expect(Object.values(draft.functions).filter((fn) => fn.included)).toHaveLength(1);
  });

  it("fills the card from the host's words and the wedding's date and venue", () => {
    const copy = draftCopy(complete());
    expect(copy.first).toBe("Aditya");
    expect(copy.second).toBe("Priya");
    expect(copy.date).toBe("Sunday, 14 February 2027");
    expect(copy.venue).toBe("Taj Falaknuma, Hyderabad");
    // Untouched lines keep the design's wording
    expect(copy.families).toBe("With joy in their hearts");
  });

  it("shows the design's sample until the host writes something", () => {
    const copy = draftCopy(newDraft("marigold"));
    expect(copy.first).toBe("Aarav");
    expect(copy.date).toBe("Saturday, 12 December 2026");
  });

  it("puts the first planned function on the card when there is no wedding", () => {
    const draft = complete();
    draft.functions.wedding.included = false;
    draft.functions.sangeet = { ...draft.functions.sangeet, included: true, venue: "The Lawns" };
    expect(mainFunction(draft)).toBe("sangeet");
    expect(draftCopy(draft).venue).toBe("The Lawns");
  });

  it("asks for names before leaving the couple step", () => {
    expect(stepErrors(newDraft(), "couple")).toEqual({ first: "required", second: "required" });
    expect(stepErrors(complete(), "couple")).toEqual({});
  });

  it("needs at least one function, each with a date, time and venue", () => {
    const draft = newDraft();
    expect(stepErrors(draft, "functions")).toEqual({
      "wedding.date": "required",
      "wedding.time": "required",
      "wedding.venue": "required",
    });
    draft.functions.wedding.included = false;
    expect(stepErrors(draft, "functions")).toEqual({ functions: "no-functions" });
    expect(stepErrors(complete(), "functions")).toEqual({});
  });

  it("lists the steps still to finish", () => {
    // Photos are optional, even on a theme that paints a photo frame
    expect(draftProblems(newDraft()).map((problem) => problem.step)).toEqual([
      "couple",
      "functions",
    ]);
    expect(draftProblems(complete())).toEqual([]);
    const strict = complete();
    strict.couplePhotos = { layout: "one", ids: [""], strict: true };
    expect(draftProblems(strict)).toEqual([]);
  });

  it("plays the flute song on every design until the host picks a raga", () => {
    const draft = complete();
    draft.suite = "kashi";
    expect(draft.music.track).toBe("flute");
    expect(draftTemplate(draft).music).toEqual({
      raga: "bhairavi",
      lead: "shehnai",
      tempo: 58,
      clip: FLUTE_URL,
      loop: true,
    });
    // Drafts saved before the flute keep the raga their host chose, else take the flute
    const old = { ...draft, music: { raga: "bhupali", playOnOpen: true, clip: null } };
    expect(parseDraft(old)?.music.track).toBe("raga");
    const plain = { ...draft, music: { raga: null, playOnOpen: true, clip: null } };
    expect(parseDraft(plain)?.music.track).toBe("flute");
  });

  it("plays the theme's own music, or the chosen raga its own way", () => {
    const draft = complete();
    draft.suite = "kashi";
    draft.music.track = "raga";
    // Kashi plays Bhairavi on Bismillah Khan's shehnai, slowly
    expect(draftTemplate(draft).music).toEqual({ raga: "bhairavi", lead: "shehnai", tempo: 58 });
    draft.music.raga = "bhairavi";
    expect(draftTemplate(draft).music).toEqual({ raga: "bhairavi", lead: "shehnai", tempo: 58 });
    draft.music.raga = "bhupali";
    expect(draftTemplate(draft).music).toEqual({ raga: "bhupali" });
    // The same choice is the same object, so memos keep it
    expect(draftTemplate(draft)).toBe(draftTemplate(draft));
  });

  it("round-trips through JSON and repairs damaged fields one by one", () => {
    const draft = complete();
    expect(parseDraft(JSON.parse(JSON.stringify(draft)))).toEqual(draft);
    const damaged = parseDraft({
      ...draft,
      templateId: "neon",
      step: 7,
      functions: { ...draft.functions, haldi: { included: "yes", date: "soon" } },
    });
    expect(damaged?.templateId).toBe("marigold");
    expect(damaged?.step).toBe("occasion");
    expect(damaged?.functions.haldi.included).toBe(false);
    expect(damaged?.functions.haldi.date).toBe("");
    expect(damaged?.functions.wedding.venue).toBe("Taj Falaknuma, Hyderabad");
    expect(parseDraft({ version: 2 })).toBeNull();
  });

  it("reopens drafts saved on the old language and extras steps in the new sections", () => {
    expect(parseDraft({ ...complete(), step: "language" })?.step).toBe("couple");
    expect(parseDraft({ ...complete(), step: "extras" })?.step).toBe("photos");
  });

  it("checks the names in their own section and the other lines with the card words", () => {
    const draft = complete();
    draft.content.line = "x".repeat(400);
    expect(stepErrors(draft, "couple")).toEqual({});
    expect(stepErrors(draft, "words")).toEqual({ line: "too-long" });
    draft.content.first = "";
    expect(stepErrors(draft, "couple")).toEqual({ first: "required" });
  });

  it("reads drafts saved before occasions existed as weddings", () => {
    const old: Partial<InviteDraft> = { ...complete(), step: "design" };
    delete old.categoryId;
    const draft = parseDraft(old);
    expect(draft?.categoryId).toBe("wedding");
    expect(draft?.step).toBe("design");
    expect(draft?.functions.roka.included).toBe(false);
    expect(draft?.functions.wedding.venue).toBe("Taj Falaknuma, Hyderabad");
  });

  it("lists the functions by date and then time, whatever order they were added in", () => {
    const base = complete();
    const at = (date: string, time = "") => ({ included: true, date, time });
    const draft: InviteDraft = {
      ...base,
      functions: {
        ...base.functions,
        // The engagement falls before the wedding, as in the owner's report
        engagement: { ...base.functions.engagement, ...at("2027-02-10", "11:00") },
        reception: { ...base.functions.reception, ...at("2027-02-14", "12:00") },
        mehendi: { ...base.functions.mehendi, ...at("2027-02-14") },
        haldi: { ...base.functions.haldi, ...at("") },
      },
    };
    expect(includedFunctions(draft)).toEqual([
      "engagement",
      "mehendi",
      "reception",
      "wedding",
      "haldi",
    ]);
    // The editor's own form keeps its order, so fields don't jump while a date is typed
    expect(plannedFunctions(draft).indexOf("haldi")).toBeLessThan(
      plannedFunctions(draft).indexOf("wedding"),
    );
    // With no dates yet, the usual order of a wedding's functions stands
    const undated: InviteDraft = {
      ...draft,
      functions: Object.fromEntries(
        Object.entries(draft.functions).map(([id, fn]) => [id, { ...fn, date: "", time: "" }]),
      ) as InviteDraft["functions"],
    };
    expect(includedFunctions(undated)).toEqual(plannedFunctions(undated));
  });

  it("plans the occasion's functions and keeps everything already typed", () => {
    const roka = withCategory(complete(), "roka");
    expect(includedFunctions(roka)).toEqual(["roka"]);
    expect(mainFunction(roka)).toBe("roka");
    // The wedding's details survive, ready if the host switches back
    expect(roka.functions.wedding.venue).toBe("Taj Falaknuma, Hyderabad");
    expect(roka.content.first).toBe("Aditya");
    const back = withCategory(roka, "wedding");
    expect(includedFunctions(back)).toEqual(["wedding"]);
    expect(draftCopy(back).venue).toBe("Taj Falaknuma, Hyderabad");
  });

  it("lists the occasion's own functions first", () => {
    const mehendi = withCategory(newDraft(), "mehendi");
    expect(functionOrder(mehendi).suggested).toEqual(["haldi", "mehendi", "sangeet"]);
    expect(functionOrder(mehendi).more).toEqual([
      "roka",
      "engagement",
      "tilak",
      "ganesh-puja",
      "grah-shanti",
      "mandap",
      "mameru",
      "garba",
      "bhoj",
      "baraat",
      "baraat-welcome",
      "wedding",
      "vidaai",
      "reception",
    ]);
    // A save-the-date announces the wedding and nothing else
    expect(functionOrder(withCategory(newDraft(), "save-the-date"))).toEqual({
      suggested: ["wedding"],
      more: [],
    });
  });

  it("uses the occasion's wording until the host writes their own", () => {
    const sangeet = withCategory(complete(), "sangeet");
    expect(draftCopy(sangeet).line).toBe("invite you to an evening of music and dance");
    expect(draftCopy(sangeet).doors).toEqual(["Sangeet", "Sandhya"]);
    const written = { ...sangeet, content: { ...sangeet.content, line: "come and dance" } };
    expect(draftCopy(written).line).toBe("come and dance");
    // A wedding keeps each design's own voice
    expect(draftCopy(complete()).line).toBe(
      "would love you to join them as they begin their life together",
    );
  });

  it("asks a save-the-date for a date and a city, not a time", () => {
    const base = withCategory(complete(), "save-the-date");
    const draft = {
      ...base,
      functions: { ...base.functions, wedding: { ...base.functions.wedding, time: "" } },
    };
    expect(stepErrors(draft, "functions")).toEqual({});
    const wedding = withCategory(draft, "wedding");
    expect(stepErrors(wedding, "functions")).toEqual({ "wedding.time": "required" });
  });

  it("asks no time of a function whose time the host keeps off the invite", () => {
    const base = complete();
    const draft = {
      ...base,
      functions: {
        ...base.functions,
        wedding: { ...base.functions.wedding, time: "", hideTime: true },
      },
    };
    expect(stepErrors(draft, "functions")).toEqual({});
  });

  it("puts the roka's date on a roka card even when the wedding is planned too", () => {
    const base = withCategory(complete(), "roka");
    const draft = {
      ...base,
      functions: {
        ...base.functions,
        roka: {
          ...base.functions.roka,
          date: "2026-11-02",
          time: "11:00",
          venue: "Home, Amritsar",
        },
        wedding: { ...base.functions.wedding, included: true },
      },
    };
    expect(mainFunction(draft)).toBe("roka");
    expect(draftCopy(draft).venue).toBe("Home, Amritsar");
    expect(draftCopy(draft).date).toBe("Monday, 2 November 2026");
  });
});

describe("tradition packs", () => {
  const withTradition = (tradition: Partial<InviteDraft["tradition"]>): InviteDraft => {
    const draft = complete();
    return { ...draft, tradition: { ...draft.tradition, ...tradition } };
  };

  it("draw nothing extra until a tradition is chosen", () => {
    const copy = draftCopy(complete());
    expect(copy.symbol).toBeNull();
    expect(copy.blessing).toBe("");
  });

  it("put the invocation and the pack's symbol on the card", () => {
    const copy = draftCopy(withTradition({ id: "marathi" }));
    expect(copy.blessing).toBe("॥ श्री गणेशाय नमः ॥");
    expect(copy.symbol).toBe("kalash");
    expect(copy.doors).toEqual(["Shubh", "Mangal"]);
    // A Marathi card writes its gates in Marathi
    expect(draftCopy({ ...withTradition({ id: "marathi" }), languages: ["mr"] }).doors).toEqual([
      "शुभ",
      "मंगल",
    ]);
  });

  it("follow the family's choices", () => {
    expect(draftCopy(withTradition({ id: "bengali", invocation: "latin" })).blessing).toBe(
      "Prajapataye Namah",
    );
    expect(draftCopy(withTradition({ id: "bengali", invocation: "off" })).blessing).toBe("");
    expect(draftCopy(withTradition({ id: "tamil", symbol: "none" })).symbol).toBeNull();
    expect(draftCopy(withTradition({ id: "tamil", symbol: "diya" })).symbol).toBe("diya");
    // Every Hindu symbol is offered with a pack; another faith's falls back to the pack's own
    expect(draftCopy(withTradition({ id: "bengali", symbol: "shankh" })).symbol).toBe("shankh");
    expect(draftCopy(withTradition({ id: "bengali", symbol: "cross" })).symbol).toBe("prajapati");
  });

  it("never replace words the family typed", () => {
    const draft = withTradition({ id: "north-hindu" });
    const copy = draftCopy({ ...draft, content: { ...draft.content, blessing: "Om Shanti" } });
    expect(copy.blessing).toBe("Om Shanti");
  });

  it("show no symbol or invocation for Modern", () => {
    const copy = draftCopy(withTradition({ id: "modern" }));
    expect(copy.symbol).toBeNull();
    expect(copy.blessing).toBe("");
  });

  it("list a wedding's regional functions first, in the order they happen", () => {
    const gujarati = withTradition({ id: "gujarati" });
    const { suggested, more } = functionOrder(gujarati);
    expect(suggested).toEqual([
      "ganesh-puja",
      "grah-shanti",
      "mandap",
      "mameru",
      "haldi",
      "mehendi",
      "sangeet",
      "garba",
      "bhoj",
      "baraat",
      "baraat-welcome",
      "wedding",
      "vidaai",
      "reception",
    ]);
    expect(more).toEqual(["roka", "engagement", "tilak"]);
    expect(ceremonyName(gujarati, "baraat")?.latin).toBe("Jaan Prasthan");
    expect(ceremonyName(gujarati, "baraat-welcome")?.latin).toBe("Jaan Aagman");
    // Other occasions keep their own short list
    expect(functionOrder(withCategory(gujarati, "mehendi")).suggested).toEqual([
      "haldi",
      "mehendi",
      "sangeet",
    ]);
  });

  it("read old drafts without a tradition", () => {
    const old: Partial<InviteDraft> = complete();
    delete old.tradition;
    expect(parseDraft(old)?.tradition).toEqual(newDraft().tradition);
    expect(parseDraft({ ...complete(), tradition: { id: "gone", symbol: 4 } })?.tradition.id).toBe(
      null,
    );
  });
});

describe("two-language cards", () => {
  const tamil = (languages: InviteDraft["languages"]): InviteDraft => {
    const draft = complete();
    return {
      ...draft,
      tradition: { ...draft.tradition, id: "tamil" },
      languages,
      content: { first: "ஆதித்யா", second: "பிரியா" },
      translation: { first: "Aditya" },
    };
  };

  it("can be any card language, whatever the tradition", () => {
    expect(cardLanguages(tamil(["ta", "en"]))).toEqual(["ta", "en"]);
    expect(cardLanguages(complete())).toEqual(["en"]);
    expect(cardLanguages({ ...complete(), languages: ["hi", "en"] })).toEqual(["hi", "en"]);
    // A Tamil family can write their card in Marathi, with Gujarati beside it
    expect(cardLanguages({ ...tamil(["mr", "gu"]) })).toEqual(["mr", "gu"]);
    expect(cardLanguages({ ...tamil(["mr", "mr"]) })).toEqual(["mr"]);
  });

  it("write a card in another script than the tradition's in that language's own words", () => {
    const draft = tamil(["gu"]);
    const copy = draftCopy({ ...draft, content: {} });
    // The Gujarati pack's invocation, not the Tamil one in Tamil letters
    expect(copy.blessing).toBe("॥ શ્રી ગણેશાય નમઃ ॥");
    // A Marathi card keeps a Hindi family's Devanagari invocation
    const hindi = { ...draft, tradition: { ...draft.tradition, id: "north-hindu" as const } };
    expect(draftCopy({ ...hindi, languages: ["mr"] }).blessing).toBe("॥ श्री गणेशाय नमः ॥");
  });

  it("draw each language's own words, repeating the main card's where left empty", () => {
    const draft = tamil(["ta", "en"]);
    const main = draftCopy(draft);
    expect(main.first).toBe("ஆதித்யா");
    expect(main.blessing).toBe("ஸ்ரீ விநாயகர் துணை");
    expect(main.date).toBe("ஞாயிறு, 14 பிப்ரவரி 2027");
    const english = draftCopy(draft, "en");
    expect(english.first).toBe("Aditya");
    expect(english.second).toBe("பிரியா");
    expect(english.blessing).toBe("Sri Vinayagar Thunai");
    expect(english.date).toBe("Sunday, 14 February 2027");
    expect(english.symbol).toBe(main.symbol);
  });

  it("write the invocation in script when the second language is the tradition's", () => {
    const draft = {
      ...tamil(["en", "ta"]),
      tradition: { ...tamil([]).tradition, invocation: "latin" as const },
    };
    expect(draftCopy(draft).blessing).toBe("Sri Vinayagar Thunai");
    expect(draftCopy(draft, "ta").blessing).toBe("ஸ்ரீ விநாயகர் துணை");
    const off = { ...draft, tradition: { ...draft.tradition, invocation: "off" as const } };
    expect(draftCopy(off, "ta").blessing).toBe("");
  });

  it("write dates in Marathi", () => {
    const draft = {
      ...complete(),
      tradition: { ...complete().tradition, id: "marathi" as const },
      languages: ["mr" as const],
    };
    expect(draftCopy(draft).date).toBe("रविवार, 14 फेब्रुवारी 2027");
  });

  it("read old drafts as English only", () => {
    const old: Partial<InviteDraft> = complete();
    delete old.languages;
    delete old.translation;
    const draft = parseDraft(old)!;
    expect(draft.languages).toEqual(["en"]);
    expect(draft.translation).toEqual({});
    expect(parseDraft({ ...complete(), languages: ["en", "en"] })?.languages).toEqual(["en"]);
  });
});

describe("the card's language for a new invite", () => {
  it("starts in the site's language until the host chooses or writes anything", () => {
    expect(withSiteLanguage(newDraft(), "gu").languages).toEqual(["gu"]);
    expect(withSiteLanguage(newDraft(), "en").languages).toEqual(["en"]);
    const draft = newDraft();
    expect(withSiteLanguage(draft, "xx")).toBe(draft);
    // Once anything is chosen or written, the card keeps its language
    const touched = { ...newDraft(), updatedAt: 1 };
    expect(withSiteLanguage(touched, "gu")).toBe(touched);
    const named = { ...newDraft(), content: { first: "Aarav" } };
    expect(withSiteLanguage(named, "gu")).toBe(named);
    const marathi = followTradition(newDraft(), "marathi");
    expect(withSiteLanguage(marathi, "gu")).toBe(marathi);
    const two: InviteDraft = { ...newDraft(), languages: ["hi", "en"] };
    expect(withSiteLanguage(two, "gu")).toBe(two);
  });

  it("follows a tradition's own language, else the site's", () => {
    expect(traditionLanguage("marathi", "gu")).toBe("mr");
    expect(traditionLanguage(null, "gu")).toBe("gu");
    expect(traditionLanguage(null)).toBe("en");
    expect(followTradition(newDraft(), "marathi", "gu").languages).toEqual(["mr"]);
    const marathi = followTradition(newDraft(), "marathi", "gu");
    expect(followTradition(marathi, null, "hi").languages).toEqual(["hi"]);
    const choice = { category: null, tradition: null, suite: "classic", template: null } as const;
    expect(withGalleryChoice(newDraft(), choice, "bn").languages).toEqual(["bn"]);
    expect(withGalleryChoice(newDraft(), choice).languages).toEqual(["en"]);
  });
});

describe("muhurat", () => {
  it("names the wedding's auspicious time in the tradition's words", () => {
    const draft = { ...complete(), tradition: { ...complete().tradition, id: "bengali" as const } };
    expect(muhuratName(draft, "wedding")?.native).toBe("শুভ লগ্ন");
    expect(muhuratName(draft, "sangeet")).toBeNull();
    expect(muhuratName(complete(), "wedding")).toBeNull();
  });

  it("keeps end times and reads bad ones as empty", () => {
    const draft = complete();
    const withEnd = {
      ...draft,
      functions: { ...draft.functions, wedding: { ...draft.functions.wedding, endTime: "10:31" } },
    };
    expect(parseDraft(withEnd)?.functions.wedding.endTime).toBe("10:31");
    const bad = {
      ...draft,
      functions: { ...draft.functions, wedding: { ...draft.functions.wedding, endTime: "25:00" } },
    };
    expect(parseDraft(bad)?.functions.wedding.endTime).toBe("");
  });
});

describe("designs that suit the occasion", () => {
  it("drops a wedding theme and card when the occasion becomes a birthday", () => {
    const wedding = { ...newDraft("paithani"), suite: "peshwai-wada" as const };
    const birthday = withCategory(wedding, "birthday");
    expect(birthday.suite).toBeNull();
    expect(birthday.templateId).toBe(CATEGORIES.birthday.templates[0]);
    // A choice that suits the new occasion stays
    const haldi = withCategory({ ...newDraft("marigold"), suite: "kayal" }, "haldi");
    expect(haldi.suite).toBe("kayal");
    expect(haldi.templateId).toBe("marigold");
  });

  it("opens a theme on an occasion it is painted for", () => {
    const draft = withGalleryChoice(newDraft(), {
      category: "party",
      tradition: null,
      suite: "rajwada-bagh",
      template: null,
    });
    expect(draft.categoryId).toBe("wedding");
    expect(draft.suite).toBe("rajwada-bagh");
  });
});

describe("the blessing on a card in another language", () => {
  it("is written in the card's own script, never the design's English sample", () => {
    const draft: InviteDraft = { ...newDraft("scroll", "janmashtami"), languages: ["hi"] };
    // The festival's own greeting, in its script
    expect(draftCopy(draft).blessing).toBe("जय श्री कृष्ण");
  });

  it("follows the family's faith, on an English card too", () => {
    const wedding: InviteDraft = { ...newDraft("scroll"), languages: ["en"] };
    const nikah = { ...wedding, tradition: { ...wedding.tradition, faith: "muslim" as const } };
    expect(draftCopy(nikah).blessing).toBe("Bismillah ir-Rahman ir-Rahim");
    const sikh = {
      ...nikah,
      languages: ["hi" as const],
      tradition: { ...nikah.tradition, faith: "sikh" as const },
    };
    expect(draftCopy(sikh).blessing).toBe("ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ");
    // A Hindu pack's invocation gives way to the family's own faith
    const jain: InviteDraft = {
      ...wedding,
      languages: ["gu"],
      tradition: { ...wedding.tradition, id: "gujarati", faith: "jain" },
    };
    expect(draftCopy(jain).blessing).toBe("॥ ણમો અરિહંતાણં ॥");
    // No religious lines keeps the pack's ceremonies but not its invocation or symbol
    const plain: InviteDraft = {
      ...jain,
      languages: ["en"],
      tradition: { ...jain.tradition, faith: "none" },
    };
    expect(draftTradition(plain)?.id).toBe("gujarati");
    expect(draftCopy(plain).blessing).toBe("Two hearts, one journey");
    expect(draftSymbol(plain)).toBeNull();
  });

  it("keeps an occasion's own greeting where the faith doesn't change it", () => {
    const card = (categoryId: InviteDraft["categoryId"], language: "en" | "hi") => ({
      ...withCategory(newDraft("scroll"), categoryId),
      languages: [language],
    });
    expect(draftCopy(card("birthday", "en")).blessing).toBe("Happy birthday");
    expect(draftCopy(card("anniversary", "en")).blessing).toBe("Years of togetherness");
    expect(draftCopy(card("baisakhi", "en")).blessing).toBe("Vaisakhi diyan lakh lakh vadhaiyan");
    // A party never starts with Ganesha's name; a Hindi Christmas card greets for Christmas
    expect(draftCopy(card("party", "en")).blessing).not.toMatch(/Ganesh/);
    expect(draftCopy(card("christmas", "hi")).blessing).toBe("क्रिसमस की शुभकामनाएँ");
  });

  it("offers each faith its own symbols for the top of the card", () => {
    const wedding = newDraft("scroll");
    const as = (faith: Faith | null, symbol: SymbolId | "none" | null = null): InviteDraft => ({
      ...wedding,
      tradition: { ...wedding.tradition, faith, symbol },
    });
    // A Hindu card without a pack shows none until one is picked, as before
    expect(draftSymbol(as(null))).toBeNull();
    expect(symbolOptions(as(null))).toContain("shri");
    expect(draftSymbol(as(null, "shri"))).toBe("shri");
    // A faith the family chose starts with its own symbol, and never another faith's
    expect(draftSymbol(as("sikh"))).toBe("khanda");
    expect(draftSymbol(as("muslim"))).toBe("chand-tara");
    expect(draftSymbol(as("christian"))).toBe("cross");
    expect(draftSymbol(as("jain"))).toBe("jain");
    expect(draftSymbol(as("muslim", "kalash"))).toBe("chand-tara");
    expect(symbolOptions(as("muslim"))).not.toContain("om");
    expect(draftSymbol(as("sikh", "none"))).toBeNull();
    expect(symbolOptions(as("none"))).toEqual([]);
    // A birthday has no religious lines, so no symbol
    expect(symbolOptions({ ...newDraft("scroll"), categoryId: "birthday" })).toEqual([]);
  });

  it("offers the opening's painted gods only to a Hindu card", () => {
    const wedding = newDraft("scroll");
    const as = (faith: Faith | null, god: OpeningGod | null): InviteDraft => ({
      ...wedding,
      tradition: { ...wedding.tradition, faith },
      opening: { ...wedding.opening, god },
    });
    expect(draftOpeningGod(as(null, "ganesha"))).toBe("ganesha");
    expect(draftOpeningGod(as("muslim", "ganesha"))).toBeNull();
    expect(draftOpeningGod(as("muslim", "bismillah"))).toBe("bismillah");
    expect(draftOpeningGods(as("sikh", null))).toEqual(["khanda", "ik-onkar"]);
    expect(draftOpeningGods(as("none", null))).toEqual([]);
    // Eid offers its own faith's symbols now
    expect(draftOpeningGods({ ...as(null, null), categoryId: "eid" })).toContain("chand-tara");
  });

  it("stays empty on a design without a sample blessing", () => {
    const draft: InviteDraft = { ...newDraft("marigold"), languages: ["gu"] };
    expect(draftCopy(draft).blessing).toBe("");
    // unless the family's faith opens with its own, and the field shows what the card does
    const nikah = { ...draft, tradition: { ...draft.tradition, faith: "muslim" as const } };
    expect(draftCopy(nikah).blessing).not.toBe("");
    expect(coupleValue(nikah, TEMPLATES.marigold, "blessing")).toBe(draftCopy(nikah).blessing);
    const english: InviteDraft = { ...newDraft("scroll"), languages: ["en"] };
    const sikh = { ...english, tradition: { ...english.tradition, faith: "sikh" as const } };
    expect(coupleValue(sikh, TEMPLATES.scroll, "blessing")).toBe("Ik Onkar Satgur Prasad");
  });
});

describe("the opening gate", () => {
  it("keeps the design's own gate apart from the host's pick", () => {
    const draft = newDraft();
    const own = draftOwnOpening(draft, "classic", false);
    expect(draftOpeningStyle(draft, "classic", false)).toBe(own);
    const picked = own === "curtain" ? "fireworks" : "curtain";
    const changed = { ...draft, opening: { ...draft.opening, style: picked } } as InviteDraft;
    expect(draftOpeningStyle(changed, "classic", false)).toBe(picked);
    expect(draftOwnOpening(changed, "classic", false)).toBe(own);
  });

  it("opens another design with its own gate, not the last design's pick", () => {
    const draft = { ...newDraft(), suite: "classic" } as InviteDraft;
    const picked = { ...draft, opening: { ...draft.opening, style: "curtain" } } as InviteDraft;
    const same = { category: null, tradition: null, suite: "classic", template: null } as const;
    expect(withGalleryChoice(picked, same).opening.style).toBe("curtain");
    const other = { ...same, suite: "rajwada-bagh" } as const;
    expect(withGalleryChoice(picked, other).opening.style).toBeNull();
  });
});
