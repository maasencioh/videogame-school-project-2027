import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Session } from "../../src/core/session.ts";
import { createFakeBluetooth } from "../fakeBluetooth.ts";
import type { FakeModel } from "../fakeBluetooth.ts";
import { report } from "../switch2Report.ts";

type Fake = ReturnType<typeof createFakeBluetooth>;
type Controller = ReturnType<Fake["createDevice"]>;
type TestWindow = Window & { __game: Session; __fake: Fake; __controllers: Controller[] };

const SCREENS = "test-results/screens";

/** Only what the tests look at: the level itself has functions and cannot leave the page. */
const look = (page: Page) =>
  page.evaluate(() => {
    const { state, paused } = (window as unknown as TestWindow).__game;
    const { tick, status, score, cameraX, players } = state;
    return { tick, status, score, cameraX, paused, players: players.map((p) => ({ x: p.x, y: p.y, onGround: p.onGround })) };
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

async function start(page: Page, mode: "solo" | "coop") {
  await page.locator(`#${mode}`).click();
  await expect.poll(async () => (await look(page)).players.every((p) => p.onGround)).toBe(true);
}

const moved = (page: Page, player: number, from: number) => expect.poll(async () => Math.abs((await look(page)).players[player]!.x - from));

/** Put every player on the flag, with the camera: R6 pulls back anybody who is off the screen. Walking there is proved by tests/playthrough.test.ts. */
const putEverybodyOnTheFlag = (page: Page) =>
  page.evaluate(() => {
    const { state } = (window as unknown as TestWindow).__game;
    state.cameraX = state.level.width * 16 - 320;
    for (const p of state.players) Object.assign(p, { x: state.level.flag.x, y: state.level.flag.y });
  });

test.describe("start screen", () => {
  test("R7 R9 GIVEN the page WHEN opened THEN it offers solo, co-op and connecting a controller", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#solo")).toBeVisible();
    await expect(page.locator("#coop")).toBeVisible();
    await expect(page.locator("#connect")).toBeVisible();
    await expect(page.locator("#controllers")).toHaveAttribute("aria-live", /polite|assertive/);
    for (const key of ["A", "D", "W", "Shift", "Enter"]) await expect(page.locator("body")).toContainText(key);
    await page.screenshot({ path: `${SCREENS}/1-title.png` });
  });

  for (const [mode, players] of [["solo", 1], ["coop", 2]] as const) {
    test(`R8 GIVEN the keyboard only WHEN ${mode} is chosen with Tab and Enter THEN the game starts and is not paused`, async ({ page }) => {
      await page.goto("/");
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
  test("R1 R2 R8 GIVEN solo WHEN both key sets are used THEN player 1 walks, jumps and runs", async ({ page }) => {
    await page.goto("/");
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
    await page.goto("/");
    await start(page, "solo");
    await page.keyboard.down("KeyD");
    await expect.poll(async () => (await look(page)).cameraX, { intervals: [20] }).toBeGreaterThan(10);
    await page.screenshot({ path: `${SCREENS}/2-solo.png` });
    await page.keyboard.up("KeyD");
  });

  test("R6 R8 GIVEN co-op WHEN both play at once THEN each key set moves its own player", async ({ page }) => {
    await page.goto("/");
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
    await page.goto("/");
    await page.addStyleTag({ content: "html, body { height: auto !important; min-height: 3000px !important; overflow: auto !important; }" });
    await start(page, "solo");
    const before = await page.evaluate(() => window.scrollY);
    for (const key of ["ArrowDown", "ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"]) await page.keyboard.press(key);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });

  test("R8 GIVEN a held key WHEN the window loses focus THEN the player stops", async ({ page }) => {
    await page.goto("/");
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

test.describe("pause and win", () => {
  for (const mode of ["solo", "coop"] as const) {
    test(`R8 GIVEN ${mode} was started with the mouse WHEN Enter is pressed THEN the game pauses and resumes, it does not start over`, async ({ page }) => {
      await page.goto("/");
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

  test("R8 GIVEN co-op is won WHEN Enter is pressed THEN a fresh co-op game begins", async ({ page }) => {
    await page.goto("/");
    await start(page, "coop");
    await putEverybodyOnTheFlag(page);
    await expect.poll(async () => (await look(page)).status).toBe("won");
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${SCREENS}/5-won.png` });
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await look(page)).status).toBe("playing");
    const fresh = await look(page);
    expect(fresh.players).toHaveLength(2);
    expect(fresh.players[0]!.x).toBeLessThan(200);
    expect(fresh.score).toBe(0);
    expect(fresh.paused).toBe(false);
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
    await page.goto("/");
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
  await page.goto("/");
  if (await page.locator("#connect").isEnabled()) await page.locator("#connect").click();
  await expect(page.locator("#controllers")).toContainText(/Chrome|Bluetooth/);
  await expect(page.locator("#controllers")).not.toContainText(/undefined|TypeError/);
  await start(page, "solo");
});

test("R9 GIVEN a game in a browser without Web Bluetooth WHEN \"Connect controller\" is clicked THEN the page explains it and the game goes on, because no picker opens", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "bluetooth", { value: undefined, configurable: true }));
  await page.goto("/");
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
