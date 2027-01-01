// R1, R4 and R5: the punch, the rabbit's frenzy and the gorilla's barrel.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BARREL_SIZE, BLAST_RADIUS, ENEMY_SIZE, PLAYER_WIDTH, PUNCH_REACH, VIEW_WIDTH } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import { flat, insideSolid, near, play, putFruit, putMushroom } from "./harness.ts";
import type { Play } from "./harness.ts";

const GROUND = 4 * TILE; // the ground of flat()
const arena = (players: 1 | 2 = 1) => play(flat(100, { 50: "P", 98: "F" }), players).settle();

const mushroom = putMushroom;
/** A mushroom in front of (or behind) the player: `gap` px between the two boxes. */
const mushroomAt = (g: Play, i: 0 | 1, side: 1 | -1, gap: number) =>
  mushroom(g, side === 1 ? g.player(i).x + PLAYER_WIDTH + gap : g.player(i).x - gap - ENEMY_SIZE);
const mushrooms = (g: Play) => g.state.enemies.length;

describe("R5 punch", () => {
  for (const [player, who] of [[0, "the rabbit"], [1, "the gorilla"]] as const) {
    for (const [facing, way] of [[1, "right"], [-1, "left"]] as const) {
      it(`GIVEN ${who} looks ${way} WHEN they punch THEN a mushroom in reach in front is gone, and one out of reach or behind stays`, () => {
        const punch = (side: 1 | -1, gap: number) => {
          const g = arena(2).set(player, { facing });
          g.set(player === 0 ? 1 : 0, { x: g.state.cameraX + 10 }); // the partner is out of the way
          mushroomAt(g, player, side, gap);
          g.tap(player, "punch");
          g.expect(g.state.players.every((p) => p.lives === 5), "nobody is hurt");
          return mushrooms(g);
        };
        assert.ok(PUNCH_REACH > 2);
        for (const gap of [1, PUNCH_REACH / 2, PUNCH_REACH - 1]) assert.equal(punch(facing, gap), 0, `${gap}px in front is in reach`);
        for (const gap of [PUNCH_REACH + 1, PUNCH_REACH + 30]) assert.equal(punch(facing, gap), 1, `${gap}px in front is out of reach`);
        for (const gap of [1, PUNCH_REACH / 2, PUNCH_REACH]) assert.equal(punch(facing === 1 ? -1 : 1, gap), 1, `${gap}px behind is never hit`);
      });
    }
  }

  it("GIVEN a mushroom in front but far above WHEN the player punches THEN it stays", () => {
    const g = arena();
    mushroom(g, g.player(0).x + PLAYER_WIDTH + 1, GROUND - ENEMY_SIZE - 40);
    g.hold(0, "punch", 1).expect(mushrooms(g) === 1, "the punch goes forward, not up");
  });

  it("GIVEN a walking mushroom WHEN it comes in reach and the player punches THEN one punch defeats it", () => {
    const g = play(flat(30, { 4: "P", 14: "e", 28: "F" })).settle();
    g.until("the mushroom is near", () => g.state.enemies[0]!.x - g.player(0).x - PLAYER_WIDTH < PUNCH_REACH - 1, 1800);
    g.tap(0, "punch").expect(mushrooms(g) === 0 && g.player(0).lives === 5, "defeated, and nobody is hurt");
  });

  it("R1 GIVEN punch stays held WHEN a mushroom comes in reach later THEN it is not hit until the button is pressed again", () => {
    const g = arena().press(0, "punch").wait(60);
    mushroomAt(g, 0, 1, 2);
    g.wait(60).expect(mushrooms(g) === 1, "a held button punches only once");
    g.release(0, "punch").wait(1).tap(0, "punch").expect(mushrooms(g) === 0, "a fresh press punches");
  });

  it("R1 GIVEN two quick presses WHEN a new mushroom stands there the second time THEN both are defeated", () => {
    const g = arena();
    mushroomAt(g, 0, 1, 2);
    g.tap(0, "punch").expect(mushrooms(g) === 0, "first");
    mushroomAt(g, 0, 1, 2);
    g.tap(0, "punch").expect(mushrooms(g) === 0, "second");
  });

  it("GIVEN a punch WHEN done THEN it needs no charge and uses none", () => {
    for (const charge of [0, 3, 5]) assert.equal(arena().set(0, { charge }).tap(0, "punch").player(0).charge, charge);
  });

  it("R2 GIVEN an out player WHEN they press punch and super power with a full charge THEN nothing happens", () => {
    for (const i of [0, 1] as const) {
      const g = arena(2).set(i, { lives: 0, charge: 5 });
      mushroomAt(g, i, 1, 20);
      mushroomAt(g, i, 1, 2);
      g.tap(i, "punch").tap(i, "superPower").wait(5);
      assert.equal(mushrooms(g), 2);
      assert.equal(g.state.barrels.length, 0);
      assert.equal(g.player(i).charge, 5);
    }
  });
});

