import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENEMY_SIZE, PLAYER_HEIGHT, PLAYER_WIDTH, VIEW_WIDTH, createGame, step } from "../src/core/game.ts";
import { TILE, parseLevel } from "../src/core/level.ts";
import { NO_INPUT } from "../src/core/ports.ts";
import type { PlayerInput } from "../src/core/ports.ts";
import { drawFrame, insideSolid, play } from "./harness.ts";
import type { Play } from "./harness.ts";

/** Flat ground, with things standing on it at the given columns. */
function flat(width: number, things: Record<number, string>): string {
  const row = Array.from({ length: width }, (_, x) => things[x] ?? ".").join("");
  return ["", "", "", row].map((r) => r.padEnd(width, ".")).join("\n") + "\n" + "#".repeat(width);
}

const centre = (x: number) => x + PLAYER_WIDTH / 2;
const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;
const atStart = (g: Play, i: 0 | 1 = 0) => near(g.player(i).x, g.state.level.start.x, TILE) && near(g.player(i).y, g.state.level.start.y, TILE);

/** Solid ground under every pixel of the player's feet. */
const fullyOnGround = (g: Play, i: 0 | 1) => {
  const p = g.player(i);
  const row = Math.round((p.y + PLAYER_HEIGHT) / TILE);
  return near(p.y + PLAYER_HEIGHT, row * TILE, 0.01) && [p.x, p.x + PLAYER_WIDTH - 0.01].every((x) => g.state.level.solid(Math.floor(x / TILE), row));
};
const samePlace = (g: Play) => g.player(0).x === g.player(1).x && g.player(0).y === g.player(1).y;
/** The rule for player 2 at the start: next to player 1, same height, not on top of them, on safe ground. */
const expectSideBySide = (g: Play) => {
  const gap = Math.abs(g.player(1).x - g.player(0).x);
  g.expect(g.player(0).x === g.state.level.start.x, "player 1 should be at P");
  g.expect(gap >= PLAYER_WIDTH && gap <= TILE, `player 2 should be beside player 1, not ${gap}px away`);
  g.expect(g.player(1).y === g.player(0).y, "both at the same height");
  g.expect(fullyOnGround(g, 1), "solid ground under the full width of player 2");
  g.expect(!insideSolid(g.state.level, g.player(1)), "never inside a solid tile");
};

/** How far up a player gets, in px, while the script runs. */
function peak(g: Play, script: (track: () => void) => void): number {
  const ground = g.player(0).y;
  let top = ground;
  script(() => {
    top = Math.min(top, g.player(0).y);
  });
  return ground - top;
}

describe("R1 move", () => {
  it("GIVEN a player on the ground WHEN right is held THEN they go right and look right", () => {
    const g = play(flat(40, { 10: "P", 38: "F" })).settle();
    const x = g.player(0).x;
    g.hold(0, "right", 30);
    g.expect(g.player(0).x > x + TILE, "the player should have moved right by more than a tile in half a second");
    assert.equal(g.player(0).facing, 1);
  });

  it("GIVEN a player on the ground WHEN left is held THEN they go left and look left", () => {
    const g = play(flat(40, { 10: "P", 38: "F" })).settle();
    const x = g.player(0).x;
    g.hold(0, "left", 30);
    g.expect(g.player(0).x < x - TILE, "the player should have moved left by more than a tile in half a second");
    assert.equal(g.player(0).facing, -1);
  });

  it("GIVEN the same time WHEN run is held too THEN the player gets further than walking, both ways", () => {
    for (const way of ["left", "right"] as const) {
      const distance = (run: boolean) => {
        const g = play(flat(80, { 40: "P", 0: "F" })).settle();
        const x = g.player(0).x;
        g.hold(0, run ? [way, "run"] : [way], 60);
        return Math.abs(g.player(0).x - x);
      };
      assert.ok(distance(true) > distance(false) * 1.2, `running ${way} should be clearly faster than walking`);
    }
  });

  it("GIVEN only run is held WHEN time passes THEN the player stays where they are", () => {
    const g = play(flat(40, { 10: "P", 38: "F" })).settle();
    const x = g.player(0).x;
    g.hold(0, "run", 30);
    assert.equal(g.player(0).x, x);
  });

  it("GIVEN no input for a player WHEN a step runs THEN that player just stands there", () => {
    const g = play(flat(40, { 10: "P", 38: "F" }), 2).settle();
    const { x } = g.player(1);
    for (let i = 0; i < 30; i++) step(g.state, [{ ...NO_INPUT, right: true }]);
    g.expect(g.player(0).x > x + TILE && g.player(1).x === x, "only player 1 should move");
  });

  it("GIVEN a moving player WHEN the key is released THEN they come to a stop", () => {
    const g = play(flat(80, { 10: "P", 78: "F" })).settle().hold(0, ["right", "run"], 60).wait(60);
    const x = g.player(0).x;
    g.wait(30);
    assert.equal(g.player(0).x, x);
  });

  for (const buttons of [["right"], ["right", "run"]] as const) {
    it(`GIVEN a wall on the right WHEN ${buttons.join(" + ")} is held THEN the player stops against it`, () => {
      const g = play("............\nP.....#....F\n############").settle();
      g.hold(0, buttons, 180, () => g.expect(!insideSolid(g.state.level, g.player(0)), "inside the wall"));
      g.expect(near(g.player(0).x + PLAYER_WIDTH, 6 * TILE, 1), "the player should touch the wall");
    });
  }

  it("GIVEN a wall on the left WHEN left + run is held THEN the player stops against it", () => {
    const g = play("............\n...#......PF\n############").settle();
    g.hold(0, ["left", "run"], 180);
    g.expect(near(g.player(0).x, 4 * TILE, 1), "the player should touch the wall");
  });

  it("GIVEN the ends of the level WHEN running into them THEN the player stays inside", () => {
    const g = play("..P...\n......\n######\n.F....").settle();
    g.hold(0, ["left", "run"], 120).expect(near(g.player(0).x, 0, 1), "should stand at the left end");
    g.hold(0, ["right", "run"], 120).expect(near(g.player(0).x + PLAYER_WIDTH, 6 * TILE, 1), "should stand at the right end");
  });

  it("GIVEN a player in the air next to a wall WHEN pushing into it THEN they slide down and do not stick or enter it", () => {
    const g = play("P#...F\n.#....\n.#....\n.#....\n######");
    g.hold(0, "right", 120, () => g.expect(!insideSolid(g.state.level, g.player(0)), "inside the wall"));
    g.expect(g.player(0).onGround, "the player should have reached the ground");
  });
});

