// Gameplay harness: play a level written as text, with a readable script, and see any frame as text.
//
//   play("P..o.F\n######").hold(0, "right", 60).tap(0, "jump").until("score is 1", (g) => g.state.score === 1)
//
// It plugs a scripted InputSource and a text Renderer into the real session, so it also shows that the
// keyboard, the controllers and the canvas can all be swapped for something else.
import assert from "node:assert/strict";
import { ENEMY_SIZE, PLAYER_HEIGHT, PLAYER_WIDTH, VIEW_WIDTH } from "../src/core/game.ts";
import type { GameState, Player } from "../src/core/game.ts";
import { TILE, parseLevel } from "../src/core/level.ts";
import type { Level } from "../src/core/level.ts";
import { NO_INPUT } from "../src/core/ports.ts";
import type { InputSource, PlayerCount, PlayerInput, Renderer } from "../src/core/ports.ts";
import { STEP_MS, createSession } from "../src/core/session.ts";
import type { Session } from "../src/core/session.ts";

export type Button = keyof PlayerInput;
type Buttons = Button | readonly Button[];
type PlayerIndex = 0 | 1;

/** One character per tile. The top line marks the part of the level that is on screen. */
export function drawFrame(state: GameState, paused = false): string {
  const { level } = state;
  const grid: string[][] = Array.from({ length: level.height }, (_, ty) =>
    Array.from({ length: level.width }, (_, tx) => (level.solid(tx, ty) ? "#" : ".")),
  );
  const put = (x: number, y: number, size: { w: number; h: number }, mark: string) => {
    const tx = Math.floor((x + size.w / 2) / TILE);
    const ty = Math.floor((y + size.h / 2) / TILE);
    const row = grid[ty];
    if (row && tx >= 0 && tx < row.length) row[tx] = mark;
  };
  const tile = { w: TILE, h: TILE };
  put(level.flag.x, level.flag.y, tile, "F");
  for (const coin of state.coins) put(coin.x, coin.y, tile, "o");
  for (const enemy of state.enemies) put(enemy.x, enemy.y, { w: ENEMY_SIZE, h: ENEMY_SIZE }, "e");
  state.players.forEach((p, i) => {
    if (!p.waiting) put(p.x, p.y, { w: PLAYER_WIDTH, h: PLAYER_HEIGHT }, String(i + 1));
  });
  const onScreen = Array.from({ length: level.width }, (_, tx) => {
    const centre = tx * TILE + TILE / 2;
    return centre >= state.cameraX && centre < state.cameraX + VIEW_WIDTH ? "-" : " ";
  }).join("");
  const describe = (p: Player, i: number) => {
    const flags = [p.onGround && "on ground", p.finished && "finished", p.waiting && "waiting"].filter(Boolean);
    return `player ${i + 1}: x=${p.x.toFixed(1)} y=${p.y.toFixed(1)} vx=${p.vx.toFixed(2)} vy=${p.vy.toFixed(2)} ${flags.join(", ")}`;
  };
  return [
    `tick ${state.tick}  score ${state.score}  ${state.status}${paused ? " (paused)" : ""}  camera ${state.cameraX.toFixed(1)}`,
    onScreen,
    ...grid.map((row) => row.join("")),
    ...state.players.map(describe),
  ].join("\n");
}

/** Renderer port that keeps the last frame as text. */
export class TextRenderer implements Renderer {
  calls = 0;
  lastFrame = "(nothing drawn yet)";
  lastPaused = false;

  render(state: GameState, paused: boolean): void {
    this.calls += 1;
    this.lastPaused = paused;
    this.lastFrame = drawFrame(state, paused);
  }
}

/** InputSource port driven by the script: a set of held buttons for each player. */
export class ScriptedInput implements InputSource {
  polls = 0;
  readonly held = [new Set<Button>(), new Set<Button>()] as const;

  poll(playerCount: PlayerCount): PlayerInput[] {
    this.polls += 1;
    return this.held.slice(0, playerCount).map((buttons) => {
      const input = { ...NO_INPUT };
      for (const button of buttons) input[button] = true;
      return input;
    });
  }
}

const list = (buttons: Buttons): readonly Button[] => (typeof buttons === "string" ? [buttons] : buttons);

export class Play {
  readonly input = new ScriptedInput();
  readonly renderer = new TextRenderer();
  readonly session: Session;

  constructor(level: Level, playerCount: PlayerCount) {
    this.session = createSession({ level, playerCount, inputs: [this.input], renderer: this.renderer });
  }