describe("R4 super power: the charge", () => {
  it("GIVEN a new game WHEN it starts THEN player 1 is the rabbit and player 2 the gorilla, and alone you are the rabbit", () => {
    assert.deepEqual(arena(1).state.players.map((p) => p.character), ["rabbit"]);
    assert.deepEqual(arena(2).state.players.map((p) => p.character), ["rabbit", "gorilla"]);
  });

  for (const i of [0, 1] as const) {
    it(`GIVEN player ${i + 1} has less than 5 charges WHEN they press super power THEN nothing happens`, () => {
      for (const charge of [0, 4]) {
        const g = arena(2).set(i, { charge });
        mushroomAt(g, i, 1, 30);
        g.tap(i, "superPower").wait(60);
        assert.equal(mushrooms(g), 1);
        assert.equal(g.player(i).charge, charge);
        assert.equal(g.state.barrels.length + g.state.explosions.length, 0);
      }
    });

    it(`GIVEN player ${i + 1} has 5 charges WHEN they press super power THEN their charge is 0, also without a mushroom, and the partner's stays`, () => {
      const g = arena(2).set(0, { charge: 5 }).set(1, { charge: 5 }).hold(i, "superPower", 1);
      assert.deepEqual(g.state.players.map((p) => p.charge), i === 0 ? [0, 5] : [5, 0]);
    });

    it(`R1 GIVEN player ${i + 1} holds super power WHEN the charge gets full later THEN it waits for a fresh press`, () => {
      const g = arena(2).set(i, { charge: 4 }).press(i, "superPower").wait(5);
      putFruit(g, i);
      g.hold(i, "gather", 1).wait(30);
      assert.equal(g.player(i).charge, 5, "charged by the fruit, and not fired by the held button");
      assert.equal(g.release(i, "superPower").wait(1).hold(i, "superPower", 1).player(i).charge, 0);
      g.press(i, "superPower").set(i, { charge: 5 }).wait(30);
      assert.equal(g.player(i).charge, 5, "one press is one super power");
    });
  }
});

describe("R4 the rabbit's frenzy", () => {
  for (const players of [1, 2] as const) {
    it(`GIVEN ${players} player(s) and mushrooms all over WHEN the rabbit uses it THEN all on screen are gone at once, and those just outside stay`, () => {
      const g = arena(players).set(0, { charge: 5 });
      const left = g.state.cameraX;
      const right = left + VIEW_WIDTH;
      const inside = [left, left + 60, right - 60, right - ENEMY_SIZE].map((x) => mushroom(g, x));
      inside.push(mushroom(g, left + 200, 0)); // at the top of the screen
      const outside = [left - ENEMY_SIZE - 1, left - 100, right + 1, right + 100].map((x) => mushroom(g, x));
      g.hold(0, "superPower", 1);
      assert.ok(inside.every((t) => !g.state.enemies.includes(t)), "all on screen are gone");
      assert.ok(outside.every((t) => g.state.enemies.includes(t)), "all off screen stay");
      assert.equal(g.state.barrels.length, 0, "no barrel");
      g.expect(g.state.players.every((p) => p.lives === 5), "nobody is hurt");
    });
  }

  it("GIVEN the frenzy is over WHEN another mushroom comes on screen THEN it stays", () => {
    const g = arena().set(0, { charge: 5 }).tap(0, "superPower").wait(120);
    mushroomAt(g, 0, 1, 60);
    g.wait(60).expect(mushrooms(g) === 1, "a new mushroom");
  });
});

