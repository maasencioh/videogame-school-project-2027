// R5: the flying turtles. What they share with the mushrooms is tried here for the flying ones.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BARREL_SIZE, ENEMY_SIZE, FLY_RANGE, FLY_WAVE, PLAYER_HEIGHT, PLAYER_WIDTH, VIEW_WIDTH } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import { insideSolid, near, play } from "./harness.ts";
import type { Play } from "./harness.ts";

const WIDTH = 80;
const START = 40; // column of the turtle
const row = (things: Record<number, string> = {}, fill = ".") => Array.from({ length: WIDTH }, (_, x) => things[x] ?? fill).join("");
/** High sky. The turtle hangs 10 rows over the bottom. The ground is only at the left, so under the turtle is one wide pit. */
const sky = (players: 1 | 2 = 1) =>
  play([...Array.from({ length: 9 }, () => row()), row({ [START]: "t" }), ...Array.from({ length: 8 }, () => row()), row({ 2: "P", 6: "F" }), row().replace(/^.{10}/, "#".repeat(10))].join("\n"), players);
/** The turtle flies just over flat ground. */
const low = (players: 1 | 2 = 1) => play([...Array.from({ length: 8 }, () => row()), row({ 2: "P", [START]: "t", 78: "F" }), row({}, "#")].join("\n"), players);

const turtle = (g: Play) => {
  const t = g.state.enemies[0];
  assert.ok(t && t.kind === "flyingTurtle", "the flying turtle is there");
  return t;
};
/** Put player `i` at this place, with the camera, because R6 pulls back anybody who is off the screen. */
const put = (g: Play, i: 0 | 1, x: number, y: number, vy = 0) => {
  g.set(i, { x, y, vx: 0, vy, onGround: false });
  g.state.cameraX = Math.max(0, x - VIEW_WIDTH / 2);
  return g;
};

