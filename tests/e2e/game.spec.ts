import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { BOSS_HITS, BOSS_SIZE, FIRE, INK_SIZE } from "../../src/core/game.ts";
import type { Session } from "../../src/core/session.ts";
import { BOSS_PUNCH_FROM_MIDDLE } from "../harness.ts";
import { createFakeBluetooth } from "../fakeBluetooth.ts";
import type { FakeModel } from "../fakeBluetooth.ts";
import { RIGHT_STICK, report, stick } from "../switch2Report.ts";

type Fake = ReturnType<typeof createFakeBluetooth>;
type Controller = ReturnType<Fake["createDevice"]>;
type TestWindow = Window & { __game: Session; __fake: Fake; __controllers: Controller[] };

// R6 to R10 and R13 are numbers of the first delivery (co-op, solo, keys, controllers, lost controller, quick taps).
// The rules of fruit, lives and powers have the numbers of the second one and say so in words.
const SCREENS = "test-results/screens";

/** Only what the tests look at: the level itself has functions and cannot leave the page. */
const look = (page: Page) =>
  page.evaluate(() => {
    const { state, paused, menu } = (window as unknown as TestWindow).__game;
    const { tick, status, cameraX, players, fruits, enemies, barrels, explosions, levelNumber, boss } = state;
    return {
      levelNumber,
      boss: boss && { kind: boss.kind, state: boss.state, hitsLeft: boss.hitsLeft },
      tick,
      status,
      cameraX,
      paused,
      selected: menu?.options[menu.selected],
      fruits: fruits.length,
      mushrooms: enemies.length,
      barrels: barrels.length,
      explosions: explosions.length,
      players: players.map(({ x, y, onGround, lives, charge, finished }) => ({ x, y, onGround, lives, charge, finished })),
    };
  });

const problems = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on("pageerror", (e) => list.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") list.push(m.text());
  });
});
test.afterEach(({ page }) => {
  expect(problems.get(page), "errors in the browser console").toEqual([]);
});

type Language = "fr" | "en" | "es";
const LANGUAGES = ["fr", "en", "es"] as const;
/** Open the page and choose a language. English by default, because most tests read English text. */
async function open(page: Page, language: Language = "en", address = "/") {
  await page.goto(address);
  await page.locator(`#lang-${language}`).click();
}

/** Remember every text that is drawn on the canvas, and where: as a part of its width and height. Too long texts are squeezed: 1 is not at all. */
type Drawn = { words: string; left: number; right: number; y: number; squeeze: number };
const watchTexts = (page: Page) =>
  page.addInitScript(() => {
    const drawn = new Map<string, Drawn>();
    Object.assign(window, { __drawn: drawn });
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      const [words, x, y, maxWidth = Number.POSITIVE_INFINITY] = args;
      const { a, d, e, f } = this.getTransform();
      const { actualBoundingBoxLeft, actualBoundingBoxRight, width: textWidth } = this.measureText(words);
      const squeeze = Math.min(1, maxWidth / textWidth);
      const { width, height } = this.canvas;
      const place = { words, left: (e + a * (x - squeeze * actualBoundingBoxLeft)) / width, right: (e + a * (x + squeeze * actualBoundingBoxRight)) / width, y: (f + d * y) / height, squeeze };
      drawn.set(`${words} ${x} ${e}`, place);
      return fillText.apply(this, args);
    };
  });
const drawnTexts = (page: Page) => page.evaluate(() => [...(window as unknown as { __drawn: Map<string, Drawn> }).__drawn.values()]);
const forgetTexts = (page: Page) => page.evaluate(() => (window as unknown as { __drawn: Map<string, Drawn> }).__drawn.clear());

async function start(page: Page, mode: "solo" | "coop") {
  await page.locator(`#${mode}`).click();
  await expect.poll(async () => (await look(page)).players.every((p) => p.onGround)).toBe(true);
}

/** The start screen is there and no game runs. */
const expectStartScreen = async (page: Page) => {
  await expect(page.locator("#menu")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as Partial<TestWindow>).__game === undefined), "no game").toBe(true);
};
/** Like a hand: down and up for a few steps each. Two faster presses in a row would look like one long press. */
async function tapKey(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key, { delay: 40 });
  await page.waitForTimeout(40);
}
const expectSelected = (page: Page, option: object) => expect.poll(async () => (await look(page)).selected, { intervals: [20] }).toEqual(option);

const moved = (page: Page, player: number, from: number) => expect.poll(async () => Math.abs((await look(page)).players[player]!.x - from));

/** Time stands still, but the picture is still drawn. Not with a pause, because its menu would cover the picture. */
const freeze = (page: Page) =>
  page.evaluate(() => {
    const game = (window as unknown as TestWindow).__game;
    const { advance } = game;
    game.advance = () => advance(0);
    Object.assign(window, { __unfreeze: () => void (game.advance = advance) });
  });
const unfreeze = (page: Page) => page.evaluate(() => (window as unknown as { __unfreeze: () => void }).__unfreeze());

/** Put every player in the arena, with the camera, and wait until the fight starts. Nothing hurts them. Walking there is proved by tests/playthrough.test.ts. */
async function goToTheBoss(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { state } = (window as unknown as TestWindow).__game;
    state.cameraX = state.level.width * 16 - 320;
    const ground = state.level.boss!.y + 16;
    for (const [i, p] of state.players.entries()) Object.assign(p, { x: state.cameraX + 200 - i * 30, y: ground - 14, vx: 0, vy: 0, safeSteps: 100_000 });
  });
  await expect.poll(async () => (await look(page)).boss!.state).not.toBe("waiting");
}
/** The last hits, with the real key of the frenzy. */
async function beatTheBoss(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { boss, players } = (window as unknown as TestWindow).__game.state;
    boss!.hitsLeft = 3;
    players[0]!.charge = 5;
  });
  await page.keyboard.press("KeyH");
  await expect.poll(async () => (await look(page)).status, { intervals: [20] }).toBe("won");
}

/** Change lives, charge or place of a player by hand, so a test starts where its rule starts. */
const set = (page: Page, player: number, values: { x?: number; lives?: number; charge?: number; safeSteps?: number; facing?: 1 | -1 }) =>
  page.evaluate(([i, v]) => void Object.assign((window as unknown as TestWindow).__game.state.players[i]!, v), [player, values] as const);
/** A fruit on the player, normal or special, and a mushroom that stands still `gap` px in front. */
const putFruitOn = (page: Page, player: number, special = false) =>
  page.evaluate(([i, special]) => {
    const { players, fruits } = (window as unknown as TestWindow).__game.state;
    fruits.push({ x: players[i]!.x, y: players[i]!.y, special });
  }, [player, special] as const);
const putMushroom = (page: Page, player: number, gap: number) =>
  page.evaluate(([i, g]) => {
    const { players, enemies } = (window as unknown as TestWindow).__game.state;
    const place = { x: players[i]!.x + 12 + g, y: players[i]!.y };
    enemies.push({ kind: "mushroom", ...place, vx: 0, vy: 0, home: place });
  }, [player, gap] as const);
const removeMushrooms = (page: Page) => page.evaluate(() => void ((window as unknown as TestWindow).__game.state.enemies.length = 0));

/** The story, every cell of the controls table and the hints, with the font size that the browser really uses. */
async function instructionSizes(page: Page): Promise<{ text: string; size: number }[]> {
  const sizes = await page.locator("#menu p, #menu th, #menu td").evaluateAll((parts) =>
    parts.filter((part) => part.textContent!.trim()).map((part) => ({ text: part.textContent!.trim(), size: Number.parseFloat(getComputedStyle(part).fontSize) })),
  );
  expect(sizes.length, "story, table and hints").toBeGreaterThan(25);
  return sizes;
}

/** No scrolling in either direction, and every part of the start screen is completely visible. */
async function expectAllInWindow(page: Page): Promise<void> {
  const menu = page.locator("#menu");
  const sizes = await menu.evaluate((m) => [m.scrollHeight - m.clientHeight, m.scrollWidth - m.clientWidth, document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
  for (const tooMuch of sizes) expect(tooMuch).toBeLessThanOrEqual(0);
  for (const part of await menu.locator("> *").all()) await expect(part).toBeInViewport({ ratio: 1 });
}

test.describe("start screen", () => {
  const STORY: Record<Language, RegExp[]> = {
    en: [/rabbit/i, /gorilla/i, /fruit/i, /trees/i, /turtle/i, /hunter/i, /jump/i, /gather/i, /punch/i, /super/i],
    fr: [/lapin/i, /gorille/i, /fruit/i, /arbres/i, /tortue/i, /chasseur/i, /saut/i, /super/i],
    es: [/conejo/i, /gorila/i, /fruta/i, /árboles/i, /tortuga/i, /cazador/i, /salt/i, /super|súper/i],
  };
  for (const language of LANGUAGES) {
    test(`R17 R21 GIVEN a laptop window of 1280x720 WHEN the page is opened in ${language} THEN the story and all controls fit without scrolling`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await open(page, language);
      const menu = page.locator("#menu");
      await expectAllInWindow(page);
      const words = await menu.innerText();
      for (const word of STORY[language]) expect(words).toMatch(word);
      for (const button of [/\bF\b/, /\bG\b/, /\bH\b/, /\bY\b/, /\bA\b/, /\bB\b/, /\bX\b/, /▶/, /◀/, /▲/, /▼/, /,|\bM\b/, /Joy-Con/, /Pro/]) expect(words).toMatch(button);
      expect(words).not.toMatch(/coin|shift|\brun\b|fox|robot/i);
      await page.screenshot({ path: `${SCREENS}/1-title-${language}-1280x720.png` });
    });
  }

  // 24 px is 18 pt. The two big windows are the ones the user plays in.
  for (const { width, height, smallest } of [
    { width: 1728, height: 967, smallest: 24 },
    { width: 1920, height: 930, smallest: 24 },
    { width: 1280, height: 720, smallest: 18 },
  ]) {
    for (const language of LANGUAGES) {
      test(`R22 GIVEN a window of ${width}x${height} WHEN the page is opened in ${language} THEN the instructions are ${smallest === 24 ? "24 px" : "18 to 24 px"} and fit without scrolling`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, language);
        for (const { text, size } of await instructionSizes(page)) {
          expect(size, text).toBeGreaterThanOrEqual(smallest);
          expect(size, text).toBeLessThanOrEqual(24);
        }
        await expectAllInWindow(page);
        await page.screenshot({ path: `${SCREENS}/19-instructions-${language}-${width}x${height}.png` });
      });
    }
  }

  test("R22 GIVEN windows that get smaller WHEN the page is open THEN the instructions shrink, but never under 18 px", async ({ page }) => {
    await open(page, "fr");
    const sizes: number[] = [];
    for (const [width, height] of [[1728, 967], [1280, 720], [800, 500], [400, 300]]) {
      await page.setViewportSize({ width, height });
      const all = (await instructionSizes(page)).map(({ size }) => size);
      expect(Math.min(...all), `${width}x${height}`).toBeGreaterThanOrEqual(18);
      sizes.push(Math.max(...all));
    }
    expect(sizes[1], "smaller at 1280x720 than in a big window").toBeLessThan(sizes[0]);
    expect(sizes, "never bigger in a smaller window").toEqual([...sizes].sort((a, b) => b - a));
  });

  test("R7 R9 GIVEN the page WHEN opened THEN it offers solo, co-op and connecting a controller", async ({ page }) => {
    await open(page);
    await expect(page.locator("#solo")).toBeVisible();
    await expect(page.locator("#coop")).toBeVisible();
    await expect(page.locator("#connect")).toBeVisible();
    await expect(page.locator("#controllers")).toHaveAttribute("aria-live", /polite|assertive/);
    for (const key of ["A", "D", "W", "F", "G", "H", "Enter"]) await expect(page.locator("body")).toContainText(key);
    await page.screenshot({ path: `${SCREENS}/1-title.png` });
  });

  for (const [mode, players] of [["solo", 1], ["coop", 2]] as const) {
    test(`R8 GIVEN the keyboard only WHEN ${mode} is chosen with Tab and Enter THEN the game starts and is not paused`, async ({ page }) => {
      await open(page);
      await page.locator(`#${mode}`).focus();
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(10);
      const game = await look(page);
      expect(game.paused).toBe(false);
      expect(game.players).toHaveLength(players);
    });
  }
});

