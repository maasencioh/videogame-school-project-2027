// R7, R8, R10 and R13 are numbers of the first delivery (solo, start button and keys, lost controller, quick taps). Those rules still hold.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGame, step } from "../src/core/game.ts";
import { parseLevel } from "../src/core/level.ts";
import { NO_INPUT, mergeInputs } from "../src/core/ports.ts";
import type { PlayerCount } from "../src/core/ports.ts";
import { LEVEL_WON_STEPS, STEP_MS, createSession } from "../src/core/session.ts";
import { ScriptedInput, TextRenderer, flat, near, play } from "./harness.ts";

const LEVEL = "..........\n..........\nP.o.......\n##########\n.........F";
const WINNABLE = "..........\nP.o.F.....\n##########";

function setup(playerCount: PlayerCount = 1, sources = 1, text = LEVEL) {
  const inputs = Array.from({ length: sources }, () => new ScriptedInput());
  const renderer = new TextRenderer();
  const session = createSession({ levels: [parseLevel(text)], playerCount, inputs, renderer });
  return { session, inputs, renderer, input: inputs[0]! };
}

const win = (players: PlayerCount = 1) => {
  const g = play(WINNABLE, players).settle().press(0, ["right", "gather"]);
  if (players === 2) g.press(1, "right");
  return g.until("the level is won", () => g.state.status === "won", 600);
};

describe("Session: time", () => {
  it("GIVEN 60 steps are one second WHEN less than a step passes THEN it is saved for the next time", () => {
    const { session } = setup();
    assert.ok(Math.abs(STEP_MS - 16.6667) < 0.001);
    session.advance(10);
    assert.equal(session.state.tick, 0);
    session.advance(10);
    assert.equal(session.state.tick, 1);
    session.advance(1000 / 30);
    assert.equal(session.state.tick, 3);
  });

  it("GIVEN any elapsed time WHEN advancing THEN it draws once and polls every source once per step", () => {
    const { session, inputs, renderer } = setup(2, 2);
    session.advance(1);
    assert.deepEqual([renderer.calls, inputs[0]!.polls, inputs[1]!.polls], [1, 0, 0]);
    session.advance(STEP_MS * 4 + 1);
    assert.equal(session.state.tick, 4);
    assert.deepEqual([renderer.calls, inputs[0]!.polls, inputs[1]!.polls], [2, 4, 4]);
  });

  it("GIVEN a tab that was hidden for an hour WHEN it is back THEN at most a quarter of a second is played", () => {
    const { session } = setup();
    session.advance(3_600_000);
    assert.ok(session.state.tick >= 14 && session.state.tick <= 15, `${session.state.tick} steps`);
    session.advance(0);
    session.advance(0);
    assert.ok(session.state.tick <= 15, "the rest of the hour is forgotten");
  });

  it("GIVEN a monitor with another refresh rate WHEN a second passes THEN the game runs at the same speed", () => {
    for (const hz of [30, 60, 75, 120, 144]) {
      const { session } = setup();
      for (let i = 0; i < hz * 2; i++) session.advance(1000 / hz);
      assert.ok(Math.abs(session.state.tick - 120) <= 1, `${hz} Hz gives ${session.state.tick} steps in two seconds`);
    }
  });
});

