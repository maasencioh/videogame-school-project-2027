import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { level1 } from "../src/levels/level1.ts";
import { FLY_RANGE, FULL_CHARGE, PLAYER_HEIGHT, PLAYER_WIDTH, VIEW_WIDTH } from "../src/core/game.ts";
import { TILE } from "../src/core/level.ts";
import type { Point } from "../src/core/level.ts";
import { botPlay, insideSolid, play } from "./harness.ts";
import type { Button, Play } from "./harness.ts";

describe("Level 1 can be finished", () => {
  for (const [name, players] of [["R16 solo", 1], ["R6 co-op", 2]] as const) {
    it(`${name}: GIVEN level 1 WHEN a bot walks, jumps, punches and gathers THEN the level is won`, (t) => {
      const g = botPlay(play(level1, players));
      assert.equal(g.state.status, "won");
      assert.ok(g.state.players.every((p) => p.finished));
      t.diagnostic(`won in ${(g.state.tick / 60).toFixed(1)} s with lives ${g.state.players.map((p) => p.lives)} and charge ${g.state.players.map((p) => p.charge)}`);
    });
  }

  it("R6 GIVEN level 1 in co-op WHEN two players press anything THEN they never leave the screen or enter the ground", () => {
    const buttons = ["left", "right", "right", "right", "jump", "gather", "punch", "superPower"] as const;
    for (let seed = 1; seed <= 15; seed++) {
      let s = seed;
      const roll = (n: number) => (s = (s * 1103515245 + 12345) % 2147483648) % 997 % n;
      const g = play(level1, 2);
      for (let i = 0; i < 300 && g.state.status === "playing"; i++) {
        const index = roll(2) as 0 | 1;
        g.hold(index, buttons[roll(buttons.length)]!, 1 + roll(40), () => {
          for (const p of g.state.players) {
            if (p.lives === 0) continue;
            g.expect(!insideSolid(g.state.level, p), `seed ${seed}: inside the ground`);
            g.expect(p.x >= g.state.cameraX - 0.01 && p.x + PLAYER_WIDTH <= g.state.cameraX + VIEW_WIDTH + 0.01, `seed ${seed}: off the screen`);
          }
        });
        if (roll(3) === 0) g.press(index, buttons[roll(buttons.length)]!);
        if (roll(3) === 0) g.release(index, buttons);
      }
    }
  });

  it("GIVEN level 1 WHEN looked at THEN it has fruit for a full charge, mushrooms and a pit, so every rule can be tried", () => {
    const { level } = play(level1).state;
    assert.ok(level.fruits.length >= FULL_CHARGE, "fruit");
    assert.ok(level.enemies.length > 0, "enemies");
    const pit = Array.from({ length: level.width }, (_, x) => x).some((x) => Array.from({ length: level.height }, (_, y) => y).every((y) => !level.solid(x, y)));
    assert.ok(pit, "a pit");
  });
});

