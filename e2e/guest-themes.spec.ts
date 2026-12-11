import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { designOpening } from "../src/lib/opening/catalog";
import { guestCopy } from "../src/content/publish";
import { guestCopy as hiGuestCopy } from "../src/content/hi/publish";
import { blessings } from "../src/lib/suites/blessings";
import { sectionLayouts } from "../src/lib/suites/section-layouts";
import { PHOTO_WORDS } from "../src/lib/templates/photo-words";
import { noOverflow } from "./invite-helpers";

// Best practice too, as the keyboard test on a real guest page checks
const axe = (page: Page) =>
  new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
    "wcag22aa",
    "best-practice",
  ]);

/* The themed guest page below the painted pages (Step 12q), on the sample review page */
// Every painted theme, each with its own guest look (SUITES[id].guest in src/lib/suites/catalog.ts)
const THEMES = [
  "rajwada-bagh",
  "shahi-savari",
  "kayal",
  "noor-bagh",
  "phulkari-haveli",
  "rajbari",
  "peshwai-wada",
  "kutch-toran",
  "gubbara",
  "saath",
  "rooftop",
  "ivory-arch",
  "gulaab",
  "deco-noir",
  "taara",
  "kaagaz",
  "mitti",
  "neel",
  "pichwai",
  "tanjore",
  "kashi",
  "sagar",
  "mysuru",
  "kalamkari",
  "pattachitra",
  "chinar",
  "chai-bagan",
  "sufi-raat",
  "chapel",
  "sakura",
  "vigna",
  "himani",
  "van",
  "riad",
  "palna",
  "deepotsav",
  "jungle-party",
] as const;

for (const suite of THEMES) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`${suite} guest page, ${colorScheme} theme`, () => {
      test.use({ colorScheme, reducedMotion: "reduce" });

      test("walks through the day, and the lamps light themselves", async ({ page }) => {
        // The theme's own page (?dress=0); any other visit draws its own (section-dress.ts)
        await page.goto(`/engine/guest?suite=${suite}&dress=0`);
        const themed = page.locator(".guest-themed");
        await expect(themed).toHaveAttribute("data-suite", suite);
        await expect(page.getByRole("heading", { name: "The celebrations" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Save the date" })).toBeVisible();
        // Each celebration takes its own hour's light
        await expect(page.locator("li.guest-hour[data-mood]")).toHaveCount(3);
        // Laid out in the theme's own mix of layouts
        const layouts = sectionLayouts(suite);
        await expect(page.locator('section[aria-labelledby="guest-save-date"]')).toHaveAttribute(
          "data-layout",
          layouts.date,
        );
        await expect(page.locator("ol:has(> li.guest-hour)")).toHaveAttribute(
          "data-layout",
          layouts.hours,
        );
        await expect(page.locator('section[aria-labelledby="guest-family"]')).toHaveAttribute(
          "data-layout",
          layouts.family,
        );

        // Each section lies on its own painting's colours and the theme's motif
        await expect(page.locator(".guest-wash").first()).toBeAttached();
        await expect(page.locator(".guest-motif").first()).toHaveAttribute("data-motif", /\w+/);

        // No taps to give (owner, 2026-11-07): the lamps light as the guest reaches them,
        // in the theme's own way (blessings.ts)
        const light = guestCopy.themed.lights[blessings(suite).lamp];
        await expect(page.getByRole("button", { name: light.give, exact: true })).toHaveCount(0);
        await page.locator(".guest-lamps").scrollIntoViewIfNeeded();
        await expect(page.locator(".guest-night")).toHaveAttribute("data-lit", "true");
        await expect(page.getByText(light.given)).toBeVisible();

        // A tap on the page doesn't start the music (owner, 2026-11-26): only the way in or
        // the music's own button does
        await page.getByRole("heading", { name: "Save the date" }).click();
        await page.locator("#rsvp").scrollIntoViewIfNeeded();
        await expect(page.getByRole("button", { name: /Pause the music/ })).toHaveCount(0);
        await page
          .getByRole("button", { name: /Play the music/ })
          .last()
          .click();
        await expect(page.getByRole("button", { name: /Pause the music/ }).last()).toBeVisible();

        expect(await noOverflow(page)).toBe(true);
        expect((await axe(page).analyze()).violations).toEqual([]);
      });
    });
  }
}