describe("R1 all inputs together", () => {
  it("GIVEN two input sources WHEN each holds another button THEN the player gets both", () => {
    const { session, inputs } = setup(1, 2);
    session.advance(STEP_MS);
    const y = session.state.players[0]!.y;
    inputs[0]!.held[0].add("right");
    inputs[1]!.held[0].add("jump");
    for (let i = 0; i < 5; i++) session.advance(STEP_MS);
    const p = session.state.players[0]!;
    assert.ok(p.vx > 0 && p.y < y, "the player should go right and up at once");
  });

  it("R1 GIVEN two sources WHEN one of them holds any button THEN it is down, and when neither does it is up", () => {
    for (const button of Object.keys(NO_INPUT) as (keyof typeof NO_INPUT)[]) {
      const held = { ...NO_INPUT, [button]: true };
      assert.deepEqual(mergeInputs(held, NO_INPUT), held);
      assert.deepEqual(mergeInputs(NO_INPUT, held), held);
      assert.deepEqual(mergeInputs(held, held), held);
    }
    assert.deepEqual(mergeInputs(NO_INPUT, NO_INPUT), { ...NO_INPUT });
  });

  it("GIVEN two sources hold the same button WHEN one lets go THEN it is still held", () => {
    const { session, inputs } = setup(1, 2);
    for (const input of inputs) input.held[0].add("right");
    for (let i = 0; i < 10; i++) session.advance(STEP_MS);
    inputs[0]!.held[0].clear();
    const x = session.state.players[0]!.x;
    for (let i = 0; i < 10; i++) session.advance(STEP_MS);
    assert.ok(session.state.players[0]!.x > x + 5);
  });

  it("GIVEN co-op WHEN a source reports player 2 THEN only player 2 moves", () => {
    const { session, inputs } = setup(2, 2);
    const x = session.state.players[0]!.x;
    inputs[1]!.held[1].add("right");
    for (let i = 0; i < 30; i++) session.advance(STEP_MS);
    assert.equal(session.state.players[0]!.x, x);
    assert.ok(session.state.players[1]!.x > x + 16);
  });
});

describe("R8 start button: pause", () => {
  it("GIVEN a running game WHEN start is pressed THEN it pauses, tells the renderer, and start resumes it", () => {
    const g = play(LEVEL).settle();
    g.tap(0, "start");
    assert.equal(g.session.paused, true);
    assert.equal(g.renderer.lastPaused, true);
    const { tick } = g.state;
    const x = g.player(0).x;
    g.hold(0, ["right", "jump"], 30);
    assert.equal(g.state.tick, tick);
    assert.equal(g.player(0).x, x);
    g.tap(0, "start");
    assert.equal(g.session.paused, false);
    assert.equal(g.renderer.lastPaused, false);
    g.wait(5);
    assert.ok(g.state.tick > tick);
  });

  it("GIVEN start stays held WHEN time passes THEN it pauses only once", () => {
    const g = play(LEVEL).press(0, "start").wait(1);
    assert.equal(g.session.paused, true);
    g.wait(61, () => assert.equal(g.session.paused, true));
  });

  it("GIVEN co-op WHEN player 2 presses start THEN it pauses too", () => {
    assert.equal(play(LEVEL, 2).tap(1, "start").session.paused, true);
  });

  it("GIVEN one player holds start WHEN the other presses start THEN that is not lost", () => {
    const g = play(LEVEL, 2).press(0, "start").wait(1);
    assert.equal(g.session.paused, true);
    g.release(0, "start").wait(1).press(1, "start").wait(1);
    assert.equal(g.session.paused, false);
  });

  it("GIVEN pause() from outside WHEN called twice THEN the game is paused, and start resumes", () => {
    const g = play(LEVEL).wait(3);
    g.session.pause();
    g.session.pause();
    assert.equal(g.session.paused, true);
    const { tick } = g.state;
    g.wait(10);
    assert.equal(g.state.tick, tick);
    assert.equal(g.tap(0, "start").session.paused, false);
  });

  it("GIVEN a pause of a minute WHEN resumed THEN the missed time is not played", () => {
    const g = play(LEVEL).tap(0, "start");
    const { tick } = g.state;
    g.wait(3600);
    g.press(0, "start").wait(1);
    assert.ok(g.state.tick - tick <= 1, "the pause was played back");
  });
});

