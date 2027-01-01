// B4: the ink of the turtle boss, and the monster that grows out of it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BARREL_SIZE, INK_MONSTER_STEPS, INK_SIZE, PLAYER_WIDTH } from "../src/core/game.ts";
import type { Ink } from "../src/core/game.ts";
import { ARENA, bossOf, centre, dropOn, fight, near, punchBoss, putPlayer, sizeOf } from "./harness.ts";
import type { Play } from "./harness.ts";

const X = ARENA.left + 60;
const inkCentre = (ink: Ink) => ink.x + INK_SIZE / 2;
/** The turtle boss stays at the other end of the arena, too far to punch. */
const keepAway = (g: Play) => void (bossOf(g).x = ARENA.right - sizeOf(bossOf(g)).width);

/** The ink has just left the boss, towards a player who stands at X. */
function thrown(): Play {
  const g = putPlayer(fight("turtleBoss"), 0, X);
  keepAway(g);
  g.until("the ink flies", () => !!g.state.ink, 1800, () => {
    keepAway(g);
    putPlayer(g, 0, X);
  });
  assert.equal(g.player(0).lives, 5, "nothing has hurt the player yet");
  return g;
}

/** A monster in the arena that has just grown. */
function withMonster(players: 1 | 2 = 1): Play & { ink: Ink } {
  const g = fight("turtleBoss", players);
  keepAway(g);
  const ink: Ink = { x: X, y: ARENA.ground - INK_SIZE, vx: 0, vy: 0, state: "monster", stepsLeft: INK_MONSTER_STEPS };
  g.state.ink = ink;
  return Object.assign(g, { ink });
}