describe("R4 the gorilla's barrel", () => {
  /** Put a barrel in the air by hand. */
  const barrel = (g: Play, x: number, y: number, vx = 0, vy = 0) => g.state.barrels.push({ x, y, vx, vy });
  const gone = (g: Play, check: () => void = () => {}) => g.until("the barrel is gone", () => g.state.barrels.length === 0, 600, check);

  for (const [facing, way] of [[1, "right"], [-1, "left"]] as const) {
    it(`GIVEN the gorilla looks ${way} WHEN it throws THEN one barrel flies ${way} in an arc and explodes on the ground`, () => {
      const g = arena(2).set(1, { facing, charge: 5 });
      const { x } = g.player(1);
      mushroom(g, g.state.cameraX + (facing === 1 ? 4 : VIEW_WIDTH - 20)); // behind the gorilla, on screen: not a frenzy
      g.hold(1, "superPower", 1);
      assert.equal(g.state.barrels.length, 1);
      const path = [{ ...g.state.barrels[0]! }];
      gone(g, () => path.push(...g.state.barrels.map((b) => ({ ...b }))));
      assert.ok(path.every((b, i) => i === 0 || (b.x - path[i - 1]!.x) * facing > 0), `always further ${way}`);
      const top = path.reduce((best, b, i) => (b.y < path[best]!.y ? i : best), 0);
      assert.ok(top > 0 && top < path.length - 1 && path.at(-1)!.y > path[top]!.y + 4, "up first, then down");
      assert.ok((path.at(-1)!.x - x) * facing > TILE, "it lands away from the gorilla");
      assert.equal(g.state.explosions.length, 1);
      assert.ok(near(g.state.explosions[0]!.y, GROUND, BARREL_SIZE + 6), "it explodes on the ground");
      assert.equal(mushrooms(g), 1, "the mushroom behind is far from the blast");
    });
  }

  it("GIVEN mushrooms at any distance from a barrel WHEN it hits one THEN everyone in the blast is gone and everyone outside stays", () => {
    const seen = { gone: 0, stays: 0 };
    for (let offset = -BLAST_RADIUS * 2; offset <= BLAST_RADIUS * 2; offset += 3) {
      const g = arena(2);
      const target = mushroom(g, 30 * TILE);
      barrel(g, target.x + (ENEMY_SIZE - BARREL_SIZE) / 2, target.y - BARREL_SIZE - 8, 0, 1);
      const other = mushroom(g, target.x + offset);
      gone(g);
      assert.ok(!g.state.enemies.includes(target), "the mushroom it touched is gone");
      const blast = g.state.explosions[0];
      assert.ok(blast, "there is an explosion");
      assert.ok(near(blast.x, target.x + ENEMY_SIZE / 2, 2) && blast.y < GROUND - ENEMY_SIZE / 2, "x and y are the centre, on top of the mushroom");
      const reach = (x: number, y: number) => Math.hypot(x - blast.x, y - blast.y);
      const nearest = reach(Math.max(other.x, Math.min(blast.x, other.x + ENEMY_SIZE)), Math.max(other.y, Math.min(blast.y, other.y + ENEMY_SIZE)));
      const farthest = Math.max(...[other.x, other.x + ENEMY_SIZE].flatMap((x) => [other.y, other.y + ENEMY_SIZE].map((y) => reach(x, y))));
      if (farthest <= BLAST_RADIUS) {
        seen.gone += 1;
        assert.ok(!g.state.enemies.includes(other), `all of it is in the blast, ${offset}px away`);
      } else if (nearest > BLAST_RADIUS) {
        seen.stays += 1;
        assert.ok(g.state.enemies.includes(other), `none of it is in the blast, ${offset}px away`);
      }
    }
    assert.ok(seen.gone > 2 && seen.stays > 2, JSON.stringify(seen));
  });

  it("GIVEN a mushroom in the way WHEN the gorilla throws THEN the barrel does not fly through it", () => {
    let hits = 0;
    for (let gap = 2; gap < 200; gap += 3) {
      const g = arena(2).set(1, { charge: 5, facing: 1 });
      // A whole row of mushrooms on top of each other: a barrel at any height must hit one.
      for (let y = GROUND - ENEMY_SIZE; y > -6 * TILE; y -= ENEMY_SIZE) mushroom(g, g.player(1).x + PLAYER_WIDTH + gap, y);
      const before = mushrooms(g);
      g.hold(1, "superPower", 1);
      gone(g, () => g.expect(g.state.barrels.every((b) => b.x < g.player(1).x + PLAYER_WIDTH + gap + ENEMY_SIZE), "flew through"));
      // A throw lands on the ground at some distance. Mushrooms beyond its blast are safe, all nearer ones must be hit.
      const landedBefore = g.state.explosions[0]!.x + BLAST_RADIUS < g.player(1).x + PLAYER_WIDTH + gap;
      if (landedBefore) assert.ok(gap > 2 * TILE, "a throw goes further than that");
      else hits += 1;
      assert.equal(mushrooms(g) < before, !landedBefore, `mushrooms ${gap}px away`);
    }
    assert.ok(hits > 10);
  });

  it("GIVEN a wall one tile thick WHEN a barrel is thrown from any distance THEN it explodes there or before, never behind", () => {
    const wall = 30;
    const level = [...Array.from({ length: 14 }, () => `${".".repeat(wall)}#${".".repeat(19)}`), `${".".repeat(10)}P${".".repeat(wall - 11)}#${".".repeat(18)}F`, "#".repeat(50)].join("\n");
    let onWall = 0;
    for (let distance = 0; distance < 160; distance += 3) {
      const g = play(level, 2).settle();
      g.set(1, { x: wall * TILE - PLAYER_WIDTH - distance, charge: 5, facing: 1 }).set(0, { x: wall * TILE - PLAYER_WIDTH - distance });
      g.state.cameraX = wall * TILE - 200;
      g.hold(1, "superPower", 1);
      gone(g, () => g.expect(g.state.barrels.every((b) => b.x < wall * TILE), "the barrel is in or behind the wall"));
      const blast = g.state.explosions[0];
      assert.ok(blast && blast.x <= wall * TILE + BARREL_SIZE, `it explodes on this side, from ${distance}px`);
      if (blast.y < 15 * TILE - BARREL_SIZE) onWall += 1;
      g.expect(g.state.players.every((p) => p.lives === 5 && !insideSolid(g.state.level, p)), "nobody is hurt or pushed in the wall");
    }
    assert.ok(onWall > 3, "some of them hit the wall above the ground");
  });

  it("GIVEN the end of the level WHEN a barrel flies there THEN it explodes as on a wall", () => {
    for (const [facing, x] of [[1, 100 * TILE - PLAYER_WIDTH - 20], [-1, 20]] as const) {
      const g = play(flat(100, { 50: "P", 60: "F" }), 2).settle().set(0, { x }).set(1, { x, facing, charge: 5 });
      g.state.cameraX = facing === 1 ? 100 * TILE - VIEW_WIDTH : 0;
      g.hold(1, "superPower", 1);
      gone(g, () => g.expect(g.state.barrels.every((b) => b.x >= -BARREL_SIZE && b.x <= 100 * TILE), "it left the level"));
      assert.equal(g.state.explosions.length, 1);
    }
  });

  it("GIVEN a pit WHEN the barrel falls in THEN it is gone without an explosion, and no mushroom is hurt", () => {
    const g = play(`${".".repeat(10)}P${".".repeat(48)}F\n${"#".repeat(13)}${".".repeat(40)}#######`, 2).settle();
    g.set(1, { facing: 1, charge: 5 });
    const far = mushroom(g, 55 * TILE, TILE - ENEMY_SIZE);
    const beside = mushroom(g, 2 * TILE, TILE - ENEMY_SIZE);
    g.hold(1, "superPower", 1).expect(g.state.barrels.length === 1, "it is thrown");
    gone(g, () => assert.equal(g.state.explosions.length, 0));
    assert.equal(g.state.explosions.length, 0);
    assert.ok(g.state.enemies.includes(far) && g.state.enemies.includes(beside));
  });

  it("GIVEN players in the way of the barrel and in the blast WHEN it explodes THEN nobody loses a life", () => {
    let blasts = 0;
    for (let distance = 0; distance < 160; distance += 4) {
      const g = arena(2).set(1, { facing: 1, charge: 5 });
      g.set(0, { x: g.player(1).x + distance });
      mushroomAt(g, 0, 1, 3); // the blast is beside player 1
      g.hold(1, "superPower", 1);
      gone(g);
      blasts += g.state.explosions.length;
      g.wait(60);
      assert.deepEqual(g.state.players.map((p) => p.lives), [5, 5], `partner ${distance}px away`);
      assert.deepEqual(g.state.players.map((p) => p.safeSteps), [0, 0], "nobody was hit at all");
    }
    assert.ok(blasts > 30);
  });

  it("GIVEN a barrel that touches only a player WHEN it flies on THEN it does not explode", () => {
    const g = arena(2);
    barrel(g, g.player(0).x, g.player(0).y - 2, 0, -2);
    g.wait(1);
    assert.equal(g.state.barrels.length, 1);
    assert.equal(g.state.explosions.length, 0);
  });

  it("GIVEN an explosion WHEN time passes THEN it counts down and is removed", () => {
    const g = arena(2);
    barrel(g, 30 * TILE, GROUND - BARREL_SIZE - 4, 0, 1);
    gone(g);
    let left = g.state.explosions[0]!.stepsLeft;
    assert.ok(left > 1, "it is seen for more than one step");
    g.until("the explosion is over", () => g.state.explosions.length === 0, 300, () => {
      const now = g.state.explosions[0]?.stepsLeft ?? 0;
      assert.equal(now, left - 1);
      left = now;
    });
    // Only for drawing: a mushroom that walks in later is not hurt by it.
    barrel(g, 30 * TILE, GROUND - BARREL_SIZE - 4, 0, 1);
    gone(g);
    mushroom(g, 30 * TILE);
    g.wait(60).expect(mushrooms(g) === 1, "the blast hits once, when the barrel explodes");
  });

  it("GIVEN a barrel in the air WHEN the gorilla goes out THEN the barrel still defeats the mushroom", () => {
    const g = arena(2);
    const target = mushroom(g, 48 * TILE);
    barrel(g, target.x, target.y - 30, 0, 1);
    g.set(1, { lives: 0 });
    gone(g);
    assert.equal(mushrooms(g), 0);
  });
});
