// R3: what one fruit does. First rule that applies: bring the partner back, heal, charge, or stay.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FULL_CHARGE, MAX_LIVES, PLAYER_HEIGHT, PLAYER_WIDTH, SAFE_STEPS } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import { flat, fullyOnGround, insideSolid, near, play, putFruit, samePlace, trackSafeGround } from "./harness.ts";
import type { Play } from "./harness.ts";

/** One player standing on fruit that cannot be missed. Extra fruit is far away. */
const onFruit = (fruit = 1, players: 1 | 2 = 1, special = false) => {
  const g = play(flat(30, { 10: "P", 20: "o", 28: "F" }), players).settle();
  for (let i = 0; i < fruit; i++) putFruit(g, 0, special);
  return g;
};
const FAR_FRUIT = 1; // the one of onFruit() that nobody reaches
const values = (g: Play, i: 0 | 1 = 0) => ({ lives: g.player(i).lives, charge: g.player(i).charge });

describe("R3 fruit: gathering", () => {
  it("GIVEN the requirements WHEN compared THEN 5 fruits fill the charge and 5 lives are the maximum", () => {
    assert.equal(FULL_CHARGE, 5);
    assert.equal(MAX_LIVES, 5);
  });

  it("GIVEN fruit on the path WHEN only touched THEN nothing happens and the fruit stays", () => {
    const g = play(flat(40, { 2: "P", 5: "o", 7: "o", 38: "F" })).settle().set(0, { lives: 3 });
    g.press(0, "right").until("the player is past the fruit", () => g.player(0).x > 10 * TILE);
    assert.deepEqual(values(g), { lives: 3, charge: 0 });
    assert.equal(g.state.fruits.length, 2);
  });

  it("GIVEN gather pressed away from fruit WHEN time passes THEN nothing happens", () => {
    const g = play(flat(40, { 2: "P", 8: "o", 38: "F" })).settle().set(0, { lives: 3 }).hold(0, "gather", 30);
    assert.deepEqual(values(g), { lives: 3, charge: 0 });
    assert.equal(g.state.fruits.length, 1);
  });

  it("GIVEN gather is held since before WHEN walking over fruit THEN each one is used when it is touched, the others stay", () => {
    const g = play(flat(40, { 2: "P", 5: "o", 7: "o", 35: "o", 38: "F" })).settle();
    g.press(0, ["right", "gather"]).until("the first fruit is used", () => g.player(0).charge === 1);
    assert.deepEqual(g.state.fruits.map((f) => f.x / TILE), [7, 35]);
    g.expect(near(g.player(0).x + PLAYER_WIDTH, 5 * TILE, 2), "used as soon as it is touched");
    g.until("the second fruit is used", () => g.player(0).charge === 2);
    assert.deepEqual(g.state.fruits.map((f) => f.x / TILE), [35]);
  });

  it("GIVEN a player in front of fruit WHEN gather is tapped THEN one tap is enough", () => {
    const g = onFruit().hold(0, "gather", 1);
    assert.equal(g.state.fruits.length, FAR_FRUIT);
    assert.deepEqual(values(g), { lives: 5, charge: 1 });
  });

  it("GIVEN fruit over the player's head WHEN jumping with gather held THEN it is used in the air", () => {
    const g = play("......\no.....\n......\nP....F\n######").settle();
    g.hold(0, "gather", 30).expect(g.state.fruits.length === 1, "the fruit is out of reach from the ground");
    g.press(0, ["jump", "gather"]).until("the fruit is used", () => g.state.fruits.length === 0, 40);
    g.expect(!g.player(0).onGround && g.player(0).charge === 1, "in the air, and with its effect");
  });

  it("GIVEN a player who touches two fruits WHEN gather is held THEN exactly one is used in each step", () => {
    const g = onFruit(3).press(0, "gather");
    for (const left of [2, 1, 0]) {
      g.wait(1);
      assert.equal(g.state.fruits.length, FAR_FRUIT + left);
      assert.equal(g.player(0).charge, 3 - left);
    }
    g.wait(10);
    assert.deepEqual(values(g), { lives: 5, charge: 3 });
  });

  it("GIVEN one life and one charge missing WHEN two fruits are gathered in two steps THEN the first heals and the second charges", () => {
    const g = onFruit(2).set(0, { lives: 4, charge: 4 }).hold(0, "gather", 1);
    assert.deepEqual(values(g), { lives: 5, charge: 4 });
    g.hold(0, "gather", 1);
    assert.deepEqual(values(g), { lives: 5, charge: 5 });
  });

  it("GIVEN two players on the same fruit WHEN both gather in the same step THEN it is used once", () => {
    const g = onFruit(1, 2).set(1, { x: 10 * TILE });
    g.expect(samePlace(g), "both touch it");
    g.press(0, "gather").press(1, "gather").wait(10);
    assert.equal(g.state.fruits.length, FAR_FRUIT);
    assert.equal(g.player(0).charge + g.player(1).charge, 1);
  });

  it("GIVEN two players on two fruits WHEN both gather in the same step THEN each uses one", () => {
    const g = onFruit(2, 2).set(1, { x: 10 * TILE }).press(0, "gather").press(1, "gather").wait(1);
    assert.equal(g.state.fruits.length, FAR_FRUIT);
    assert.deepEqual([values(g, 0), values(g, 1)], [{ lives: 5, charge: 1 }, { lives: 5, charge: 1 }]);
  });

  it("GIVEN co-op WHEN one gathers THEN only their own lives and charge change", () => {
    const g = onFruit(1, 2).set(0, { lives: 5, charge: 1 }).set(1, { lives: 2, charge: 3, x: 10 * TILE }).hold(0, "gather", 1);
    assert.deepEqual(values(g, 0), { lives: 5, charge: 2 });
    assert.deepEqual(values(g, 1), { lives: 2, charge: 3 });
  });
});

