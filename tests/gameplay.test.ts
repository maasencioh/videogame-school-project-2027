// Moving, mushrooms, pits, co-op and solo. Fruit, powers and lives have their own files.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENEMY_SIZE, FULL_CHARGE, MAX_LIVES, PLAYER_HEIGHT, PLAYER_WIDTH, VIEW_WIDTH, createGame, step } from "../src/core/game.ts";
import { TILE, parseLevel } from "../src/core/level.ts";
import { NO_INPUT } from "../src/core/ports.ts";
import type { PlayerInput } from "../src/core/ports.ts";
import { centre, drawFrame, flat, fullyOnGround, insideSolid, near, play, putFruit, putMushroom, samePlace, trackSafeGround } from "./harness.ts";
import type { Play } from "./harness.ts";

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

  it("GIVEN no input for a player WHEN a step runs THEN that player just stands there", () => {
    const g = play(flat(40, { 10: "P", 38: "F" }), 2).settle();
    const { x } = g.player(1);
    for (let i = 0; i < 30; i++) step(g.state, [{ ...NO_INPUT, right: true }]);
    g.expect(g.player(0).x > x + TILE && g.player(1).x === x, "only player 1 should move");
  });

  it("GIVEN a moving player WHEN the key is released THEN they come to a stop", () => {
    const g = play(flat(80, { 10: "P", 78: "F" })).settle().hold(0, "right", 60).wait(60);
    const x = g.player(0).x;
    g.wait(30);
    assert.equal(g.player(0).x, x);
  });

  it("GIVEN a wall on the right WHEN right is held THEN the player stops against it", () => {
    const g = play("............\nP.....#....F\n############").settle();
    g.hold(0, "right", 180, () => g.expect(!insideSolid(g.state.level, g.player(0)), "inside the wall"));
    g.expect(near(g.player(0).x + PLAYER_WIDTH, 6 * TILE, 1), "the player should touch the wall");
  });

  it("GIVEN a wall on the left WHEN left is held THEN the player stops against it", () => {
    const g = play("............\n...#......PF\n############").settle();
    g.hold(0, "left", 180);
    g.expect(near(g.player(0).x, 4 * TILE, 1), "the player should touch the wall");
  });

  it("GIVEN the ends of the level WHEN walking into them THEN the player stays inside", () => {
    const g = play("..P...\n......\n######\n.F....").settle();
    g.hold(0, "left", 120).expect(near(g.player(0).x, 0, 1), "should stand at the left end");
    g.hold(0, "right", 120).expect(near(g.player(0).x + PLAYER_WIDTH, 6 * TILE, 1), "should stand at the right end");
  });

  it("GIVEN a player in the air next to a wall WHEN pushing into it THEN they slide down and do not stick or enter it", () => {
    const g = play("P#...F\n.#....\n.#....\n.#....\n######");
    g.hold(0, "right", 120, () => g.expect(!insideSolid(g.state.level, g.player(0)), "inside the wall"));
    g.expect(g.player(0).onGround, "the player should have reached the ground");
  });
});

