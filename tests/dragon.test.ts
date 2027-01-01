// D3 to D7: what only the old dragon does. What he shares with the other bosses is in boss.test.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BOSS_SIZE, BURN_STEPS, FIRE, FIRE_REST_STEPS, FIRE_WARNING_STEPS, FLAME_STEPS, PLAYER_HEIGHT, PLAYER_WIDTH, burningGround } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import { level3 } from "../src/levels/level3.ts";
import { ARENA, bossOf, fight, near, play, punchBoss, putPlayer } from "./harness.ts";
import type { Button, Play } from "./harness.ts";

const HALF = BOSS_SIZE.oldDragon.width / 2;
const SIDES = [-1, 1] as const;
const middleOf = (g: Play) => bossOf(g).x + HALF;
/** Player 1 stands with their middle this far in front of his middle (behind him when negative), `up` px above the ground. */
const stand = (g: Play, distance: number, up = 0) => putPlayer(g, 0, middleOf(g) + bossOf(g).facing * distance - PLAYER_WIDTH / 2, up);

/** The warning of the fire has just begun. His middle is at `middle` and he looks to this side. */
function warning(g: Play, side: 1 | -1, middle: number): Play {
  const boss = bossOf(g);
  boss.superIn = 0;
  g.until("he breathes in", () => boss.state === "superWarning", 5, () => {
    boss.x = middle - HALF;
    stand(g, 0).set(0, { x: middle + side * 90 - PLAYER_WIDTH / 2, safeSteps: 0 });
  });
  boss.x = middle - HALF;
  assert.equal(boss.facing, side);
  return g;
}
const fightAt = (side: 1 | -1, middle: number) => {
  const g = fight("oldDragon");
  bossOf(g).x = middle - HALF;
  putPlayer(g, 0, middle + side * 90 - PLAYER_WIDTH / 2);
  return warning(g, side, middle);
};
const burning = (g: Play, each?: () => void) => g.until("the ground burns", () => !!g.state.flames, 100, each);

describe("D4 how the dragon walks and when he swipes", () => {
  it("GIVEN a player far away WHEN he walks there THEN it is 0.6 px per step, and he starts the swipe when the player is within 56 px of his middle", () => {
    const g = fight("oldDragon");
    bossOf(g).x = ARENA.right - 60;
    const before = bossOf(g).x;
    putPlayer(g, 0, ARENA.middle).wait(50);
    assert.ok(near(before - bossOf(g).x, 30, 0.7), `${before - bossOf(g).x}px in 50 steps`);
    g.until("he warns", () => bossOf(g).state === "punchWarning", 300, () => (bossOf(g).superIn = 999));
    const gap = middleOf(g) - (g.player(0).x + PLAYER_WIDTH);
    assert.ok(near(gap, 56, 1.5), `he starts at ${gap}px`);
  });
});

