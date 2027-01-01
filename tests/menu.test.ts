// P1 to P4: the pause menu. What the keyboard and the controllers send is in keyboard.test.ts and switch2Protocol.test.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseLevel } from "../src/core/level.ts";
import { NO_INPUT } from "../src/core/ports.ts";
import { STEP_MS, createSession } from "../src/core/session.ts";
import type { MenuOption } from "../src/core/session.ts";
import { ScriptedInput, TextRenderer, bossLevel, drawFrame, flat, play, putFruit } from "./harness.ts";
import type { Button, Play, PlayerIndex } from "./harness.ts";

const LEVELS = [flat(60, { 2: "P", 58: "F" }), bossLevel("turtleBoss"), bossLevel("oldDragon")];
const ROWS: MenuOption[] = [
  { action: "continue" },
  { action: "restart" },
  { action: "level", level: 1 },
  { action: "level", level: 2 },
  { action: "level", level: 3 },
  { action: "startScreen" },
];
const [CONTINUE, RESTART, LEVEL_1, LEVEL_2, LEVEL_3, START_SCREEN] = ROWS as [MenuOption, MenuOption, MenuOption, MenuOption, MenuOption, MenuOption];
const CONFIRM = ["gather", "start"] as const;

/** A game that has gone on for a while, with lives and charge to lose. */
function started(players: 1 | 2 = 1, level = 1): Play {
  const g = play(LEVELS, players, level).settle().hold(0, "right", 60);
  for (const p of g.state.players) Object.assign(p, { lives: 3, charge: 2 });
  return g.wait(20);
}
const paused = (players: 1 | 2 = 1, level = 1) => started(players, level).tap(0, "start");
/** Goes down until this row is selected. */
function select(g: Play, option: MenuOption, player: PlayerIndex = 0): Play {
  for (let i = 0; i < ROWS.length && JSON.stringify(g.selected) !== JSON.stringify(option); i++) g.tap(player, "down");
  assert.deepEqual(g.selected, option);
  return g;
}
/** Everything in the game, to see that nothing has changed. */
const everything = (g: Play) => JSON.stringify({ ...g.state, level: null });
const expectFresh = (g: Play, level: number, players = 1) => {
  assert.equal(g.session.paused, false);
  assert.equal(g.session.menu, undefined);
  assert.deepEqual([g.state.levelNumber, g.state.status, g.state.isLastLevel], [level, "playing", level === LEVELS.length]);
  assert.deepEqual(g.state.players.map((p) => [p.lives, p.charge]), Array.from({ length: players }, () => [5, 0]));
  g.expect(g.state.tick <= 2 && g.player(0).x < 3 * 16, "at the start of the level");
};

describe("P1 the menu", () => {
  it("GIVEN a game WHEN start is pressed THEN the menu has Continue, Restart, one row per level and the start screen, with Continue selected", () => {
    const g = started();
    assert.equal(g.session.menu, undefined, "no menu while playing");
    g.tap(0, "start");
    assert.equal(g.session.paused, true);
    assert.deepEqual(g.session.menu, { options: ROWS, selected: 0 });
  });

  it("GIVEN a game with one level WHEN paused THEN there is one row for it", () => {
    const g = play(LEVELS[0]!).settle().tap(0, "start");
    assert.deepEqual(g.session.menu?.options, [CONTINUE, RESTART, LEVEL_1, START_SCREEN]);
  });

  it("GIVEN pausing and going on WHEN drawn THEN the renderer gets the menu when and only when the game is paused", () => {
    const g = started();
    const check = (open: boolean) => {
      assert.equal(g.renderer.lastPaused, open);
      assert.equal(g.renderer.lastMenu !== undefined, open);
      if (open) assert.deepEqual(g.renderer.lastMenu, g.session.menu);
    };
    check(false);
    g.tap(0, "start");
    check(true);
    g.tap(0, "down");
    check(true);
    assert.equal(g.renderer.lastMenu?.selected, 1);
    g.tap(0, "gather");
    check(false);
  });

  it("GIVEN another row was chosen WHEN the menu opens the next time THEN Continue is selected again", () => {
    const g = select(paused(), RESTART).tap(0, "gather").wait(10).tap(0, "start");
    assert.deepEqual(g.selected, CONTINUE);
  });

  it("GIVEN a controller is lost or connected WHEN the game is paused from outside THEN the menu opens, with Continue selected", () => {
    const g = started();
    g.session.pause();
    g.wait(1);
    assert.deepEqual(g.session.menu, { options: ROWS, selected: 0 });
    assert.equal(g.tap(0, "start").session.paused, false);
  });

  it("GIVEN a level that is won or lost WHEN it is paused from outside or time passes THEN there is no menu", () => {
    for (const status of ["won", "lost"] as const) {
      const g = started();
      g.state.status = status;
      g.session.pause();
      g.wait(5);
      assert.deepEqual([g.session.paused, g.session.menu], [false, undefined], status);
    }
  });
});