test.describe("playing with the keyboard", () => {
  test("R1 R2 R8 GIVEN solo WHEN both key sets are used THEN player 1 walks and jumps", async ({ page }) => {
    await open(page);
    await start(page, "solo");
    const begin = (await look(page)).players[0]!;
    await page.keyboard.down("KeyD");
    await moved(page, 0, begin.x).toBeGreaterThan(20);
    await page.keyboard.up("KeyD");
    await page.keyboard.down("ArrowLeft");
    await expect.poll(async () => (await look(page)).players[0]!.x).toBeLessThan(begin.x + 10);
    await page.keyboard.up("ArrowLeft");
    for (const key of ["KeyW", "ArrowUp"]) {
      await expect.poll(async () => (await look(page)).players[0]!.onGround).toBe(true);
      await page.keyboard.down(key);
      await expect.poll(async () => (await look(page)).players[0]!.onGround, { intervals: [20] }).toBe(false);
      await page.keyboard.up(key);
    }
  });

  test("R7 GIVEN solo WHEN walking right for a while THEN it looks right in the middle of the level", async ({ page }) => {
    await open(page);
    await start(page, "solo");
    await page.keyboard.down("KeyD");
    await expect.poll(async () => (await look(page)).cameraX, { intervals: [20] }).toBeGreaterThan(10);
    await page.screenshot({ path: `${SCREENS}/2-solo.png` });
    await page.keyboard.up("KeyD");
  });

  test("R6 R8 GIVEN co-op WHEN both play at once THEN each key set moves its own player", async ({ page }) => {
    await open(page);
    await start(page, "coop");
    const [one, two] = (await look(page)).players;
    await page.keyboard.down("ArrowRight");
    await moved(page, 1, two!.x).toBeGreaterThan(24);
    expect((await look(page)).players[0]!.x).toBe(one!.x);
    await page.keyboard.down("KeyW");
    await expect.poll(async () => (await look(page)).players[0]!.y, { intervals: [20] }).toBeLessThan(one!.y - 8);
    await page.screenshot({ path: `${SCREENS}/3-coop.png` });
    await page.keyboard.up("ArrowRight");
    await page.keyboard.up("KeyW");
  });

  test("R8 GIVEN a page taller than the window WHEN arrow keys are pressed in the game THEN the page does not scroll", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 300 });
    await open(page);
    await page.addStyleTag({ content: "html, body { height: auto !important; min-height: 3000px !important; overflow: auto !important; }" });
    await start(page, "solo");
    const before = await page.evaluate(() => window.scrollY);
    for (const key of ["ArrowDown", "ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"]) await page.keyboard.press(key);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });

  test("R8 GIVEN a held key WHEN the window loses focus THEN the player stops", async ({ page }) => {
    await open(page);
    await start(page, "solo");
    const { x } = (await look(page)).players[0]!;
    await page.keyboard.down("KeyD");
    await moved(page, 0, x).toBeGreaterThan(5);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.waitForTimeout(500);
    const stopped = await look(page);
    await page.waitForTimeout(300);
    const later = await look(page);
    expect(later.players[0]!.x).toBe(stopped.players[0]!.x);
  });
});