test("a Hindi card's guest page reads Hindi on an English site", async ({ page }) => {
  await page.goto("/engine/guest?suite=rajwada-bagh&lang=hi&dress=0");
  const themed = page.locator(".guest-themed");
  await expect(themed.getByText("आप सादर आमंत्रित हैं")).toBeVisible();
  await expect(themed.getByText("नवंबर", { exact: true })).toBeVisible();
  await expect(themed.getByRole("heading", { name: "उत्सव" })).toBeVisible();
  for (const english of ["You are invited", "Save the date", "The celebrations", "November"]) {
    await expect(themed.getByText(english, { exact: false })).toHaveCount(0);
  }
  // The words around the card speak the card's language too
  const way = blessings("rajwada-bagh").lamp;
  await page.locator(".guest-lamps").scrollIntoViewIfNeeded();
  await expect(page.getByText(hiGuestCopy.themed.lights[way].given)).toBeVisible();
  await expect(page.getByText(guestCopy.themed.lights[way].given)).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

// Owner, 2026-10-24: a couple with one photo each saw only the first. Owner, 2026-11-11:
// the photos never scroll sideways, and their heading speaks of the couple
test("the welcome shows both photos when the couple gave one each", async ({ page }) => {
  await page.goto("/engine/guest?suite=rajwada-bagh&couple=two&dress=0");
  const welcome = page.locator('section[aria-labelledby="guest-welcome"]');
  await expect(welcome.locator("figure")).toHaveCount(2);
  await expect(welcome.locator("figcaption")).toHaveText(["Arjun", "Sia"]);
  await expect(welcome.getByRole("img", { name: guestCopy.photoAlt(2) })).toBeVisible();
  expect(await noOverflow(page)).toBe(true);
});

// Every photo layout shows the photos down the page, each one fully on screen in turn
for (const suite of ["rajwada-bagh", "shahi-savari", "noor-bagh", "kutch-toran"] as const) {
  test(`${suite}'s photos (${sectionLayouts(suite).photos}) run down the page, never sideways`, async ({
    page,
  }) => {
    await page.goto(`/engine/guest?suite=${suite}&couple=one&dress=0`);
    const section = page.locator('section[aria-labelledby="guest-photos"]');
    await expect(section).toHaveAttribute("data-layout", sectionLayouts(suite).photos);
    await expect(
      section.getByRole("heading", { name: PHOTO_WORDS.en.wedding.title }),
    ).toBeVisible();
    await expect(section.getByText(PHOTO_WORDS.en.wedding.label)).toBeVisible();
    const list = section.locator("ul").first();
    await list.scrollIntoViewIfNeeded();
    // Nothing in the gallery scrolls on its own sideways
    expect(
      await section.evaluate((node) =>
        [node, ...node.querySelectorAll("*")].every(
          (el) => !["auto", "scroll"].includes(getComputedStyle(el).overflowX),
        ),
      ),
    ).toBe(true);
    const photos = section.getByRole("img");
    const count = await photos.count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      await photos.nth(i).scrollIntoViewIfNeeded();
      await expect(photos.nth(i)).toBeInViewport();
    }
    expect(await noOverflow(page)).toBe(true);
    expect((await axe(page).analyze()).violations).toEqual([]);
  });
}

test("the photos' heading follows the occasion and the card's language", async ({ page }) => {
  await page.goto("/engine/guest?suite=rajwada-bagh&couple=one&dress=0&category=anniversary");
  const section = page.locator('section[aria-labelledby="guest-photos"]');
  await expect(section.getByRole("heading", { name: PHOTO_WORDS.en.years.title })).toBeVisible();
  await page.goto("/engine/guest?suite=rajwada-bagh&couple=one&dress=0&lang=hi");
  await expect(section.getByRole("heading", { name: PHOTO_WORDS.hi.wedding.title })).toBeVisible();
});

for (const suite of ["rajwada-bagh", "kayal"] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${suite} as One Scene, ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(`/engine/guest?suite=${suite}&format=scene&photos=2`);
      // A Scene opens at its own gate too, unless the host chose to go straight in
      await expect(page.locator("[data-opening]")).toHaveAttribute(
        "data-opening",
        designOpening(suite, true)!,
      );
      await page.getByRole("button", { name: "Open the invitation" }).click();
      const scene = page.locator("section[data-scene-mood]");
      await expect(page.getByRole("heading", { level: 1, name: /Arjun/ })).toBeVisible();
      // The painting fills the screen like a reel (on the narrowest phones its width sets the height)
      const viewport = page.viewportSize()!;
      const painting = (await scene.locator(".scene-painting").boundingBox())!;
      expect(painting.height).toBeGreaterThan(viewport.height * 0.9);
      // Still with reduced motion: the arrows step through the celebrations
      const slot = page.getByRole("group", { name: "The celebrations, one by one" });
      const first = await slot.innerText();
      await page.getByRole("button", { name: "Next celebration" }).click();
      await expect(slot).not.toHaveText(first);
      // The family's cards come before the celebrations, then each celebration's directions
      const directions = page.getByRole("link", { name: /^Directions:/ });
      for (let i = 0; i < 12 && !(await directions.isVisible()); i++) {
        await page.getByRole("button", { name: "Next celebration" }).click();
      }
      await expect(directions).toBeVisible();
      await expect(page.getByRole("link", { name: "Reply to the invitation" })).toBeVisible();
      // The painting's light follows the celebration in the slot
      const moods = new Set<string | null>([await scene.getAttribute("data-scene-mood")]);
      for (let i = 0; i < 4; i++) {
        await page.getByRole("button", { name: "Next celebration" }).click();
        moods.add(await scene.getAttribute("data-scene-mood"));
      }
      expect(moods.size).toBeGreaterThan(1);
      expect(await noOverflow(page)).toBe(true);
      expect((await axe(page).analyze()).violations).toEqual([]);
    });
  }
}