describe("R2 jump", () => {
  const room = () => play(`${"..........\n".repeat(10)}P........F\n##########`).settle();

  it("GIVEN a player on the ground WHEN jump is pressed THEN they rise and land where they stood", () => {
    const g = room();
    const y = g.player(0).y;
    g.tap(0, "jump");
    g.expect(g.player(0).y < y && !g.player(0).onGround, "the player should be rising");
    g.until("the player lands", () => g.player(0).onGround);
    assert.equal(g.player(0).y, y);
  });

  it("GIVEN two jumps WHEN one is held and one is tapped THEN the held one is higher", () => {
    const height = (steps: number) => {
      const g = room();
      return peak(g, (track) => g.hold(0, "jump", steps, track).until("landed", () => g.player(0).onGround, 600, track));
    };
    const tapped = height(1);
    assert.ok(height(40) > tapped * 1.3, `held ${height(40)}px should be clearly higher than tapped ${tapped}px`);
  });

  it("GIVEN a player in mid-air WHEN jump is pressed again THEN it changes nothing", () => {
    const path = (again: boolean) => {
      const g = room().hold(0, "jump", 10).wait(5);
      assert.equal(g.player(0).onGround, false);
      const ys: number[] = [];
      for (let i = 0; i < 4; i++) {
        if (again) g.press(0, "jump");
        g.wait(1, () => ys.push(g.player(0).y)).release(0, "jump").wait(1, () => ys.push(g.player(0).y));
      }
      return ys;
    };
    assert.deepEqual(path(true), path(false));
  });

  it("GIVEN a player who walked off a ledge WHEN jump is pressed while falling THEN they keep falling", () => {
    const g = play("P.......\n##......\n........\n........\n........\n........\n........\n.......F\n########").settle();
    g.press(0, "right").until("the player has left the ledge", () => !g.player(0).onGround).release(0, "right");
    const y = g.player(0).y;
    g.press(0, "jump").wait(8, () => g.expect(g.player(0).y >= y, "the player jumped in mid-air"));
  });

  it("GIVEN jump stays held WHEN the player lands THEN they do not jump again until it is released and pressed", () => {
    const g = room();
    g.press(0, "jump").wait(2).until("the player lands", () => g.player(0).onGround);
    g.wait(60, () => g.expect(g.player(0).onGround, "the held button repeated the jump"));
    g.release(0, "jump").wait(1).press(0, "jump").wait(2);
    g.expect(!g.player(0).onGround, "a fresh press should jump");
  });

  it("GIVEN a ceiling WHEN jumping under it THEN the player bumps, does not enter it and comes down", () => {
    const g = play("....F\n#####\n.....\nP....\n#####").settle();
    g.hold(0, "jump", 60, () => g.expect(!insideSolid(g.state.level, g.player(0)), "inside the ceiling"));
    g.until("the player lands", () => g.player(0).onGround, 60);
  });

  it("GIVEN falls of any height WHEN the player lands THEN they stand on the ground and did not go through it", () => {
    for (let height = 1; height <= 90; height++) {
      const g = play(`P....\n${".....\n".repeat(height)}....F\n#####\n.....`);
      g.until("the player lands", () => g.player(0).onGround);
      assert.equal(g.player(0).y + PLAYER_HEIGHT, (height + 2) * TILE);
    }
  });
});