test.describe("fruit, powers and lives with real keys", () => {
  test("R1 R3 R4 R5 GIVEN solo WHEN F, G and H or the keys of player 2 are tapped THEN the rabbit gathers, punches and uses the frenzy", async ({ page }) => {
    await open(page);
    await start(page, "solo");
    await removeMushrooms(page);
    const { fruits } = await look(page);
    for (const [gather, punch, superPower] of [["KeyF", "KeyG", "KeyH"], ["Comma", "Period", "Slash"]] as const) {
      await set(page, 0, { lives: 4, charge: 4, facing: 1 });
      await putFruitOn(page, 0);
      await page.keyboard.press(gather);
      await expect.poll(async () => (await look(page)).players[0]).toMatchObject({ lives: 5, charge: 4 });
      await putFruitOn(page, 0);
      await page.keyboard.press(gather);
      await expect.poll(async () => (await look(page)).players[0]).toMatchObject({ lives: 5, charge: 5 });
      expect((await look(page)).fruits).toBe(fruits);
      await putMushroom(page, 0, 4);
      await page.keyboard.press(punch);
      await expect.poll(async () => (await look(page)).mushrooms).toBe(0);
      if (punch === "KeyG") await page.screenshot({ path: `${SCREENS}/9-punch-and-full-charge.png` });
      for (const gap of [40, 90, 130]) await putMushroom(page, 0, gap);
      await page.keyboard.press(superPower);
      await expect.poll(async () => (await look(page)).mushrooms).toBe(0);
      if (superPower === "KeyH") await page.screenshot({ path: `${SCREENS}/10-frenzy.png` });
      const after = await look(page);
      expect(after.players[0]).toMatchObject({ lives: 5, charge: 0 });
      expect(after.barrels).toBe(0);
    }
  });

  test("R1 R4 GIVEN co-op WHEN player 2 taps , . and / THEN the gorilla gathers, punches and throws a barrel that explodes on mushrooms", async ({ page }) => {
    await open(page);
    await start(page, "coop");
    await removeMushrooms(page);
    await set(page, 1, { charge: 4, facing: 1 });
    await putFruitOn(page, 1);
    await page.keyboard.press("Comma");
    await expect.poll(async () => (await look(page)).players.map((p) => p.charge)).toEqual([0, 5]);
    await putMushroom(page, 1, 4);
    await page.keyboard.press("Period");
    await expect.poll(async () => (await look(page)).mushrooms).toBe(0);
    for (const gap of [84, 100]) await putMushroom(page, 1, gap);
    await page.keyboard.press("Slash");
    await expect.poll(async () => (await look(page)).barrels, { intervals: [10] }).toBe(1);
    await page.screenshot({ path: `${SCREENS}/11-barrel.png` });
    await expect.poll(async () => (await look(page)).explosions, { intervals: [10] }).toBe(1);
    await page.screenshot({ path: `${SCREENS}/12-blast.png` });
    const after = await look(page);
    expect(after.mushrooms).toBe(0);
    expect(after.players.map((p) => [p.lives, p.charge])).toEqual([[5, 0], [5, 0]]);
  });

  test("R23 GIVEN 3 lives WHEN the gather key is pressed on a special fruit THEN two lives are back", async ({ page }) => {
    await open(page);
    await start(page, "solo");
    await removeMushrooms(page);
    const { fruits } = await look(page);
    await set(page, 0, { lives: 3 });
    await putFruitOn(page, 0, true);
    await page.keyboard.press("f");
    await expect.poll(async () => (await look(page)).players[0]!.lives).toBe(5);
    expect((await look(page)).fruits).toBe(fruits);
  });

  test("R2 R3 GIVEN co-op WHEN player 2 goes out and player 1 gathers a fruit THEN player 2 is back with one life", async ({ page }) => {
    await open(page);
    await start(page, "coop");
    await set(page, 1, { lives: 1, x: 120 });
    await putMushroom(page, 1, -6);
    await expect.poll(async () => (await look(page)).players[1]!.lives).toBe(0);
    await removeMushrooms(page);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${SCREENS}/13-player-out.png` });
    expect((await look(page)).status).toBe("playing");
    await putFruitOn(page, 0);
    await page.keyboard.press("KeyF");
    await expect.poll(async () => (await look(page)).players[1]!.lives).toBe(1);
    const { players } = await look(page);
    expect(players[0]).toMatchObject({ lives: 5, charge: 0 });
    expect(Math.abs(players[0]!.x - players[1]!.x)).toBeLessThanOrEqual(16);
    await page.screenshot({ path: `${SCREENS}/14-player-back.png` });
  });

  for (const mode of ["solo", "coop"] as const) {
    test(`R2 GIVEN ${mode} WHEN everybody is out THEN it says game over, and Enter starts the level again`, async ({ page }) => {
      await watchTexts(page);
      const shown = async () => (await drawnTexts(page)).map(({ words }) => words).join(" | ");
      await open(page);
      await start(page, mode);
      expect(await shown()).not.toMatch(/game over/i);
      const before = await look(page);
      await putFruitOn(page, 0);
      await page.keyboard.press("KeyF");
      await expect.poll(async () => (await look(page)).players[0]!.charge).toBe(1);
      for (const i of before.players.keys()) {
        await set(page, i, { lives: 1, safeSteps: 0 });
        await putMushroom(page, i, -10);
      }
      await expect.poll(async () => (await look(page)).status).toBe("lost");
      await page.waitForTimeout(100);
      expect(await shown()).toMatch(/game over/i);
      expect(await shown()).toMatch(/Enter.*try again/i);
      if (mode === "coop") await page.screenshot({ path: `${SCREENS}/15-game-over.png` });
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).status).toBe("playing");
      const fresh = await look(page);
      expect(fresh.paused).toBe(false);
      expect(fresh.players.map((p) => [p.lives, p.charge])).toEqual(before.players.map(() => [5, 0]));
      expect([fresh.fruits, fresh.mushrooms]).toEqual([before.fruits, before.mushrooms]);
      expect(fresh.players[0]!.x).toBeLessThan(64);
    });
  }
});

test.describe("R21 languages", () => {
  const pressed = (page: Page) => page.evaluate(() => [...document.querySelectorAll("[aria-pressed=true]")].map((b) => b.id));
  /** All texts of the page, with the labels for screen readers. Not the names of the languages, which never change. */
  const pageTexts = (page: Page) =>
    page.evaluate(() => {
      const texts = [document.title, ...[...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")!)];
      for (const e of document.querySelectorAll("#connect, #menu h1, #menu p, #solo, #coop, #menu th, #menu td")) texts.push(e.textContent!.trim());
      return texts;
    });
  const expectLanguage = async (page: Page, language: Language) => {
    expect(await pressed(page)).toEqual([`lang-${language}`]);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    const word = { fr: /arbres/, en: /trees/, es: /árboles/ }[language];
    await expect(page.locator("#menu")).toContainText(word);
  };

  for (const locale of ["en-US", "es-ES", "de-DE"]) {
    test(`GIVEN a new visitor with a browser in ${locale} WHEN the page opens THEN it is in French`, async ({ browser }) => {
      const context = await browser.newContext({ locale });
      const page = await context.newPage();
      await page.goto("/");
      await expectLanguage(page, "fr");
      await context.close();
    });
  }

  test("GIVEN the start screen WHEN each language is clicked THEN all texts change at once, and no game starts", async ({ page }) => {
    await page.goto("/");
    const texts = {} as Record<Language, string[]>;
    for (const language of ["es", "en", "fr"] as const) {
      await page.locator(`#lang-${language}`).click();
      await expectLanguage(page, language);
      texts[language] = await pageTexts(page);
      expect(texts[language].every((t) => !/undefined|function|=>|\[object/.test(t))).toBe(true);
    }
    // Only keys, arrows and the same words in two languages may stay the same.
    const names = /Joy-Con|Pro Controller|\b[A-Z]\b|[^\p{L}]/gu;
    texts.en.forEach((english, i) => {
      if (english.replace(names, "") === "") return;
      expect.soft(texts.fr[i], `"${english}" in French`).not.toBe(english);
      expect.soft(texts.es[i], `"${english}" in Spanish`).not.toBe(english);
    });
    expect(new Set([texts.fr[0], texts.en[0], texts.es[0]]).size, "the title of the page").toBe(3);
    await expect(page.locator("#menu")).toBeVisible();
    expect(await page.evaluate(() => "__game" in window && !!(window as unknown as TestWindow).__game)).toBe(false);
  });

  test("GIVEN the keyboard WHEN Enter is pressed on a language THEN only the language changes, and the next game is not paused", async ({ page }) => {
    await page.goto("/");
    await page.locator("#lang-es").focus();
    await page.keyboard.press("Enter");
    await expectLanguage(page, "es");
    await expect(page.locator("#menu")).toBeVisible();
    await page.locator("#solo").focus();
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(10);
    expect((await look(page)).paused).toBe(false);
  });

  test("GIVEN a chosen language WHEN the page is loaded again THEN it is still chosen", async ({ page }) => {
    for (const language of ["es", "en", "fr"] as const) {
      await open(page, language);
      await page.reload();
      await expectLanguage(page, language);
    }
  });

  test("GIVEN a broken value in localStorage WHEN the page is loaded THEN it is in French, without an error", async ({ page }) => {
    await open(page, "es");
    expect(await page.evaluate(() => localStorage.length), "the choice is stored").toBeGreaterThan(0);
    for (const broken of ["", "de", "{", "null", "toString", "__proto__", "FR"]) {
      await page.evaluate((value) => {
        for (const key of Object.keys(localStorage)) localStorage.setItem(key, value);
      }, broken);
      await page.reload();
      await expectLanguage(page, "fr");
    }
  });

  test("GIVEN localStorage is blocked WHEN the page is loaded THEN it is in French, and the language can still be changed and a game started", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Access is denied for this document.", "SecurityError");
        },
      });
    });
    await page.goto("/");
    await expectLanguage(page, "fr");
    await page.locator("#lang-es").click();
    await expectLanguage(page, "es");
    await start(page, "solo");
  });

  test("GIVEN localStorage is full WHEN a language is clicked THEN it changes anyway, without an error", async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      };
    });
    await open(page, "es");
    await expectLanguage(page, "es");
  });

  test("GIVEN a game in each language WHEN a player is out, a boss fights, it is paused, lost and won THEN the picture speaks that language, and every text fits", async ({ page }) => {
    await watchTexts(page);
    const words = {} as Record<Language, string[]>;
    for (const language of LANGUAGES) {
      await open(page, language);
      await start(page, "coop");
      const everything: Drawn[] = [];
      type Change = { lives0?: number; lives1?: number; charge?: number; status?: "playing" | "lost" | "won"; isLastLevel?: boolean; boss?: "hunter" | "turtleBoss" | "oldDragon" };
      /** Returns the texts of this picture. */
      const change = async (values: Change, name: string) => {
        await page.evaluate((v) => {
          const { state } = (window as unknown as TestWindow).__game;
          const [one, two] = state.players;
          Object.assign(one!, { lives: v.lives0 ?? 5, charge: v.charge ?? 0 });
          Object.assign(two!, { lives: v.lives1 ?? 5 });
          state.status = v.status ?? "playing";
          state.isLastLevel = v.isLastLevel ?? false;
          if (v.boss) Object.assign(state.boss!, { kind: v.boss, state: "walking" });
        }, values);
        await page.waitForTimeout(50);
        await forgetTexts(page);
        await page.waitForTimeout(80);
        // "×2" is a part of the special fruit, not a message: it goes off the screen with the fruit.
        const texts = (await drawnTexts(page)).filter(({ words: text }) => text !== "×2");
        everything.push(...texts);
        await page.screenshot({ path: `${SCREENS}/18-${language}-${name}.png` });
        return texts;
      };
      const said = (texts: Drawn[]) => texts.map(({ words: text }) => text).join(" | ");
      const names = { fr: [/chasseur/i, /tortue/i, /vieux dragon/i], en: [/hunter/i, /turtle/i, /old dragon/i], es: [/cazador/i, /tortuga/i, /viejo dragón/i] }[language];
      const before = await change({ lives1: 0, charge: 5 }, "out-and-super");
      for (const name of names) expect(said(before), "no health bar before the fight").not.toMatch(name);
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).paused).toBe(true);
      await change({}, "paused");
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).paused).toBe(false);
      await freeze(page);
      await change({ lives0: 0, lives1: 0, status: "lost" }, "game-over");
      const levelWon = said(await change({ status: "won" }, "level-won"));
      const gameWon = said(await change({ status: "won", isLastLevel: true }, "won"));
      expect(gameWon, "the end of the game is another message than the end of a level").not.toBe(levelWon);
      for (const [i, boss] of (["hunter", "turtleBoss", "oldDragon"] as const).entries()) {
        const fight = await change({ boss }, `fight-${boss}`);
        const name = fight.find(({ words: text }) => names[i]!.test(text));
        expect(name, `B11 the name of the ${boss} in ${language}: ${said(fight)}`).toBeDefined();
        const level = fight.find(({ words: text }) => /1/.test(text) && /n|l/i.test(text))!;
        expect(name!.y, "below the number of the level").toBeGreaterThan(level.y);
        expect(name!.y, "at the top of the screen").toBeLessThan(0.25);
      }
      const drawn = everything;
      for (const { words: text, left, right, y, squeeze } of drawn) {
        expect(squeeze, `"${text}" is squeezed too much to read well`).toBeGreaterThan(0.85);
        expect(left, text).toBeGreaterThan(0);
        expect(right, text).toBeLessThan(1);
        // At the top there are three boxes: a panel on each side and the level in the middle. The panels are 66 of 320 wide, 4 from the edge.
        if (y > 0.25) continue;
        const middle = (left + right) / 2;
        const [from, to] = middle < 1 / 3 ? [4, 70] : middle > 2 / 3 ? [250, 316] : [72, 248];
        expect(left, `"${text}" in its box`).toBeGreaterThanOrEqual(from / 320);
        expect(right, `"${text}" in its box`).toBeLessThanOrEqual(to / 320);
      }
      words[language] = [...new Set(drawn.map(({ words: text }) => text))];
      expect(words[language].join(" | ")).toMatch({ fr: /niveau 1/i, en: /level 1/i, es: /nivel 1/i }[language]);
    }
    for (const language of ["fr", "es"] as const) {
      expect(words[language]).toHaveLength(words.en.length);
      // "SUPER" is the same word in all three.
      expect(words[language].filter((w) => words.en.includes(w) && !/^s[uú]per/i.test(w)), `English in ${language}`).toEqual([]);
    }
  });
});

for (const mode of ["solo", "coop"] as const) {
  test(`R19 GIVEN a ${mode} game WHEN it is played THEN "Level 1" is at the top in the middle, between the panels`, async ({ page }) => {
    await watchTexts(page);
    await open(page);
    await start(page, mode);
    for (const i of mode === "solo" ? [0] : [0, 1]) await set(page, i, { charge: 5 }); // the panels at their biggest
    await page.waitForTimeout(100);
    const place = (await drawnTexts(page)).find(({ words }) => /level 1/i.test(words));
    expect(place, "the text is on the picture").toBeDefined();
    expect(Math.abs((place!.left + place!.right) / 2 - 0.5)).toBeLessThan(0.02);
    expect(place!.y).toBeLessThan(0.2);
    // The panels take less than a quarter of the picture on each side.
    expect(place!.left).toBeGreaterThan(0.25);
    expect(place!.right).toBeLessThan(0.75);
    await page.screenshot({ path: `${SCREENS}/16-level-number-${mode}.png` });
  });
}