describe("P2 choosing a row", () => {
  it("GIVEN the menu WHEN down or up is tapped THEN the selection moves one row, and goes round at both ends", () => {
    const g = paused();
    for (const row of [1, 2, 3, 4, 5, 0, 1]) assert.equal(g.tap(0, "down").session.menu?.selected, row);
    for (const row of [0, 5, 4, 3, 2, 1, 0]) assert.equal(g.tap(0, "up").session.menu?.selected, row);
  });

  it("GIVEN down stays held WHEN two seconds pass THEN it moves only one row", () => {
    for (const [button, row] of [["down", 1], ["up", 5]] as const) {
      const g = paused().press(0, button).wait(120);
      assert.equal(g.session.menu?.selected, row);
      g.release(0, button).wait(1).tap(0, button);
      assert.equal(g.session.menu?.selected, button === "down" ? 2 : 4, "a new press moves again");
    }
  });

  it("GIVEN up and down in the same step WHEN pressed by one player or by two THEN nothing moves, also when one is released first", () => {
    for (const other of [0, 1] as const) {
      const g = paused(2).tap(0, "down").press(0, "up").press(other, "down").wait(3);
      assert.equal(g.session.menu?.selected, 1);
      g.release(0, "up").wait(3).release(other, "down").wait(3);
      assert.equal(g.session.menu?.selected, 1);
    }
  });

  it("GIVEN two players WHEN both press down in the same step THEN it moves one row", () => {
    const g = paused(2).press(0, "down").press(1, "down").wait(3);
    assert.equal(g.session.menu?.selected, 1);
  });

  it("GIVEN one player holds up WHEN the other presses down THEN nothing moves, also when either lets go", () => {
    for (const first of [0, 1] as const) {
      const second = (1 - first) as PlayerIndex;
      const g = paused(2).press(first, "up").wait(5);
      assert.equal(g.session.menu?.selected, 5);
      g.press(second, "down").wait(5);
      assert.equal(g.session.menu?.selected, 5, "pressed");
      g.release(first, "up").wait(5).release(second, "down").wait(5);
      assert.equal(g.session.menu?.selected, 5, "let go");
      assert.equal(g.tap(second, "down").session.menu?.selected, 0, "a new press moves again");
    }
  });

  it("GIVEN one player holds down WHEN the other presses down THEN it moves one more row", () => {
    const g = paused(2).press(0, "down").wait(5).press(1, "down").wait(5);
    assert.equal(g.session.menu?.selected, 2);
  });

  it("GIVEN the menu is open with another row WHEN the game is paused from outside too THEN that row stays selected", () => {
    const g = select(paused(), LEVEL_2);
    g.session.pause();
    assert.deepEqual(g.wait(5).selected, LEVEL_2);
  });

  for (const player of [0, 1] as const) {
    for (const button of CONFIRM) {
      it(`GIVEN co-op WHEN player ${player + 1} chooses and confirms with ${button} THEN it works, whoever opened the menu`, () => {
        for (const opener of [0, 1] as const) {
          const g = started(2).tap(opener, "start");
          select(g, LEVEL_2, player).hold(player, button, 1);
          expectFresh(g, 2, 2);
        }
      });
    }
  }

  it("GIVEN the menu WHEN jump, punch, super power, left or right are pressed THEN nothing happens, in the menu and in the game", () => {
    const g = paused(2).tap(0, "down");
    const before = everything(g);
    for (const button of ["jump", "punch", "superPower", "left", "right"] as const) {
      for (const player of [0, 1] as const) g.hold(player, button, 5).wait(1);
      assert.deepEqual([g.session.paused, g.session.menu?.selected], [true, 1], button);
    }
    assert.equal(everything(g), before);
  });

  for (const button of [...CONFIRM, "down", "up"] as const) {
    it(`GIVEN ${button} was already down WHEN the menu opens THEN it does nothing until it is released and pressed again`, () => {
      for (const open of ["a player", "a lost controller"]) {
        if (button === "start" && open === "a player") continue; // pausing is that press: the next test
        const g = started(2);
        // Start would pause by itself, so it goes down in the same moment as the pause.
        if (button !== "start") g.press(0, button).wait(5);
        else g.press(0, button);
        if (open === "a player") g.press(1, "start").wait(1).release(1, "start");
        else g.session.pause();
        g.wait(30);
        assert.deepEqual([g.session.paused, g.session.menu?.selected], [true, 0], `opened by ${open}`);
        g.release(0, button).wait(1).tap(0, button);
        const expected = { down: [true, 1], up: [true, 5], gather: [false, undefined], start: [false, undefined] }[button];
        assert.deepEqual([g.session.paused, g.session.menu?.selected], expected, "a new press works");
      }
    });
  }

  it("GIVEN start stays held after it paused WHEN time passes THEN the menu stays open, and the next press goes on", () => {
    const g = started().press(0, "start").wait(60);
    assert.deepEqual(g.selected, CONTINUE);
    assert.equal(g.release(0, "start").wait(1).press(0, "start").wait(1).session.paused, false);
  });

  it("GIVEN player 1 still holds gather from before WHEN player 2 presses gather THEN that confirms", () => {
    const g = started(2).press(0, "gather").wait(5).tap(1, "start");
    assert.equal(g.session.paused, true);
    assert.equal(g.hold(1, "gather", 1).session.paused, false);
  });
});

