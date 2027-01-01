// R2, R9 and R16: losing lives, the safe time, players who are out, and the end of the game.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENEMY_SIZE, MAX_LIVES, PLAYER_HEIGHT, PLAYER_WIDTH, SAFE_STEPS, VIEW_WIDTH } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import { centre, drawFrame, flat, near, play, putFruit, putMushroom } from "./harness.ts";
import type { Play, PlayerIndex } from "./harness.ts";

/** In co-op the two stand 5 tiles apart, so a mushroom on one does not touch the other. */
const arena = (players: 1 | 2 = 1) => {
  const g = play(flat(60, { 20: "P", 58: "F" }), players).settle();
  return players === 2 ? g.set(1, { x: 25 * TILE }) : g;
};
const mushroom = putMushroom;
/** A mushroom standing right on the player: it touches them in every step. */
const mushroomOn = (g: Play, i: PlayerIndex) => mushroom(g, g.player(i).x);
const lives = (g: Play) => g.state.players.map((p) => p.lives);

/** Lose the last life in the way that is asked. */
const loseLastLife = (g: Play, i: PlayerIndex, how: "mushroom" | "pit") => {
  g.set(i, { lives: 1, safeSteps: 0 });
  if (how === "mushroom") mushroomOn(g, i);
  else g.set(i, { y: g.state.level.height * TILE + 200, onGround: false });
  return g.wait(how === "mushroom" ? 1 : 2);
};

describe("R2 lives", () => {
  it("GIVEN a new game WHEN it starts THEN everybody has 5 lives, no charge and no safety left over", () => {
    assert.equal(MAX_LIVES, 5);
    for (const players of [1, 2] as const) {
      for (const p of arena(players).state.players) assert.deepEqual([p.lives, p.charge, p.safeSteps], [5, 0, 0]);
    }
  });

  it("GIVEN two mushrooms at once WHEN both touch the player THEN it costs one life, not two", () => {
    const g = arena(2);
    mushroomOn(g, 0);
    mushroom(g, g.player(0).x - 4);
    g.wait(30);
    assert.equal(g.player(0).lives, 4);
  });

  it("GIVEN solo and one life WHEN a mushroom touches the player THEN the game is lost, with 0 lives and not less", () => {
    const g = loseLastLife(arena(), 0, "mushroom");
    assert.deepEqual(lives(g), [0]);
    assert.equal(g.state.status, "lost");
    g.wait(SAFE_STEPS * 2);
    assert.deepEqual(lives(g), [0]);
    assert.equal(g.state.status, "lost");
  });

  for (const first of [0, 1] as const) {
    const second = (1 - first) as PlayerIndex;
    for (const how of ["mushroom", "pit"] as const) {
      it(`GIVEN co-op WHEN player ${first + 1} loses the last life by a ${how} THEN they are out and the game goes on, until the other is out too`, () => {
        const g = loseLastLife(arena(2), first, how);
        assert.equal(g.player(first).lives, 0);
        assert.equal(g.player(second).lives, 5);
        assert.equal(g.state.status, "playing");
        g.state.enemies.length = 0;
        g.wait(SAFE_STEPS * 2);
        assert.equal(g.state.status, "playing");
        assert.equal(g.player(first).lives, 0, "nobody comes back without fruit");
        loseLastLife(g, second, how);
        assert.deepEqual(lives(g), [0, 0]);
        assert.equal(g.state.status, "lost");
      });
    }
  }

  it("GIVEN both have one life WHEN both are hit in the same step THEN the game is lost", () => {
    const g = arena(2).set(0, { lives: 1 }).set(1, { lives: 1 });
    mushroomOn(g, 0);
    mushroomOn(g, 1);
    g.wait(1);
    assert.deepEqual(lives(g), [0, 0]);
    assert.equal(g.state.status, "lost");
  });
});