test.describe("R17 what the picture shows", () => {
  test("R20 GIVEN co-op WHEN drawn THEN the gorilla is dark red like wine in the level and in the panel, and the rabbit is not", async ({ page }) => {
    await open(page);
    await start(page, "coop");
    const wine = await page.evaluate(() => {
      const game = (window as unknown as TestWindow).__game;
      const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
      /** How many pixels are wine red: dark, and red is by far the strongest. Apart for the panel at the top right and the rest. */
      const count = () => {
        game.advance(0);
        const { width, height } = canvas;
        const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
        const found = { panel: 0, rest: 0 };
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
          if (r < 80 || r > 170 || g > r / 2 || b > r * 0.7) continue;
          const x = (i / 4) % width;
          const y = Math.floor(i / 4 / width);
          found[x > width * 0.75 && y < height * 0.25 ? "panel" : "rest"] += 1;
        }
        return found;
      };
      const both = count();
      game.state.players[1]!.lives = 0;
      const rabbit = count();
      game.state.players[0]!.lives = 0;
      const nobody = count();
      return { panel: both.panel, gorilla: both.rest - rabbit.rest, rabbit: rabbit.rest - nobody.rest };
    });
    expect(wine.panel).toBeGreaterThan(200);
    expect(wine.gorilla).toBeGreaterThan(200);
    expect(wine.rabbit, "the rabbit has far less of this colour").toBeLessThan(wine.gorilla / 4);
  });

  /** Runs inside the page in one go: time stands still, so only what the test changes can change the picture. */
  const pictures = async (page: Page, changes: string) => {
    await open(page);
    await start(page, "coop");
    await freeze(page);
    return page.evaluate((code) => {
      const game = (window as unknown as TestWindow).__game;
      const draw = () => {
        game.advance(0);
        return document.querySelector<HTMLCanvasElement>("#game")!.toDataURL();
      };
      return new Function("state", "draw", code)(game.state, draw) as Record<string, string>;
    }, changes);
  };

  test("GIVEN a game that stands still WHEN lives, charge, barrels or blasts change THEN the picture changes with each of them", async ({ page }) => {
    const shots = await pictures(page, `
      const [one, two] = state.players;
      const shots = { start: draw() };
      for (const [i, p] of state.players.entries()) {
        for (let n = 4; n >= 1; n--) { p.lives = n; shots["lives " + i + n] = draw(); }
        p.lives = 5;
        for (let n = 1; n <= 5; n++) { p.charge = n; shots["charge " + i + n] = draw(); }
        p.charge = 0;
      }
      shots.again = draw();
      state.barrels.push({ x: 100, y: 100, vx: 3, vy: 0 }); shots.barrel = draw(); state.barrels.length = 0;
      state.explosions.push({ x: 100, y: 100, stepsLeft: 12 }); shots.blast = draw(); state.explosions.length = 0;
      return shots;`);
    expect(shots.again).toBe(shots.start);
    const { again, ...rest } = shots;
    expect(new Set(Object.values(rest)).size).toBe(Object.keys(rest).length);
  });

  test("R23 GIVEN a normal and a special fruit at the same place WHEN drawn THEN they look different", async ({ page }) => {
    const shots = await pictures(page, `
      const at = { x: 160, y: 60 };
      state.fruits.length = 0;
      const shots = { none: draw() };
      state.fruits.push({ ...at, special: false }); shots.normal = draw();
      state.fruits[0] = { ...at, special: true }; shots.special = draw();
      return shots;`);
    expect(new Set(Object.values(shots)).size).toBe(3);
    // The same place seen by somebody who plays: the first special fruit of the level.
    await page.evaluate(() => {
      const { state } = (window as unknown as TestWindow).__game;
      state.enemies.length = 0;
      state.fruits.length = 0;
      state.fruits.push(...state.level.fruits);
      const { x } = state.level.fruits.find((f) => f.special)!;
      for (const [i, p] of state.players.entries()) Object.assign(p, { x: x - 70 - i * 14, y: 130 });
      state.cameraX = x - 160;
    });
    await unfreeze(page);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${SCREENS}/20-special-fruit.png` });
  });

  test("GIVEN a player who is out WHEN drawn THEN there is a sign, and they are nowhere in the level", async ({ page }) => {
    const shots = await pictures(page, `
      const two = state.players[1];
      const shots = { in: draw() };
      two.x += 60; shots.moved = draw();
      two.lives = 0; shots.out = draw();
      two.x += 60; shots.outElsewhere = draw();
      return shots;`);
    expect(shots.moved).not.toBe(shots.in);
    expect(shots.out).not.toBe(shots.moved);
    expect(shots.outElsewhere).toBe(shots.out);
  });

  test("GIVEN the safe time WHEN drawn step by step THEN the player flickers: sometimes as normal and sometimes not", async ({ page }) => {
    const shots = await pictures(page, `
      const shots = { normal: draw() };
      for (let n = 1; n <= 90; n++) { state.players[0].safeSteps = n; shots[n] = draw(); }
      return shots;`);
    const { normal, ...safe } = shots;
    const different = Object.values(safe).filter((s) => s !== normal).length;
    expect(different).toBeGreaterThan(20);
    expect(different).toBeLessThan(70);
  });

  /** The code for `pictures` that finds which columns of the level (0 to 319) look different from the start. */
  const CHANGED = `
    const canvas = document.querySelector("#game");
    const pixels = () => { draw(); return canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data; };
    state.enemies.length = state.fruits.length = 0;
    state.cameraX = 0;
    // After a few reads Chrome draws the canvas in another way, with slightly different edges. Get past that first.
    for (let i = 0; i < 5; i++) pixels();
    const before = pixels();
    // The game is scaled by a whole number, with a border around it.
    const scale = Math.floor(Math.min(canvas.width / 320, canvas.height / (state.level.height * 16)));
    const border = Math.floor((canvas.width - 320 * scale) / 2);
    const changed = () => {
      const now = pixels();
      const columns = new Set();
      for (let i = 0; i < now.length; i += 4) {
        if (Math.abs(now[i] - before[i]) + Math.abs(now[i + 1] - before[i + 1]) + Math.abs(now[i + 2] - before[i + 2]) > 12) columns.add(Math.floor((((i / 4) % canvas.width) - border) / scale));
      }
      return JSON.stringify([...columns].sort((a, b) => a - b));
    };`;

  for (const [player, name] of [[0, "rabbit"], [1, "gorilla"]] as const) {
    test(`R25 GIVEN the ${name} WHEN they punch THEN the arm moves step by step, and the fist goes as far as the punch hits, to the side they look at`, async ({ page }) => {
      for (const facing of [1, -1] as const) {
        const shots = await pictures(page, `
          const p = state.players[${player}];
          p.x = 150; p.facing = ${facing};
          ${CHANGED}
          const shots = {};
          for (const n of [12, 10, 7, 4, 2]) { p.punchSteps = n; shots[n] = draw(); shots["columns " + n] = changed(); }
          return shots;`);
        expect(new Set([12, 10, 7, 4, 2].map((n) => shots[n])).size, "every moment looks different").toBe(5);
        // The body is 12 wide from x = 150, and a punch goes 20 further.
        const columns = JSON.parse(shots["columns 7"]!) as number[];
        const front = facing === 1 ? columns.at(-1)! - 162 : 150 - columns[0]!;
        expect(front, "the front of the fist").toBeGreaterThan(17);
        expect(front, "the front of the fist").toBeLessThan(23);
        const behind = facing === 1 ? 150 - columns[0]! : columns.at(-1)! - 162;
        expect(behind, "the fist goes to the side they look at").toBeLessThan(front);
      }
    });
  }

  test("R24 GIVEN the rabbit's super power WHEN drawn THEN it is all over the screen in the middle, and only near the rabbit at the end", async ({ page }) => {
    const shots = await pictures(page, `
      const p = state.players[0];
      p.x = 150;
      ${CHANGED}
      const shots = {};
      let all = [];
      for (let n = 45; n >= 1; n--) { p.frenzySteps = n; shots[n] = changed(); all = all.concat(JSON.parse(shots[n])); }
      shots.all = JSON.stringify([...new Set(all)]);
      return shots;`);
    const all = JSON.parse(shots.all!) as number[];
    for (let part = 0; part < 8; part++) expect(all.filter((x) => x >= part * 40 && x < part * 40 + 40).length, `columns from ${part * 40}`).toBeGreaterThan(20);
    for (const x of JSON.parse(shots[1]!) as number[]) expect(Math.abs(x - 156), "the last moment is at the rabbit").toBeLessThan(60);
  });

  /** A boss at x = 200 in the middle of a fight, alone with the players at the left edge. */
  const BOSS_HERE = `
    const boss = state.boss;
    // The boss of level 1 is the hunter. Another kind stands on the same ground with his own height.
    const feet = boss.y + ${BOSS_SIZE.hunter.height};
    const ground = boss.groundY = feet - ${JSON.stringify(BOSS_SIZE)}[boss.kind].height;
    state.players.forEach((p, i) => { p.x = 10 + i * 14; });
    const as = (values) => { Object.assign(boss, { x: 200, y: ground, facing: -1, safeSteps: 0, landingX: undefined, state: "walking", stepsLeft: 30 }, values); };
    as({});
    ${CHANGED}`;

  // Players must see that he rests, because that is the moment to punch him. The hunter's rest is with his stuck axe.
  for (const [kind, attack] of [["hunter", "jumping"], ["turtleBoss", "throwing"], ["oldDragon", "burning"]] as const) {
    const names = ["walking", "punchWarning", "punching", "superWarning", attack, "resting", "defeated"];
    test(`B11 L2 GIVEN the ${kind} WHEN he walks, warns, attacks, rests, flickers, is hit or is defeated THEN each can be told from the others`, async ({ page }) => {
      const shots = await pictures(page, `
        state.boss.kind = "${kind}";
        ${BOSS_HERE}
        const shots = {};
        const landingX = ${kind === "hunter" ? 90 : "undefined"};
        for (const name of ${JSON.stringify(names)}) {
          as({ state: name, landingX: name === "jumping" ? landingX : name === "resting" && boss.kind === "hunter" ? 212 : undefined }); shots[name] = draw();
        }
        for (let n = ${BOSS_HITS[kind]}; n > 0; n--) { as({ hitsLeft: n }); shots["hits " + n] = draw(); shots["columns " + n] = changed(); }
        as({});
        const normal = pixels();
        /** Not pixel by pixel: Chrome may draw all edges slightly differently, which is less than 1% of the picture. A see-through boss is more than 3%. */
        const isNormal = () => {
          const now = pixels();
          let different = 0;
          for (let i = 0; i < now.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(now[i + c] - normal[i + c]) > 12)) different += 1;
          return different < (now.length / 4) * 0.02;
        };
        let flickers = 0;
        for (let n = 1; n <= 45; n++) { as({ safeSteps: n }); if (!isNormal()) flickers += 1; }
        shots.flickers = String(flickers);
        as({ state: "jumping", y: ground - 60, landingX: 90 }); const mark = JSON.parse(changed());
        shots.mark = String(mark.filter((x) => x >= 80 && x < 130).length);
        return shots;`);
      const states = names.map((name) => shots[name]);
      expect(new Set(states).size, "every state looks different").toBe(states.length);
      const bars = Object.keys(shots).filter((name) => name.startsWith("hits "));
      expect(new Set(bars.map((name) => shots[name])).size, "the health bar shows every hit").toBe(BOSS_HITS[kind]);
      expect(Number(shots.flickers)).toBeGreaterThan(8);
      expect(Number(shots.flickers)).toBeLessThan(40);
      if (kind === "hunter") expect(Number(shots.mark), "the mark of the landing place").toBeGreaterThan(5);
    });
  }

  test("L2 GIVEN the rabbit and the gorilla WHEN they rest, walk, jump, punch or use the frenzy THEN each has its drawing, to both sides", async ({ page }) => {
    const shots = await pictures(page, `
      state.enemies.length = state.fruits.length = 0;
      const shots = {};
      state.players.forEach((p, i) => {
        const at = { x: 150, y: p.y, vx: 0, vy: 0, onGround: true, punchSteps: 0, safeSteps: 0, frenzySteps: 0 };
        for (const facing of [1, -1]) {
          const poses = {
            rest: {}, walking: { vx: 1.5 * facing, x: 157 }, jumping: { vy: -3, y: p.y - 30, onGround: false },
            punching: { punchSteps: 7 }, ...(i === 0 ? { frenzy: { frenzySteps: 20 } } : {}),
          };
          for (const [name, pose] of Object.entries(poses)) {
            Object.assign(p, at, pose, { facing });
            shots[[i, name, facing]] = draw();
          }
          // The legs move on the way: in front of the empty sky, the same place around the player does not always look the same.
          const canvas = document.querySelector("#game");
          const scale = Math.floor(Math.min(canvas.width / 320, canvas.height / (state.level.height * 16)));
          const border = Math.floor((canvas.width - 320 * scale) / 2);
          /** How many pixels around the feet change at most, on 32 px of the way. In the air the legs stand still, so that is only noise. */
          const change = (onGround) => {
            let first, most = 0;
            for (let x = 140; x < 172; x++) {
              Object.assign(p, at, { x, y: 62, facing, vx: 1.5 * facing, onGround }); draw();
              const { data } = canvas.getContext("2d").getImageData(border + (x - 10) * scale, 68 * scale, 32 * scale, 10 * scale);
              first ??= data;
              let pixels = 0;
              for (let n = 0; n < data.length; n += 4) if (Math.abs(data[n] - first[n]) + Math.abs(data[n + 1] - first[n + 1]) + Math.abs(data[n + 2] - first[n + 2]) > 60) pixels += 1;
              most = Math.max(most, pixels);
            }
            return most / scale ** 2;
          };
          shots[[i, "on the ground", facing]] = String(change(true));
          shots[[i, "in the air", facing]] = String(change(false));
        }
        Object.assign(p, at, { x: 10 });
      });
      return shots;`);
    for (const [who, poses] of [[0, ["rest", "walking", "jumping", "punching", "frenzy"]], [1, ["rest", "walking", "jumping", "punching"]]] as const) {
      const pictures = poses.flatMap((pose) => [1, -1].map((facing) => shots[[who, pose, facing].join()]));
      expect(new Set(pictures).size, `player ${who + 1}: every pose, to both sides`).toBe(poses.length * 2);
      for (const facing of [1, -1]) {
        expect(Number(shots[[who, "in the air", facing].join()]), `player ${who + 1}: the picture around the feet is steady`).toBeLessThan(1);
        expect(Number(shots[[who, "on the ground", facing].join()]), `player ${who + 1}: the legs move`).toBeGreaterThan(2);
      }
    }
  });

  test("L3 GIVEN a boss who punches WHEN drawn THEN his fist or claw goes as far as the punch hits, to the side he looks at", async ({ page }) => {
    for (const kind of ["hunter", "turtleBoss", "oldDragon"] as const) {
      const shots = await pictures(page, `
        state.boss.kind = "${kind}";
        ${BOSS_HERE}
        const shots = {};
        for (const facing of [1, -1]) {
          let all = [];
          for (let n = 16; n >= 1; n--) { as({ state: "punching", stepsLeft: n, facing }); all = all.concat(JSON.parse(changed())); }
          // Without the players and without what the other side of him looks like.
          shots[facing] = String(facing === 1 ? Math.max(...all) - boss.x : boss.x - Math.min(...all.filter((x) => x > 60)));
        }
        return shots;`);
      const half = BOSS_SIZE[kind].width / 2;
      for (const reach of [Number(shots[1]) - half, Number(shots[-1]) + half]) {
        expect(reach, `${kind}`).toBeGreaterThan(BOSS_PUNCH_FROM_MIDDLE[kind] - 4);
        expect(reach, `${kind}`).toBeLessThan(BOSS_PUNCH_FROM_MIDDLE[kind] + 4);
      }
    }
  });

  test("B11 GIVEN ink WHEN it flies, is a puddle and is a monster THEN each is seen at its place, and looks different", async ({ page }) => {
    const shots = await pictures(page, `
      state.boss.kind = "turtleBoss";
      ${BOSS_HERE}
      const shots = { none: draw() };
      for (const name of ["flying", "puddle", "monster"]) {
        state.ink = { x: 100, y: feet - ${INK_SIZE}, vx: 0, vy: 0, state: name, stepsLeft: name === "monster" ? 150 : 30 };
        shots[name] = draw();
        shots["columns " + name] = changed();
      }
      return shots;`);
    expect(new Set(["none", "flying", "puddle", "monster"].map((name) => shots[name])).size).toBe(4);
    for (const name of ["flying", "puddle", "monster"]) {
      const columns = (JSON.parse(shots[`columns ${name}`]!) as number[]).filter((x) => x > 60 && x < 170);
      expect(columns.length, `${name} is big enough to see`).toBeGreaterThan(5);
      expect(Math.abs((columns[0]! + columns.at(-1)!) / 2 - 108), `${name} is at its place`).toBeLessThan(10);
    }
  });

  test("GIVEN a player standing still WHEN they punch or use the frenzy THEN it can be seen", async ({ page }) => {
    await open(page);
    await start(page, "solo");
    const same = await page.evaluate(() => {
      const game = (window as unknown as TestWindow).__game;
      Object.assign(game.state, { fruits: [], enemies: [] });
      game.state.players[0]!.charge = 5;
      const draw = () => document.querySelector<HTMLCanvasElement>("#game")!.toDataURL();
      const stepWith = (code?: string) => {
        if (code) window.dispatchEvent(new KeyboardEvent("keydown", { code }));
        game.advance(17);
        if (code) window.dispatchEvent(new KeyboardEvent("keyup", { code }));
        return draw();
      };
      /** The picture of this moment, and the same moment without the punch or the frenzy. */
      const sameWithout = (steps: "punchSteps" | "frenzySteps") => {
        const now = stepWith();
        game.state.players[0]![steps] = 0;
        game.advance(0);
        return now === draw();
      };
      const nothing = sameWithout("punchSteps");
      stepWith("KeyG");
      const punch = sameWithout("punchSteps");
      for (let i = 0; i < 60; i++) game.advance(17);
      game.state.players[0]!.charge = 5;
      stepWith("KeyH");
      return { nothing, punch, frenzy: sameWithout("frenzySteps") };
    });
    expect(same).toEqual({ nothing: true, punch: false, frenzy: false });
  });
});

test("D5 D6 GIVEN the dragon in his arena WHEN he breathes in and when it burns THEN the mark and the flames are drawn where the rules say, to both sides", async ({ page }) => {
  await open(page, "en", "/?level=3");
  await start(page, "coop");
  await goToTheBoss(page);
  await freeze(page);
  for (const facing of [1, -1]) {
    const found = await page.evaluate(({ facing, FIRE, size }) => {
      const game = (window as unknown as TestWindow).__game;
      const { state } = game;
      const boss = state.boss!;
      const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
      const scale = Math.floor(Math.min(canvas.width / 320, canvas.height / (state.level.height * 16)));
      const border = Math.floor((canvas.width - 320 * scale) / 2);
      const feet = boss.groundY + size.height;
      const top = canvas.height - state.level.height * 16 * scale;
      const middle = state.cameraX + 160 - facing * 70;
      Object.assign(boss, { x: middle - size.width / 2, y: boss.groundY, facing, safeSteps: 0, hurtSteps: 0, state: "resting", stepsLeft: 60 });
      state.players.forEach((p, i) => Object.assign(p, { x: middle - facing * (60 + i * 14), safeSteps: 0 }));
      state.fruits.length = state.enemies.length = 0;
      /** The picture of the level, in rows from `from` to `to` px and all its columns. */
      const pixels = (from: number, to: number) => {
        game.advance(0);
        return canvas.getContext("2d")!.getImageData(border, top + from * scale, 320 * scale, (to - from) * scale).data;
      };
      /** Where two pictures differ: columns measured from his middle forwards, and how high above the ground. */
      const compare = (from: number, a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        const columns = new Set<number>();
        let high = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!) <= 40) continue;
          const column = Math.floor(((i / 4) % (320 * scale)) / scale);
          columns.add(Math.round((column + 0.5 + state.cameraX - middle) * facing - 0.5));
          high = Math.max(high, feet - from - Math.floor(i / 4 / (320 * scale)) / scale);
        }
        const inside = [...columns].filter((x) => x >= FIRE.near && x < FIRE.far).length / (FIRE.far - FIRE.near);
        return { near: Math.min(...columns), far: Math.max(...columns), inside, high };
      };
      // The ground below the feet: his shadow is there in both pictures.
      for (let i = 0; i < 5; i++) pixels(feet, feet + 6);
      const ground = pixels(feet, feet + 6);
      Object.assign(boss, { state: "superWarning", stepsLeft: 30 });
      const mark = compare(feet, ground, pixels(feet, feet + 6));
      Object.assign(boss, { state: "resting", stepsLeft: 60 });
      const air = pixels(feet - 48, feet);
      const width = FIRE.far - FIRE.near;
      state.flames = { x: facing === 1 ? middle + FIRE.near : middle - FIRE.far, y: feet - FIRE.height, width, stepsLeft: 90 };
      const flames = compare(feet - 48, air, pixels(feet - 48, feet));
      return { mark, flames };
    }, { facing, FIRE, size: BOSS_SIZE.oldDragon });
    console.log(`D5 D6 ${facing}: ${JSON.stringify(found)}`);
    await page.waitForTimeout(50);
    await page.screenshot({ path: `${SCREENS}/26-flames-${facing}.png` });
    await page.evaluate(() => {
      const { state } = (window as unknown as TestWindow).__game;
      delete state.flames;
      Object.assign(state.boss!, { state: "superWarning", stepsLeft: 30 });
    });
    await page.waitForTimeout(50);
    await page.screenshot({ path: `${SCREENS}/27-fire-warning-${facing}.png` });
    for (const [name, { near, far, inside }] of Object.entries(found)) {
      expect(Math.abs(near - FIRE.near), `${name} starts ${near}px in front of his middle`).toBeLessThanOrEqual(5);
      expect(Math.abs(far - FIRE.far), `${name} ends at ${far}px`).toBeLessThanOrEqual(5);
      expect(inside, `${name} covers the ground`).toBeGreaterThan(0.8);
    }
    expect(found.flames.high, "about as high as they hurt").toBeGreaterThan(FIRE.height - 6);
    expect(found.flames.high, "about as high as they hurt").toBeLessThan(FIRE.height + 10);
  }
});

test.describe("L5 on a big screen", () => {
  // The line with the keys below the game takes some of the height.
  test.use({ viewport: { width: 1728, height: 970 }, deviceScaleFactor: 2 });
  test("GIVEN all levels on 3456 x 1798 WHEN both players use their super powers in the fight THEN one picture takes far less than 16 ms", async ({ page }) => {
    for (const level of [1, 2, 3]) {
      await open(page, "en", `/?level=${level}`);
      await start(page, "coop");
      await goToTheBoss(page);
      const times = await page.evaluate(async () => {
        const game = (window as unknown as TestWindow).__game;
        const { advance } = game;
        const { state } = game;
        const { boss, players, enemies, level } = state;
        const ground = level.boss!.y + 16;
        // As much as there can be at the same time, all on the screen.
        enemies.slice(0, 6).forEach((e, i) => Object.assign(e, { x: state.cameraX + 30 + i * 45, y: 60 }));
        const times: number[] = [];
        const gaps: number[] = [];
        game.advance = () => {};
        const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
        let last = 0;
        for (let n = 90; n >= 1; n--) {
          const now = await new Promise<number>(requestAnimationFrame);
          if (last) gaps.push(now - last);
          last = now;
          players[0]!.frenzySteps = Math.ceil(n / 2);
          players[1]!.punchSteps = (n % 12) + 1;
          state.barrels = [{ x: state.cameraX + 100, y: 40, vx: 3, vy: 0 }];
          state.explosions = [{ x: state.cameraX + 160, y: 90, stepsLeft: (n % 12) + 1 }];
          state.ink = { x: state.cameraX + 60, y: ground - 16, vx: 0, vy: 0, state: "monster", stepsLeft: 200 };
          if (boss!.kind === "oldDragon") state.flames = { x: state.cameraX + 40, y: ground - 16, width: 118, stepsLeft: 180 - n };
          Object.assign(boss!, { state: "superWarning", stepsLeft: (n % 60) + 1, hurtSteps: n % 20 });
          const before = performance.now();
          advance(0);
          times.push(performance.now() - before);
        }
        const middle = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]!;
        return { size: [canvas.width, canvas.height], picture: middle(times), slow: times[Math.floor(times.length * 0.9)]!, gap: middle(gaps) };
      });
      console.log(`level ${level}: ${JSON.stringify(times)}`);
      expect(times.size[0]).toBe(3456);
      expect(times.size[1]).toBeGreaterThanOrEqual(1798);
      expect(times.picture, "half of the pictures are faster than this").toBeLessThan(6);
      expect(times.slow, "9 of 10 pictures are faster than this").toBeLessThan(12);
      expect(times.gap, "the time from one picture on the screen to the next").toBeLessThan(25);
    }
  });
});

test("R5 GIVEN level 1 WHEN a flying turtle and a mushroom are on screen THEN both are in the picture", async ({ page }) => {
  await open(page);
  await start(page, "coop");
  const shots = await page.evaluate(() => {
    const game = (window as unknown as TestWindow).__game;
    const { state } = game;
    const turtle = state.enemies.find((e) => e.kind === "flyingTurtle")!;
    const draw = () => {
      game.advance(0);
      return document.querySelector<HTMLCanvasElement>("#game")!.toDataURL();
    };
    // Look at the place of the turtle. The camera follows the players, so the players go there too.
    for (const [i, p] of state.players.entries()) Object.assign(p, { x: turtle.x - 90 - i * 14, y: 130, safeSteps: 0, lives: 5 });
    state.cameraX = turtle.x - 160;
    const all = draw();
    const { enemies } = state;
    state.enemies = enemies.filter((e) => e !== turtle);
    const withoutTurtle = draw();
    const near = enemies.find((e) => e.kind === "mushroom")!;
    Object.assign(near, { x: turtle.x + 40, y: 130 });
    state.enemies = enemies;
    const mushroomMoved = draw();
    return { turtleSeen: all !== withoutTurtle, mushroomSeen: mushroomMoved !== all, kinds: enemies.map((e) => e.kind) };
  });
  expect(shots).toMatchObject({ turtleSeen: true, mushroomSeen: true });
  expect(shots.kinds.filter((k) => k === "flyingTurtle")).toHaveLength(3);
  await page.screenshot({ path: `${SCREENS}/17-flying-turtle-and-mushroom.png` });
});

test.describe("pause and win", () => {
  for (const mode of ["solo", "coop"] as const) {
    test(`R8 GIVEN ${mode} was started with the mouse WHEN Enter is pressed THEN the game pauses and resumes, it does not start over`, async ({ page }) => {
      await open(page);
      await start(page, mode);
      await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(30);
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).paused).toBe(true);
      const paused = await look(page);
      expect(paused.tick).toBeGreaterThan(30);
      await page.waitForTimeout(300);
      expect((await look(page)).tick).toBe(paused.tick);
      if (mode === "coop") await page.screenshot({ path: `${SCREENS}/4-paused.png` });
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(paused.tick);
      expect((await look(page)).players).toHaveLength(mode === "solo" ? 1 : 2);
    });
  }

  test("D1 B12 GIVEN ?level=3 WHEN co-op starts THEN it is level 3, and when the old dragon is beaten the game is won, and Enter begins again at level 1", async ({ page }) => {
    await watchTexts(page);
    await open(page, "en", "/?level=3");
    await start(page, "coop");
    expect(await look(page)).toMatchObject({ levelNumber: 3, boss: { kind: "oldDragon", state: "waiting", hitsLeft: 20 } });
    expect((await drawnTexts(page)).map(({ words }) => words).join(" | ")).toMatch(/level 3/i);
    await page.screenshot({ path: `${SCREENS}/21-level-3.png` });
    await goToTheBoss(page);
    await page.screenshot({ path: `${SCREENS}/22-old-dragon.png` });
    await beatTheBoss(page);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${SCREENS}/5-won.png` });
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await look(page)).status).toBe("playing");
    const fresh = await look(page);
    expect(fresh.levelNumber).toBe(1);
    expect(fresh.players).toHaveLength(2);
    expect(fresh.players[0]!.x).toBeLessThan(200);
    expect(fresh.players.map((p) => [p.lives, p.charge])).toEqual([[5, 0], [5, 0]]);
    expect(fresh.paused).toBe(false);
  });
});