describe("R3 fruit: heal, charge or stay", () => {
  for (const [lives, charge, then] of [
    [4, 0, { lives: 5, charge: 0 }],
    [4, 2, { lives: 5, charge: 2 }],
    [4, 5, { lives: 5, charge: 5 }],
    [1, 3, { lives: 2, charge: 3 }],
    [5, 0, { lives: 5, charge: 1 }],
    [5, 2, { lives: 5, charge: 3 }],
    [5, 4, { lives: 5, charge: 5 }],
  ] as const) {
    it(`GIVEN ${lives} lives and a charge of ${charge} WHEN a fruit is gathered THEN ${then.lives} lives and a charge of ${then.charge}`, () => {
      for (const players of [1, 2] as const) {
        const g = onFruit(1, players).set(0, { lives, charge }).hold(0, "gather", 1);
        assert.deepEqual(values(g), then);
        assert.equal(g.state.fruits.length, FAR_FRUIT, "the fruit is used up");
      }
    });
  }

  it("GIVEN 5 lives and a full charge WHEN gathering THEN the fruit stays, and it still works after a life is lost", () => {
    const g = onFruit().set(0, { lives: 5, charge: 5 }).hold(0, "gather", 60);
    assert.deepEqual(values(g), { lives: 5, charge: 5 });
    assert.equal(g.state.fruits.length, FAR_FRUIT + 1);
    g.set(0, { lives: 4 }).hold(0, "gather", 1);
    assert.deepEqual(values(g), { lives: 5, charge: 5 });
    assert.equal(g.state.fruits.length, FAR_FRUIT);
  });
});