describe("R8 start button: play again", () => {
  for (const players of [1, 2] as const) {
    it(`GIVEN ${players} player(s) won WHEN start is pressed THEN a fresh game begins`, () => {
      const g = win(players);
      assert.equal(g.player(0).charge, 1);
      g.release(0, ["right", "gather"]).release(1, "right").wait(10);
      assert.equal(g.state.status, "won");
      g.press(0, "start").wait(1);
      assert.equal(g.state.status, "playing");
      assert.equal(g.session.paused, false);
      assert.ok(g.state.players.every((p) => p.charge === 0 && p.lives === 5));
      assert.equal(g.state.fruits.length, 1, "the fruit is back");
      assert.ok(g.state.tick <= 1);
      assert.equal(g.state.players.length, players);
      for (const p of g.state.players) assert.ok(!p.finished && p.x < 32, "back at the start");
      const again = g.release(0, "start").wait(1).press(0, "right").press(players === 2 ? 1 : 0, "right");
      again.until("the second game is won too", () => again.state.status === "won", 600);
    });
  }

  it("GIVEN start is held since before the win WHEN the level is won THEN it does not restart by itself", () => {
    const g = play(WINNABLE).settle().press(0, "start").wait(1).release(0, "start").wait(1);
    g.press(0, "start").press(0, "right");
    g.until("the level is won", () => g.state.status === "won", 600);
    g.wait(30, () => assert.equal(g.state.status, "won"));
  });

  it("R10 GIVEN a controller dropped after the win WHEN start is pressed THEN a fresh running game begins", () => {
    const g = win().release(0, "right");
    g.session.pause();
    g.wait(5).tap(0, "start");
    assert.equal(g.state.status, "playing");
    assert.equal(g.session.paused, false);
  });
});

describe("R19 the number of the level", () => {
  it("GIVEN a level number WHEN a game is made THEN it is kept, and it is 1 when none is given", () => {
    assert.equal(createGame(parseLevel(LEVEL), 1).levelNumber, 1);
    for (const number of [1, 2]) {
      const state = createGame(parseLevel(LEVEL), 2, number);
      for (let i = 0; i < 10; i++) step(state, []);
      assert.equal(state.levelNumber, number);
    }
  });

  it("GIVEN a game that was won or lost WHEN start is pressed THEN it is still level 1", () => {
    const won = win().release(0, "right").tap(0, "start");
    assert.deepEqual([won.state.status, won.state.levelNumber], ["playing", 1]);
    const lost = play(LEVEL).settle().set(0, { lives: 1, y: 2000, onGround: false }).wait(2);
    assert.equal(lost.state.status, "lost");
    lost.tap(0, "start");
    assert.deepEqual([lost.state.status, lost.state.levelNumber], ["playing", 1]);
  });
});

describe("B7 from level to level", () => {
  const BOSS_LEVEL = flat(40, { 1: "P", 36: "T" });
  /** Level 1 of 2 is won, by players who lost lives and have a charge. */
  const firstWon = (players: PlayerCount) => {
    const g = play([WINNABLE, BOSS_LEVEL], players).settle().press(0, "right").press(1, "right");
    for (const p of g.state.players) Object.assign(p, { lives: 2, charge: 3 });
    assert.deepEqual([g.state.levelNumber, g.state.isLastLevel], [1, false]);
    return g.until("level 1 is won", () => g.state.status === "won", 600).release(0, "right").release(1, "right");
  };
  const expectFreshLevel2 = (g: ReturnType<typeof play>, players: PlayerCount) => {
    assert.deepEqual([g.state.levelNumber, g.state.isLastLevel, g.state.status, g.session.paused], [2, true, "playing", false]);
    assert.deepEqual(g.state.players.map((p) => [p.lives, p.charge, p.finished]), Array.from({ length: players }, () => [5, 0, false]));
    assert.equal(g.state.boss?.kind, "turtleBoss");
  };

  for (const players of [1, 2] as const) {
    it(`B7 GIVEN ${players} player(s) won level 1 of 2 WHEN nobody presses anything THEN level 2 starts by itself after LEVEL_WON_STEPS, with 5 lives and no charge`, () => {
      const g = firstWon(players);
      let steps = 0;
      g.until("level 2 starts", () => g.state.levelNumber === 2, LEVEL_WON_STEPS + 5, () => (steps += 1));
      assert.ok(near(steps, LEVEL_WON_STEPS, 1), `after ${steps} steps`);
      assert.ok(LEVEL_WON_STEPS >= 60 && LEVEL_WON_STEPS <= 600, "long enough to read, and short");
      expectFreshLevel2(g, players);
      assert.match(g.renderer.lastFrame, /playing/);
    });

    it(`B7 GIVEN ${players} player(s) won level 1 of 2 WHEN start is pressed THEN level 2 starts at once`, () => {
      const g = firstWon(players).wait(5).press(players === 2 ? 1 : 0, "start").wait(1);
      expectFreshLevel2(g, players);
      g.wait(LEVEL_WON_STEPS + 10);
      assert.deepEqual([g.state.levelNumber, g.session.paused], [2, false]);
      assert.ok(g.state.tick >= LEVEL_WON_STEPS, "the wait of level 1 does not start level 2 again");
    });
  }

  it("B7 GIVEN the last level is won WHEN time passes THEN the message stays, and start begins again at level 1", () => {
    const g = play([BOSS_LEVEL, WINNABLE], 2, 2).settle().press(0, "right").press(1, "right");
    assert.deepEqual([g.state.levelNumber, g.state.isLastLevel], [2, true]);
    g.until("the last level is won", () => g.state.status === "won").release(0, "right").release(1, "right").wait(LEVEL_WON_STEPS * 3);
    assert.deepEqual([g.state.levelNumber, g.state.status], [2, "won"]);
    g.tap(0, "start");
    assert.deepEqual([g.state.levelNumber, g.state.isLastLevel, g.state.status], [1, false, "playing"]);
  });

  it("B7 GIVEN a game over in level 2 WHEN start is pressed THEN level 2 starts again, and not before", () => {
    const g = play([WINNABLE, BOSS_LEVEL], 2, 2).settle();
    for (const i of [0, 1] as const) g.set(i, { lives: 1, charge: 2, y: 2000, onGround: false });
    g.wait(2);
    assert.equal(g.state.status, "lost");
    g.wait(LEVEL_WON_STEPS * 2);
    assert.equal(g.state.status, "lost", "nothing starts by itself after a game over");
    g.tap(0, "start");
    expectFreshLevel2(g, 2);
    assert.equal(g.state.boss?.state, "waiting");
  });
});