test("B12 GIVEN an address with a level that does not exist WHEN a game starts THEN it is level 1", async ({ page }) => {
  for (const level of ["4", "0", "-1", "1.5", "two", ""]) {
    await open(page, "en", `/?level=${level}`);
    await start(page, "solo");
    expect((await look(page)).levelNumber, `?level=${level}`).toBe(1);
  }
});

test("B7 GIVEN the hunter in level 1 WHEN he is beaten THEN there is a message, and level 2 starts by itself", async ({ page }) => {
  await watchTexts(page);
  await open(page);
  await start(page, "solo");
  expect((await look(page)).boss).toEqual({ kind: "hunter", state: "waiting", hitsLeft: 10 });
  await goToTheBoss(page);
  await page.screenshot({ path: `${SCREENS}/23-hunter.png` });
  await beatTheBoss(page);
  await page.waitForTimeout(50);
  await forgetTexts(page);
  await page.waitForTimeout(80);
  expect((await drawnTexts(page)).some(({ y }) => y > 0.25 && y < 0.9), "a message in the middle").toBe(true);
  await page.screenshot({ path: `${SCREENS}/24-level-1-won.png` });
  await expect.poll(async () => (await look(page)).levelNumber, { timeout: 12_000 }).toBe(2);
  expect(await look(page)).toMatchObject({ status: "playing", paused: false, players: [{ lives: 5, charge: 0 }] });
});