describe("R3 fruit: bring the partner back", () => {
  for (const [lives, charge] of [[5, 5], [5, 2], [1, 0], [3, 4]] as const) {
    it(`GIVEN the partner is out WHEN a player with ${lives} lives and charge ${charge} gathers THEN the partner is back with 1 life and the player's own numbers stay`, () => {
      for (const gatherer of [0, 1] as const) {
        const out = (1 - gatherer) as 0 | 1;
        const g = onFruit(1, 2).set(gatherer, { lives, charge, x: 10 * TILE }).set(out, { lives: 0 });
        g.wait(30).hold(gatherer, "gather", 1);
        assert.equal(g.player(out).lives, 1);
        assert.deepEqual(values(g, gatherer), { lives, charge });
        assert.equal(g.state.fruits.length, FAR_FRUIT, "one fruit is enough, and it is used up");
        g.expect(near(g.player(out).x, g.player(gatherer).x, TILE) && g.player(out).y === g.player(gatherer).y, "beside the gatherer");
        g.expect(fullyOnGround(g, out), "on solid ground");
        g.expect(near(g.player(out).safeSteps, SAFE_STEPS, 1), "cannot be hurt for 2.5 seconds");
        const { x } = g.player(out);
        g.hold(out, "right", 30).expect(g.player(out).x > x + TILE, "the partner can move again");
      }
    });
  }

  it("GIVEN the partner is out and a life is missing WHEN two fruits are gathered THEN the first brings back and the second heals", () => {
    const g = onFruit(2, 2).set(0, { lives: 3 }).set(1, { lives: 0 }).hold(0, "gather", 1);
    assert.deepEqual([g.player(0).lives, g.player(1).lives], [3, 1]);
    g.hold(0, "gather", 1);
    assert.deepEqual([g.player(0).lives, g.player(1).lives], [4, 1]);
  });

  it("GIVEN an out player WHEN they press gather on fruit THEN nothing happens", () => {
    const g = onFruit(1, 2).set(1, { lives: 0, x: 10 * TILE }).hold(1, "gather", 30);
    assert.equal(g.player(1).lives, 0);
    assert.equal(g.state.fruits.length, FAR_FRUIT + 1);
  });

  it("GIVEN a partner who went out far away WHEN brought back THEN they are beside the gatherer and both are on screen", () => {
    const g = play(flat(100, { 10: "P", 60: "o", 98: "F" }), 2).settle().set(1, { lives: 0 });
    g.press(0, ["right", "gather"]).until("the fruit is used", () => g.player(1).lives === 1, 1200);
    g.expect(near(g.player(1).x, g.player(0).x, TILE + 2), "beside the gatherer, who is 50 tiles further");
    for (const p of g.state.players) g.expect(p.x >= g.state.cameraX && p.x + PLAYER_WIDTH <= g.state.cameraX + 320, "on screen");
  });

  // The fruit hangs where a jump from the last ground reaches it, over a pit.
  for (const [where, ground] of [["over ground", "#########"], ["over a pit", "###...###"]] as const) {
    it(`GIVEN the gatherer is in the air ${where} WHEN the partner comes back THEN they stand beside the gatherer's last safe ground`, () => {
      const g = play(`.........\n....o....\n.........\n.........\nP.......F\n${ground}\n.........`, 2).settle().set(1, { lives: 0 });
      const safe = trackSafeGround(g, 0);
      g.press(0, ["right", "gather"]).until("at the edge", () => g.player(0).x > 2 * TILE, 120, safe.update).press(0, "jump");
      g.until("the fruit is used", () => g.player(1).lives === 1, 60, () => g.player(1).lives === 0 && safe.update());
      g.expect(!g.player(0).onGround && g.player(0).y < 3 * TILE, "the gatherer is in the air");
      g.expect(g.player(1).y === safe.y && near(g.player(1).x, safe.x, TILE + 2), `beside x=${safe.x}`);
      g.expect(fullyOnGround(g, 1), "the whole width on ground");
      g.wait(20).expect(g.player(1).lives === 1 && g.player(1).y === safe.y, "and standing, not falling");
    });
  }

  it("GIVEN a jump next to a platform WHEN the fruit is gathered at any height of it THEN the partner stands on the last safe ground, never in the air", () => {
    let inTheAir = 0;
    for (let steps = 1; steps <= 60; steps++) {
      const g = play(".........\n.........\n.....###.\n.........\n....P...F\n#########", 2).settle().set(1, { lives: 0 });
      const safe = trackSafeGround(g, 0);
      g.press(0, ["jump", "right"]).wait(steps, safe.update);
      if (g.player(0).onGround) continue;
      inTheAir += 1;
      putFruit(g);
      g.hold(0, "gather", 1);
      if (g.player(0).onGround) continue; // landed in the step of the gathering: the rule for the ground counts
      g.expect(g.player(1).lives === 1 && g.player(1).y === safe.y && near(g.player(1).x, safe.x, TILE), `gathered after ${steps} steps, ground at ${safe.y}`);
      g.expect(fullyOnGround(g, 1), "standing");
    }
    assert.ok(inTheAir > 20);
  });

  for (const [where, level] of Object.entries({
    "at the left end of the level": "P....F\n######",
    "at the right end of the level": "F....P\n######",
    "with a wall on the left": ".#P...F\n#######",
    "with a wall on the right": "F..P#..\n#######",
    "with a pit on the left": "...P...F\n.#.#####",
    "with a pit on the right": "...P...F\n####..##",
  })) {
    it(`GIVEN a gatherer ${where} WHEN the partner comes back THEN they stand next to them on safe ground`, () => {
      const g = play(level, 2).settle().set(1, { lives: 0 });
      putFruit(g);
      g.hold(0, "gather", 1);
      assert.equal(g.player(1).lives, 1);
      const gap = Math.abs(g.player(1).x - g.player(0).x);
      g.expect(gap >= PLAYER_WIDTH && gap <= TILE, `beside, not ${gap}px away`);
      g.expect(fullyOnGround(g, 1) && !insideSolid(g.state.level, g.player(1)), "safe ground, no wall");
      g.wait(60).expect(g.player(1).lives === 1 && g.player(1).onGround, "they do not fall");
    });
  }

  for (const [where, level] of [
    ["in a slot one tile wide", "#P#..F\n######"],
    ["on a pillar one tile wide", "..P..F\n..#..#"],
  ] as const) {
    it(`GIVEN a gatherer ${where} WHEN the partner comes back THEN there is no room beside, so they are at the same place, not in a wall or a pit`, () => {
      const g = play(level, 2).settle().set(1, { lives: 0 });
      putFruit(g);
      g.hold(0, "gather", 1).wait(30);
      g.expect(g.player(1).lives === 1 && samePlace(g), "at the gatherer's place");
      g.expect(!insideSolid(g.state.level, g.player(1)) && near(g.player(1).y + PLAYER_HEIGHT, TILE, 0.01), "standing");
    });
  }

  it("GIVEN solo WHEN fruit is gathered THEN there is nobody to bring back: it heals or charges", () => {
    const g = onFruit(2).set(0, { lives: 4 }).hold(0, "gather", 2);
    assert.equal(g.state.players.length, 1);
    assert.deepEqual(values(g), { lives: 5, charge: 1 });
  });
});