// Every opening style (Step 12w), with and without a god, in both colour themes
for (const [style, god] of [
  ["palace", "ganesha"],
  ["temple", "om"],
  ["curtain", null],
  ["envelope", "lakshmi-ganesha"],
  ["lotus", "kalash"],
  ["doors", "jagannath"],
] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`the ${style} opening, ${colorScheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(
        `/engine/guest?suite=rajwada-bagh&opening=${style}${god ? `&god=${god}` : ""}`,
      );
      const opening = page.locator(`[data-opening="${style}"]`);
      await expect(opening).toHaveAttribute("data-doorway", "closed");
      await expect(opening.getByRole("heading", { level: 1 })).toContainText("Arjun");
      expect(await noOverflow(page)).toBe(true);
      expect((await axe(page).analyze()).violations).toEqual([]);
      // Opening it brings the pages (at once in still mode)
      await page.getByRole("button", { name: "Open the invitation" }).click();
      await expect(page.locator("[data-story-beat]").first()).toBeVisible();
    });
  }
}

// The thirteen openings added in Step 12y, each in one of the colour themes, with the
// symbols of every faith over some of them
for (const [i, [style, god, faith]] of (
  [
    ["mandap", "ganesha-gold", null],
    ["jharokha", "khanda", "sikh"],
    ["phool", "swastik", null],
    ["scroll", "bismillah", "muslim"],
    ["diyas", "om", null],
    ["rangoli", "shri", null],
    ["peacock", "shrinathji", null],
    ["storybook", "cross", "christian"],
    ["lanterns", "chand-tara", "muslim"],
    ["moonlit", "786", "muslim"],
    ["fireworks", null, null],
    ["balloons", null, null],
    ["gift", "kalash", null],
  ] as const
).entries()) {
  const colorScheme = i % 2 === 0 ? "light" : "dark";
  const suite = ["rajwada-bagh", "kayal", "noor-bagh", "gubbara"][i % 4];
  test(`the ${style} opening, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const chosen = `${god ? `&god=${god}` : ""}${faith ? `&faith=${faith}` : ""}`;
    await page.goto(`/engine/guest?suite=${suite}&opening=${style}${chosen}`);
    const opening = page.locator(`[data-opening="${style}"]`);
    await expect(opening).toHaveAttribute("data-doorway", "closed");
    await expect(opening.getByRole("heading", { level: 1 })).toBeVisible();
    // The faith's own symbol shows whole over the opening, never another faith's
    if (faith && god) await expect(opening.locator(".opening-medallion")).toBeVisible();
    expect(await noOverflow(page)).toBe(true);
    expect((await axe(page).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Open the invitation" }).click();
    await expect(page.locator("[data-story-beat]").first()).toBeVisible();
  });
}