describe("R9 B9 safe time", () => {
  /** Steps between now and the next lost life, while a mushroom keeps touching the player. */
  const stepsUntilHurt = (g: Play, i: PlayerIndex) => {
    const before = g.player(i).lives;
    let steps = 0;
    const t = mushroomOn(g, i);
    while (g.player(i).lives === before && steps < 300) {
      Object.assign(t, { x: g.player(i).x, y: g.player(i).y + PLAYER_HEIGHT - ENEMY_SIZE, vx: 0 });
      g.wait(1);
      steps += 1;
    }
    return steps;
  };
  const expectFullSafety = (steps: number) =>
    // "For 150 steps after": the 150 steps that follow are safe. Hurt in the 150th or in the 151st step are both 2.5 seconds.
    assert.ok(steps === SAFE_STEPS || steps === SAFE_STEPS + 1, `hurt again after ${steps} steps`);

  it("GIVEN a mushroom that never lets go WHEN a life was lost THEN the next one is lost 2.5 seconds later, and not one step earlier", () => {
    assert.equal(SAFE_STEPS, 150);
    for (const i of [0, 1] as const) {
      const g = arena(2);
      assert.equal(stepsUntilHurt(g, i), 1, "without safety it hurts at once");
      g.state.enemies.length = 0;
      expectFullSafety(stepsUntilHurt(g, i));
      g.state.enemies.length = 0;
      expectFullSafety(stepsUntilHurt(g, i));
      assert.equal(g.player(i).lives, 2);
    }
  });

  it("GIVEN a player who just fell in a pit WHEN a mushroom touches them THEN they are safe for 2.5 seconds", () => {
    const g = play("P......F\n##....##\n........").settle();
    g.press(0, "right").until("the player falls", () => g.player(0).lives === 4).release(0, "right");
    const fell = stepsUntilHurt(g, 0);
    expectFullSafety(fell);
    assert.equal(g.player(0).lives, 3);
  });

  it("GIVEN a player who just came back with fruit WHEN a mushroom touches them THEN they are safe for 2.5 seconds, and then out again", () => {
    const g = arena(2).set(1, { lives: 0 });
    putFruit(g);
    g.hold(0, "gather", 1).set(0, { x: g.player(0).x - 5 * TILE });
    assert.equal(g.player(1).lives, 1);
    expectFullSafety(stepsUntilHurt(g, 1));
    assert.equal(g.player(1).lives, 0);
  });

  it("GIVEN the safe time WHEN steps pass THEN safeSteps counts down to 0 and stays there", () => {
    const g = arena();
    mushroomOn(g, 0);
    g.wait(1);
    g.state.enemies.length = 0;
    assert.ok(near(g.player(0).safeSteps, SAFE_STEPS, 1));
    for (let left = g.player(0).safeSteps - 1; left >= 0; left--) assert.equal(g.wait(1).player(0).safeSteps, left);
    assert.equal(g.wait(5).player(0).safeSteps, 0);
  });

  it("GIVEN the safe time WHEN the player punches a mushroom THEN it is defeated", () => {
    const g = arena().set(0, { lives: 3, safeSteps: 60, facing: 1 });
    mushroom(g, g.player(0).x + PLAYER_WIDTH + 1);
    g.tap(0, "punch");
    assert.equal(g.state.enemies.length, 0);
    assert.equal(g.player(0).lives, 3);
  });

  it("GIVEN the safe time WHEN the player lands on a mushroom THEN it is defeated and they bounce", () => {
    const g = arena().set(0, { lives: 3, safeSteps: 60 });
    const t = mushroom(g, g.player(0).x);
    g.set(0, { y: t.y - PLAYER_HEIGHT - 6, vy: 1, onGround: false });
    g.until("the mushroom is gone", () => g.state.enemies.length === 0, 30);
    g.expect(g.player(0).vy < 0 && g.player(0).lives === 3, "a bounce, and no life lost");
  });

  it("GIVEN the safe time WHEN a mushroom only touches the player THEN the mushroom stays", () => {
    const g = arena().set(0, { safeSteps: 60 });
    mushroomOn(g, 0);
    g.wait(30);
    assert.equal(g.state.enemies.length, 1);
    assert.equal(g.player(0).lives, 5);
  });

  it("R12 GIVEN the safe time WHEN the player falls in a pit THEN it costs a life, and the safe time starts again", () => {
    const g = play("P......F\n##....##\n........").settle().set(0, { safeSteps: 80 });
    g.press(0, "right").until("the player falls", () => g.player(0).lives < 5, 75);
    assert.equal(g.player(0).lives, 4);
    assert.ok(near(g.player(0).safeSteps, SAFE_STEPS, 1));
    g.release(0, "right").wait(1).press(0, "right").until("they fall again", () => g.player(0).lives < 4, 75);
    assert.equal(g.player(0).lives, 3);
  });

  it("GIVEN one player in the safe time WHEN a mushroom touches the partner THEN the partner is hurt", () => {
    const g = arena(2).set(0, { safeSteps: 60 });
    mushroomOn(g, 1);
    g.wait(1);
    assert.deepEqual(lives(g), [5, 4]);
  });
});