describe("R3 coins", () => {
  it("GIVEN coins on the path WHEN touched THEN each one disappears and adds 1, the others stay", () => {
    const g = play(flat(40, { 2: "P", 5: "o", 7: "o", 35: "o", 38: "F" })).settle();
    assert.equal(g.state.score, 0);
    g.press(0, "right").until("the first coin is taken", () => g.state.score === 1);
    assert.deepEqual(g.state.coins.map((c) => c.x / TILE), [7, 35]);
    g.until("the second coin is taken", () => g.state.score === 2);
    assert.deepEqual(g.state.coins.map((c) => c.x / TILE), [35]);
  });

  it("GIVEN a coin over the player's head WHEN jumping THEN it is taken", () => {
    const g = play("......\no.....\n......\nP....F\n######").settle();
    g.wait(30).expect(g.state.score === 0, "the coin is out of reach from the ground");
    g.hold(0, "jump", 30).expect(g.state.score === 1, "the jump should have taken the coin");
  });

  it("GIVEN two players WHEN each takes a coin THEN both count in one shared score", () => {
    const g = play(flat(20, { 5: "o", 10: "P", 15: "o", 18: "F" }), 2).settle();
    g.hold(0, "left", 120).expect(g.state.score === 1, "player 1 takes the left coin");
    g.hold(1, "right", 120).expect(g.state.score === 2, "player 2 takes the right coin");
  });

  it("GIVEN two players WHEN both touch the same coin at once THEN it counts once", () => {
    const g = play("o.....\n......\n......\n.P...F\n######", 2).settle();
    g.press(0, "left").press(1, "left").until("both stand at the left end", () => g.state.players.every((p) => p.x === 0));
    g.release(0, "left").release(1, "left").press(0, "jump").press(1, "jump").until("the coin is taken", () => g.state.score > 0, 60);
    g.expect(samePlace(g), "both touched the coin in the same step");
    g.wait(60);
    assert.equal(g.state.score, 1);
    assert.equal(g.state.coins.length, 0);
  });
});

describe("R4 enemies", () => {
  it("GIVEN an enemy between two walls WHEN time passes THEN it walks and turns round at both", () => {
    const g = play("P.........\n..........\n###.......\n###e...#.F\n##########");
    const xs: number[] = [];
    g.wait(900, () => xs.push(g.state.enemies[0]!.x));
    assert.ok(Math.min(...xs) >= 3 * TILE - 0.01 && Math.max(...xs) + ENEMY_SIZE <= 7 * TILE + 0.01, "it stays between the walls");
    assert.ok(near(Math.min(...xs), 3 * TILE, 3), "it reaches the left wall");
    assert.ok(near(Math.max(...xs) + ENEMY_SIZE, 7 * TILE, 3), "it reaches the right wall");
  });

  it("GIVEN an enemy on a platform WHEN it reaches a ledge THEN it turns round and never falls", () => {
    const g = play("............\n.....e......\n...#####....\n............\nP..........F\n############").wait(1);
    const y = g.state.enemies[0]!.y;
    const xs: number[] = [];
    g.wait(900, () => {
      const e = g.state.enemies[0]!;
      xs.push(e.x);
      g.expect(near(e.y, y, 0.01), "the enemy left its platform");
    });
    assert.ok(Math.max(...xs) - Math.min(...xs) > TILE * 2, "it walks along the platform");
  });

  it("GIVEN an enemy at the end of the level WHEN it walks THEN it stays inside the level", () => {
    const g = play("P.......\n##......\n........\ne......F\n########");
    g.wait(900, () => {
      const e = g.state.enemies[0]!;
      g.expect(e.x >= -0.01 && e.x + ENEMY_SIZE <= 8 * TILE + 0.01, "the enemy left the level");
    });
  });

  // The enemy is kept in a narrow pen, so the player always lands on it.
  const pen = (height: number) => `.P...\n${".....\n".repeat(height)}#e#.F\n#####`;

  for (const [what, height] of [["a short", 3], ["a very long", 40]] as const) {
    it(`GIVEN ${what} fall WHEN the player lands on an enemy THEN it is removed, the player bounces and is not hurt`, () => {
      const g = play(pen(height));
      g.until("the enemy is removed", () => g.state.enemies.length === 0);
      g.expect(g.player(0).vy < 0, "the player should bounce up");
      const y = g.player(0).y;
      g.wait(3).expect(g.player(0).y < y, "the player should be going up");
      g.expect(g.player(0).y > 2 * TILE, "the player should not be back at the start");
      g.expect(g.state.score === 0, "only coins give points");
    });
  }

  describe("contact above and below the middle of an enemy", () => {
    /** Enemies walking left on flat ground, far from the start. The player is put near them by hand. */
    const arena = (enemies: string) => play(`....................\n....................\n....................\nP.........${enemies.padEnd(9, ".")}F\n####################`).wait(1);
    const put = (g: Play, place: { x: number; feet: number; vy: number }) =>
      Object.assign(g.player(0), { x: place.x, y: place.feet - PLAYER_HEIGHT, vx: 0, vy: place.vy, onGround: false });
    const hurt = (g: Play) => g.player(0).x < 3 * TILE;

    for (const buttons of [[], ["left"], ["right"], ["right", "run"], ["left", "run"]] as const) {
      it(`GIVEN two enemies 2 px apart WHEN the player lands on them from anywhere${buttons.length ? ` holding ${buttons.join(" + ")}` : ""} THEN the landing and the bounce never hurt`, () => {
        let drops = 0;
        for (let over = 4 - PLAYER_WIDTH; over <= TILE + ENEMY_SIZE - 4; over += 0.25) {
          for (const vy of [0, 1, 2, 3, 4, 5, 6]) {
            const g = arena("ee");
            const [first, second] = g.state.enemies;
            assert.ok(first && second && second.x - (first.x + ENEMY_SIZE) === 2, "the two enemies are 2 px apart");
            put(g, { x: first.x + over, feet: first.y - 1, vy });
            g.press(0, buttons);
            const where = `player ${over}px right of the first enemy, falling at ${vy}`;
            g.until("the player bounces", () => g.player(0).vy < 0 || hurt(g), 30);
            g.expect(!hurt(g), `hurt on landing: ${where}`);
            g.expect(g.state.enemies.length < 2, `no enemy was removed: ${where}`);
            g.until("the player falls again", () => g.player(0).vy >= 0, 60, () => g.expect(!hurt(g), `hurt while bouncing: ${where}`));
            drops += 1;
          }
        }
        assert.ok(drops > 200);
      });
    }

    it("GIVEN a rising player WHEN the feet touch an enemy above its middle THEN nothing happens to either", () => {
      for (const depth of [1, 3, 5]) {
        const g = arena("e");
        const enemy = g.state.enemies[0]!;
        put(g, { x: enemy.x, feet: enemy.y + depth + 1, vy: -1 });
        g.wait(1);
        g.expect(!hurt(g) && g.state.enemies.length === 1, "no harm and no stomp");
        g.expect(g.player(0).vy < 0 && g.player(0).vy > -1, "the player just keeps rising, without a bounce");
      }
    });

    for (const [way, vy] of [["rising", -1], ["falling", 1]] as const) {
      it(`GIVEN a ${way} player WHEN the feet touch an enemy below its middle THEN the player is hurt and the enemy stays`, () => {
        for (const side of [-PLAYER_WIDTH + 3, 0, ENEMY_SIZE - 3]) {
          const g = arena("e");
          const enemy = g.state.enemies[0]!;
          put(g, { x: enemy.x + side, feet: enemy.y + ENEMY_SIZE / 2 + 3, vy });
          g.wait(1).expect(hurt(g) && g.state.enemies.length === 1, `touched ${side}px from the enemy's left`);
        }
      });
    }
  });

  it("GIVEN an enemy WHEN the player walks into its side THEN the player is back at the start and the enemy stays", () => {
    const g = play(flat(40, { 2: "P", 12: "e", 38: "F" })).settle();
    let before = g.player(0).x;
    g.press(0, "right").until("the player is thrown back", () => {
      const back = g.player(0).x < before - TILE;
      before = g.player(0).x;
      return back;
    });
    g.expect(atStart(g), "the player should be at the start");
    g.expect(g.state.enemies.length === 1, "the enemy should still be there");
  });

  it("GIVEN a player standing still WHEN an enemy walks into them THEN they respawn, from either side", () => {
    for (const enemyAt of [4, 14]) {
      // The player waits away from the start, so the respawn is visible. The start is on a shelf above.
      const g = play(`P..................\n##.................\n...................\n...................\n${".".repeat(enemyAt)}e${".".repeat(17 - enemyAt)}F\n###################`).settle();
      g.press(0, "right").until("the player is off the shelf", () => g.player(0).x > 7 * TILE || g.player(0).y > 3 * TILE);
      g.release(0, "right");
      g.until("the enemy hits the player", () => atStart(g) || g.state.enemies.length === 0, 1800);
      g.expect(g.state.enemies.length === 1 && atStart(g), `enemy from column ${enemyAt}`);
    }
  });

  it("GIVEN co-op WHEN one player is hit THEN only that player respawns, next to the partner", () => {
    const g = play(flat(20, { 2: "P", 12: "e", 18: "F" }), 2).settle();
    let hit = false;
    let last = g.player(1).x;
    const partner = g.player(0).x;
    g.press(1, "right").until("player 2 is hit", () => {
      hit = g.player(1).x < last - TILE;
      last = g.player(1).x;
      return hit;
    });
    g.expect(near(g.player(1).x, g.player(0).x, TILE), "player 2 should be next to player 1");
    g.expect(near(g.player(0).x, partner, 0.01), "player 1 should not have moved");
  });
});

