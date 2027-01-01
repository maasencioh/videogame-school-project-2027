// B1 to B7: the fight against a boss. The ink of the turtle boss is in ink.test.ts, going from level to level in session.test.ts.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AXE_REACH,
  BARREL_SIZE,
  BLAST_RADIUS,
  BOSS_FRUIT_STEPS,
  BOSS_HITS,
  BOSS_SAFE_STEPS,
  BOSS_SIZE,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PUNCH_REACH,
  SUPER_HITS,
  VIEW_WIDTH,
} from "../src/core/game.ts";
import type { Boss } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import { ARENA, BOSS_PUNCH_FROM_MIDDLE, besideBoss, bossLevel, bossOf, centre, dropOn, fight, fighting, flat, insideSolid, near, play, punchBoss, putMushroom, putPlayer, sizeOf } from "./harness.ts";
import type { Button, Play, PlayerIndex } from "./harness.ts";

const KINDS = ["hunter", "turtleBoss", "oldDragon"] as const;
const WARNING = 40;
const copy = (boss: Boss) => JSON.stringify(boss);
/** Nothing hurts this player for the next step. */
const protect = (g: Play) => g.state.players.forEach((p) => p.lives > 0 && (p.safeSteps = 2));
const bossCentre = (g: Play) => bossOf(g).x + sizeOf(bossOf(g)).width / 2;
/** A barrel that is about to hit the top of the boss. */
const barrelOnBoss = (g: Play) => g.state.barrels.push({ x: bossCentre(g) - BARREL_SIZE / 2, y: bossOf(g).y - BARREL_SIZE - 1, vx: 0, vy: 3 });

describe("B1 the start of the fight", () => {
  for (const kind of KINDS) {
    it(`GIVEN the ${kind} waits WHEN a player walks there THEN he does nothing until the camera is at the end of the level, and then the fight starts`, () => {
      const g = play(bossLevel(kind)).settle();
      const waiting = copy(bossOf(g));
      assert.deepEqual([bossOf(g).kind, bossOf(g).state, bossOf(g).hitsLeft], [kind, "waiting", BOSS_HITS[kind]]);
      assert.equal(bossOf(g).y + sizeOf(bossOf(g)).height, ARENA.ground, "he stands on the ground");
      g.press(0, "right").until("the camera is at the end", () => g.state.cameraX >= ARENA.left, 1200, () => {
        if (g.state.cameraX < ARENA.left) assert.equal(copy(bossOf(g)), waiting);
      });
      g.wait(2).expect(fighting(bossOf(g)), "the fight has started");
    });
  }

  it("GIVEN the boss waits on the screen WHEN he is punched, jumped on, or hit by both super powers THEN he is not hurt, and nobody else is", () => {
    // Player 1 stays behind, so the camera is not at the end yet.
    const waiting = () => {
      const g = play(bossLevel("hunter"), 2).settle();
      g.state.cameraX = 290;
      putPlayer(g, 0, 300);
      return besideBoss(g, 1);
    };
    const tries: Record<string, (g: Play) => void> = {
      punch: (g) => g.tap(1, "punch"),
      landing: (g) => dropOn(g, 1, bossOf(g), sizeOf(bossOf(g)).width).wait(5),
      frenzy: (g) => g.set(0, { charge: 5 }).tap(0, "superPower"),
      barrel: (g) => {
        barrelOnBoss(g);
        g.wait(30);
      },
    };
    for (const [name, act] of Object.entries(tries)) {
      const g = waiting();
      act(g);
      g.expect(g.state.cameraX < ARENA.left && bossOf(g).state === "waiting", "the fight has not started");
      assert.equal(bossOf(g).hitsLeft, 10, name);
      assert.deepEqual(g.state.players.map((p) => p.lives), [5, 5], name);
    }
  });

  it("GIVEN the fight WHEN both players walk to the left and then to the right THEN the camera stays, and nobody leaves the screen", () => {
    const g = fight("hunter", 2);
    for (const way of ["left", "right"] as const) {
      g.press(0, way).press(1, way).wait(240, () => {
        protect(g);
        assert.equal(g.state.cameraX, ARENA.left);
        for (const p of g.state.players) g.expect(p.x >= ARENA.left && p.x + PLAYER_WIDTH <= ARENA.right, "off the screen");
      });
      const edge = way === "left" ? ARENA.left : ARENA.right - PLAYER_WIDTH;
      g.expect(g.state.players.every((p) => near(p.x, edge, 1)), `both are at the ${way} edge`).release(0, way).release(1, way);
    }
  });
});