describe("R2 a player who is out", () => {
  for (const out of [0, 1] as const) {
    const other = (1 - out) as PlayerIndex;

    it(`GIVEN player ${out + 1} is out WHEN the camera follows THEN it is centred on the partner, who can walk any distance`, () => {
      const g = play(flat(120, { 50: "P", 118: "F" }), 2).settle().set(out, { lives: 0 });
      g.press(other, "right").until("the partner has walked 40 tiles", () => g.player(other).x > 90 * TILE, 800);
      g.expect(near(g.state.cameraX, centre(g.player(other).x) - VIEW_WIDTH / 2, 2), "the partner should be in the middle of the screen");
    });

    it(`GIVEN player ${out + 1} is out WHEN they press everything THEN the partner and the level do not notice`, () => {
      const run = (buttons: boolean) => {
        const g = play(flat(60, { 10: "P", 14: "o", 30: "e", 58: "F" }), 2).settle().set(out, { lives: 0, charge: 5 });
        if (buttons) g.press(out, ["left", "jump", "gather", "punch", "superPower"]);
        g.hold(other, "right", 60).wait(120);
        const { players, fruits, enemies, barrels, cameraX, status } = g.state;
        return { partner: players[other], charge: players[out]!.charge, lives: players[out]!.lives, fruits, enemies, barrels, cameraX, status };
      };
      assert.deepEqual(run(true), run(false));
    });
  }

  it("GIVEN an out player WHEN a mushroom walks over their place THEN nothing happens to either", () => {
    const g = arena(2).set(1, { lives: 0 }).set(0, { x: 30 * TILE });
    mushroomOn(g, 1);
    g.wait(SAFE_STEPS + 10);
    assert.deepEqual(lives(g), [5, 0]);
    assert.equal(g.state.enemies.length, 1);
    assert.equal(g.state.status, "playing");
  });

  it("R12 GIVEN the partner went out far away WHEN the last player falls in a pit THEN they come back on their own last safe ground", () => {
    const g = play(`P${".".repeat(62)}F\n${"#".repeat(50)}....${"#".repeat(10)}`, 2).settle().set(1, { lives: 0 });
    g.press(0, "right").until("player 1 falls", () => g.player(0).lives < 5, 1200);
    assert.equal(g.player(0).lives, 4);
    g.expect(near(g.player(0).x, 50 * TILE - PLAYER_WIDTH, 3), "at the edge of the pit, more than two screens from the start");
  });

  it("GIVEN an out player WHEN drawn as text THEN they are not in the picture and the line says so", () => {
    const g = arena(2).set(1, { lives: 0, x: 25 * TILE });
    const lines = drawFrame(g.state).split("\n");
    assert.ok(lines.some((l) => /^\.+1\.+/.test(l)) && !lines.some((l) => /^\.+.*2\.+F?/.test(l)), lines.join("\n"));
    assert.match(lines.at(-1)!, /player 2 \(gorilla\): lives=0 .*OUT/);
  });
});

describe("R16 the flag with lives", () => {
  for (const how of ["mushroom", "pit"] as const) {
    it(`GIVEN one player has finished WHEN the other goes out by a ${how} THEN the level is won`, () => {
      for (const finished of [0, 1] as const) {
        const g = play(flat(20, { 2: "P", 8: "F" }), 2).settle();
        g.press(finished, "right").until("the first is at the flag", () => g.player(finished).finished).release(finished, "right");
        assert.equal(g.state.status, "playing");
        loseLastLife(g, (1 - finished) as PlayerIndex, how).wait(1);
        assert.equal(g.state.status, "won");
      }
    });
  }

  it("GIVEN one player is out WHEN the other reaches the flag THEN the level is won", () => {
    for (const out of [0, 1] as const) {
      const g = play(flat(20, { 2: "P", 8: "F" }), 2).settle().set(out, { lives: 0 });
      g.press((1 - out) as PlayerIndex, "right").until("the level is won", () => g.state.status === "won", 300);
      assert.equal(g.player(out).finished, false);
    }
  });

  it("GIVEN an out player whose place is at the flag WHEN time passes THEN they do not finish", () => {
    const g = play(flat(20, { 2: "P", 8: "F" }), 2).settle().set(1, { lives: 0, x: 8 * TILE }).wait(30);
    assert.equal(g.player(1).finished, false);
    assert.equal(g.state.status, "playing");
  });

  it("GIVEN a player with one life at the flag WHEN a mushroom stands there THEN they cannot be hurt", () => {
    const g = play(flat(20, { 2: "P", 8: "F" }), 2).settle().set(0, { lives: 1 });
    g.press(0, "right").until("player 1 is at the flag", () => g.player(0).finished);
    mushroomOn(g, 0);
    g.wait(SAFE_STEPS * 2);
    assert.equal(g.player(0).lives, 1);
    assert.equal(g.player(0).finished, true);
  });
});