describe("R5 pits and respawn", () => {
  it("GIVEN solo WHEN falling in a pit again and again THEN the player always starts again at the start and can move", () => {
    const g = play("P......F\n##....##").settle();
    for (let life = 0; life < 10; life++) {
      g.press(0, "right").until("the player is in the pit", () => g.player(0).y > g.state.level.start.y + TILE / 2).release(0, "right");
      g.until("the player is back at the start", () => atStart(g) && g.player(0).onGround, 300);
      assert.equal(g.state.status, "playing");
      assert.equal(g.player(0).waiting, false);
    }
  });

  it("GIVEN a player who fell fast WHEN they respawn THEN the speed of the fall is gone", () => {
    const g = play("P......F\n##....##\n........\n........\n........").settle();
    g.press(0, "right").until("in the pit", () => g.player(0).y > 2 * TILE).release(0, "right");
    g.until("the player is back at the start", () => atStart(g), 300);
    g.expect(near(g.player(0).vx, 0, 0.01) && near(g.player(0).vy, 0, 1), "the player should be at rest");
  });

  /** Player 2 walks into the pit on the right while player 1 stays. */
  const dropPlayer2 = (g: Play, check: () => void = () => {}) => {
    g.press(1, "right").until("player 2 falls in the pit", () => g.player(1).y > g.player(0).y + TILE / 2, 600, check).release(1, "right");
    return g.until("player 2 is back or waiting", () => g.player(1).waiting || near(g.player(1).y, g.player(0).y, TILE / 2), 300, check);
  };

  it("GIVEN co-op and a partner at the edge of the pit WHEN one falls in THEN they come back on the safe side", () => {
    const g = play("...P....F\n#..######\n.........", 2).settle();
    g.press(1, "left").until("player 2 falls in the pit", () => g.player(1).y > 2 * TILE).release(1, "left");
    g.until("player 2 is back", () => near(g.player(1).y, g.player(0).y, TILE / 2), 300);
    g.expect(near(g.player(1).x, g.player(0).x, TILE), "within one tile of the partner");
    g.wait(60, () => g.expect(near(g.player(1).y, g.player(0).y, 1), "player 2 should not fall in again"));
  });

  it("GIVEN a partner anywhere on a small island WHEN one falls THEN they come back on full ground, or at the partner's own place", () => {
    let beside = 0;
    for (const width of [1, 2, 3]) {
      for (let walk = 0; walk <= 20; walk++) {
        const g = play(`....P${".".repeat(width + 3)}F\n....${"#".repeat(width)}....#\n${".".repeat(width + 9)}`, 2).settle();
        g.hold(0, "right", walk).wait(30);
        if (!g.player(0).onGround || g.player(0).y > TILE) continue; // player 1 walked off: another test
        g.press(1, "left").until("player 2 falls", () => g.player(1).y > 2 * TILE).release(1, "left");
        g.until("player 2 is back", () => g.player(1).y < TILE, 120);
        g.expect(near(g.player(1).x, g.player(0).x, TILE), "within one tile of the partner");
        g.expect(fullyOnGround(g, 1) || samePlace(g), "half over the pit, and not at the partner's own place");
        if (!samePlace(g)) beside += 1;
        g.wait(60).expect(near(g.player(1).y, g.player(0).y, 0.01), "player 2 fell again");
      }
    }
    assert.ok(beside > 5, "some of these islands have room beside the partner");
  });

  it("GIVEN co-op WHEN a running player falls in a pit THEN they come back standing still", () => {
    const g = play(".....P.......F\n#######...####\n..............", 2).settle();
    g.press(1, ["right", "run"]).until("player 2 falls in the pit", () => g.player(1).y > 2 * TILE);
    g.until("player 2 is back", () => near(g.player(1).y, g.player(0).y, TILE / 2), 300);
    g.expect(g.player(1).vx === 0 && g.player(1).vy === 0, "no speed is left from before");
  });

  for (const [where, level] of [
    ["in the open", ".....P....F\n######...##"],
    ["at the left end of the level", "P....F\n##..##"],
    ["with a wall on the left", ".#P...F\n.##..##"],
  ] as const) {
    it(`GIVEN co-op and a partner on the ground ${where} WHEN one falls in a pit THEN they come back beside the partner`, () => {
      const g = play(level, 2).settle();
      const partner = { x: g.player(0).x, y: g.player(0).y };
      dropPlayer2(g);
      g.expect(!g.player(1).waiting, "no waiting when the partner stands on the ground");
      g.expect(near(g.player(1).x, g.player(0).x, TILE), "within one tile of the partner");
      g.expect(!insideSolid(g.state.level, g.player(1)), "never inside the ground");
      g.expect(g.player(0).x === partner.x && g.player(0).y === partner.y, "the partner does not move");
      g.wait(60).expect(g.player(1).onGround && near(g.player(1).y, partner.y, 1), "the player is safe and standing");
    });
  }

  it("GIVEN a partner in a gap one tile wide WHEN the other falls in a pit THEN they come back in the gap, not in a wall", () => {
    // Player 1 goes down in the slot at column 2, player 2 walks the other way into the pit.
    const g = play("....P...F\n#.###..##\n#.###..##\n#####..##", 2).settle();
    g.press(0, "left").until("player 1 is in the slot", () => g.player(0).y > 1.5 * TILE && g.player(0).onGround).release(0, "left");
    g.press(1, "right").until("player 2 falls", () => g.player(1).y > 2.5 * TILE).release(1, "right");
    g.until("player 2 is back", () => near(g.player(1).x, g.player(0).x, TILE), 300);
    g.expect(!insideSolid(g.state.level, g.player(1)), "inside a wall");
    g.wait(60).expect(!insideSolid(g.state.level, g.player(1)), "inside a wall");
  });

  /** A tall shaft keeps player 1 in the air for a long time while player 2 falls in the pit. */
  const tall = `.....P....F\n######..###\n${"...........\n".repeat(3)}`;

  it("GIVEN a partner in the air WHEN one falls in a pit THEN they wait, and come back beside the partner once they land", () => {
    const g = play(tall, 2).settle();
    const waiting = () => g.player(1).waiting;
    g.press(1, "right").until("player 2 is falling", () => g.player(1).y > 2.5 * TILE).release(1, "right");
    // Player 1 keeps jumping on the spot until player 2 is down, and lands after that.
    g.until("player 2 waits", () => waiting(), 300, () => {
      if (g.player(0).onGround) g.release(0, "jump");
      else g.press(0, "jump");
      if (g.player(0).onGround && !g.player(1).waiting) g.wait(1).press(0, "jump");
    });
    g.release(0, "jump");
    g.until("player 1 lands", () => g.player(0).onGround, 300, () => {
      if (!g.player(0).onGround) g.expect(waiting(), "player 2 should wait until player 1 lands");
    });
    g.wait(1).expect(!waiting(), "player 2 should be back");
    g.expect(near(g.player(1).x, g.player(0).x, TILE), "beside the partner");
    g.expect(!insideSolid(g.state.level, g.player(1)), "never inside the ground");
  });

  it("GIVEN a waiting player WHEN they press buttons THEN nothing moves, no coin is taken and nobody is hurt", () => {
    const g = play(tall, 2).settle();
    g.press(1, "right").until("player 2 is falling", () => g.player(1).y > 2.5 * TILE).release(1, "right");
    g.until("player 2 waits", () => g.player(1).waiting, 300, () => {
      if (g.player(0).onGround) g.release(0, "jump").wait(1).press(0, "jump");
    });
    const { x, y } = g.player(1);
    g.press(1, ["left", "jump", "run"]);
    while (!g.player(0).onGround && g.player(1).waiting) {
      assert.deepEqual({ x: g.player(1).x, y: g.player(1).y }, { x, y });
      g.wait(1);
    }
    g.expect(near(g.player(1).x, g.player(0).x, TILE), "back beside the partner");
  });

  it("GIVEN both players fall at the same time WHEN they are down THEN both respawn at the start", () => {
    const g = play("P.....F\n##...##", 2).settle();
    g.press(0, "right").press(1, "right").until("both fall", () => g.state.players.every((p) => p.y > TILE));
    g.release(0, "right").release(1, "right");
    g.until("both stand at the start", () => atStart(g, 0) && atStart(g, 1) && g.state.players.every((p) => p.onGround && !p.waiting), 300);
  });

  it("GIVEN one player waits WHEN the partner falls too THEN both respawn at the start", () => {
    const g = play(`P......F\n##...###\n${"........\n".repeat(12)}`, 2).settle();
    g.press(1, "right").wait(12).press(0, "right");
    g.until("player 2 waits", () => g.player(1).waiting, 600);
    g.expect(!g.player(0).onGround, "player 1 should still be falling");
    g.release(0, "right").release(1, "right");
    g.until("both stand at the start", () => atStart(g, 0) && atStart(g, 1) && g.state.players.every((p) => p.onGround && !p.waiting), 300);
  });
});