describe("R11 replaceable ports", () => {
  it("GIVEN a text renderer WHEN the game runs THEN each frame can be read, with lives and charge", () => {
    const g = play("o.e.\nP..F\n####").wait(1);
    const lines = g.renderer.lastFrame.split("\n");
    assert.match(lines[0]!, /tick 1 {2}playing/);
    assert.equal(lines[1], "----");
    assert.equal(lines[2]![0], "o");
    assert.equal(lines[3], "1..F");
    assert.equal(lines[4], "####");
    assert.match(lines[5]!, /player 1 \(rabbit\): lives=5 charge=0 .*on ground/);
  });

  it("GIVEN a barrel and an explosion WHEN a frame is drawn as text THEN both are in it", () => {
    const g = play("......\n......\nP....F\n######").wait(1);
    g.state.barrels.push({ x: 2 * 16, y: 0, vx: 0, vy: 0 });
    g.state.explosions.push({ x: 4 * 16 + 8, y: 24, stepsLeft: 9 });
    const lines = g.frame().split("\n");
    assert.deepEqual(lines.slice(2, 4), ["..b...", "....x."]);
  });

  it("R23 GIVEN a normal and a special fruit WHEN a frame is drawn as text THEN they have the signs of the level text", () => {
    const g = play("..o.*.\n......\nP....F\n######").wait(1);
    assert.equal(g.frame().split("\n")[2], "..o.*.");
  });

  it("GIVEN a failed check WHEN the harness reports it THEN the message shows the frame", () => {
    const g = play("P..F\n####").wait(1);
    assert.throws(() => g.expect(false, "the player should fly"), /the player should fly\ntick 1[\s\S]*1\.\.F\n####/);
    assert.throws(() => g.until("pigs fly", () => false, 5), /after 5 steps, still waiting until pigs fly\ntick 6/);
  });

  it("GIVEN NO_INPUT WHEN somebody tries to change it THEN it stays all released", () => {
    assert.deepEqual({ ...NO_INPUT }, { left: false, right: false, up: false, down: false, jump: false, gather: false, punch: false, superPower: false, start: false });
    assert.ok(Object.isFrozen(NO_INPUT));
  });
});