  get state(): GameState {
    return this.session.state;
  }

  player(index: PlayerIndex): Player {
    const player = this.state.players[index];
    assert.ok(player, `there is no player ${index + 1} in this game`);
    return player;
  }

  /** Hold until release(), while other script lines run. */
  press(player: PlayerIndex, buttons: Buttons): this {
    for (const button of list(buttons)) this.input.held[player].add(button);
    return this;
  }

  release(player: PlayerIndex, buttons: Buttons): this {
    for (const button of list(buttons)) this.input.held[player].delete(button);
    return this;
  }

  /** Let the game run for a number of steps (60 steps = 1 second). */
  wait(steps: number, eachStep?: (game: this) => void): this {
    for (let i = 0; i < steps; i++) {
      this.session.advance(STEP_MS);
      eachStep?.(this);
    }
    return this;
  }

  hold(player: PlayerIndex, buttons: Buttons, steps: number, eachStep?: (game: this) => void): this {
    return this.press(player, buttons).wait(steps, eachStep).release(player, buttons);
  }

  /** Press for one step, then let go for one step. */
  tap(player: PlayerIndex, buttons: Buttons): this {
    return this.hold(player, buttons, 1).wait(1);
  }

  /** Run until the condition is true. Fails with the text frame when it takes too long. */
  until(what: string, condition: (game: this) => boolean, limit = 600, eachStep?: (game: this) => void): this {
    for (let i = 0; i < limit; i++) {
      if (condition(this)) return this;
      this.session.advance(STEP_MS);
      eachStep?.(this);
    }
    return this.expect(condition(this), `after ${limit} steps, still waiting until ${what}`);
  }

  /** Both players standing (or the only one), so a script starts from rest. */
  settle(): this {
    return this.until("everybody stands on the ground", (g) => g.state.players.every((p) => p.onGround));
  }

  /** Assert, and show the frame when it fails. */
  expect(condition: boolean, message: string): this {
    assert.ok(condition, `${message}\n${this.frame()}`);
    return this;
  }

  frame(): string {
    return drawFrame(this.state, this.session.paused);
  }
}

export function play(level: string, playerCount: PlayerCount = 1): Play {
  return new Play(parseLevel(level), playerCount);
}

/** True when the player's box overlaps a solid tile. */
export function insideSolid(level: Level, p: Player): boolean {
  const last = (edge: number) => Math.ceil(edge / TILE) - 1;
  for (let ty = Math.floor(p.y / TILE); ty <= last(p.y + PLAYER_HEIGHT); ty++) {
    for (let tx = Math.floor(p.x / TILE); tx <= last(p.x + PLAYER_WIDTH); tx++) {
      if (level.solid(tx, ty)) return true;
    }
  }
  return false;
}

/** A player who walks right and jumps over walls, gaps and enemies. Never runs. */
export function botButtons(state: GameState, index: PlayerIndex): Button[] {
  const p = state.players[index];
  if (!p || p.finished || p.waiting) return [];
  if (!p.onGround) return p.vy < 0 ? ["right", "jump"] : ["right"];
  const { level } = state;
  const feet = Math.floor((p.y + PLAYER_HEIGHT - 1) / TILE);
  const front = Math.floor((p.x + PLAYER_WIDTH + TILE / 2) / TILE);
  const wall = level.solid(front, feet);
  const gap = Array.from({ length: level.height - feet }, (_, i) => level.solid(front, feet + i)).every((s) => !s);
  const enemy = state.enemies.some((e) => {
    const ahead = e.x - (p.x + PLAYER_WIDTH);
    return ahead > -TILE && ahead < TILE * 2 && Math.abs(e.y + ENEMY_SIZE - (p.y + PLAYER_HEIGHT)) < TILE;
  });
  return wall || gap || enemy ? ["right", "jump"] : ["right"];
}

/** Let bots play until the level is won. */
export function botPlay(game: Play, limit = 60 * 180): Play {
  const jumpHeld = [false, false];
  const think = () => {
    game.state.players.forEach((p, i) => {
      const index = i as PlayerIndex;
      const buttons = botButtons(game.state, index);
      // Jump needs a fresh press, so let go for one step after landing.
      const wantsJump = buttons.includes("jump") && !(p.onGround && jumpHeld[i]);
      jumpHeld[i] = wantsJump;
      game.release(index, ["left", "right", "jump", "run"]);
      game.press(index, buttons.filter((b) => b !== "jump" || wantsJump));
    });
  };
  think();
  return game.until("the bots win the level", (g) => g.state.status === "won", limit, think);
}