describe("R6 co-op start", () => {
  const layouts = {
    "in the open": "....P....F\n##########",
    "at the left end of the level": "P....F\n######",
    "at the right end of the level": "F....P\n######",
    "with a wall on the left": ".#P...F\n#######",
    "with a wall on the right": "F..P#..\n#######",
    "with a pit on the left": "...P...F\n.#.#####",
    "with a pit on the right": "...P...F\n####..##",
  };
  for (const [where, level] of Object.entries(layouts)) {
    it(`GIVEN P ${where} WHEN a co-op game starts THEN player 2 stands beside player 1 on safe ground`, () => {
      const g = play(level, 2);
      expectSideBySide(g);
      g.wait(60);
      expectSideBySide(g);
    });
  }

  for (const [where, level] of [
    ["in a slot one tile wide", "#P#..F\n######"],
    ["on a pillar one tile wide", "..P..F\n..#..#"],
    ["between a wall and a pit", ".#P..F\n###..#"],
  ] as const) {
    it(`GIVEN P ${where} WHEN a co-op game starts THEN both start at P, because there is no room beside it`, () => {
      const g = play(level, 2);
      g.expect(samePlace(g) && g.player(0).x === g.state.level.start.x, "both at P");
      g.wait(60).expect(samePlace(g) && g.state.players.every((p) => p.onGround), "both stand there");
    });
  }

  it("GIVEN solo WHEN the game starts THEN the player is at P", () => {
    const g = play(layouts["in the open"]);
    assert.equal(g.player(0).x, g.state.level.start.x);
  });

  it("R5 GIVEN both fell in a pit WHEN they respawn at the start THEN they are side by side again", () => {
    const g = play("P.......F\n###...###\n.........", 2);
    expectSideBySide(g);
    for (let life = 0; life < 3; life++) {
      g.press(0, "right").press(1, "right").until("both are in the pit", () => g.state.players.every((p) => p.y > TILE || p.waiting), 600);
      g.release(0, "right").release(1, "right");
      g.until("both are back", () => g.state.players.every((p) => !p.waiting && p.y < TILE), 300);
      expectSideBySide(g);
    }
  });
});