describe("R1 jump", () => {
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

describe("R5 mushrooms and touching enemies", () => {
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
      g.expect(g.player(0).lives === MAX_LIVES && g.player(0).charge === 0, "landing costs no life and gives no charge");
    });
  }

  describe("contact above and below the middle of an enemy", () => {
    /** Enemies walking left on flat ground, far from the start. The player is put near them by hand. */
    const arena = (enemies: string) => play(`....................\n....................\n....................\nP.........${enemies.padEnd(9, ".")}F\n####################`).wait(1);
    const put = (g: Play, place: { x: number; feet: number; vy: number }) =>
      Object.assign(g.player(0), { x: place.x, y: place.feet - PLAYER_HEIGHT, vx: 0, vy: place.vy, onGround: false });
    const hurt = (g: Play) => g.player(0).lives < MAX_LIVES;

    for (const buttons of [[], ["left"], ["right"]] as const) {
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

  it("GIVEN a player with 5 lives WHEN they walk into the side of a mushroom THEN they have 4, stay near that place, and the mushroom stays", () => {
    const g = play(flat(40, { 2: "P", 12: "e", 38: "F" })).settle();
    let before = g.player(0).x;
    g.press(0, "right").until("the player is hurt", () => g.player(0).lives < 5, 600, () => {
      if (g.player(0).lives === 5) before = g.player(0).x;
    });
    assert.equal(g.player(0).lives, 4);
    g.expect(near(g.player(0).x, before, 2 * TILE), "the player should not be sent back to the start");
    g.expect(g.state.enemies.length === 1, "the mushroom should still be there");
  });

  it("GIVEN a player standing still WHEN a mushroom walks into them from either side THEN they lose one life", () => {
    for (const mushroomAt of [4, 14]) {
      const g = play(flat(20, { 9: "P", [mushroomAt]: "e", 18: "F" })).settle();
      g.until("the mushroom touches the player", () => g.player(0).lives < 5, 1800);
      g.expect(g.player(0).lives === 4 && g.state.enemies.length === 1, `mushroom from column ${mushroomAt}`);
    }
  });

  it("GIVEN co-op WHEN one player is hit THEN only that player loses a life", () => {
    const g = play(flat(20, { 2: "P", 12: "e", 18: "F" }), 2).settle();
    const partner = g.player(0).x;
    g.press(1, "right").until("player 2 is hit", () => g.player(1).lives < 5);
    assert.deepEqual(g.state.players.map((p) => p.lives), [5, 4]);
    g.expect(near(g.player(0).x, partner, 0.01), "player 1 should not have moved");
  });
});

describe("R12 pits", () => {
  /** Walk until a life is lost in a pit, and prove the rule: back in the same step, at rest, where they last stood with their whole width on ground. */
  const fall = (g: Play, i: 0 | 1, way: "left" | "right") => {
    const safe = trackSafeGround(g, i);
    const { lives } = g.player(i);
    let deepest = g.player(i).y;
    g.press(i, way).until(`player ${i + 1} falls in the pit`, () => g.player(i).lives < lives, 600, () => {
      if (g.player(i).lives === lives) safe.update();
      deepest = Math.max(deepest, g.player(i).y);
    });
    g.release(i, way);
    g.expect(deepest > safe.y + TILE / 2, "the life was lost by falling");
    g.expect(g.player(i).lives === lives - 1, "a pit costs exactly one life");
    if (g.player(i).lives === 0) return g;
    g.expect(near(g.player(i).x, safe.x, 2) && near(g.player(i).y, safe.y, 0.01), `back at once at x=${safe.x} y=${safe.y}`);
    g.expect(fullyOnGround(g, i), "the whole width is on solid ground");
    g.expect(g.player(i).vx === 0 && near(g.player(i).vy, 0, 0.21), "no speed is left from before");
    return g;
  };

  it("GIVEN a player with 5 lives WHEN falling again and again THEN each fall costs one, they come back on the last safe ground, and the fifth is the end", () => {
    const g = play("P......F\n##....##").settle();
    for (const left of [4, 3, 2, 1]) {
      fall(g, 0, "right");
      assert.equal(g.player(0).lives, left);
      assert.equal(g.state.status, "playing");
      g.wait(30).expect(g.player(0).onGround && g.player(0).lives === left, "they stand there and do not fall in again");
    }
    fall(g, 0, "right").wait(1);
    assert.equal(g.player(0).lives, 0);
    assert.equal(g.state.status, "lost");
  });

  it("GIVEN a place far from the start WHEN falling in a pit there THEN the player comes back near the pit, not at the start", () => {
    const g = play(`P..........................F\n${"#".repeat(20)}..${"#".repeat(6)}`).settle();
    fall(g, 0, "right").expect(g.player(0).x > 18 * TILE, "the edge of the pit is at column 20");
  });

  it("GIVEN a deep pit WHEN the player comes back THEN the speed of the fall is gone", () => {
    const g = play(`P......F\n##....##\n${"........\n".repeat(20)}`).settle();
    const { y } = g.player(0);
    fall(g, 0, "right").wait(10).expect(g.player(0).y === y, "they stand still");
  });

  it("GIVEN a player who stands half over the edge WHEN they fall THEN they come back where their whole width was on the ground", () => {
    for (let walk = 6; walk <= 24; walk++) {
      const g = play("P......F\n##....##").settle();
      const safe = trackSafeGround(g, 0);
      // Stop near or on the edge, rest there, and then walk off.
      g.hold(0, "right", walk, safe.update).wait(30, () => g.player(0).lives === 5 && safe.update());
      if (g.player(0).lives < 5) continue;
      g.press(0, "right").until("the player falls", () => g.player(0).lives < 5, 600, () => g.player(0).lives === 5 && safe.update()).release(0, "right");
      g.expect(near(g.player(0).x, safe.x, 2) && fullyOnGround(g, 0), `after ${walk} steps: back at ${safe.x}`);
      g.wait(60).expect(g.player(0).lives === 4, "they fell in again");
    }
  });

  it("GIVEN a jump over a pit that is too wide WHEN the player falls in THEN they come back on the side where they jumped", () => {
    const g = play(`..............\n..............\n..............\nP............F\n###.......####`).settle();
    g.press(0, "right").until("at the edge", () => g.player(0).x > 2 * TILE).press(0, "jump").until("the player falls in", () => g.player(0).lives < 5);
    g.expect(g.player(0).x < 3 * TILE && fullyOnGround(g, 0), "back on the left side");
  });

  it("GIVEN co-op and a partner at the edge of the pit WHEN one falls in THEN they come back on the safe side", () => {
    const g = play("...P....F\n#..######\n.........", 2).settle();
    fall(g, 1, "left");
    g.wait(60, () => g.expect(near(g.player(1).y, g.player(0).y, 1), "player 2 should not fall in again"));
  });

  it("GIVEN small islands WHEN one falls THEN they come back on full ground, wherever the partner is", () => {
    for (const width of [1, 2, 3]) {
      for (let walk = 0; walk <= 20; walk++) {
        const g = play(`....P${".".repeat(width + 3)}F\n....${"#".repeat(width)}....#\n${".".repeat(width + 9)}`, 2).settle();
        g.hold(0, "right", walk).wait(30);
        fall(g, 1, "left").wait(60).expect(g.player(1).lives === 4, "player 2 fell again");
      }
    }
  });

  for (const [where, level] of [
    ["in the open", ".....P....F\n######...##"],
    ["at the left end of the level", "P....F\n##..##"],
    ["with a wall on the left", ".#P...F\n.##..##"],
  ] as const) {
    it(`GIVEN co-op and a partner on the ground ${where} WHEN one falls in a pit THEN they come back at once and the partner does not move`, () => {
      const g = play(level, 2).settle();
      const partner = { x: g.player(0).x, y: g.player(0).y };
      fall(g, 1, "right");
      g.expect(!insideSolid(g.state.level, g.player(1)), "never inside the ground");
      g.expect(g.player(0).x === partner.x && g.player(0).y === partner.y && g.player(0).lives === 5, "nothing changes for the partner");
      g.wait(60).expect(g.player(1).onGround && near(g.player(1).y, partner.y, 1), "the player is safe and standing");
    });
  }

  it("GIVEN a partner who keeps jumping WHEN one falls in a pit THEN nobody waits for a landing: they are back in the same step", () => {
    for (let delay = 0; delay < 48; delay += 4) {
      const g = play(`${"...........\n".repeat(5)}.....P....F\n######..###\n${"...........\n".repeat(3)}`, 2).settle();
      const safe = trackSafeGround(g, 1);
      g.wait(delay).press(0, "jump").press(1, "right").until("player 2 falls", () => g.player(1).lives < 5, 300, () => {
        if (g.player(1).lives === 5) safe.update();
        if (g.player(0).onGround) g.release(0, "jump");
        else g.press(0, "jump");
      });
      g.expect(near(g.player(1).x, safe.x, 2) && near(g.player(1).y, safe.y, 0.01), "back on their own last safe ground");
    }
  });

  it("GIVEN both players fall at the same time WHEN they are down THEN both come back on their own ground and pay one life each", () => {
    const g = play("P.....F\n##...##", 2).settle();
    const safe = [trackSafeGround(g, 0), trackSafeGround(g, 1)] as const;
    g.press(0, "right").press(1, "right").until("both have fallen", () => g.state.players.every((p) => p.lives < 5), 300, () => {
      for (const i of [0, 1] as const) if (g.player(i).lives === 5) safe[i].update();
      for (const i of [0, 1] as const) if (g.player(i).lives < 5) g.release(i, "right");
    });
    g.wait(30);
    for (const i of [0, 1] as const) {
      g.expect(g.player(i).lives === 4 && near(g.player(i).x, safe[i].x, 2), `player ${i + 1} is back on their own last safe ground`);
      g.expect(g.player(i).onGround && fullyOnGround(g, i), `player ${i + 1} stands`);
    }
  });

  it("GIVEN a player who never stood on ground WHEN they fall in a pit THEN it costs a life and they start at P again", () => {
    const g = play("P.......\n........\n........\n.......F\n.####..#");
    g.press(0, "left").until("the player falls in", () => g.player(0).lives < 5, 300);
    g.expect(g.player(0).lives === 4 && near(g.player(0).x, 0, TILE) && g.player(0).y < 4 * TILE, "back at P");
  });

  describe("R12b a direction that is still held after the fall", () => {
    /** Player `i` walks into the pit and keeps holding. The pit is on both sides of a small island, so walking on would be a new fall. */
    const fallHolding = (way: "left" | "right", i: 0 | 1 = 0) => {
      const g = play("......P.......F\n....#####...###\n...............", 2).settle();
      return g.press(i, way).until("the player falls", () => g.player(i).lives === 4, 200);
    };
    const opposite = { left: "right", right: "left" } as const;
    const looks = { left: -1, right: 1 } as const;
    const stands = (g: Play, i: 0 | 1, steps: number) => {
      const { x, y, facing } = g.player(i);
      g.wait(steps, () => g.expect(g.player(i).x === x && g.player(i).y === y && g.player(i).facing === facing, "walks or turns by the held direction"));
    };

    for (const i of [0, 1] as const) {
      for (const way of ["left", "right"] as const) {
        it(`GIVEN player ${i + 1} falls holding ${way} WHEN they keep holding THEN they stand still and lose no more lives, until it is pressed again`, () => {
          const g = fallHolding(way, i);
          stands(g, i, 300);
          assert.equal(g.player(i).lives, 4);
          const { x } = g.player(i);
          g.release(i, way).wait(1).press(i, way).wait(5);
          g.expect((g.player(i).x - x) * looks[way] > 0, "released once, so it works again");
        });

        it(`GIVEN player ${i + 1} falls holding ${way} WHEN they press the other way THEN that works at once, and ${way} works again after it`, () => {
          const g = fallHolding(way, i).wait(10);
          const { x } = g.player(i);
          g.release(i, way).press(i, opposite[way]).wait(1);
          g.expect((g.player(i).x - x) * looks[way] < 0 && g.player(i).facing === looks[opposite[way]], "the first step already goes the other way");
          g.wait(5).release(i, opposite[way]).press(i, way).wait(20);
          assert.equal(g.player(i).facing, looks[way], "the direction was changed once, so it is free again");
        });
      }
    }

    it("GIVEN the held direction WHEN the other way is pressed as well THEN the other way works at once", () => {
      const g = fallHolding("right").wait(10);
      const { x } = g.player(0);
      g.press(0, "left").wait(5).expect(g.player(0).x < x && g.player(0).facing === -1, "right does nothing, so left wins");
    });

    it("GIVEN right is held since the fall WHEN left is pressed and released THEN right still does nothing, until right itself is released", () => {
      const g = fallHolding("right").hold(0, "left", 3).wait(30);
      stands(g, 0, 60);
      const { x } = g.player(0);
      g.release(0, "right").wait(1).press(0, "right").wait(5).expect(g.player(0).x > x && g.player(0).facing === 1, "now right works");
    });

    it("GIVEN both directions are down at the moment of the fall WHEN one is released and pressed THEN only that one works", () => {
      const g = play(`......P.......F\n....#####...###\n${"...............\n".repeat(8)}`, 2).settle();
      g.press(0, "right").until("the player is falling", () => g.player(0).y > 3 * TILE).press(0, "left").until("the player is back", () => g.player(0).lives === 4);
      stands(g, 0, 60);
      const { x } = g.player(0);
      g.release(0, "left").wait(1);
      stands(g, 0, 10);
      g.press(0, "left").wait(5).expect(g.player(0).x < x, "left works, right is still blocked");
    });

    it("GIVEN the held direction WHEN jump, gather, punch and super power are pressed THEN all work at once", () => {
      const g = fallHolding("right").set(0, { charge: 5, lives: 5 });
      const mushroom = (gap: number) => putMushroom(g, g.player(0).x + PLAYER_WIDTH + gap, g.player(0).y);
      mushroom(2);
      g.hold(0, "punch", 1);
      assert.equal(g.state.enemies.length, 0, "punch");
      mushroom(40);
      g.hold(0, "superPower", 1);
      assert.equal(g.state.enemies.length, 0, "super power");
      assert.equal(g.player(0).charge, 0);
      putFruit(g);
      g.hold(0, "gather", 1);
      assert.equal(g.player(0).charge, 1, "gather");
      const { x, y } = g.player(0);
      g.hold(0, "jump", 3).expect(g.player(0).y < y && g.player(0).x === x, "jump, straight up");
    });

    it("GIVEN nothing was held at the moment of the fall WHEN a direction is pressed after it THEN it works at once", () => {
      const g = play(`......P.......F\n....#####...###\n${"...............\n".repeat(8)}`, 2).settle();
      g.press(0, "right").until("the player is falling", () => g.player(0).y > 3 * TILE).release(0, "right");
      g.until("the player is back", () => g.player(0).lives === 4);
      const { x } = g.player(0);
      g.press(0, "right").wait(5).expect(g.player(0).x > x, "nothing is blocked");
    });

    it("GIVEN a second fall WHEN the direction is held again THEN it is blocked again", () => {
      const g = fallHolding("right").wait(5).release(0, "right").wait(1).press(0, "right");
      g.until("the second fall", () => g.player(0).lives === 3, 200);
      stands(g, 0, 120);
      assert.equal(g.player(0).lives, 3);
    });

    it("GIVEN one player's direction is blocked WHEN the partner holds the same THEN the partner walks", () => {
      const g = play(`......P${".".repeat(20)}F\n....#####...${"#".repeat(16)}`, 2).settle().set(1, { x: 14 * TILE });
      g.press(0, "right").until("player 1 falls", () => g.player(0).lives === 4, 200);
      const { x } = g.player(1);
      g.press(1, "right").wait(20).expect(g.player(1).x > x + 5, "only player 1 waits for a fresh press");
    });

    it("GIVEN an out player who holds a direction WHEN fruit brings them back THEN they walk at once: the rule is for pits only", () => {
      const g = play(flat(40, { 20: "P", 38: "F" }), 2).settle().set(1, { lives: 0 }).press(1, "right").wait(10);
      putFruit(g);
      g.hold(0, "gather", 1);
      const { x } = g.player(1);
      g.wait(10).expect(g.player(1).lives === 1 && g.player(1).x > x + 5, "the held direction counts");
    });

    it("GIVEN a player who went out in a pit holding a direction WHEN fruit brings them back THEN nothing is blocked either", () => {
      const g = play("......P.......F\n....#####...###\n...............", 2).settle().set(1, { lives: 1 });
      g.press(1, "right").until("player 2 is out", () => g.player(1).lives === 0, 200).wait(5);
      putFruit(g);
      g.hold(0, "gather", 1);
      const { x } = g.player(1);
      g.wait(4).expect(g.player(1).lives === 1 && g.player(1).x > x, "the held direction counts");
    });
  });

  /**
   * A very wide and deep pit at the left, the partner on the long ground at the right. Player 2 jumps in and keeps going right while the
   * partner goes right too, so the place where player 2 stood drops out of reach of the screen.
   */
  const wide = (rows: number) => {
    const ground = (row: string) => row.padEnd(70, "#");
    return play([".".repeat(70), ".".repeat(70), `${".".repeat(20)}P${".".repeat(48)}F`, ground(`#####${".".repeat(10)}`), ...Array.from({ length: rows }, () => ground(`.....${".".repeat(10)}`))].join("\n"), 2).settle();
  };

  it("GIVEN co-op WHEN the last safe ground is just near enough or just too far for one screen THEN own ground, or beside the partner's last safe ground", () => {
    const seen = { own: 0, partner: 0 };
    for (let distance = VIEW_WIDTH - PLAYER_WIDTH - 110; distance <= VIEW_WIDTH - PLAYER_WIDTH; distance += 5) {
      for (const jumping of [false, true]) {
        const g = wide(10);
        // Player 2 at the left edge of the pit, player 1 at the chosen distance.
        const edge = 5 * TILE - PLAYER_WIDTH - 1;
        g.set(1, { x: edge, y: g.player(0).y }).set(0, { x: edge + distance });
        g.state.cameraX = Math.max(0, edge + (distance + PLAYER_WIDTH - VIEW_WIDTH) / 2); // R6 pulls back anybody who is off the screen
        g.wait(2);
        g.expect(fullyOnGround(g, 1) && near(g.player(1).x, edge, 0.01), "the start of the test");
        const safe = [trackSafeGround(g, 0), trackSafeGround(g, 1)] as const;
        g.press(0, "right").press(1, "right").until("player 2 falls in", () => g.player(1).lives < 5, 300, () => {
          for (const i of [0, 1] as const) if (g.player(1).lives === 5) safe[i].update();
          if (jumping && g.player(0).onGround) g.press(0, "jump");
        });
        const apart = Math.abs(g.player(0).x - safe[1].x);
        g.expect(!insideSolid(g.state.level, g.player(1)) && fullyOnGround(g, 1), "on full ground, never in a wall");
        for (const p of g.state.players) g.expect(p.x >= g.state.cameraX - 0.01 && p.x + PLAYER_WIDTH <= g.state.cameraX + VIEW_WIDTH + 0.01, `off the screen, ${apart}px apart`);
        if (near(apart, VIEW_WIDTH - PLAYER_WIDTH, 3)) continue; // the last step of the partner decides
        if (apart < VIEW_WIDTH - PLAYER_WIDTH) {
          seen.own += 1;
          g.expect(near(g.player(1).x, safe[1].x, 2), `${apart}px fits on the screen, so back at ${safe[1].x}`);
        } else {
          seen.partner += 1;
          g.expect(near(g.player(1).x, safe[0].x, TILE + 2) && near(g.player(1).y, safe[0].y, 0.01), `${apart}px does not fit, so beside the partner's last safe ground at ${safe[0].x}`);
        }
      }
    }
    assert.ok(seen.own >= 5 && seen.partner >= 5, `both cases were tried: ${JSON.stringify(seen)}`);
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
    it(`GIVEN player ${leader + 1} walks ${way} alone WHEN they reach the screen edge THEN they are held until the other catches up`, () => {
      const g = play(flat(100, { 50: "P", 98: "F" }), 2).settle();
      const other = (1 - leader) as 0 | 1;
      const visible = () => {
        for (const i of [0, 1] as const) {
          g.expect(g.player(i).x >= g.state.cameraX - 1 && g.player(i).x + PLAYER_WIDTH <= g.state.cameraX + VIEW_WIDTH + 1, `player ${i + 1} left the screen`);
        }
      };
      g.press(leader, way).wait(400, visible);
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
    g.press(0, ["jump", "left", "gather", "punch", "superPower"]).wait(120, () => {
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
      g.expect(g.player(0).lives === MAX_LIVES, "the finished player was hurt");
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
      g.press(0, ["left", "jump"]).wait(120, () => {
        g.expect(g.player(0).x === x && g.player(0).y === y && g.player(0).finished, "player 1 should not move or fall");
      });
      g.expect(g.state.status === "playing", "player 2 is not there yet");
      jumpToTheFlag(g, 1);
      g.wait(1).expect(g.state.status === "won", "both have reached the flag");
    });
  }

  it("GIVEN a finished player held over a pit WHEN the partner falls in THEN the partner is back at once on their own ground, and the held one stays", () => {
    const g = flagInTheAir("####..##");
    jumpToTheFlag(g, 0);
    const { x, y } = g.player(0);
    const safe = trackSafeGround(g, 1);
    g.press(1, "right").until("player 2 has fallen", () => g.player(1).lives < 5, 300, () => g.player(1).lives === 5 && safe.update()).release(1, "right");
    g.expect(near(g.player(1).x, safe.x, 2) && near(g.player(1).y, safe.y, 0.01), "player 2 should be on the ground where they stood");
    g.expect(g.player(0).x === x && g.player(0).y === y && g.player(0).lives === 5, "player 1 is still held and pays nothing");
    g.wait(120).expect(g.player(1).lives === 4 && g.player(1).onGround, "player 2 is in play");
  });
});

describe("R16 solo", () => {
  it("GIVEN one player WHEN the game is made THEN there is one player, and two in co-op", () => {
    assert.equal(play(flat(10, { 1: "P", 8: "F" })).state.players.length, 1);
    assert.equal(play(flat(10, { 1: "P", 8: "F" }), 2).state.players.length, 2);
  });

  it("GIVEN a long level WHEN walking THEN the camera follows the player and stops at both ends", () => {
    const g = play(flat(100, { 1: "P", 99: "F" })).settle();
    assert.equal(g.state.cameraX, 0);
    g.press(0, "right").until("the player is in the middle", () => g.player(0).x > 50 * TILE, 2400);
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

describe("R11 repeatable", () => {
  const text = "...........o...............t.........\n.....o..###......o...................\nP........e....#......e....o.........F\n##########..########################.\n";

  /** Fixed pseudo-random inputs for every button, the same on every run. */
  function script(seed: number, steps: number): PlayerInput[][] {
    let s = seed;
    const bit = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    let held = [{ ...NO_INPUT }, { ...NO_INPUT }];
    return Array.from({ length: steps }, () => {
      if (bit() < 0.15) held = held.map(() => ({ ...NO_INPUT, right: bit() < 0.7, left: bit() < 0.2, jump: bit() < 0.5, gather: bit() < 0.7, punch: bit() < 0.3, superPower: bit() < 0.3 }));
      return held;
    });
  }

  /** Full charges, so that both super powers are used. */
  function chargedGame(level: ReturnType<typeof parseLevel>) {
    const state = createGame(level, 2);
    for (const p of state.players) p.charge = FULL_CHARGE;
    return state;
  }

  function run(level: ReturnType<typeof parseLevel>, seed: number): string {
    const state = chargedGame(level);
    const frames = script(seed, 1500).map((inputs) => {
      step(state, inputs);
      return drawFrame(state);
    });
    return `${frames.join("\n")}${JSON.stringify({ ...state, level: null })}`;
  }

  it("GIVEN the same level and inputs WHEN played twice THEN every frame is the same, even on the same level object", () => {
    const level = parseLevel(text);
    const fruits = JSON.stringify(level.fruits);
    const enemies = JSON.stringify([level.enemies, level.flyingTurtles]);
    for (const seed of [1, 2, 3, 4, 5]) assert.equal(run(level, seed), run(level, seed));
    assert.equal(JSON.stringify(level.fruits), fruits, "a game must not use up the level's fruit");
    assert.equal(JSON.stringify([level.enemies, level.flyingTurtles]), enemies, "a game must not move the level's enemies");
  });

  it("GIVEN random play WHEN checked on every step THEN no player is ever inside the ground or outside the level, and lives and charge stay between 0 and 5", () => {
    const level = parseLevel(text);
    let [barrels, lost, hurt] = [0, 0, 0];
    for (let seed = 10; seed < 40; seed++) {
      const state = chargedGame(level);
      for (const inputs of script(seed, 1500)) {
        step(state, inputs);
        barrels += state.barrels.length;
        for (const p of state.players) {
          assert.ok(Number.isInteger(p.lives) && p.lives >= 0 && p.lives <= 5, `seed ${seed}: ${p.lives} lives`);
          assert.ok(Number.isInteger(p.charge) && p.charge >= 0 && p.charge <= 5, `seed ${seed}: charge ${p.charge}`);
          assert.ok(p.safeSteps >= 0 && p.safeSteps <= 150, `seed ${seed}: safe for ${p.safeSteps}`);
          if (p.lives < 5) hurt += 1;
          if (p.lives === 0) continue;
          assert.ok(!insideSolid(level, p), `seed ${seed}: inside the ground\n${drawFrame(state)}`);
          assert.ok(Number.isFinite(p.x + p.y) && p.x >= 0 && p.x + PLAYER_WIDTH <= level.width * TILE, `seed ${seed}: outside\n${drawFrame(state)}`);
        }
      }
      if (state.status === "lost") lost += 1;
      assert.equal(state.status === "lost", state.players.every((p) => p.lives === 0), `seed ${seed}: lost only when everybody is out`);
    }
    assert.ok(barrels > 0 && lost > 0 && hurt > 0, "the random games used barrels, hurt players and were lost at times");
  });

  it("GIVEN the clock and random numbers are taken away WHEN playing THEN the game does not miss them", (t) => {
    const forbidden = () => {
      throw new Error("the core asked for a clock or a random number");
    };
    t.mock.method(Math, "random", forbidden);
    t.mock.method(Date, "now", forbidden);
    t.mock.method(performance, "now", forbidden);
    const g = play(text, 2);
    g.press(0, "right").press(1, ["right", "gather", "punch"]).set(1, { charge: FULL_CHARGE }).wait(100).press(1, "superPower").wait(200);
    assert.equal(g.state.tick, 300);
  });
});
