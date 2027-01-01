import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { level1 } from "../src/levels/level1.ts";
import { PLAYER_WIDTH, VIEW_WIDTH } from "../src/core/game.ts";
import { botPlay, insideSolid, play } from "./harness.ts";

describe("Level 1 can be finished", () => {
  for (const [name, players] of [["R7 solo", 1], ["R6 co-op", 2]] as const) {
    it(`${name}: GIVEN level 1 WHEN a bot walks and jumps, never running THEN the level is won`, (t) => {
      const g = botPlay(play(level1, players));
      assert.equal(g.state.status, "won");
      assert.ok(g.state.players.every((p) => p.finished));
      t.diagnostic(`won in ${(g.state.tick / 60).toFixed(1)} s with ${g.state.score} coins`);
    });
  }

  it("R6 GIVEN level 1 in co-op WHEN two players press anything THEN they never leave the screen or enter the ground", () => {
    const buttons = ["left", "right", "right", "right", "jump", "run"] as const;
    for (let seed = 1; seed <= 15; seed++) {
      let s = seed;
      const roll = (n: number) => (s = (s * 1103515245 + 12345) % 2147483648) % 997 % n;
      const g = play(level1, 2);
      for (let i = 0; i < 300 && g.state.status === "playing"; i++) {
        const index = roll(2) as 0 | 1;
        g.hold(index, buttons[roll(6)]!, 1 + roll(40), () => {
          for (const p of g.state.players) {
            if (p.waiting) continue;
            g.expect(!insideSolid(g.state.level, p), `seed ${seed}: inside the ground`);
            g.expect(p.x >= g.state.cameraX - 0.01 && p.x + PLAYER_WIDTH <= g.state.cameraX + VIEW_WIDTH + 0.01, `seed ${seed}: off the screen`);
          }
        });
        if (roll(3) === 0) g.press(index, buttons[roll(6)]!);
        if (roll(3) === 0) g.release(index, buttons);
      }
    }
  });

  it("GIVEN level 1 WHEN looked at THEN it has coins, enemies and a pit, so every rule can be tried", () => {
    const { level } = play(level1).state;
    assert.ok(level.coins.length > 0, "coins");
    assert.ok(level.enemies.length > 0, "enemies");
    const pit = Array.from({ length: level.width }, (_, x) => x).some((x) => Array.from({ length: level.height }, (_, y) => y).every((y) => !level.solid(x, y)));
    assert.ok(pit, "a pit");
  });
});