describe("P3 what the rows do", () => {
  for (const button of CONFIRM) {
    it(`GIVEN a game in the middle of a jump WHEN paused for a while and continued with ${button} THEN it goes on exactly where it was`, () => {
      const jump = () => started(2).press(1, "jump").wait(12).release(1, "jump");
      const g = jump().tap(0, "start");
      const before = everything(g);
      g.wait(200);
      assert.equal(everything(g), before, "nothing moves in the pause");
      g.tap(0, button);
      assert.deepEqual([g.session.paused, g.session.menu], [false, undefined]);
      // The same game without a pause gets to the same picture at the same tick.
      const same = jump();
      g.wait(60);
      same.until("it is as far", () => same.state.tick === g.state.tick);
      assert.equal(drawFrame(g.state), drawFrame(same.state));
    });

    it(`GIVEN the menu WHEN Restart is confirmed with ${button} THEN the same level starts again with 5 lives and no charge, and is not paused while ${button} is held`, () => {
      for (const level of [1, 2]) {
        const g = select(paused(2, level), RESTART).press(0, button).wait(1);
        expectFresh(g, level, 2);
        g.wait(60);
        assert.equal(g.session.paused, false);
        g.release(0, button).wait(1).tap(0, "start");
        assert.equal(g.session.paused, true, "start pauses again after it was released");
      }
    });

    it(`GIVEN the menu WHEN a level is confirmed with ${button} THEN that level starts from its beginning, also the current one`, () => {
      for (const from of [1, 2]) {
        for (const [option, level] of [[LEVEL_1, 1], [LEVEL_2, 2], [LEVEL_3, 3]] as const) {
          const g = select(paused(1, from), option).press(0, button).wait(1);
          expectFresh(g, level);
          assert.equal(g.state.boss?.kind, [undefined, "turtleBoss", "oldDragon"][level - 1]);
          assert.equal(g.wait(60).session.paused, false);
        }
      }
    });

    it(`GIVEN the menu WHEN the start screen is confirmed with ${button} THEN onStartScreen is called once, and the session does nothing after it`, () => {
      const g = select(paused(2), START_SCREEN);
      assert.equal(g.startScreens, 0);
      g.press(0, button);
      g.session.advance(200); // many steps in one frame
      assert.equal(g.startScreens, 1);
      const before = [everything(g), g.renderer.calls, g.input.polls];
      g.release(0, button).wait(5);
      for (const next of ["start", "gather", "down", "right"] as const) g.tap(0, next);
      g.session.pause();
      g.wait(30);
      assert.deepEqual([everything(g), g.renderer.calls, g.input.polls], before);
      assert.equal(g.startScreens, 1);
    });
  }

  for (const [option, name] of [[CONTINUE, "Continue"], [RESTART, "Restart"]] as const) {
    it(`GIVEN gather confirmed ${name} WHEN it stays held over a fruit THEN the fruit is only gathered after gather was released and pressed again`, () => {
      const g = select(paused(), option).press(0, "gather").wait(1);
      assert.equal(g.session.paused, false);
      const { charge, lives } = g.player(0);
      putFruit(g);
      const fruits = g.state.fruits.length;
      g.wait(30).expect(g.state.fruits.length === fruits, "the press that confirmed gathers nothing");
      assert.deepEqual([g.player(0).lives, g.player(0).charge], [lives, charge]);
      g.release(0, "gather").wait(1).hold(0, "gather", 1).expect(g.state.fruits.length === fruits - 1, "gather works again");
    });
  }

  it("GIVEN a player who holds the stick to the right WHEN Continue is confirmed THEN they walk on", () => {
    const g = paused().press(0, "right").wait(5);
    const { x } = g.player(0);
    g.tap(0, "gather").wait(20).expect(g.player(0).x > x + 16, "walking");
  });

  it("GIVEN buttons that were down before the game started WHEN they stay held THEN they do nothing until they are released, but left and right work", () => {
    const input = new ScriptedInput();
    const buttons = ["start", "gather", "jump", "right"] as const;
    for (const button of buttons) input.held[0].add(button);
    const held = [{ ...NO_INPUT, start: true, gather: true, jump: true, right: true }];
    const session = createSession({ levels: [parseLevel(LEVELS[0]!)], playerCount: 1, inputs: [input], renderer: new TextRenderer(), held });
    const wait = (steps: number) => {
      for (let i = 0; i < steps; i++) session.advance(STEP_MS);
    };
    const player = session.state.players[0]!;
    const { x, y } = player;
    const fruit = () => session.state.fruits.push({ x: player.x, y: player.y, special: false });
    fruit();
    wait(20);
    assert.deepEqual([session.paused, session.state.fruits.length, player.y], [false, 1, y], "no menu, no fruit, no jump");
    assert.ok(player.x > x + 16, "walks");
    input.held[0].clear();
    wait(1);
    fruit();
    input.held[0].add("gather").add("jump");
    wait(1);
    assert.equal(session.state.fruits.length, 1, "gathers again");
    assert.ok(player.y < y, "jumps again");
    input.held[0].add("start");
    wait(1);
    assert.equal(session.paused, true);
  });

  it("GIVEN level 1 was chosen in level 2 WHEN it is won THEN level 2 comes next, as always", () => {
    const g = select(paused(1, 2), LEVEL_1).tap(0, "gather").press(0, "right");
    g.until("level 1 is won", () => g.state.status === "won", 900).release(0, "right").tap(0, "start");
    assert.deepEqual([g.state.levelNumber, g.state.status], [2, "playing"]);
  });
});

describe("P4 up and down in the game", () => {
  it("GIVEN a game WHEN up and down are pressed while playing THEN everything goes as without them", () => {
    const run = (extra: readonly Button[]) => {
      const g = play(LEVELS, 2).settle();
      const frames: string[] = [];
      for (const [buttons, steps] of [["right", 40], [["right", "jump"], 30], ["left", 20], ["gather", 10]] as const) {
        g.press(1, extra).hold(0, buttons, steps, () => frames.push(drawFrame(g.state))).release(1, extra);
      }
      return frames.join("\n");
    };
    const without = run([]);
    for (const extra of [["up"], ["down"], ["up", "down"]] as const) assert.equal(run(extra), without, extra.join());
  });
});