describe("R5 flying turtles: how they fly", () => {
  it("GIVEN `t` and `e` in a level WHEN the game starts THEN they are a flying turtle and a mushroom in one list", () => {
    const g = play("t....\nP.e.F\n#####");
    assert.deepEqual(g.state.enemies.map((e) => e.kind).sort(), ["flyingTurtle", "mushroom"]);
    const t = g.state.enemies.find((e) => e.kind === "flyingTurtle")!;
    assert.ok(near(t.x, 0, 2) && near(t.y, 0, 2), "where it was drawn");
  });

  it("GIVEN open sky over a pit WHEN a flying turtle flies for a minute THEN it goes left first, stays near its start, reaches both ends, and never falls", () => {
    const g = sky();
    const start = { x: turtle(g).x, y: turtle(g).y };
    assert.ok(FLY_RANGE > 0 && FLY_WAVE > 0);
    g.wait(5).expect(turtle(g).x < start.x, "it starts to the left");
    const [xs, ys]: [number[], number[]] = [[], []];
    g.wait(3600, () => {
      xs.push(turtle(g).x);
      ys.push(turtle(g).y);
    });
    assert.ok(Math.min(...xs) >= start.x - FLY_RANGE - 0.01 && Math.max(...xs) <= start.x + FLY_RANGE + 0.01, `x from ${Math.min(...xs)} to ${Math.max(...xs)}, start ${start.x}`);
    assert.ok(near(Math.min(...xs), start.x - FLY_RANGE, 2) && near(Math.max(...xs), start.x + FLY_RANGE, 2), "it reaches both ends");
    assert.ok(Math.min(...ys) >= start.y - FLY_WAVE - 0.01 && Math.max(...ys) <= start.y + FLY_WAVE + 0.01, `y from ${Math.min(...ys)} to ${Math.max(...ys)}, start ${start.y}`);
    assert.ok(Math.max(...ys) - Math.min(...ys) >= FLY_WAVE, "it goes up and down");
    const jumps = xs.slice(1).map((x, i) => Math.hypot(x - xs[i]!, ys[i + 1]! - ys[i]!));
    assert.ok(Math.max(...jumps) < 4, "it flies, it does not jump from place to place");
  });

  it("GIVEN walls closer than its range WHEN it flies THEN it turns at both", () => {
    const wall = { [START - 2]: "#", [START + 2]: "#" };
    const g = play([...Array.from({ length: 6 }, () => row(wall)), row({ ...wall, [START]: "t" }), ...Array.from({ length: 6 }, () => row(wall)), row({ ...wall, 2: "P", 5: "F" }), row({}, "#")].join("\n"));
    const xs: number[] = [];
    g.wait(1200, () => {
      xs.push(turtle(g).x);
      g.expect(!insideSolid(g.state.level, turtle(g), ENEMY_SIZE, ENEMY_SIZE), "inside a wall");
    });
    if (FLY_RANGE > TILE) {
      assert.ok(near(Math.min(...xs), (START - 1) * TILE, 3), "it reaches the left wall");
      assert.ok(near(Math.max(...xs) + ENEMY_SIZE, (START + 2) * TILE, 3), "it reaches the right wall");
    }
  });

  for (const [what, level] of [
    ["just over the ground", [row(), row(), row(), row({ 2: "P", 5: "F", [START]: "t" }), row({}, "#")]],
    ["just under a ceiling", [row({}, "#"), row({ [START]: "t" }), row(), row({ 2: "P", 5: "F" }), row({}, "#")]],
    ["in a tunnel one tile high", [row({ 2: ".", 3: ".", 4: ".", 5: "." }, "#"), row({ 2: "P", 5: "F", [START]: "t" }), row({}, "#")]],
    ["over steps", [row(), row(), row({ [START - 2]: "#", [START + 3]: "#" }), row({ 2: "P", 5: "F", [START]: "t", [START - 1]: "#", [START + 2]: "#" }), row({}, "#")]],
    ["at the left end of the level", [row({ 0: "t" }), row(), row(), row({ 2: "P", 5: "F" }), row({}, "#")]],
    ["at the right end of the level", [row({ [WIDTH - 1]: "t" }), row(), row(), row({ 2: "P", 5: "F" }), row({}, "#")]],
  ] as const) {
    it(`GIVEN a flying turtle ${what} WHEN it flies THEN it is never inside solid ground, and it keeps moving`, () => {
      const g = play(level.join("\n"));
      const xs: number[] = [];
      g.wait(1200, () => {
        g.expect(!insideSolid(g.state.level, turtle(g), ENEMY_SIZE, ENEMY_SIZE), "inside solid ground");
        xs.push(turtle(g).x);
      });
      assert.ok(Math.max(...xs) - Math.min(...xs) > 1.5, "it got stuck");
      assert.ok(new Set(xs.slice(-200)).size > 3, "it got stuck later");
    });
  }

  it("GIVEN the same level WHEN played twice THEN it flies the same way, also after a restart", () => {
    const path = (g: Play) => {
      const places: string[] = [];
      g.wait(400, () => places.push(`${turtle(g).x},${turtle(g).y}`));
      return places;
    };
    const g = sky();
    const first = path(g);
    assert.deepEqual(path(sky()), first);
    g.set(0, { lives: 1, y: 5000, onGround: false }).wait(2).expect(g.state.status === "lost", "lost");
    g.press(0, "start").wait(1).release(0, "start");
    // The step of the restart is already the first step of the new game.
    assert.deepEqual(path(g).slice(0, 399), first.slice(1));
  });
});