test.describe("pause menu", () => {
  test("P1 P2 P3 P4 GIVEN the keyboard only WHEN each row is chosen THEN restart, a level and the start screen work, and the next game can have another number of players", async ({ page }) => {
    await open(page, "es");
    await start(page, "coop");
    await page.keyboard.down("KeyD");
    await expect.poll(async () => (await look(page)).players[0]!.x).toBeGreaterThan(80);
    await page.keyboard.up("KeyD");
    await set(page, 0, { lives: 2, charge: 3 });

    await tapKey(page, "Enter");
    await expectSelected(page, { action: "continue" });
    await tapKey(page, "KeyS");
    await expectSelected(page, { action: "restart" });
    await tapKey(page, "KeyF");
    await expect.poll(async () => (await look(page)).paused).toBe(false);
    const fresh = await look(page);
    expect(fresh.levelNumber).toBe(1);
    expect(fresh.players.map((p) => [p.lives, p.charge])).toEqual([[5, 0], [5, 0]]);
    expect(fresh.players[0]!.x).toBeLessThan(64);

    await tapKey(page, "Enter");
    await expectSelected(page, { action: "continue" });
    for (const option of [{ action: "restart" }, { action: "level", level: 1 }, { action: "level", level: 2 }, { action: "level", level: 3 }]) {
      await tapKey(page, "ArrowDown");
      await expectSelected(page, option);
    }
    await tapKey(page, "Comma");
    await expect.poll(async () => (await look(page)).levelNumber).toBe(3);
    expect((await look(page)).paused).toBe(false);

    await tapKey(page, "Enter");
    await expectSelected(page, { action: "continue" });
    await tapKey(page, "KeyW");
    await expectSelected(page, { action: "startScreen" });
    // Enter is held so long that the keyboard repeats it. That must not press a button of the start screen.
    await page.keyboard.down("Enter");
    await expect(page.locator("#menu")).toBeVisible();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.down("Enter");
      await page.waitForTimeout(40);
    }
    await expectStartScreen(page);
    await page.keyboard.up("Enter");
    await page.waitForTimeout(100);
    await expectStartScreen(page);
    await expect(page.locator("html"), "the language stays").toHaveAttribute("lang", "es");
    // The gather keys are for a controller's A. On the keyboard the start screen works as before.
    for (const key of ["KeyF", "Comma"]) await tapKey(page, key);
    await page.waitForTimeout(100);
    await expectStartScreen(page);

    await page.locator("#solo").focus();
    await tapKey(page, "Enter");
    await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(10);
    expect(await look(page)).toMatchObject({ levelNumber: 1, paused: false, players: [{ lives: 5, charge: 0 }] });
    await expect(page.locator("#menu")).toBeHidden();
  });

  test("P7 GIVEN a window of 1280x720 WHEN paused in each language THEN all rows and a hint are on the screen in order, and the selected row can be seen", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await watchTexts(page);
    const rows = {
      fr: [/^continuer/i, /recommencer/i, /niveau 1/i, /niveau 2/i, /niveau 3/i, /accueil|début|départ|menu/i],
      en: [/^(continue|go on)/i, /restart|again/i, /level 1/i, /level 2/i, /level 3/i, /start screen/i],
      es: [/^(continuar|seguir)/i, /reiniciar|empezar|repetir/i, /nivel 1/i, /nivel 2/i, /nivel 3/i, /inicio/i],
    };
    for (const language of LANGUAGES) {
      await open(page, language);
      await start(page, "coop");
      await tapKey(page, "Enter");
      await expectSelected(page, { action: "continue" });
      await page.waitForTimeout(50);
      await forgetTexts(page);
      await page.waitForTimeout(80);
      // Without the texts at the top: "Level 1" is there too.
      const drawn = (await drawnTexts(page)).filter(({ y, words }) => y > 0.12 && words !== "×2").sort((a, b) => a.y - b.y);
      const said = drawn.map(({ words }) => words).join(" | ");
      const places = rows[language].map((row) => drawn.find(({ words }) => row.test(words))?.y);
      expect(places, said).not.toContain(undefined);
      expect(places, "from top to bottom").toEqual([...places].sort((a, b) => a! - b!));
      expect(said, "the hint names the keys").toMatch(/[+−]/);
      for (const { words, left, right, y, squeeze } of drawn) {
        expect(Math.min(left, 1 - right, y, 1 - y), `"${words}" is on the screen`).toBeGreaterThan(0);
        expect(squeeze, `"${words}" is squeezed`).toBeGreaterThan(0.85);
      }
      const pictures = [];
      for (let i = 0; i < rows[language].length; i++) {
        pictures.push(await page.locator("#game").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()));
        if (i === 0 || i === 2) await page.screenshot({ path: `${SCREENS}/25-menu-${language}-${i}.png` });
        const before = (await look(page)).selected;
        await tapKey(page, "ArrowDown");
        await expect.poll(async () => (await look(page)).selected).not.toEqual(before);
        await page.waitForTimeout(40);
      }
      expect(new Set(pictures).size, "every selected row looks different").toBe(rows[language].length);
    }
  });
});