describe("D5 the fire", () => {
  it("GIVEN the numbers of the fire WHEN read THEN they are as agreed", () => {
    assert.deepEqual({ ...FIRE, BURN_STEPS, FLAME_STEPS, FIRE_WARNING_STEPS, FIRE_REST_STEPS }, { near: 28, far: 146, height: 16, BURN_STEPS: 40, FLAME_STEPS: 180, FIRE_WARNING_STEPS: 75, FIRE_REST_STEPS: 120 });
  });

  it("GIVEN a player far away WHEN he fights THEN the first fire comes early, each one is 75 steps of warning, 40 of burning and 120 of rest, and the next one starts 420 steps after the last", () => {
    const g = fight("oldDragon");
    bossOf(g).x = ARENA.left + 4;
    const parts: { state: string; start: number; steps: number }[] = [];
    g.wait(1100, () => {
      putPlayer(g, 0, ARENA.right - PLAYER_WIDTH - 2).set(0, { lives: 5 });
      bossOf(g).x = Math.min(bossOf(g).x, ARENA.left + 100); // never near enough for a swipe
      const { state } = bossOf(g);
      if (parts.at(-1)?.state !== state) parts.push({ state, start: g.state.tick, steps: 0 });
      parts.at(-1)!.steps += 1;
    });
    const fires = parts.filter(({ state }) => state === "superWarning");
    assert.ok(fires[0]!.start < 200, `the first one after ${fires[0]!.start} steps`);
    assert.ok(fires.length >= 3);
    fires.slice(1).forEach(({ start }, i) => assert.ok(near(start - fires[i]!.start, 420, 1), `fires at ${fires.map((f) => f.start)}`));
    const first = parts.findIndex(({ state }) => state === "superWarning");
    assert.deepEqual(parts.slice(first, first + 4).map(({ state }) => state), ["superWarning", "burning", "resting", "walking"]);
    parts.slice(first, first + 3).forEach(({ state, steps }, i) => assert.equal(steps, [75, 40, 120][i], state));
  });

  it("GIVEN the warning has begun WHEN the player runs behind him THEN he does not turn or move, and he burns the side that was marked", () => {
    for (const side of SIDES) {
      const g = fightAt(side, ARENA.middle);
      const marked = burningGround(g.state.level, bossOf(g));
      const { x } = bossOf(g);
      burning(g, () => stand(g, -60));
      g.wait(BURN_STEPS - 1, () => {
        stand(g, -60);
        assert.deepEqual([bossOf(g).facing, bossOf(g).x, bossOf(g).state], [side, x, "burning"]);
      });
      assert.deepEqual([g.state.flames!.x, g.state.flames!.width], [marked.x, marked.width]);
      assert.equal(g.player(0).lives, 5);
    }
  });

  it("GIVEN him anywhere in the arena WHEN the burning ground is asked THEN it is 28 to 146 px in front of his middle, cut off at the edges of the arena", () => {
    const g = fight("oldDragon");
    for (let middle: number = ARENA.left + HALF; middle <= ARENA.right - HALF; middle += 11) {
      for (const facing of SIDES) {
        Object.assign(bossOf(g), { x: middle - HALF, facing });
        const ends = [middle + facing * 28, middle + facing * 146].sort((a, b) => a - b).map((x) => Math.min(Math.max(x, ARENA.left), ARENA.right));
        const { x, width } = burningGround(g.state.level, bossOf(g));
        assert.ok(near(width, ends[1]! - ends[0]!, 0.01) && (width === 0 || near(x, ends[0]!, 0.01)), `from ${middle} to ${facing}: ${x} and ${width}px wide, not ${ends}`);
      }
    }
  });
});