describe("L3 how big a boss is, and what that changes", () => {
  it("GIVEN the sizes of the bosses WHEN read THEN the hunter is as before, the turtle boss fits his vessel, and the old dragon is the biggest", () => {
    assert.deepEqual(BOSS_SIZE, { hunter: { width: 24, height: 28 }, turtleBoss: { width: 34, height: 44 }, oldDragon: { width: 56, height: 44 } });
  });

  /** A fight against the turtle boss with a platform of 4 tiles in this row: 2 has 1 tile of air below it, 1 has 2 tiles. His box of 44 px is higher than both. */
  const withPlatform = (row: 1 | 2) => {
    const rows = bossLevel("turtleBoss").split("\n");
    const g = play(rows.map((text, y) => (y === row ? text.slice(0, 28) + "####" + text.slice(32) : text)).join("\n")).settle();
    g.state.cameraX = ARENA.left;
    return putPlayer(g, 0, ARENA.middle).until("the fight starts", () => fighting(bossOf(g)), 5);
  };

  it("GIVEN a platform in the arena WHEN the turtle boss goes to a player behind it, from both sides THEN it does not stop, push or lift him", () => {
    for (const row of [1, 2] as const) {
      for (const side of [-1, 1] as const) {
        const g = withPlatform(row);
        const x = side === -1 ? ARENA.left + 4 : ARENA.right - PLAYER_WIDTH - 4;
        bossOf(g).x = ARENA.middle - side * 100 - BOSS_SIZE.turtleBoss.width / 2;
        let before = bossOf(g).x;
        g.until("he is behind the platform", () => (bossCentre(g) - ARENA.middle) * side > 60, 400, () => {
          bossOf(g).superIn = 999; // only walking
          putPlayer(g, 0, x);
          const boss = bossOf(g);
          g.expect((boss.x - before) * side > 0.5 && (boss.x - before) * side < 1, `he moved ${boss.x - before}px in a step`);
          assert.equal(boss.y + BOSS_SIZE.turtleBoss.height, ARENA.ground, "he stays above the ground");
          before = boss.x;
        });
      }
    }
  });

  it("GIVEN a player who stands on a platform WHEN the turtle boss passes below THEN they are not touched or bounced, and it is not a landing", () => {
    for (const row of [1, 2] as const) {
      const g = withPlatform(row);
      const stands = { x: ARENA.middle - PLAYER_WIDTH / 2, y: row * TILE - PLAYER_HEIGHT };
      g.set(0, { ...stands, vx: 0, vy: 0, onGround: true }).wait(2);
      for (let at = ARENA.middle - 60; at < ARENA.middle + 60; at += 0.7) {
        Object.assign(bossOf(g), { x: at - BOSS_SIZE.turtleBoss.width / 2, state: "walking", superIn: 999 });
        g.wait(1);
        const { x, y, onGround, lives, safeSteps } = g.player(0);
        assert.deepEqual({ x, y, onGround, lives, safeSteps }, { ...stands, onGround: true, lives: 5, safeSteps: 0 }, `he is at ${at}, platform in row ${row}`);
        assert.equal(bossOf(g).hitsLeft, 15);
      }
    }
  });

  for (const kind of KINDS) {
    const { width, height } = BOSS_SIZE[kind];

    it(`GIVEN the punch of the ${kind} WHEN a player in reach is in the air THEN it hits up to 28 px above the ground, and not higher, so it can be jumped over`, () => {
      for (const [up, lives] of [[0, 4], [26, 4], [30, 5]] as const) {
        const g = fight(kind);
        g.until("he warns", () => bossOf(g).state === "punchWarning", 600);
        const stay = () => putPlayer(g, 0, bossCentre(g) + bossOf(g).facing * 30 - PLAYER_WIDTH / 2, up);
        stay();
        g.until("he rests", () => bossOf(g).state === "resting", 300, stay);
        assert.equal(g.player(0).lives, lives, `${up}px above the ground`);
      }
    });

    it(`GIVEN the ${kind} WHEN a player punches or lands at the edge of his hit area THEN it counts just inside, and not just outside`, () => {
      for (const side of [-1, 1] as const) {
        for (const [gap, hits] of [[PUNCH_REACH - 2, 1], [PUNCH_REACH + 2, 0]] as const) {
          const g = fight(kind);
          bossOf(g).x = ARENA.middle; // far from the edges of the screen
          besideBoss(g, 0, side, gap).hold(0, "punch", 1);
          assert.equal(BOSS_HITS[kind] - bossOf(g).hitsLeft, hits, `a punch from ${gap}px on side ${side}`);
        }
        for (const [inside, hits] of [[4, 1], [-4, 0]] as const) {
          const g = fight(kind);
          bossOf(g).x = ARENA.middle;
          const middle = bossCentre(g) + side * ((width + PLAYER_WIDTH) / 2 - inside);
          g.set(0, { x: middle - PLAYER_WIDTH / 2, y: ARENA.ground - height - PLAYER_HEIGHT - 2, vx: 0, vy: 3, onGround: false }).wait(3);
          assert.equal(BOSS_HITS[kind] - bossOf(g).hitsLeft, hits, `a landing ${inside}px inside on side ${side}`);
        }
      }
    });

    it(`GIVEN a player on the ground beside the ${kind} WHEN they jump to him and hold the button THEN they land on him for 1 hit, unharmed`, () => {
      for (const side of [-1, 1] as const) {
        for (const gap of [10, 25, 40]) {
          const g = fight(kind);
          bossOf(g).x = ARENA.middle - width / 2; // room on both sides
          besideBoss(g, 0, side, gap).press(0, "jump").until("they land on him", () => bossOf(g).hitsLeft < BOSS_HITS[kind], 90, () => {
            // Steer to his middle, as a player does.
            const way = bossCentre(g) - centre(g.player(0).x);
            g.release(0, ["left", "right"]);
            if (Math.abs(way) > 3) g.press(0, way > 0 ? "right" : "left");
          });
          g.expect(g.player(0).vy < 0, "they bounce");
          assert.deepEqual([BOSS_HITS[kind] - bossOf(g).hitsLeft, g.player(0).lives], [1, 5], `${gap}px away on side ${side}`);
        }
      }
    });

    it(`GIVEN the warning of the ${kind} WHEN a player anywhere in reach walks away in time, or past him when the edge is behind them THEN his punch misses`, () => {
      for (const side of [-1, 1] as const) {
        for (const place of [0, 15, 30, "corner"] as const) {
          const g = fight(kind);
          const edge = side === 1 ? ARENA.right - PLAYER_WIDTH / 2 : ARENA.left + PLAYER_WIDTH / 2;
          const x = place === "corner" ? edge : ARENA.middle;
          bossOf(g).x = x - side * 40 - width / 2;
          g.until("he warns", () => bossOf(g).state === "punchWarning", 600, () => putPlayer(g, 0, x - PLAYER_WIDTH / 2));
          g.expect(bossOf(g).facing === side, "he looks at the player");
          if (place !== "corner") putPlayer(g, 0, bossCentre(g) + side * place - PLAYER_WIDTH / 2);
          const [away, past] = side === 1 ? (["right", "left"] as const) : (["left", "right"] as const);
          // Half a second to react. The dragon's claw goes so far that players inside his box have less.
          g.wait(kind === "oldDragon" ? 10 : 30).press(0, place === "corner" ? past : away).until("he rests", () => bossOf(g).state === "resting", 300);
          g.expect(g.player(0).lives === 5, `from ${place}, side ${side}`);
        }
      }
    });
  }
});