// With motion on, a welcome with the names comes between the opening and the pages
test("the welcome before the pages", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // The page's clock is held, so the welcome waits while it is checked
  await page.clock.install({ time: new Date("2026-10-01T10:00:00+05:30") });
  await page.clock.pauseAt(new Date("2026-10-01T10:00:05+05:30"));
  await page.goto("/engine/guest?suite=rajwada-bagh&opening=palace");
  await page.getByRole("button", { name: "Open the invitation" }).click();
  // It waits a moment for the screen to settle after going full screen, then opens once its
  // paintings have loaded. They load in real time while the page's clock is held, so the
  // clock moves on in small steps until the doors open: a busy machine loads them late
  const doorway = page.locator("[data-doorway]");
  await page.clock.runFor(1000);
  await expect(async () => {
    if ((await doorway.getAttribute("data-doorway")) !== "open") await page.clock.runFor(100);
    await expect(doorway).toHaveAttribute("data-doorway", "open", { timeout: 500 });
  }).toPass({ timeout: 30_000 });
  // At the opening's calmer pace (1500ms x OPENING_PACE 2.2)
  await page.clock.runFor(3500);
  const welcome = page.getByTestId("opening-welcome");
  await expect(welcome).toBeVisible();
  await expect(welcome).toContainText("Arjun");
  await expect(page.getByRole("button", { name: "Continue" })).toBeFocused();
  // It waits on its own while the clock is held, then Continue moves on at once
  await page.clock.runFor(2000);
  await expect(welcome).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(welcome).toHaveCount(0);
  await expect(page.locator("[data-story-beat]").first()).toBeVisible();
});

// Every welcome scene, held still while it is checked, over a few themes in both colours
for (const [i, scene] of (
  [
    "mandala",
    "peacock",
    "sunrise",
    "garden",
    "rangoli",
    "ghat",
    "fireflies",
    "sky-lanterns",
    "kites",
    "waves",
  ] as const
).entries()) {
  const suite = ["rajwada-bagh", "kayal", "noor-bagh", "pichwai"][i % 4];
  test(`the ${scene} welcome, ${i % 2 ? "dark" : "light"} theme`, async ({ page }) => {
    await page.emulateMedia({
      colorScheme: i % 2 ? "dark" : "light",
      reducedMotion: "no-preference",
    });
    // Held up until Continue, so it can be looked at as long as the check takes
    await page.goto(`/engine/guest?suite=${suite}&opening=palace&welcome=${scene}&hold=1`);
    await page.getByRole("button", { name: "Open the invitation" }).click();
    const welcome = page.getByTestId("opening-welcome");
    await expect(welcome).toHaveAttribute("data-welcome", scene, { timeout: 15_000 });
    await expect(welcome).toContainText("Arjun");
    // Once the words have come in
    await page.waitForTimeout(3200);
    expect(await noOverflow(page)).toBe(true);
    expect(
      (await axe(page).include('[data-testid="opening-welcome"]').analyze()).violations,
    ).toEqual([]);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(welcome).toHaveCount(0);
  });
}

// The music waits for the tap that opens the invitation, though the guest's first tap keeps
// the screen on; once the invitation has played to the reply form, it offers to play again,
// from the top, music and all
test("the music starts as the invitation opens, and it opens again at the end", async ({
  page,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const counts = { locks: 0 };
    (window as unknown as { __awake: typeof counts }).__awake = counts;
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          counts.locks += 1;
          return { released: false, release: async () => {} };
        },
      },
    });
  });
  await page.clock.install({ time: new Date("2026-10-01T10:00:00+05:30") });
  await page.goto("/engine/guest?suite=rajwada-bagh&opening=palace");
  const open = page.getByRole("button", { name: "Open the invitation", exact: true });
  await expect(open).toBeVisible();
  // A tap anywhere before the gate leaves the music quiet (owner, 2026-11-26)
  await page.mouse.click(5, 5);
  await page.clock.runFor(2000);
  await expect(page.getByRole("button", { name: /^Pause (the )?music$/ })).toHaveCount(0);
  await open.click();
  await page.clock.runFor(8000);
  await expect(page.getByRole("button", { name: "Pause music" }).first()).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { __awake: { locks: number } }).__awake.locks),
  ).toBeGreaterThan(0);

  // Every page, then the page below moving on by itself to the reply form
  const again = page.locator("[data-tour-controls]").getByRole("button", {
    name: "Watch the invitation again",
  });
  // Two seconds at a time, with a moment of real time between: the tour's smooth scrolls run
  // on the browser's own clock, so racing the page's clock ahead of them leaves the tour
  // reading where a scroll began and taking extra steps (the flute song, unlike the raga,
  // sets no timers of its own to slow the race down)
  for (let i = 0; i < 120 && !(await again.isVisible()); i++) {
    await page.clock.runFor(2000);
    await page.waitForTimeout(100);
  }
  await expect(again).toBeVisible();
  await again.click();
  await page.clock.runFor(1500);
  await expect(page.locator("[data-doorway]")).toHaveAttribute("data-doorway", "open");
  await expect(again).toHaveCount(0);
  // The page's footer offers it too, for a guest who scrolled there themselves
  await expect(
    page.locator("footer").getByRole("button", { name: "Watch the invitation again" }),
  ).toBeAttached();
});