describe("R6 co-op", () => {
  it("GIVEN two players WHEN both press different buttons THEN both act at the same time", () => {
    const g = play(flat(30, { 10: "P", 28: "F" }), 2).settle();
    const [x1, x2] = [g.player(0).x, g.player(1).x];
    g.press(0, "left").press(1, "right").wait(30);
    g.expect(g.player(0).x < x1 - TILE && g.player(1).x > x2 + TILE, "player 1 goes left while player 2 goes right");
  });

  it("GIVEN two players apart WHEN the camera follows THEN it is centred on the point between them", () => {
    const g = play(flat(100, { 50: "P", 98: "F" }), 2).settle();
    g.hold(1, "right", 60).wait(60);
    const middle = (centre(g.player(0).x) + centre(g.player(1).x)) / 2;
    g.expect(near(g.state.cameraX, middle - VIEW_WIDTH / 2, TILE / 2), `the camera should be at ${middle - VIEW_WIDTH / 2}`);
  });

  for (const [way, leader] of [["right", 0], ["right", 1], ["left", 0], ["left", 1]] as const) {
    it(`GIVEN player ${leader + 1} runs ${way} alone WHEN they reach the screen edge THEN they are held until the other catches up`, () => {
      const g = play(flat(100, { 50: "P", 98: "F" }), 2).settle();
      const other = (1 - leader) as 0 | 1;
      const visible = () => {
        for (const i of [0, 1] as const) {
          g.expect(g.player(i).x >= g.state.cameraX - 1 && g.player(i).x + PLAYER_WIDTH <= g.state.cameraX + VIEW_WIDTH + 1, `player ${i + 1} left the screen`);
        }
      };
      g.press(leader, [way, "run"]).wait(400, visible);
      const held = g.player(leader).x;
      g.wait(30, visible).expect(near(g.player(leader).x, held, 0.5), "the leader should be held");
      const distance = Math.abs(held - g.player(other).x);
      g.expect(distance > VIEW_WIDTH * 0.8 && distance <= VIEW_WIDTH, "the whole screen can be used");
      g.press(other, way).wait(60, visible);
      g.expect(Math.abs(g.player(leader).x - held) > TILE, "the leader can go on once the other follows");
    });
  }

  it("GIVEN one player at the flag WHEN the other is not there THEN the level goes on, and is won when both are", () => {
    const g = play(flat(20, { 2: "P", 8: "F" }), 2).settle();
    g.press(0, "right").until("player 1 reaches the flag", () => g.player(0).finished);
    assert.equal(g.state.status, "playing");
    const { x, y } = g.player(0);
    g.press(0, ["jump", "run"]).wait(120, () => {
      g.expect(near(g.player(0).x, x, 0.01) && near(g.player(0).y, y, 0.01), "a finished player stays at the flag, whatever they press");
    });
    assert.equal(g.state.status, "playing");
    assert.equal(g.player(1).finished, false);
    g.press(1, "right").until("the level is won", () => g.state.status === "won", 300);
    assert.equal(g.player(1).finished, true);
  });

  it("GIVEN a finished player WHEN an enemy walks through them THEN they stay finished at the flag", () => {
    const g = play(flat(20, { 2: "P", 5: "F", 16: "e" }), 2).settle();
    g.press(0, "right").until("player 1 reaches the flag", () => g.player(0).finished).release(0, "right");
    const x = g.player(0).x;
    let touched = false;
    g.wait(1200, () => {
      const e = g.state.enemies[0];
      if (e && Math.abs(e.x - g.player(0).x) < PLAYER_WIDTH / 2) touched = true;
      g.expect(g.player(0).finished && near(g.player(0).x, x, 0.01), "the finished player was moved");
    });
    g.expect(touched || g.state.enemies.length === 0, "the enemy should have walked through the flag");
    g.expect(g.state.enemies.length === 1, "a finished player does not remove enemies by standing there");
  });

  /** The flag hangs at the top of a jump, over ground or over a pit. Player `i` jumps there from the edge. */
  const flagInTheAir = (ground: string) => play(`........\n.....F..\n........\n........\nP.......\n${ground}\n........`, 2).settle();
  const jumpToTheFlag = (g: Play, i: 0 | 1) => {
    g.press(i, "right").until("the player is at the edge", () => g.player(i).x > 2.5 * TILE);
    g.press(i, "jump").until("the player takes the flag", () => g.player(i).finished, 120).release(i, ["right", "jump"]);
  };

  for (const [where, ground] of [["over a pit", "####..##"], ["over ground", "########"]] as const) {
    it(`GIVEN a flag in the air ${where} WHEN each player takes it in a jump THEN they are held exactly there, and the level is won`, () => {
      const g = flagInTheAir(ground);
      jumpToTheFlag(g, 0);
      const { x, y } = g.player(0);
      g.expect(y < 3 * TILE, "the flag was taken in the air");
      g.press(0, ["left", "jump", "run"]).wait(120, () => {
        g.expect(g.player(0).x === x && g.player(0).y === y && g.player(0).finished, "player 1 should not move or fall");
      });
      g.expect(g.state.status === "playing", "player 2 is not there yet");
      jumpToTheFlag(g, 1);
      g.wait(1).expect(g.state.status === "won", "both have reached the flag");
    });
  }

  it("GIVEN a finished player held over a pit WHEN the partner falls in THEN the partner is back at once, at the held player's place", () => {
    const g = flagInTheAir("####..##");
    jumpToTheFlag(g, 0);
    const { x, y } = g.player(0);
    g.press(1, "right").until("player 2 is falling", () => g.player(1).y > 5 * TILE).release(1, "right");
    g.until("player 2 is back", () => g.player(1).y < 5 * TILE, 120, () => g.expect(!g.player(1).waiting, "player 1 counts as standing, so nobody waits"));
    g.expect(near(g.player(1).x, x, TILE) && near(g.player(1).y, y, TILE), "player 2 should be with player 1");
    g.expect(g.player(0).x === x && g.player(0).y === y, "player 1 is still held");
    g.wait(120).expect(!g.player(1).waiting && !insideSolid(g.state.level, g.player(1)), "player 2 is in play");
  });

  it("GIVEN a player who waits WHEN the jumping partner takes the flag in the air THEN the wait is over", () => {
    const g = play("........\n.....F..\n........\n........\n..P.....\n.###..##\n........\n........\n........", 2).settle();
    // Player 2 falls in the pit on the left just before player 1 jumps, so the wait starts during the jump.
    g.press(1, "left").until("player 2 is falling", () => g.player(1).y > 4.5 * TILE).release(1, "left");
    g.press(0, "right").until("player 1 is at the edge", () => g.player(0).x > 2.5 * TILE).press(0, "jump");
    let waited = false;
    g.until("player 1 takes the flag", () => g.player(0).finished, 120, () => (waited ||= g.player(1).waiting)).release(0, ["right", "jump"]);
    g.expect(waited, "player 2 should have been waiting during the jump");
    g.wait(1).expect(!g.player(1).waiting, "player 2 waits for a landing that never comes");
  });

  it("GIVEN a player who waits WHEN the partner is in the air far away THEN the camera follows the partner only", () => {
    const row = (width: number, fill: string) => fill.repeat(width);
    const g = play(`${row(40, ".")}P${row(58, ".")}F\n${row(47, "#")}...${row(50, "#")}\n${`${row(100, ".")}\n`.repeat(3)}`, 2).settle();
    g.press(1, "right").until("player 2 is falling", () => g.player(1).y > 2.5 * TILE).release(1, "right");
    g.until("player 2 waits", () => g.player(1).waiting, 300, () => {
      if (g.player(0).onGround) g.release(0, "jump").wait(1).press(0, "jump");
    });
    g.expect(near(g.state.cameraX, centre(g.player(0).x) - VIEW_WIDTH / 2, 1), "player 1 should be in the middle of the screen");
  });
});