describe("R23 special fruit: counts as two", () => {
  const MAX = { lives: 5, charge: 5 };
  for (const [lives, charge, then] of [
    [1, 3, { lives: 3, charge: 3 }],
    [3, 0, { lives: 5, charge: 0 }],
    [4, 2, { lives: 5, charge: 3 }],
    [4, 4, MAX],
    [4, 5, MAX],
    [5, 0, { lives: 5, charge: 2 }],
    [5, 3, MAX],
    [5, 4, MAX],
  ] as const) {
    it(`GIVEN ${lives} lives and a charge of ${charge} WHEN a special fruit is gathered THEN ${then.lives} lives and a charge of ${then.charge}, in one step`, () => {
      for (const players of [1, 2] as const) {
        const g = onFruit(1, players, true).set(0, { lives, charge }).hold(0, "gather", 1);
        assert.deepEqual(values(g), then);
        assert.equal(g.state.fruits.length, FAR_FRUIT, "the fruit is used up");
      }
    });
  }

  for (const [lives, charge, then] of [
    [1, 2, { lives: 2, charge: 2 }],
    [4, 0, { lives: 5, charge: 0 }],
    [4, 5, MAX],
    [5, 2, { lives: 5, charge: 3 }],
    [5, 4, MAX],
    [5, 5, MAX],
  ] as const) {
    it(`GIVEN the partner is out WHEN a player with ${lives} lives and charge ${charge} gathers a special fruit THEN the partner is back with 1 life, and the player has ${then.lives} and ${then.charge}`, () => {
      for (const gatherer of [0, 1] as const) {
        const out = (1 - gatherer) as 0 | 1;
        const g = onFruit(1, 2, true).set(gatherer, { lives, charge, x: 10 * TILE }).set(out, { lives: 0 }).hold(gatherer, "gather", 1);
        assert.equal(g.player(out).lives, 1, "one life, not two");
        assert.deepEqual(values(g, gatherer), then);
        assert.equal(g.state.fruits.length, FAR_FRUIT, "the fruit is used up");
        g.expect(fullyOnGround(g, out) && near(g.player(out).x, g.player(gatherer).x, TILE), "beside the gatherer");
      }
    });
  }

  it("GIVEN 5 lives and a full charge WHEN gathering THEN the special fruit stays, and it is still special after a life is lost", () => {
    const g = onFruit(1, 2, true).set(0, MAX).hold(0, "gather", 60);
    assert.deepEqual(values(g), MAX);
    assert.equal(g.state.fruits.length, FAR_FRUIT + 1);
    g.set(0, { lives: 3 }).hold(0, "gather", 1);
    assert.deepEqual(values(g), MAX);
    assert.equal(g.state.fruits.length, FAR_FRUIT);
  });

  it("GIVEN a player who touches two special fruits WHEN gather is held THEN only one is used in each step", () => {
    const g = onFruit(2, 1, true).press(0, "gather").wait(1);
    assert.deepEqual([g.state.fruits.length, g.player(0).charge], [FAR_FRUIT + 1, 2]);
    g.wait(1);
    assert.deepEqual([g.state.fruits.length, g.player(0).charge], [FAR_FRUIT, 4]);
  });

  it("GIVEN a special and a normal fruit at the same place WHEN gathered THEN they count three together, in two steps", () => {
    for (const first of [true, false]) {
      const g = onFruit(1, 1, first);
      putFruit(g, 0, !first);
      g.press(0, "gather").wait(1);
      assert.equal(g.state.fruits.length, FAR_FRUIT + 1, "one in each step");
      g.wait(5);
      assert.deepEqual([g.state.fruits.length, g.player(0).charge], [FAR_FRUIT, 3]);
    }
  });

  it("GIVEN two players on one special fruit WHEN both gather in the same step THEN one of them gets both parts", () => {
    const g = onFruit(1, 2, true).set(1, { x: 10 * TILE });
    g.expect(samePlace(g), "both touch it");
    g.press(0, "gather").press(1, "gather").wait(10);
    assert.deepEqual([g.player(0).charge, g.player(1).charge].sort(), [0, 2]);
    assert.equal(g.state.fruits.length, FAR_FRUIT);
  });

  it("GIVEN a special fruit WHEN only touched, or gathered by an out player THEN nothing happens", () => {
    const g = onFruit(1, 2, true).set(0, { lives: 3 }).set(1, { lives: 0, x: 10 * TILE }).hold(1, "gather", 30);
    assert.deepEqual([g.player(0).lives, g.player(1).lives, g.state.fruits.length], [3, 0, FAR_FRUIT + 1]);
  });

  it("GIVEN a special fruit over a pit and a partner who is out WHEN gathered in the jump THEN the partner stands on the last safe ground, and the gatherer is healed", () => {
    const g = play(".........\n....*....\n.........\n.........\nP.......F\n###...###\n.........", 2).settle().set(0, { lives: 2 }).set(1, { lives: 0 });
    const safe = trackSafeGround(g, 0);
    g.press(0, ["right", "gather"]).until("at the edge", () => g.player(0).x > 2 * TILE, 120, safe.update).press(0, "jump");
    g.until("the fruit is used", () => g.state.fruits.length === 0, 60, () => g.player(1).lives === 0 && safe.update());
    g.expect(!g.player(0).onGround, "the gatherer is in the air");
    g.expect(g.player(0).lives === 3 && g.player(1).lives === 1, "one part for each");
    g.expect(g.player(1).y === safe.y && fullyOnGround(g, 1), "on the last safe ground");
  });
});