describe("R2 game over and try again", () => {
  const LEVEL = flat(40, { 2: "P", 4: "o", 8: "o", 20: "e", 38: "F" });
  /** Play a bit, so there is something to reset, and then lose. */
  const lose = (players: 1 | 2) => {
    const g = play(LEVEL, players).settle();
    g.press(0, ["right", "gather"]).until("a fruit is used", () => g.player(0).charge === 1);
    g.release(0, ["right", "gather"]);
    g.state.enemies.length = 0;
    for (const p of g.state.players) Object.assign(p, { charge: 3 });
    for (const i of [0, 1] as const) if (i < players) loseLastLife(g, i, "mushroom");
    assert.equal(g.state.status, "lost");
    return g;
  };

  for (const players of [1, 2] as const) {
    for (const who of players === 1 ? ([0] as const) : ([0, 1] as const)) {
      it(`GIVEN ${players} player(s) lost WHEN player ${who + 1} presses start THEN the same level begins again with 5 lives and no charge`, () => {
        const g = lose(players).wait(10);
        assert.equal(g.state.status, "lost");
        g.press(who, "start").wait(1);
        assert.equal(g.state.status, "playing");
        assert.equal(g.session.paused, false);
        assert.equal(g.state.players.length, players);
        for (const p of g.state.players) {
          assert.deepEqual([p.lives, p.charge, p.safeSteps, p.finished], [5, 0, 0, false]);
          assert.ok(p.x < 4 * TILE, "at the start");
        }
        assert.equal(g.state.fruits.length, 2, "the fruit is back");
        assert.equal(g.state.enemies.length, 1, "the mushroom is back");
        assert.equal(g.state.barrels.length + g.state.explosions.length, 0);
        const { x } = g.player(0);
        g.release(who, "start").hold(0, "right", 30).expect(g.player(0).x > x + TILE, "and it can be played");
      });
    }
  }

  it("GIVEN a lost game WHEN other buttons are pressed THEN it stays lost", () => {
    const g = lose(1).hold(0, ["left", "right", "jump", "gather", "punch", "superPower"], 30).wait(30);
    assert.equal(g.state.status, "lost");
    assert.equal(g.player(0).lives, 0);
  });

  it("GIVEN start is held since before the end WHEN the game is lost THEN it does not restart by itself", () => {
    const g = play(LEVEL).settle().tap(0, "start").press(0, "start").wait(1);
    assert.equal(g.session.paused, false);
    loseLastLife(g, 0, "mushroom").wait(30, () => assert.equal(g.state.status, "lost"));
    g.release(0, "start").wait(1).press(0, "start").wait(1);
    assert.equal(g.state.status, "playing");
  });

  it("R10 GIVEN a controller dropped after the game was lost WHEN start is pressed THEN a fresh running game begins", () => {
    const g = lose(1);
    g.session.pause();
    g.wait(5).tap(0, "start");
    assert.equal(g.state.status, "playing");
    assert.equal(g.session.paused, false);
    assert.equal(g.player(0).lives, 5);
  });

  it("GIVEN a game lost by playing, not by hand, WHEN start is pressed again and again THEN each game is fresh", () => {
    const g = play("P....o.F\n##....##").settle();
    for (let game = 0; game < 3; game++) {
      for (const left of [4, 3, 2, 1, 0]) {
        g.press(0, "right").until("the player falls", () => g.player(0).lives === left).release(0, "right").wait(1);
      }
      assert.equal(g.state.status, "lost");
      g.wait(5).tap(0, "start");
      assert.equal(g.state.status, "playing");
      assert.equal(g.player(0).lives, 5);
    }
  });
});