describe("R18, R23 and R5 the fruit and the flying turtles of level 1", () => {
  const isGround = (g: Play, tx: number) => Array.from({ length: g.state.level.height }, (_, ty) => ty).some((ty) => ty >= g.state.level.height - 2 && g.state.level.solid(tx, ty));
  /** The columns between two pits. */
  const parts = (g: Play) => {
    const found: number[][] = [];
    for (let tx = 0; tx < g.state.level.width; tx++) {
      if (!isGround(g, tx)) continue;
      if (tx > 0 && isGround(g, tx - 1)) found.at(-1)!.push(tx);
      else found.push([tx]);
    }
    return found;
  };

  /** Walks and jumps in every way from every place a player can stand in this part, and collects the things of one tile that they touch. Enemies are gone. */
  const reachable = <T extends Point>(columns: number[], things: readonly T[]): Set<T> => {
    const g = play(level1);
    const { level } = g.state;
    g.state.enemies.length = 0;
    const touched = new Set<T>();
    const look = () => {
      const p = g.player(0);
      for (const f of things) if (p.x < f.x + TILE && p.x + PLAYER_WIDTH > f.x && p.y < f.y + TILE && p.y + PLAYER_HEIGHT > f.y) touched.add(f);
    };
    const ground = Array.from({ length: level.height }, (_, ty) => ty).find((ty) => level.solid(columns[0]!, ty))!;
    const todo = [{ x: columns[0]! * TILE + 2, y: ground * TILE - PLAYER_HEIGHT }];
    const seen = new Set<string>();
    for (let place = todo.pop(); place; place = todo.pop()) {
      for (const buttons of [["left"], ["right"], ["jump"], ["jump", "left"], ["jump", "right"]] as const) {
        // Alone again in every try: full lives, at rest, no button down.
        g.release(0, ["left", "right", "jump"] satisfies Button[]).set(0, { ...place, vx: 0, vy: 0, onGround: true, lives: 5 });
        // A try that reached the flag would end the search.
        g.state.status = "playing";
        g.player(0).finished = false;
        g.state.cameraX = Math.max(0, Math.min(place.x - VIEW_WIDTH / 2, level.width * TILE - VIEW_WIDTH));
        g.wait(1).press(0, buttons).wait(buttons[0] === "jump" ? 2 : 11, look);
        for (let i = 0; i < 120 && !g.player(0).onGround && g.player(0).lives === 5; i++) g.wait(1, look);
        g.release(0, buttons);
        const { x, y, lives } = g.player(0);
        const column = Math.floor((x + PLAYER_WIDTH / 2) / TILE);
        const key = `${column},${y}`;
        if (lives < 5 || g.player(0).finished || seen.has(key) || column < columns[0]! || column > columns.at(-1)!) continue;
        seen.add(key);
        todo.push({ x: column * TILE + 2, y });
      }
    }
    return touched;
  };

  it("R18 R23 GIVEN level 1 WHEN its fruit is counted THEN there are exactly 22, and 3 of them are special", () => {
    const { fruits } = play(level1).state;
    assert.equal(fruits.length, 22);
    assert.equal(fruits.filter((f) => f.special).length, 3);
  });

  it("GIVEN each part between two pits WHEN a player tries every jump there THEN at least one normal fruit can be reached, and in the whole level all of them", () => {
    const g = play(level1);
    const all = parts(g);
    assert.ok(all.length >= 3, "the level has pits");
    const reached = new Set<string>();
    for (const columns of all) {
      const here = [...reachable(columns, g.state.fruits)].filter((f) => columns.includes(f.x / TILE));
      const onTheGround = here.filter((f) => !f.special && f.y / TILE + 1 >= g.state.level.height - 2 && g.state.level.solid(f.x / TILE, f.y / TILE + 1));
      assert.ok(onTheGround.length >= 1, `no fruit on the ground in the part from column ${columns[0]} to ${columns.at(-1)}`);
      for (const f of reachable(columns, g.state.fruits)) reached.add(`${f.x / TILE},${f.y / TILE}`);
    }
    const missing = g.state.fruits.map((f) => `${f.x / TILE},${f.y / TILE}`).filter((f) => !reached.has(f));
    assert.deepEqual(missing, [], "fruit that nobody can reach (column,row)");
  });

  /** The pits from left to right, each with the column of the edge before it and after it. */
  const pits = (g: Play) => parts(g).slice(1).map((after, n) => ({ before: parts(g)[n]!.at(-1)!, after: after[0]! }));
  /** One player at rest at this place in level 1, with nobody to fight. */
  const standAt = (x: number) => {
    const g = play(level1);
    g.state.enemies.length = 0;
    g.set(0, { x, y: (g.state.level.height - 2) * TILE - PLAYER_HEIGHT, vx: 0, vy: 0, onGround: true, lives: 3 });
    g.state.cameraX = Math.max(0, Math.min(x - VIEW_WIDTH / 2, g.state.level.width * TILE - VIEW_WIDTH));
    return g;
  };
  const specials = (g: Play) => g.state.fruits.filter((f) => f.special).length;

  it("R23 GIVEN the special fruits WHEN looked at THEN each one is over a different pit, and none over the first", () => {
    const g = play(level1);
    const over = g.state.fruits.filter((f) => f.special).map((f) => pits(g).findIndex(({ before, after }) => f.x / TILE > before && f.x / TILE < after));
    assert.equal(over.length, 3);
    assert.ok(over.every((pit) => pit > 0), `pits ${over}: -1 is over ground and 0 is the first pit`);
    assert.equal(new Set(over).size, 3, `pits ${over}`);
  });

  it("R23 GIVEN a pit with a special fruit WHEN a player with gather held makes a normal jump across THEN they get it and land on the other side", () => {
    const level = play(level1);
    const withSpecial = pits(level).filter(({ before, after }) => level.state.fruits.some((f) => f.special && f.x / TILE > before && f.x / TILE < after));
    assert.equal(withSpecial.length, 3);
    for (const { before, after } of withSpecial) {
      // From every place on the last tile, where the whole player still stands on the ground.
      for (let x = before * TILE; x <= (before + 1) * TILE - PLAYER_WIDTH; x++) {
        const g = standAt(x).press(0, ["right", "gather", "jump"]).wait(3);
        g.until("the player lands", () => g.player(0).onGround || g.player(0).lives < 3, 200);
        g.expect(specials(g) === 2, `the jump from x=${x} over the pit before column ${after} missed the special fruit`);
        g.expect(g.player(0).lives === 5 && g.player(0).x + PLAYER_WIDTH > after * TILE, "healed twice and across the pit");
      }
    }
  });

  it("R23 GIVEN a player at either edge of a pit WHEN gather is held THEN the special fruit cannot be gathered without a jump", () => {
    let stood = 0;
    for (const { before, after } of pits(play(level1))) {
      const edges = [[before * TILE, (before + 1) * TILE], [after * TILE - PLAYER_WIDTH, after * TILE + TILE]] as const;
      for (const [from, to] of edges) {
        for (let x = from + 0.5; x < to; x += 0.5) {
          const g = standAt(x).hold(0, "gather", 5);
          g.expect(specials(g) === 3, `gathered standing at x=${x}`);
          if (g.player(0).onGround) stood += 1;
        }
      }
    }
    assert.ok(stood > 200, "they really stood there");
  });

  const flying = (g: Play) => g.state.enemies.filter((e) => e.kind === "flyingTurtle");

  it("GIVEN level 1 WHEN its enemies are counted THEN there are 3 flying turtles and 9 mushrooms, one for each turtle that walked there", () => {
    const g = play(level1);
    assert.equal(flying(g).length, 3);
    assert.equal(g.state.enemies.length - 3, 9);
  });

  it("GIVEN the flying turtles WHEN they fly THEN none comes near the start, and a player who jumps can reach each of them", () => {
    const g = play(level1);
    const starts = flying(g).map(({ x, y }) => ({ x, y }));
    for (const { x } of starts) assert.ok(x - FLY_RANGE - g.state.level.start.x >= 10 * TILE, `a flying turtle from x=${x} comes near the start`);
    const reached = parts(g).flatMap((columns) => [...reachable(columns, starts)]);
    for (const start of starts) assert.ok(reached.includes(start), `nobody can reach the turtle at column ${start.x / TILE}`);
  });

  it("GIVEN a jump over each pit from its edge WHEN it starts at any moment THEN no flying turtle is in the way, so it is never a matter of luck", () => {
    const first = play(level1);
    const all = parts(first);
    const ground = Array.from({ length: first.state.level.height }, (_, ty) => ty).find((ty) => first.state.level.solid(all[0]![0]!, ty))!;
    let jumps = 0;
    for (const [n, way] of all.slice(1).flatMap((_, n) => [[n, "right"], [n, "left"]] as const)) {
      // To the right from the last column before the pit, to the left from the first column after it.
      const from = way === "right" ? all[n]!.at(-1)! : all[n + 1]![0]!;
      const waiting = play(level1);
      waiting.state.enemies = flying(waiting);
      for (let moment = 0; moment < 900; moment += 9) {
        waiting.wait(9);
        const g = play(level1);
        Object.assign(g.state, { enemies: structuredClone(waiting.state.enemies), tick: waiting.state.tick });
        g.set(0, { x: from * TILE + 2, y: ground * TILE - PLAYER_HEIGHT, vx: 0, vy: 0, onGround: true, lives: 5, safeSteps: 0 });
        g.state.cameraX = Math.max(0, Math.min(from * TILE - VIEW_WIDTH / 2, g.state.level.width * TILE - VIEW_WIDTH));
        g.press(0, [way, "jump"]).wait(3).until("the player lands", () => g.player(0).onGround || g.player(0).lives < 5, 200);
        g.expect(g.player(0).lives === 5 && g.state.enemies.length === 3, `the jump to the ${way} from column ${from}, started after ${moment} steps, met a flying turtle`);
        jumps += 1;
      }
    }
    assert.ok(jumps >= 400);
  });
});