test.describe("P6 the screen stays awake", () => {
  type Wake = { requests: number; active: number; answer: "yes" | "no"; delay: number };
  /** A fake navigator.wakeLock that counts. Like the real one, it lets go by itself when the page is hidden. */
  const fakeWakeLock = (page: Page, answer: Wake["answer"] = "yes") =>
    page.addInitScript((answer) => {
      const wake: Wake = { requests: 0, active: 0, answer, delay: 0 };
      const locks = new Set<{ release(): Promise<void> }>();
      let hidden = false;
      class Lock extends EventTarget {
        type = "screen";
        released = false;
        async release() {
          if (this.released) return;
          this.released = true;
          wake.active -= 1;
          locks.delete(this);
          this.dispatchEvent(new Event("release"));
        }
      }
      const request = async (type = "screen") => {
        wake.requests += 1;
        if (type !== "screen") throw new TypeError(`unknown type ${type}`);
        if (wake.delay) await new Promise((done) => setTimeout(done, wake.delay));
        if (wake.answer === "no" || hidden) throw new DOMException("Not now.", "NotAllowedError");
        const lock = new Lock();
        wake.active += 1;
        locks.add(lock);
        return lock;
      };
      Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
      Object.defineProperty(document, "visibilityState", { get: () => (hidden ? "hidden" : "visible"), configurable: true });
      Object.defineProperty(document, "hidden", { get: () => hidden, configurable: true });
      const setHidden = (value: boolean) => {
        hidden = value;
        if (value) for (const lock of [...locks]) void lock.release();
        document.dispatchEvent(new Event("visibilitychange"));
      };
      Object.assign(window, { __wake: wake, __setHidden: setHidden });
    }, answer);
  const wake = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { __wake: Wake }).__wake }));
  const setHidden = (page: Page, hidden: boolean) => page.evaluate((h) => (window as unknown as { __setHidden: (h: boolean) => void }).__setHidden(h), hidden);
  const expectActive = (page: Page, active: number) => expect.poll(async () => (await wake(page)).active).toBe(active);

  test("GIVEN a browser with a wake lock WHEN playing, pausing, hiding the page and going back THEN there is one lock while the game is played, and none otherwise", async ({ page }) => {
    await fakeWakeLock(page);
    await open(page);
    expect((await wake(page)).requests, "nothing on the start screen").toBe(0);
    await start(page, "solo");
    await expectActive(page, 1);
    await page.waitForTimeout(400);
    expect((await wake(page)).requests, "not asked on every frame").toBe(1);

    await tapKey(page, "Enter");
    await expectActive(page, 0);
    await setHidden(page, true);
    await setHidden(page, false);
    await page.waitForTimeout(150);
    expect((await wake(page)).active, "not in the pause, also when the page comes back").toBe(0);
    await tapKey(page, "Enter");
    await expectActive(page, 1);

    await setHidden(page, true);
    await expectActive(page, 0);
    const before = (await wake(page)).requests;
    await page.waitForTimeout(150);
    expect((await wake(page)).requests, "not asked while hidden").toBe(before);
    await setHidden(page, false);
    await expectActive(page, 1);

    // The answer of the browser comes after the next pause.
    await tapKey(page, "Enter");
    await expectActive(page, 0);
    await page.evaluate(() => void ((window as unknown as { __wake: Wake }).__wake.delay = 200));
    await tapKey(page, "Enter");
    await expect.poll(async () => (await look(page)).paused).toBe(false);
    await tapKey(page, "Enter");
    await expect.poll(async () => (await look(page)).paused).toBe(true);
    await page.waitForTimeout(400);
    expect((await wake(page)).active, "a late answer does not keep the screen awake in the pause").toBe(0);

    await page.evaluate(() => void ((window as unknown as { __wake: Wake }).__wake.delay = 0));
    await tapKey(page, "Enter");
    await expectActive(page, 1);
    await tapKey(page, "Enter");
    await expectSelected(page, { action: "continue" });
    await tapKey(page, "ArrowUp");
    await expectSelected(page, { action: "startScreen" });
    await tapKey(page, "Enter");
    await expect(page.locator("#menu")).toBeVisible();
    await expectActive(page, 0);
  });

  test("GIVEN a browser that refuses or has no wake lock WHEN playing THEN the game runs without an error, and it is not asked again on every frame", async ({ page }) => {
    await fakeWakeLock(page, "no");
    await open(page);
    await start(page, "solo");
    await page.waitForTimeout(400);
    expect((await wake(page)).requests).toBe(1);
    await tapKey(page, "Enter");
    await expect.poll(async () => (await look(page)).paused).toBe(true);
    await page.addInitScript(() => Object.defineProperty(navigator, "wakeLock", { value: undefined, configurable: true }));
    await open(page);
    await start(page, "solo");
    await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(20);
    await tapKey(page, "Enter");
    await expect.poll(async () => (await look(page)).paused).toBe(true);
  });
});