describe("R7 solo", () => {
  it("GIVEN one player WHEN the game is made THEN there is one player, and two in co-op", () => {
    assert.equal(play(flat(10, { 1: "P", 8: "F" })).state.players.length, 1);
    assert.equal(play(flat(10, { 1: "P", 8: "F" }), 2).state.players.length, 2);
  });

  it("GIVEN a long level WHEN walking THEN the camera follows the player and stops at both ends", () => {
    const g = play(flat(100, { 1: "P", 99: "F" })).settle();
    assert.equal(g.state.cameraX, 0);
    g.press(0, ["right", "run"]).until("the player is in the middle", () => g.player(0).x > 50 * TILE, 2400);
    g.expect(near(g.state.cameraX, centre(g.player(0).x) - VIEW_WIDTH / 2, TILE), "the player should be in the middle of the screen");
    g.until("the player wins", () => g.state.status === "won", 2400);
    g.expect(near(g.state.cameraX, 100 * TILE - VIEW_WIDTH, 0.01), "the camera stops at the end of the level");
  });

  it("GIVEN a level smaller than the screen WHEN walking THEN the camera stays at 0", () => {
    const g = play(flat(12, { 1: "P", 11: "F" })).settle();
    g.press(0, "right").until("the player wins", () => g.state.status === "won", 600, () => assert.equal(g.state.cameraX, 0));
  });

  it("GIVEN one player WHEN they reach the flag THEN the level is won and nothing moves any more", () => {
    const g = play(flat(20, { 2: "P", 8: "F", 16: "e" })).settle();
    g.press(0, "right").until("the level is won", () => g.state.status === "won", 300);
    assert.equal(g.player(0).finished, true);
    const frozen = JSON.stringify({ ...g.state, level: null });
    const state = g.state;
    for (let i = 0; i < 60; i++) step(state, [{ ...NO_INPUT, left: true, jump: true }]);
    assert.equal(JSON.stringify({ ...state, level: null }), frozen);
  });
});