describe("D6 the flames", () => {
  it("GIVEN a player who stays at one place WHEN the ground burns THEN they are hurt only between 28 and 146 px in front of him, and only in the lowest 16 px", () => {
    const edge = PLAYER_WIDTH / 2;
    for (const side of SIDES) {
      for (const [distance, up, lives] of [
        [28 - edge - 2, 0, 5],
        [28 - edge + 2, 0, 4],
        [90, 0, 4],
        [146 + edge - 2, 0, 4],
        [146 + edge + 2, 0, 5],
        [-28, 0, 5],
        [-90, 0, 5],
        [90, 14, 4],
        [90, 18, 5],
        [90, 3 * TILE, 5], // on a platform
      ] as const) {
        const g = fightAt(side, ARENA.middle - side * 20);
        const stay = () => stand(g, distance, up);
        stay();
        burning(g, () => {
          if (!g.state.flames) assert.equal(g.player(0).lives, 5, "the warning does no harm");
          stay();
        }).wait(BURN_STEPS, stay);
        assert.equal(g.player(0).lives, lives, `${distance}px in front, ${up}px above the ground, side ${side}`);
      }
    }
  });

  it("GIVEN the first burning step WHEN time passes THEN the flames hurt at once, stay at their place for 180 steps with the usual safe time between two lives, and then they are gone", () => {
    const g = fightAt(1, ARENA.left + 100);
    const stay = () => stand(g, 90);
    stay();
    burning(g, stay);
    assert.deepEqual([bossOf(g).state, g.player(0).lives], ["burning", 4], "they hurt in the first step");
    const { x, y, width } = g.state.flames!;
    assert.ok(near(y + FIRE.height, ARENA.ground, 0.01), "on the ground");
    const at = putPlayer(g, 0, x + 30).player(0).x;
    for (let steps = 1; steps < 180; steps++) {
      g.wait(1);
      putPlayer(g, 0, at);
      assert.deepEqual([g.state.flames?.x, g.state.flames?.y, g.state.flames?.width], [x, y, width], `after ${steps} steps`);
    }
    assert.equal(g.player(0).lives, 3, "3 seconds are one safe time of 2.5 seconds and a bit");
    g.set(0, { safeSteps: 0 }).wait(1);
    assert.equal(g.state.flames, undefined);
    assert.equal(g.player(0).lives, 3, "gone flames do not hurt");
  });

  it("GIVEN a player anywhere on the marked ground of level 3 WHEN they react at once THEN at least one way gets them out without harm: left, right, or up onto a platform", () => {
    const arena = play(level3).state.level.width * TILE - 320;
    const g0 = () => {
      const g = play(level3).settle();
      g.state.enemies.length = 0;
      const ground = bossOf(g).groundY + BOSS_SIZE.oldDragon.height;
      const put = (x: number) => g.set(0, { x, y: ground - PLAYER_HEIGHT, vx: 0, vy: 0, onGround: true, safeSteps: 0 });
      put(arena + 160);
      g.state.cameraX = arena;
      return { g: g.until("the fight starts", () => bossOf(g).state === "walking", 5), put };
    };
    const ways: readonly (readonly Button[])[] = [["left"], ["right"], ["left", "jump"], ["right", "jump"], ["jump"]];
    const trapped: string[] = [];
    let places = 0;
    for (const middle of [arena + HALF, arena + 90, arena + 160, arena + 230, arena + 320 - HALF]) {
      for (const facing of SIDES) {
        const { g } = g0();
        Object.assign(bossOf(g), { x: middle - HALF, facing });
        const { x: from, width } = burningGround(g.state.level, bossOf(g));
        for (let x = from - PLAYER_WIDTH + 1; x < from + width && width > 0; x += 10) {
          const start = Math.min(Math.max(x, arena), arena + 320 - PLAYER_WIDTH);
          places += 1;
          const out = ways.some((way) => {
            const { g, put } = g0();
            put(start);
            Object.assign(bossOf(g), { x: middle - HALF, facing, state: "superWarning", stepsLeft: FIRE_WARNING_STEPS, superIn: 420 });
            // Until they are out: on a platform, or beside the marked ground.
            for (let n = 0; n < FIRE_WARNING_STEPS + FLAME_STEPS; n++) {
              const p = g.player(0);
              const high = p.onGround && p.y + PLAYER_HEIGHT < bossOf(g).groundY + BOSS_SIZE.oldDragon.height - TILE;
              const beside = p.x + PLAYER_WIDTH < from - 4 || p.x > from + width + 4;
              g.release(0, ["left", "right", "jump"]);
              if (!high && !beside) g.press(0, way);
              g.wait(1);
              if (p.lives < 5) return false;
            }
            return true;
          });
          if (!out) trapped.push(`${Math.round(start - arena)} when he is at ${middle - arena} looking ${facing === 1 ? "right" : "left"}`);
        }
      }
    }
    assert.ok(places > 60, `${places} places`);
    assert.deepEqual(trapped, [], "places in the arena without a way out");
  });

  it("GIVEN flames WHEN he is defeated THEN they are gone at once", () => {
    const g = burning(fightAt(1, ARENA.middle), () => undefined);
    bossOf(g).hitsLeft = 1;
    punchBoss(g);
    assert.deepEqual([bossOf(g).state, g.state.status, g.state.flames], ["defeated", "won", undefined]);
  });
});

describe("D7 fruit in the fire", () => {
  it("GIVEN normal and special fruit on the ground WHEN it burns THEN all of it stays at its place, and can be gathered", () => {
    const g = fightAt(1, ARENA.left + 80);
    const fruits = [60, 90, 120].map((distance, i) => ({ x: middleOf(g) + distance, y: ARENA.ground - TILE, special: i === 1 }));
    g.state.fruits.push(...fruits.map((f) => ({ ...f })));
    burning(g, () => stand(g, -40)).wait(FLAME_STEPS, () => stand(g, -40));
    for (const fruit of fruits) assert.ok(g.state.fruits.some((f) => f.x === fruit.x && f.y === fruit.y && f.special === fruit.special), `the fruit at ${fruit.x}`);
    const before = g.state.fruits.length;
    putPlayer(g, 0, fruits[0]!.x).tap(0, "gather");
    assert.equal(g.state.fruits.length, before - 1, "gathered after the fire");
  });
});