test.describe("controllers", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(`(() => {
      const fake = (${createFakeBluetooth.toString()})();
      window.__fake = fake;
      window.__controllers = [];
      Object.defineProperty(navigator, "bluetooth", { value: fake.bluetooth, configurable: true });
    })()`);
    await open(page);
  });

  /** Click the page's button, and choose this device in the picker. */
  const connect = async (page: Page, model: FakeModel) => {
    await page.evaluate((m) => {
      const { __fake, __controllers } = window as unknown as TestWindow;
      const controller = __fake.createDevice(m);
      __controllers.push(controller);
      __fake.picks.push(controller);
    }, model);
    await page.locator("#connect").click();
  };
  const send = (page: Page, index: number, buttons: number[]) =>
    page.evaluate(([i, bytes]) => (window as unknown as TestWindow).__controllers[i as number]!.send(bytes as number[]), [index, [...report({ buttons })]] as const);
  /** The stick of a right Joy-Con that is held sideways, as the player sees it. */
  const pushStick = (page: Page, index: number, way: "up" | "down" | "left" | "right" | "rest") => {
    const [x, y] = { up: [1000, 2048], down: [3100, 2048], left: [2048, 1000], right: [2048, 3100], rest: [2048, 2048] }[way] as [number, number];
    return page.evaluate(([i, bytes]) => (window as unknown as TestWindow).__controllers[i as number]!.send(bytes as number[]), [index, [...report({ [RIGHT_STICK]: stick(x, y) })]] as const);
  };
  const drop = (page: Page, index: number) => page.evaluate((i) => (window as unknown as TestWindow).__controllers[i]!.drop(), index);
  const lightOf = (page: Page, index: number) => page.evaluate((i) => (window as unknown as TestWindow).__controllers[i]!.log.writes[0]?.[8], index);

  const RIGHT = [0, 0, 0x04];
  const PLUS = [0, 0x02, 0];
  const NOTHING = [0, 0, 0];

  test("R9 GIVEN two controllers WHEN connected from the page THEN the page names them, their lights differ and each moves its player", async ({ page }) => {
    await connect(page, "pro");
    await expect(page.locator("#controllers")).toContainText(/1/);
    await connect(page, "pro");
    await expect(page.locator("#controllers")).toContainText(/2/);
    await expect.poll(() => lightOf(page, 0)).toBe(0x01);
    await expect.poll(() => lightOf(page, 1)).toBe(0x03);
    await page.screenshot({ path: `${SCREENS}/6-controllers.png` });
    await start(page, "coop");
    const [one, two] = (await look(page)).players;
    await send(page, 1, RIGHT);
    await moved(page, 1, two!.x).toBeGreaterThan(20);
    expect((await look(page)).players[0]!.x).toBe(one!.x);
    await send(page, 1, NOTHING);
    await send(page, 0, RIGHT);
    await moved(page, 0, one!.x).toBeGreaterThan(10);
  });

  for (const [model, buttons] of [
    ["joycon-right", { jump: [0x01, 0, 0], gather: [0x08, 0, 0], punch: [0x04, 0, 0], superPower: [0x02, 0, 0], start: [0, 0x02, 0] }],
    ["joycon-left", { jump: [0, 0, 0x04], gather: [0, 0, 0x08], punch: [0, 0, 0x02], superPower: [0, 0, 0x01], start: [0, 0x01, 0] }],
  ] as const) {
    test(`R1 R2 GIVEN a ${model} WHEN its buttons are tapped THEN the player jumps, gathers, punches, uses the super power, and starts again after game over`, async ({ page }) => {
      const tap = async (bytes: readonly number[]) => {
        await send(page, 0, [...bytes]);
        await send(page, 0, NOTHING);
      };
      await connect(page, model);
      await expect(page.locator("#controllers")).toContainText(/connected/);
      await start(page, "solo");
      await removeMushrooms(page);
      await set(page, 0, { charge: 4 });
      await putFruitOn(page, 0);
      await tap(buttons.gather);
      await expect.poll(async () => (await look(page)).players[0]!.charge).toBe(5);
      await putMushroom(page, 0, 4);
      await tap(buttons.punch);
      await expect.poll(async () => (await look(page)).mushrooms).toBe(0);
      await putMushroom(page, 0, 100);
      await tap(buttons.superPower);
      await expect.poll(async () => (await look(page)).mushrooms).toBe(0);
      expect((await look(page)).players[0]!.charge).toBe(0);
      await send(page, 0, [...buttons.jump]);
      await expect.poll(async () => (await look(page)).players[0]!.onGround, { intervals: [20] }).toBe(false);
      await send(page, 0, NOTHING);
      await expect.poll(async () => (await look(page)).players[0]!.onGround).toBe(true);
      await set(page, 0, { lives: 1 });
      await putMushroom(page, 0, -6);
      await expect.poll(async () => (await look(page)).status).toBe("lost");
      await tap(buttons.start);
      await expect.poll(async () => (await look(page)).status).toBe("playing");
      expect(await look(page)).toMatchObject({ paused: false, players: [{ lives: 5, charge: 0 }] });
    });
  }

  test("R10 GIVEN a controller in use WHEN it drops THEN the game pauses, the page says so, and it can be connected again and play on", async ({ page }) => {
    await connect(page, "pro");
    await expect(page.locator("#controllers")).toContainText(/1/);
    const connectedText = await page.locator("#controllers").textContent();
    await start(page, "solo");
    await send(page, 0, RIGHT);
    await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(5);
    await drop(page, 0);
    await expect.poll(async () => (await look(page)).paused).toBe(true);
    await expect(page.locator("#controllers")).not.toHaveText(connectedText!);
    await page.screenshot({ path: `${SCREENS}/7-disconnected.png` });
    await connect(page, "pro");
    await expect.poll(() => lightOf(page, 1)).toBe(0x01);
    await send(page, 1, PLUS);
    await expect.poll(async () => (await look(page)).paused).toBe(false);
    await send(page, 1, NOTHING);
    const { x } = (await look(page)).players[0]!;
    await send(page, 1, RIGHT);
    await moved(page, 0, x).toBeGreaterThan(5);
  });

  test("P5 P3 GIVEN a Joy-Con only WHEN it chooses on the start screen and in the menu THEN it starts a game for 2, comes back without starting one by itself, and starts a game for 1", async ({ page }) => {
    const A = [0x08, 0, 0];
    await connect(page, "joycon-right");
    await expect(page.locator("#controllers")).toContainText(/connected/);
    const push = async (way: "up" | "down" | "left" | "right") => {
      await pushStick(page, 0, way);
      await page.waitForTimeout(60);
      await pushStick(page, 0, "rest");
      await page.waitForTimeout(60);
    };
    await push("right");
    await expect(page.locator("#coop")).toBeFocused();
    await push("left");
    await expect(page.locator("#solo")).toBeFocused();
    await push("right");
    await send(page, 0, A);
    await expect.poll(() => page.evaluate(() => !!(window as unknown as Partial<TestWindow>).__game)).toBe(true);
    await send(page, 0, NOTHING);
    await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(20);
    expect(await look(page)).toMatchObject({ paused: false, players: [{ lives: 5 }, { lives: 5 }] });

    await send(page, 0, PLUS);
    await expectSelected(page, { action: "continue" });
    await send(page, 0, NOTHING);
    await page.waitForTimeout(60);
    await push("up");
    await expectSelected(page, { action: "startScreen" });
    await send(page, 0, A);
    await expect(page.locator("#menu")).toBeVisible();
    await page.waitForTimeout(300);
    await expectStartScreen(page); // A is still held
    await send(page, 0, NOTHING);
    await page.waitForTimeout(100);
    await expectStartScreen(page);

    await push("right");
    await push("left");
    await expect(page.locator("#solo")).toBeFocused();
    await send(page, 0, PLUS);
    await expect.poll(() => page.evaluate(() => !!(window as unknown as Partial<TestWindow>).__game)).toBe(true);
    await page.waitForTimeout(200);
    expect(await look(page), "+ is still held, and does not pause").toMatchObject({ paused: false, players: [{ lives: 5 }] });
    expect((await look(page)).players).toHaveLength(1);
  });

  test("P5 GIVEN a controller and neither choice has the focus WHEN A is pressed THEN a game for 1 player starts", async ({ page }) => {
    await connect(page, "pro"); // the click on the button took the focus
    await expect(page.locator("#controllers")).toContainText(/connected/);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await send(page, 0, [0x08, 0, 0]);
    await expect.poll(() => page.evaluate(() => (window as unknown as Partial<TestWindow>).__game?.state.players.length)).toBe(1);
  });

  for (const [end, choose, message] of [
    ["works", (page: Page) => connect(page, "pro"), /Pro Controller 2 connected/],
    ["fails", (page: Page) => connect(page, "headphones"), /not a Switch 2 controller/],
    ["is cancelled", (page: Page) => page.locator("#connect").click(), /No controller picked/],
  ] as const) {
    test(`R9 GIVEN a game WHEN "Connect controller" is clicked and it ${end} THEN the game is paused until Enter, which does not open the picker again`, async ({ page }) => {
      await start(page, "solo");
      expect((await look(page)).paused).toBe(false);
      await choose(page);
      await expect(page.locator("#controllers")).toContainText(message);
      const { paused, tick } = await look(page);
      expect(paused).toBe(true);
      await page.waitForTimeout(300);
      expect(await look(page)).toMatchObject({ paused: true, tick });
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(tick);
      expect((await look(page)).paused).toBe(false);
      expect(await page.evaluate(() => (window as unknown as TestWindow).__fake.requests.length)).toBe(1);
    });
  }

  test("R9 GIVEN the start screen WHEN a controller is connected and a game starts THEN it is not paused", async ({ page }) => {
    await connect(page, "pro");
    await expect(page.locator("#controllers")).toContainText(/connected/);
    await start(page, "solo");
    expect((await look(page)).paused).toBe(false);
  });

  test("R9 GIVEN headphones are chosen WHEN connecting THEN the page explains it", async ({ page }) => {
    await connect(page, "headphones");
    await expect(page.locator("#controllers")).toContainText(/controller/i);
    await expect(page.locator("#controllers")).not.toContainText(/UUID|GATT|undefined/);
    await page.screenshot({ path: `${SCREENS}/8-wrong-device.png` });
  });

  test("R21 GIVEN a message about a controller WHEN another language is clicked THEN the message changes too", async ({ page }) => {
    const message = page.locator("#controllers");
    for (const choose of [() => connect(page, "headphones"), () => page.locator("#connect").click(), () => connect(page, "pro")]) {
      await page.locator("#lang-en").click();
      const before = await message.textContent();
      await choose();
      await expect(message).not.toHaveText(before || "-");
      await expect(message).toContainText(/not a Switch 2 controller|No controller picked|connected/);
      const texts = new Set([await message.textContent()]);
      for (const language of ["fr", "es"] as const) {
        await page.locator(`#lang-${language}`).click();
        texts.add(await message.textContent());
      }
      expect(texts.size, [...texts].join(" | ")).toBe(3);
    }
    await drop(page, 1);
    await expect(message).toContainText(/1/);
    await expect(message).not.toContainText(/disconnected/);
  });

  test("R9 GIVEN two controllers WHEN a third is connected THEN the page explains it", async ({ page }) => {
    for (const index of [0, 1]) {
      await connect(page, "pro");
      await expect.poll(() => lightOf(page, index)).toBeDefined();
    }
    const before = (await page.locator("#controllers").textContent())!;
    if (await page.locator("#connect").isEnabled()) await connect(page, "pro");
    await expect(page.locator("#controllers")).not.toHaveText(before);
    await expect(page.locator("#controllers")).toContainText(/two|2/i);
  });

  test("R9 GIVEN the picker is cancelled WHEN back on the page THEN no error is shown and the game can start", async ({ page }) => {
    await page.locator("#connect").click();
    await page.waitForTimeout(200);
    await expect(page.locator("#controllers")).not.toContainText(/error|wrong|fail|cancelled the requestDevice/i);
    await start(page, "solo");
  });
});

test("R9 GIVEN a browser without Web Bluetooth WHEN a controller is wanted THEN the page says what to do, and the keyboard works", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "bluetooth", { value: undefined, configurable: true }));
  await open(page);
  if (await page.locator("#connect").isEnabled()) await page.locator("#connect").click();
  await expect(page.locator("#controllers")).toContainText(/Chrome|Bluetooth/);
  await expect(page.locator("#controllers")).not.toContainText(/undefined|TypeError/);
  await start(page, "solo");
});

test("R9 GIVEN a game in a browser without Web Bluetooth WHEN \"Connect controller\" is clicked THEN the page explains it and the game goes on, because no picker opens", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "bluetooth", { value: undefined, configurable: true }));
  await open(page);
  await start(page, "solo");
  await page.locator("#connect").click();
  await expect(page.locator("#controllers")).toContainText(/Chrome|Bluetooth/);
  const { paused, tick } = await look(page);
  expect(paused).toBe(false);
  await expect.poll(async () => (await look(page)).tick).toBeGreaterThan(tick);
  const { x } = (await look(page)).players[0]!;
  await page.keyboard.down("KeyD");
  await moved(page, 0, x).toBeGreaterThan(5);
  await page.keyboard.up("KeyD");
});