describe("B2 what a boss does", () => {
  for (const kind of KINDS) {
    it(`GIVEN the ${kind} between two players WHEN he walks THEN he goes to the nearest one who is not out`, () => {
      for (const side of [-1, 1] as const) {
        for (const nearestIsOut of [false, true]) {
          const g = fight(kind, 2);
          const from = ARENA.middle;
          bossOf(g).x = from - sizeOf(bossOf(g)).width / 2;
          putPlayer(g, 0, from + side * 100 - PLAYER_WIDTH / 2);
          putPlayer(g, 1, from - side * 145 - PLAYER_WIDTH / 2);
          if (nearestIsOut) g.set(0, { lives: 0 });
          g.wait(20);
          const way = nearestIsOut ? -side : side;
          g.expect(bossOf(g).state === "walking" && (bossCentre(g) - from) * way > 3, `he walks to the ${way === 1 ? "right" : "left"}`);
          assert.equal(bossOf(g).facing, way);
        }
      }
    });

    it(`GIVEN a player who stands still WHEN the ${kind} comes THEN he warns, punches once for one life, and rests`, () => {
      const g = fight(kind);
      const states: string[] = ["walking"];
      let warned = 0;
      g.until("he rests", () => bossOf(g).state === "resting", 600, () => {
        const { state } = bossOf(g);
        if (states.at(-1) !== state) states.push(state);
        if (state === "punchWarning") warned += 1;
        if (state === "walking" || state === "punchWarning") assert.equal(g.player(0).lives, 5);
      });
      assert.deepEqual(states, ["walking", "punchWarning", "punching", "resting"]);
      assert.ok(warned >= WARNING, `a warning of ${warned} steps`);
      assert.equal(g.player(0).lives, 4);
      assert.ok(g.player(0).safeSteps > 0, "the safe time has started");
    });

    it(`GIVEN the warning of the ${kind} WHEN he punches THEN a player in reach in front is hurt, one just out of reach is not, and one who walks away after half a second is not`, () => {
      const warning = () => {
        const g = fight(kind);
        g.until("he warns", () => bossOf(g).state === "punchWarning", 600, () => protect(g));
        return g.set(0, { safeSteps: 0 });
      };
      const reach = BOSS_PUNCH_FROM_MIDDLE[kind] - BOSS_SIZE[kind].width / 2;
      for (const [gap, lives] of [[1, 4], [reach - 2, 4], [reach + 2, 5]] as const) {
        const g = warning();
        g.until("he rests", () => bossOf(g).state === "resting", 300, () => besideBoss(g, 0, bossOf(g).facing, gap));
        assert.equal(g.player(0).lives, lives, `${gap}px in front of him`);
      }
      const g = warning().wait(30);
      g.press(0, bossOf(g).facing === 1 ? "right" : "left").until("he rests", () => bossOf(g).state === "resting", 300);
      assert.equal(g.player(0).lives, 5, "walked away");
    });

    it(`GIVEN a player who is always inside the ${kind} WHEN he walks, warns, jumps, throws and rests THEN only his attacks hurt`, () => {
      const g = fight(kind);
      const seen = new Set<string>();
      let lost = 0;
      g.wait(2400, () => {
        const p = g.player(0);
        const { state, stepsLeft, kind } = bossOf(g);
        seen.add(state);
        if (p.lives < 5) {
          lost += 1;
          // The axe hits when he lands, so he may be resting already in that step.
          g.expect(state === "punching" || (kind === "hunter" && state === "resting"), `hurt while he is ${state} for ${stepsLeft}`);
        }
        delete g.state.ink; // they have their own rules
        delete g.state.flames;
        g.set(0, { x: bossOf(g).x + 4, vx: 0, lives: 5, safeSteps: 0 });
      });
      assert.ok(lost > 0);
      for (const state of ["walking", "punchWarning", "punching", "superWarning", "resting"]) assert.ok(seen.has(state), `he was never ${state}`);
    });
  }

  const BUTTONS = ["left", "right", "jump", "gather", "punch", "superPower"] as const satisfies readonly Button[];
  /** Two players who press anything, and who never lose. The boss does not either. Returns everything that happened. */
  function wildFight(kind: Boss["kind"], seed: number, steps: number, check: (g: Play) => void = () => {}): string {
    let s = seed;
    const roll = (n: number) => Math.floor(((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648) * n);
    const g = fight(kind, 2);
    const log: string[] = [];
    g.wait(steps, () => {
      check(g);
      log.push(JSON.stringify({ ...g.state, level: null }));
      bossOf(g).hitsLeft = BOSS_HITS[kind];
      for (const p of g.state.players) Object.assign(p, { lives: 5, charge: 5 });
      const player = roll(2) as PlayerIndex;
      if (roll(8) === 0) g.release(player, BUTTONS).press(player, BUTTONS[roll(BUTTONS.length)]!).press(player, BUTTONS[roll(BUTTONS.length)]!);
    });
    return log.join("\n");
  }

  for (const kind of KINDS) {
    it(`GIVEN the ${kind} and players who press anything WHEN they fight for a minute THEN every attack has its warning, he stays in the arena, and the super attack comes every few seconds`, () => {
      const attack = { hunter: "jumping", turtleBoss: "throwing", oldDragon: "burning" }[kind];
      const seen = new Set<string>();
      for (const seed of [1, 2, 3, 4]) {
        const parts = [{ state: "walking" as Boss["state"], steps: 0, start: 0 }];
        wildFight(kind, seed, 3600, (g) => {
          const { x, y, state } = bossOf(g);
          const { width, height } = BOSS_SIZE[kind];
          const part = parts.at(-1)!;
          if (part.state === state) part.steps += 1;
          else parts.push({ state, steps: 1, start: g.state.tick });
          g.expect(x >= ARENA.left - 0.01 && x + width <= ARENA.right + 0.01, "he left the arena");
          g.expect(!insideSolid(g.state.level, { x: Math.round(x * 100) / 100, y }, width, height), "he is inside the ground");
          if (state !== "jumping") assert.equal(y + height, ARENA.ground, `on the ground while ${state}`);
          assert.equal(g.state.cameraX, ARENA.left);
        });
        parts.pop(); // not finished
        parts.forEach(({ state, steps }, i) => {
          seen.add(state);
          const before = parts[i - 1];
          const after = parts[i + 1];
          if (state === "punching") assert.ok(before?.state === "punchWarning" && before.steps >= WARNING, `a punch after ${before?.state} for ${before?.steps}`);
          if (state === attack) assert.ok(before?.state === "superWarning" && before.steps >= WARNING, `a super attack after ${before?.state} for ${before?.steps}`);
          if ((state === "punching" || state === attack) && after) assert.equal(after.state, "resting");
          if (before?.state === "jumping") assert.ok(steps >= 60, `the axe is stuck for ${steps} steps`);
        });
        const supers = parts.filter(({ state }) => state === attack).map(({ start }) => start);
        assert.ok(supers.length >= 4, `${supers.length} super attacks in a minute`);
        supers.slice(1).forEach((start, i) => assert.ok(start - supers[i]! >= 120, `super attacks at ${supers}`));
      }
      assert.deepEqual([...seen].sort(), ["walking", "punchWarning", "punching", "superWarning", attack, "resting"].sort());
    });

    it(`GIVEN the same fight against the ${kind} WHEN played twice THEN every step is the same`, () => {
      for (const seed of [5, 6]) assert.ok(wildFight(kind, seed, 1500) === wildFight(kind, seed, 1500), `seed ${seed}`);
    });
  }
});

describe("B3 the hunter's jump", () => {
  /** The hunter has just taken off towards player 1, who stands still at x. */
  const takeOff = (x: number) => {
    const g = putPlayer(fight("hunter"), 0, x);
    g.until("he jumps", () => bossOf(g).state === "jumping", 1800, () => {
      protect(g);
      putPlayer(g, 0, x);
    });
    return g.set(0, { safeSteps: 0 });
  };
  const untilLanded = (g: Play, each: () => void = () => {}) => g.until("he lands", () => bossOf(g).state !== "jumping", 600, each);

  it("GIVEN a player who walks during the warning WHEN he jumps THEN he flies high in an arc to where they stood when he took off, with a mark there all the time", () => {
    const g = fight("hunter");
    g.until("he warns", () => bossOf(g).state === "superWarning", 1800, () => {
      protect(g);
      putPlayer(g, 0, ARENA.left + 40);
    });
    g.press(0, "right").until("he takes off", () => bossOf(g).state === "jumping", 300, () => protect(g));
    const stood = centre(g.player(0).x);
    assert.ok(stood > ARENA.left + 40 + TILE, "they walked");
    const mark = bossOf(g).landingX!;
    const path = [{ x: bossCentre(g), y: bossOf(g).y }];
    untilLanded(g, () => {
      protect(g);
      path.push({ x: bossCentre(g), y: bossOf(g).y });
      if (bossOf(g).state === "jumping") assert.equal(bossOf(g).landingX, mark, "the mark stays");
    });
    assert.ok(near(path.at(-1)!.x, stood, 4), `he lands at ${path.at(-1)!.x}, they stood at ${stood}`);
    assert.ok(near(mark, path.at(-1)!.x, 0.01), `the mark is at ${mark}, in the middle of where he lands`);
    const top = path.reduce((best, { y }, i) => (y < path[best]!.y ? i : best), 0);
    assert.ok(top > 10 && top < path.length - 10, "up, then down");
    assert.ok(path.at(-1)!.y - path[top]!.y >= 3 * TILE, "as high as a player can jump, or higher");
    assert.ok(path.length >= 60, `slowly: ${path.length} steps in the air`);
  });

  it("GIVEN the mark WHEN he lands THEN players near it lose one life, and those further away or more than a tile above the ground lose none", () => {
    // Beside him, so that nobody lands on him.
    const beside = (BOSS_SIZE.hunter.width + PLAYER_WIDTH) / 2 + 2;
    assert.ok(beside < AXE_REACH - 7, "the axe reaches further than his body");
    const half = PLAYER_WIDTH / 2 + 1;
    for (const side of [-1, 1]) {
      for (const [distance, up, lives] of [
        [0, 0, 4],
        [beside, 0, 4],
        [AXE_REACH - half, 0, 4],
        [AXE_REACH + half + 1, 0, 5],
        [beside, TILE - 4, 4],
        [beside, TILE + 4, 5],
      ] as const) {
        const g = takeOff(ARENA.middle - PLAYER_WIDTH / 2);
        const stay = () => putPlayer(g, 0, ARENA.middle + side * distance - PLAYER_WIDTH / 2, up);
        stay();
        untilLanded(g, () => {
          if (bossOf(g).state === "jumping") assert.equal(g.player(0).lives, 5, "the jump itself does no harm");
          stay();
        });
        g.wait(10, stay);
        assert.equal(g.player(0).lives, lives, `${side * distance}px from the mark, ${up}px above the ground`);
      }
    }
  });

  it("GIVEN a player anywhere in the arena WHEN they walk away half a second after they see the mark THEN they are never hit", () => {
    let walks = 0;
    for (let x = ARENA.left + 2; x <= ARENA.right - PLAYER_WIDTH - 2; x += 12) {
      for (const [way, room] of [["left", centre(x) - ARENA.left], ["right", ARENA.right - centre(x)]] as const) {
        if (room < AXE_REACH + PLAYER_WIDTH * 1.5) continue; // the edge of the screen is in the way: a player has to go the other way
        const g = takeOff(x).wait(30).press(0, way);
        untilLanded(g).wait(5);
        g.expect(g.player(0).lives === 5, `from x=${x} to the ${way}`);
        walks += 1;
      }
    }
    assert.ok(walks > 30);
  });

  it("GIVEN his axe is stuck WHEN he is punched THEN it counts, and he stays at his place for at least 60 steps", () => {
    const g = takeOff(ARENA.middle);
    untilLanded(g, () => putPlayer(g, 0, ARENA.left + 5));
    const { x } = bossOf(g);
    besideBoss(g, 0).tap(0, "punch").expect(bossOf(g).hitsLeft === 9, "hit");
    g.wait(56, () => {
      g.expect(bossOf(g).state === "resting", "the axe is stuck");
      assert.equal(bossOf(g).x, x);
    });
    assert.equal(g.player(0).lives, 5);
  });
});

describe("B5 hitting a boss", () => {
  for (const kind of KINDS) {
    for (const [i, name] of [[0, "player 1"], [1, "player 2"]] as const) {
      const total = { hunter: 10, turtleBoss: 15, oldDragon: 20 }[kind];
      it(`GIVEN the ${kind} has taken ${total - 1} hits by both players WHEN ${name} punches THEN he is defeated and the level is won, and not one hit earlier`, () => {
        const g = fight(kind, 2);
        for (let hit = 1; hit < total; hit++) {
          punchBoss(g, (hit % 2) as PlayerIndex);
          assert.deepEqual([bossOf(g).hitsLeft, g.state.status], [total - hit, "playing"]);
        }
        punchBoss(g, i);
        assert.deepEqual([bossOf(g).hitsLeft, bossOf(g).state, g.state.status], [0, "defeated", "won"]);
      });
    }
  }

  it("GIVEN a player lands on the boss WHEN he can be hurt THEN it is 1 hit and they bounce, and during his safe time they bounce without a hit or harm", () => {
    for (const [safeSteps, hitsLeft] of [[0, 9], [30, 10]] as const) {
      const g = fight("hunter");
      bossOf(g).safeSteps = safeSteps;
      dropOn(g, 0, bossOf(g), sizeOf(bossOf(g)).width);
      g.until("the player bounces", () => g.player(0).vy < 0, 5);
      assert.equal(bossOf(g).hitsLeft, hitsLeft);
      g.wait(5).expect(g.player(0).y + PLAYER_HEIGHT < bossOf(g).y, "up in the air");
      assert.deepEqual([g.player(0).lives, g.player(0).safeSteps], [5, 0]);
    }
  });

  it("GIVEN a player who punches as fast as possible WHEN he was hit THEN the next hit counts 45 steps later, and not earlier", () => {
    assert.equal(BOSS_SAFE_STEPS, 45);
    const g = fight("turtleBoss");
    const hits: number[] = [];
    for (let i = 0; i < 100; i++) {
      const before = bossOf(g).hitsLeft;
      protect(g);
      besideBoss(g, 0).hold(0, "punch", 1);
      if (bossOf(g).hitsLeft < before) hits.push(g.state.tick);
      assert.ok(before - bossOf(g).hitsLeft <= 1);
      protect(g);
      g.wait(1);
    }
    assert.ok(hits.length >= 4, `hits at ${hits}`);
    hits.slice(1).forEach((tick, i) => assert.ok(tick - hits[i]! >= BOSS_SAFE_STEPS && tick - hits[i]! <= BOSS_SAFE_STEPS + 2, `hits at ${hits}`));
  });

  it("GIVEN both players WHEN they hit him in the same step THEN both hits count: two punches, two landings, or one of each", () => {
    const punch = (g: Play, i: PlayerIndex) => besideBoss(g, i, i === 0 ? -1 : 1).press(i, "punch");
    const land = (g: Play, i: PlayerIndex) => g.set(i, { x: bossOf(g).x + i * 8, y: bossOf(g).y - PLAYER_HEIGHT - 1, vx: 0, vy: 3, onGround: false });
    for (const [one, two] of [[punch, punch], [land, land], [punch, land], [land, punch]] as const) {
      const g = fight("hunter", 2);
      one(g, 0);
      two(g, 1);
      g.wait(1);
      assert.equal(bossOf(g).hitsLeft, 8, `${one.name} and ${two.name}`);
      assert.ok(near(bossOf(g).safeSteps, BOSS_SAFE_STEPS, 1));
    }
  });

  it("GIVEN a super power WHEN it is used, also during his safe time THEN it is 3 hits, once", () => {
    assert.equal(SUPER_HITS, 3);
    for (const safeSteps of [0, 30]) {
      const frenzy = fight("turtleBoss", 2).set(0, { charge: 5 });
      bossOf(frenzy).safeSteps = safeSteps;
      frenzy.tap(0, "superPower").wait(60, () => protect(frenzy));
      assert.equal(bossOf(frenzy).hitsLeft, 12, `frenzy, safe for ${safeSteps}`);

      const barrel = fight("turtleBoss", 2);
      bossOf(barrel).safeSteps = safeSteps;
      barrelOnBoss(barrel);
      barrel.until("it explodes", () => barrel.state.explosions.length > 0, 30);
      assert.equal(barrel.state.barrels.length, 0, "it explodes on him");
      barrel.wait(60, () => protect(barrel));
      assert.equal(bossOf(barrel).hitsLeft, 12, `barrel, safe for ${safeSteps}`);
    }
  });

  it("GIVEN the gorilla near him WHEN it throws its barrel THEN the barrel explodes on him for 3 hits", () => {
    const g = fight("hunter", 2);
    besideBoss(g, 1, -1, 40).set(1, { charge: 5 }).tap(1, "superPower");
    g.until("the barrel is gone", () => g.state.barrels.length === 0, 300, () => protect(g));
    assert.equal(bossOf(g).hitsLeft, 7);
  });

  it("GIVEN a barrel that explodes on the ground beside him WHEN the blast reaches him THEN it is 3 hits, once, and when it does not reach him none", () => {
    for (const [gap, hitsLeft] of [[BLAST_RADIUS - 12, 7], [BLAST_RADIUS + 12, 10]] as const) {
      const g = fight("hunter");
      bossOf(g).x = ARENA.right - sizeOf(bossOf(g)).width;
      g.state.barrels.push({ x: bossOf(g).x - gap - BARREL_SIZE / 2, y: ARENA.ground - BARREL_SIZE - 1, vx: 0, vy: 3 });
      g.wait(1).expect(g.state.explosions.length === 1, "it explodes on the ground").wait(40, () => protect(g));
      assert.equal(bossOf(g).hitsLeft, hitsLeft, `${gap}px beside him`);
    }
  });

  it("GIVEN a super power has just hit him WHEN he is punched THEN that counts too, because only punches and landings start his safe time", () => {
    const g = besideBoss(fight("hunter").set(0, { charge: 5 }), 0);
    g.tap(0, "superPower");
    assert.deepEqual([bossOf(g).hitsLeft, bossOf(g).safeSteps], [7, 0]);
    besideBoss(g, 0).tap(0, "punch");
    assert.equal(bossOf(g).hitsLeft, 6);
  });

  it("GIVEN the hunter at the top of his jump, with only his feet on the screen WHEN the frenzy is used THEN it is 3 hits", () => {
    const g = fight("hunter");
    g.until("he is at the top", () => bossOf(g).state === "jumping" && bossOf(g).vy >= 0, 1800, () => protect(g));
    g.expect(bossOf(g).y < 0 && bossOf(g).y + sizeOf(bossOf(g)).height > 0, "only a part of him is on the screen");
    g.set(0, { charge: 5 }).hold(0, "superPower", 1);
    assert.equal(bossOf(g).hitsLeft, 7);
  });

  it("GIVEN one player who punches and lands on him in the same step WHEN it is counted THEN it is 1 hit", () => {
    const g = fight("hunter");
    g.set(0, { x: bossOf(g).x + 4, y: bossOf(g).y - PLAYER_HEIGHT - 1, vx: 0, vy: 3, onGround: false, facing: 1 }).hold(0, "punch", 1);
    g.expect(g.player(0).vy < 0, "they bounced");
    assert.equal(bossOf(g).hitsLeft, 9);
  });

  it("GIVEN fewer than 3 hits left WHEN a super power hits THEN he has 0 left, not less", () => {
    const g = fight("hunter").set(0, { charge: 5 });
    bossOf(g).hitsLeft = 2;
    g.tap(0, "superPower");
    assert.deepEqual([bossOf(g).hitsLeft, bossOf(g).state, g.state.status], [0, "defeated", "won"]);
  });
});

describe("B5b bouncing off a boss", () => {
  /** Player 1 falls on the boss, `offset` px from his middle. */
  const dropAt = (g: Play, offset: number) => dropOn(g, 0, { x: bossOf(g).x + offset, y: bossOf(g).y }, sizeOf(bossOf(g)).width);
  const untilStanding = (g: Play) => g.until("the player stands", () => g.player(0).onGround, 200, () => protect(g));
  const hits = (g: Play) => BOSS_HITS[bossOf(g).kind] - bossOf(g).hitsLeft;

  for (const kind of KINDS) {
    it(`GIVEN one landing on the ${kind} WHEN no button is held after it THEN it is exactly 1 hit, and the player comes down beside him, on the side with room`, () => {
      for (const [where, x] of [["left edge", ARENA.left], ["middle", ARENA.middle], ["right edge", ARENA.right - BOSS_SIZE[kind].width]] as const) {
        for (const offset of [-8, -3, 3, 8]) {
          for (const safeSteps of [0, 20]) {
            const g = fight(kind);
            Object.assign(bossOf(g), { x, safeSteps });
            dropAt(g, offset).until("the player bounces", () => g.player(0).vy < 0, 5);
            untilStanding(g);
            const side = where === "left edge" ? 1 : where === "right edge" ? -1 : Math.sign(offset);
            const name = `${where}, ${offset}px from his middle, safe for ${safeSteps}`;
            g.expect((centre(g.player(0).x) - bossCentre(g)) * side > 0, `${name}: the side`);
            assert.equal(g.player(0).y + PLAYER_HEIGHT, ARENA.ground, `${name}: on the ground`);
            g.wait(300, () => protect(g));
            assert.equal(hits(g), safeSteps === 0 ? 1 : 0, name);
          }
        }
      }
    });
  }

  it("GIVEN a player who bounced WHEN they land on him again without standing on the ground THEN they bounce without a hit, and after standing on the ground it counts again", () => {
    for (const first of [0, 20]) {
      const g = fight("turtleBoss");
      const land = (safeSteps: number) => {
        bossOf(g).safeSteps = safeSteps;
        dropAt(g, 3).until("the player bounces", () => g.player(0).vy < 0, 5);
      };
      land(first); // the first landing may count or not
      const counted = first === 0 ? 1 : 0;
      assert.equal(hits(g), counted);
      for (let i = 0; i < 2; i++) {
        g.wait(3);
        land(0);
        assert.equal(hits(g), counted, "no ground in between");
      }
      untilStanding(g);
      land(0);
      assert.equal(hits(g), counted + 1, "the ground was touched");
    }
  });

  it("GIVEN a player who bounced and has not landed yet WHEN they punch, or their partner lands on him THEN those count", () => {
    const g = fight("turtleBoss", 2);
    dropAt(g, 3).until("the player bounces", () => g.player(0).vy < 0, 5);
    bossOf(g).safeSteps = 0;
    dropOn(g, 1, bossOf(g), sizeOf(bossOf(g)).width).until("the partner bounces", () => g.player(1).vy < 0, 5);
    assert.equal(hits(g), 2);
    bossOf(g).safeSteps = 0;
    g.set(0, { x: bossOf(g).x - PLAYER_WIDTH - 2, y: bossOf(g).y, facing: 1, onGround: false }).hold(0, "punch", 1);
    assert.equal(hits(g), 3);
  });

  it("GIVEN a player who bounces off WHEN they steer in the air THEN they go that way", () => {
    for (const offset of [-5, 5]) {
      const where = (button?: Button) => {
        const g = fight("hunter");
        bossOf(g).x = ARENA.middle;
        dropAt(g, offset).until("the player bounces", () => g.player(0).vy < 0, 5);
        if (button) g.press(0, button);
        return g.wait(20, () => protect(g)).player(0).x;
      };
      assert.ok(where("left") < where() - 4 || offset < 0, "steered to the left");
      assert.ok(where("right") > where() + 4 || offset > 0, "steered to the right");
      assert.ok(where("right") - where("left") > TILE);
    }
  });
});

describe("B6 fruit in the fight", () => {
  const inArena = (g: Play) => g.state.fruits.filter((f) => f.x + TILE > ARENA.left);
  /** Both players stay at the left edge, where no harm comes to them. */
  const pass = (g: Play, steps: number, each: () => void = () => {}) =>
    g.wait(steps, () => {
      protect(g);
      each();
    });

  it("GIVEN a fight WHEN nobody gathers THEN a normal fruit appears on the ground every 480 steps, until 2 lie in the arena, whatever lies outside", () => {
    assert.equal(BOSS_FRUIT_STEPS, 480);
    const g = play(flat(40, { 1: "P", 5: "o", 6: "o", 7: "o", 36: "H" })).settle();
    g.state.cameraX = ARENA.left;
    putPlayer(g, 0, ARENA.middle).until("the fight starts", () => fighting(bossOf(g)), 5);
    const counts: number[] = [];
    for (let i = 0; i < 4; i++) {
      pass(g, 475);
      counts.push(inArena(g).length);
      pass(g, 5);
    }
    pass(g, 5);
    assert.deepEqual([...counts, inArena(g).length], [0, 1, 2, 2, 2]);
    assert.equal(g.state.fruits.length, 5);
    for (const fruit of inArena(g)) {
      assert.equal(fruit.special, false);
      assert.equal(fruit.y + TILE, ARENA.ground, "on the ground");
      assert.ok(fruit.x >= ARENA.left && fruit.x + TILE <= ARENA.right, "on the screen");
    }
    assert.notEqual(inArena(g)[0]!.x, inArena(g)[1]!.x);
  });

  it("GIVEN a fight WHEN every fruit is taken THEN new ones keep coming, at changing places", () => {
    const g = fight("turtleBoss");
    const places: number[] = [];
    pass(g, 480 * 8 + 10, () => {
      places.push(...inArena(g).map((f) => f.x));
      g.state.fruits.length = 0;
    });
    assert.equal(places.length, 8);
    assert.ok(new Set(places).size >= 3, `places ${places}`);
    places.slice(1).forEach((x, i) => assert.notEqual(x, places[i], "never twice in a row at the same place"));
  });

  it("GIVEN a partner who is out in the fight WHEN the other gathers the fruit of the arena THEN the partner is back beside them, on the screen", () => {
    for (const out of [0, 1] as const) {
      const other = (1 - out) as PlayerIndex;
      const g = fight("hunter", 2).set(out, { lives: 0 });
      pass(g, 485).expect(inArena(g).length === 1, "there is a fruit");
      putPlayer(g, other, inArena(g)[0]!.x).hold(other, "gather", 1);
      assert.equal(g.player(out).lives, 1);
      g.expect(near(g.player(out).x, g.player(other).x, TILE + 2), "beside the other");
      g.expect(g.player(out).x >= ARENA.left && g.player(out).x + PLAYER_WIDTH <= ARENA.left + VIEW_WIDTH, "on the screen");
      assert.equal(g.state.cameraX, ARENA.left);
      assert.ok(fighting(bossOf(g)), "the fight goes on");
    }
  });
});

describe("B7 the end of the fight", () => {
  for (const players of [1, 2] as const) {
    it(`GIVEN ${players} player(s) with one life WHEN the boss is defeated in the same step in which they go out THEN it is a win, and without that hit it is lost`, () => {
      for (const withBarrel of [true, false]) {
        const g = fight("hunter", players);
        bossOf(g).hitsLeft = 1;
        g.state.players.forEach((_, i) => {
          putPlayer(g, i as PlayerIndex, ARENA.left + 20 + i * 60).set(i as PlayerIndex, { lives: 1, safeSteps: 0 });
          putMushroom(g, ARENA.left + 20 + i * 60);
        });
        if (withBarrel) g.state.barrels.push({ x: bossCentre(g) - BARREL_SIZE / 2, y: bossOf(g).y, vx: 0, vy: 1 });
        g.wait(1);
        assert.ok(g.state.players.every((p) => p.lives === 0), "everybody went out in this step");
        assert.equal(g.state.status, withBarrel ? "won" : "lost");
      }
    });
  }

  it("GIVEN a partner who is out WHEN the other defeats the boss THEN the level is won", () => {
    const g = fight("turtleBoss", 2).set(0, { lives: 0 });
    bossOf(g).hitsLeft = 1;
    assert.equal(punchBoss(g, 1).state.status, "won");
  });

  it("GIVEN the boss hurts the last player with one life WHEN he punches THEN the game is lost", () => {
    const g = fight("hunter").set(0, { lives: 1 });
    g.until("the game is lost", () => g.state.status === "lost", 600);
    assert.equal(g.player(0).lives, 0);
  });
});