describe("R5 flying turtles: the same rules as mushrooms", () => {
  it("GIVEN a player in its way WHEN it flies into them THEN they lose one life and it goes on", () => {
    const g = low();
    put(g, 0, turtle(g).x - 20, 9 * TILE - PLAYER_HEIGHT);
    g.until("it touches the player", () => g.player(0).lives < 5, 120);
    assert.equal(g.player(0).lives, 4);
    assert.equal(g.state.enemies.length, 1);
    g.wait(60).expect(g.player(0).lives === 4, "the safe time counts for flying turtles too");
  });

  it("GIVEN a player who jumps into it from below WHEN they touch THEN it costs a life", () => {
    const g = sky();
    const t = turtle(g);
    put(g, 0, t.x + 1, t.y + 6, -2).wait(1);
    g.expect(g.player(0).lives === 4 && g.state.enemies.length === 1, "hurt from below");
  });

  it("GIVEN a player over it WHEN they land on it in the air THEN it is gone, they bounce and lose nothing", () => {
    const g = sky();
    const t = turtle(g);
    put(g, 0, t.x + 1, t.y - PLAYER_HEIGHT - 5, 1);
    g.until("they land on it", () => g.state.enemies.length === 0, 20);
    g.expect(g.player(0).vy < 0 && g.player(0).lives === 5, "a bounce");
  });

  for (const [facing, way] of [[1, "right"], [-1, "left"]] as const) {
    it(`GIVEN it is near on the ${way} WHEN the player punches that way THEN one punch defeats it, and a punch the other way does not`, () => {
      for (const looks of [facing, -facing] as (1 | -1)[]) {
        const g = low();
        const t = turtle(g);
        put(g, 0, facing === 1 ? t.x - PLAYER_WIDTH - 8 : t.x + ENEMY_SIZE + 8, 9 * TILE - PLAYER_HEIGHT).set(0, { facing: looks });
        g.hold(0, "punch", 1);
        assert.equal(g.state.enemies.length, looks === facing ? 0 : 1);
      }
    });
  }

  it("GIVEN it is on screen WHEN the rabbit uses the frenzy THEN it is gone, and off screen it stays", () => {
    for (const [distance, left] of [[100, 0], [VIEW_WIDTH, 1]] as const) {
      const g = low();
      put(g, 0, turtle(g).x - distance, 9 * TILE - PLAYER_HEIGHT).set(0, { charge: 5 }).hold(0, "superPower", 1);
      assert.equal(g.state.enemies.length, left, `${distance}px away`);
      assert.equal(g.player(0).charge, 0);
    }
  });

  it("GIVEN a barrel in the air WHEN it touches a flying turtle THEN it explodes there and the turtle is gone", () => {
    const g = sky(2);
    const t = turtle(g);
    g.state.barrels.push({ x: t.x + 1, y: t.y - BARREL_SIZE - 6, vx: 0, vy: 1 });
    g.until("the barrel is gone", () => g.state.barrels.length === 0, 60);
    assert.equal(g.state.explosions.length, 1, "it exploded, far over the pit");
    assert.equal(g.state.enemies.length, 0);
  });

  it("GIVEN a barrel that explodes on the ground WHEN a flying turtle is in the blast THEN it is gone", () => {
    const g = low(2);
    g.state.barrels.push({ x: turtle(g).x + ENEMY_SIZE + 12, y: 9 * TILE - BARREL_SIZE - 3, vx: 0, vy: 2 });
    g.until("the barrel is gone", () => g.state.barrels.length === 0, 60);
    assert.equal(g.state.enemies.length, 0);
  });

  it("GIVEN an out player or a player in the safe time WHEN it flies over them THEN nothing happens", () => {
    for (const values of [{ lives: 0 }, { safeSteps: 90 }]) {
      const g = low(2);
      put(g, 1, turtle(g).x, 9 * TILE - PLAYER_HEIGHT).set(1, values);
      const { lives } = g.player(1);
      g.set(0, { x: turtle(g).x - 140, y: 9 * TILE - PLAYER_HEIGHT, safeSteps: 90 });
      g.wait(60);
      assert.equal(g.player(1).lives, lives);
      assert.equal(g.state.enemies.length, 1);
    }
  });
});