describe("B4 the ink", () => {
  it("L3 GIVEN a player on either side WHEN the turtle boss throws THEN the ink starts above his hit area and in front of him, at his raised hand", () => {
    for (const side of [-1, 1] as const) {
      const g = fight("turtleBoss");
      const stay = () => {
        putPlayer(g, 0, ARENA.middle + side * 100).set(0, { safeSteps: 2 });
        bossOf(g).x = ARENA.middle - sizeOf(bossOf(g)).width / 2;
      };
      stay();
      g.until("the ink flies", () => !!g.state.ink, 1800, stay);
      const ink = g.state.ink!;
      const inFront = (inkCentre(ink) - ARENA.middle) * side;
      assert.equal(bossOf(g).facing, side);
      assert.ok(inFront > 4 && inFront < 30, `${inFront}px in front of his middle`);
      const above = bossOf(g).y - (ink.y + INK_SIZE / 2);
      assert.ok(above > 0 && above < 25, `${above}px above his hit area`);
    }
  });

  it("GIVEN a player who stands still WHEN the turtle boss throws THEN the ink flies in an arc to them, is a puddle for at least 30 steps, and only the monster hurts", () => {
    const g = thrown();
    const seen: Record<Ink["state"], number> = { flying: 0, puddle: 0, monster: 0 };
    const path = [{ ...g.state.ink! }];
    let puddle: { x: number; y: number } | undefined;
    g.until("the monster is there", () => g.state.ink?.state === "monster", 600, () => {
      keepAway(g);
      const ink = g.state.ink;
      assert.ok(ink, "the ink is always there");
      seen[ink.state] += 1;
      if (ink.state === "flying") path.push({ ...ink });
      if (ink.state === "puddle") {
        puddle ??= { x: ink.x, y: ink.y };
        assert.deepEqual({ x: ink.x, y: ink.y }, puddle, "a puddle does not move");
      }
      if (ink.state !== "monster") assert.equal(g.player(0).lives, 5, `${ink.state} ink does no harm`);
    });
    assert.ok(seen.flying > 10 && seen.puddle >= 30, JSON.stringify(seen));
    const top = Math.min(...path.map(({ y }) => y));
    assert.ok(top < path[0]!.y && top < path.at(-1)!.y - 8, "up first, then down");
    assert.ok(near(inkCentre(g.state.ink!), centre(X), 6), `the monster grows at ${inkCentre(g.state.ink!)}, they stood at ${centre(X)}`);
    assert.ok(near(g.state.ink!.y + INK_SIZE, ARENA.ground, 0.01), "on the ground");
    g.wait(1);
    assert.equal(g.player(0).lives, 4, "the monster hurts on contact");
  });

  it("GIVEN a player who stays in the monster WHEN it grew THEN they lose a life, then another after the safe time, and it is gone exactly 300 steps after it grew", () => {
    assert.equal(INK_MONSTER_STEPS, 300);
    const g = thrown();
    g.until("the monster is there", () => g.state.ink?.state === "monster", 600, () => keepAway(g));
    const { x, y } = g.state.ink!;
    for (let steps = 1; steps < 300; steps++) {
      g.wait(1);
      keepAway(g);
      assert.deepEqual([g.state.ink?.state, g.state.ink?.x, g.state.ink?.y], ["monster", x, y], `after ${steps} steps`);
    }
    g.wait(1);
    assert.equal(g.state.ink, undefined);
    assert.equal(g.player(0).lives, 3, "5 seconds are two safe times of 2.5 seconds");
  });

  it("GIVEN a long fight WHEN ink is thrown again and again THEN there is one at a time, in the order flying, puddle, monster, gone", () => {
    const g = fight("turtleBoss");
    const next = { none: "flying", flying: "puddle", puddle: "monster", monster: "none" };
    let last: keyof typeof next = "none";
    let thrown = 0;
    g.press(0, "right").wait(7200, () => {
      g.set(0, { lives: 5, safeSteps: 2 });
      if (g.state.tick % 200 === 0) g.release(0, ["left", "right"]).press(0, g.state.tick % 400 === 0 ? "right" : "left");
      const now = g.state.ink?.state ?? "none";
      if (now === last) return;
      assert.equal(now, next[last], `after ${last}`);
      if (now === "flying") thrown += 1;
      if (now === "puddle") g.expect(g.state.ink!.x >= ARENA.left && g.state.ink!.x + INK_SIZE <= ARENA.right, "in the arena");
      last = now;
    });
    assert.ok(thrown >= 4, `thrown ${thrown} times in two minutes`);
  });

  it("GIVEN the monster WHEN it is punched, jumped on, or hit by the frenzy, a barrel or a blast THEN nothing happens to it", () => {
    const beside = (g: Play) => putPlayer(g, 0, X - PLAYER_WIDTH - 3).set(0, { facing: 1, charge: 5 });
    const tries: Record<string, (g: Play) => void> = {
      punch: (g) => beside(g).tap(0, "punch"),
      landing: (g) => dropOn(g, 0, g.state.ink!, INK_SIZE).wait(3),
      frenzy: (g) => beside(g).tap(0, "superPower"),
      blast: (g) => {
        g.state.barrels.push({ x: X, y: ARENA.ground - BARREL_SIZE - 2, vx: 0, vy: 3 });
        g.until("it explodes", () => g.state.explosions.length > 0, 10);
      },
    };
    for (const [name, act] of Object.entries(tries)) {
      const g = withMonster();
      const { tick } = g.state;
      act(g);
      g.wait(20);
      const { ink } = g.state;
      assert.deepEqual([ink?.state, ink?.x, ink?.y, ink?.stepsLeft], ["monster", X, ARENA.ground - INK_SIZE, 300 - (g.state.tick - tick)], name);
    }
  });

  it("GIVEN the monster WHEN a player lands on it THEN they lose a life", () => {
    const g = withMonster(2);
    dropOn(g, 1, g.state.ink!, INK_SIZE).wait(5);
    assert.deepEqual(g.state.players.map((p) => p.lives), [5, 4]);
  });

  it("GIVEN the monster WHEN a barrel comes THEN it flies through without an explosion", () => {
    const g = withMonster();
    const barrel = { x: X - BARREL_SIZE - 2, y: ARENA.ground - INK_SIZE, vx: 4, vy: -1.5 };
    g.state.barrels.push(barrel);
    let inside = 0;
    g.until("it is past the monster", () => (g.state.barrels[0]?.x ?? 0) > X + INK_SIZE, 15, () => {
      assert.equal(g.state.explosions.length, 0);
      const b = g.state.barrels[0]!;
      if (b.x + BARREL_SIZE > X && b.x < X + INK_SIZE && b.y + BARREL_SIZE > ARENA.ground - INK_SIZE) inside += 1;
    });
    assert.ok(inside > 1, "it really went through");
  });

  it("GIVEN ink in any state WHEN the turtle boss is defeated THEN the ink is gone too", () => {
    for (const state of ["flying", "puddle", "monster"] as const) {
      const g = withMonster();
      g.state.ink = { x: X, y: ARENA.ground - INK_SIZE - (state === "flying" ? 30 : 0), vx: 0, vy: 0, state, stepsLeft: 100 };
      bossOf(g).hitsLeft = 1;
      punchBoss(g);
      assert.deepEqual([g.state.status, g.state.ink], ["won", undefined], state);
    }
  });
});