describe("R12 repeatable", () => {
  const text = "...........o.........................\n.....o..###......o...................\nP........e....#......e....o.........F\n##########..########################.\n";

  /** Fixed pseudo-random inputs, the same on every run. */
  function script(seed: number, steps: number): PlayerInput[][] {
    let s = seed;
    const bit = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    let held = [{ ...NO_INPUT }, { ...NO_INPUT }];
    return Array.from({ length: steps }, () => {
      if (bit() < 0.15) held = held.map(() => ({ ...NO_INPUT, right: bit() < 0.7, left: bit() < 0.2, jump: bit() < 0.5, run: bit() < 0.5 }));
      return held;
    });
  }

  function run(level: ReturnType<typeof parseLevel>, seed: number): string {
    const state = createGame(level, 2);
    const frames = script(seed, 1500).map((inputs) => {
      step(state, inputs);
      return drawFrame(state);
    });
    return `${frames.join("\n")}${JSON.stringify({ ...state, level: null })}`;
  }

  it("GIVEN the same level and inputs WHEN played twice THEN every frame is the same, even on the same level object", () => {
    const level = parseLevel(text);
    const coins = JSON.stringify(level.coins);
    const enemies = JSON.stringify(level.enemies);
    for (const seed of [1, 2, 3, 4, 5]) assert.equal(run(level, seed), run(level, seed));
    assert.equal(JSON.stringify(level.coins), coins, "a game must not use up the level's coins");
    assert.equal(JSON.stringify(level.enemies), enemies, "a game must not move the level's enemies");
  });

  it("GIVEN random play WHEN checked on every step THEN no player is ever inside the ground or outside the level", () => {
    const level = parseLevel(text);
    for (let seed = 10; seed < 40; seed++) {
      const state = createGame(level, 2);
      for (const inputs of script(seed, 1500)) {
        step(state, inputs);
        for (const p of state.players) {
          if (p.waiting) continue;
          assert.ok(!insideSolid(level, p), `seed ${seed}: inside the ground\n${drawFrame(state)}`);
          assert.ok(Number.isFinite(p.x + p.y) && p.x >= 0 && p.x + PLAYER_WIDTH <= level.width * TILE, `seed ${seed}: outside\n${drawFrame(state)}`);
        }
      }
    }
  });

  it("GIVEN the clock and random numbers are taken away WHEN playing THEN the game does not miss them", (t) => {
    const forbidden = () => {
      throw new Error("the core asked for a clock or a random number");
    };
    t.mock.method(Math, "random", forbidden);
    t.mock.method(Date, "now", forbidden);
    t.mock.method(performance, "now", forbidden);
    const g = play(text, 2);
    g.press(0, "right").press(1, ["right", "run"]).wait(300);
    assert.equal(g.state.tick, 300);
  });
});
