// Gameplay harness: play a level written as text, with a readable script, and see any frame as text.
//
//   play("P..o.F\n######").hold(0, "right", 60).tap(0, "jump").until("charge is 1", (g) => g.player(0).charge === 1)
//
// It plugs a scripted InputSource and a text Renderer into the real session, so it also shows that the
// keyboard, the controllers and the canvas can all be swapped for something else.
import assert from "node:assert/strict";
import { AXE_REACH, BARREL_SIZE, BOSS_SIZE, ENEMY_SIZE, INK_SIZE, PLAYER_HEIGHT, PLAYER_WIDTH, PUNCH_REACH, VIEW_WIDTH } from "../src/core/game.ts";
import type { Boss, GameState, Player } from "../src/core/game.ts";
import { TILE, parseLevel } from "../src/core/level.ts";
import type { Level, Point } from "../src/core/level.ts";
import { NO_INPUT } from "../src/core/ports.ts";
import type { InputSource, PlayerCount, PlayerInput, Renderer } from "../src/core/ports.ts";
import { STEP_MS, createSession } from "../src/core/session.ts";
import type { MenuOption, PauseMenu, Session } from "../src/core/session.ts";

export type Button = keyof PlayerInput;
type Buttons = Button | readonly Button[];
export type PlayerIndex = 0 | 1;

/**
 * One character per tile: # ground, o fruit, * special fruit, e mushroom, t flying turtle, b barrel, x explosion, F flag, H hunter, T turtle boss, D old dragon, ^ flames,
 * i flying ink, ~ puddle of ink, M ink monster, 1 and 2 the players who are not out.
 * The top line marks the part of the level that is on screen.
 */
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
  if (level.flag) put(level.flag.x, level.flag.y, tile, "F");
  const { boss, ink } = state;
  if (boss) put(boss.x, boss.y, { w: BOSS_SIZE[boss.kind].width, h: BOSS_SIZE[boss.kind].height }, BOSS_SIGN[boss.kind]);
  if (state.flames) for (let x = 0; x < state.flames.width; x += TILE) put(state.flames.x + x, state.flames.y, tile, "^");
  if (ink) put(ink.x, ink.y, { w: INK_SIZE, h: INK_SIZE }, { flying: "i", puddle: "~", monster: "M" }[ink.state]);
  for (const fruit of state.fruits) put(fruit.x, fruit.y, tile, fruit.special ? "*" : "o");
  for (const enemy of state.enemies) put(enemy.x, enemy.y, { w: ENEMY_SIZE, h: ENEMY_SIZE }, enemy.kind === "flyingTurtle" ? "t" : "e");
  for (const blast of state.explosions) put(blast.x, blast.y, { w: 0, h: 0 }, "x");
  for (const barrel of state.barrels) put(barrel.x, barrel.y, { w: BARREL_SIZE, h: BARREL_SIZE }, "b");
  state.players.forEach((p, i) => {
    if (p.lives > 0) put(p.x, p.y, { w: PLAYER_WIDTH, h: PLAYER_HEIGHT }, String(i + 1));
  });
  const onScreen = Array.from({ length: level.width }, (_, tx) => {
    const centre = tx * TILE + TILE / 2;
    return centre >= state.cameraX && centre < state.cameraX + VIEW_WIDTH ? "-" : " ";
  }).join("");
  const describe = (p: Player, i: number) => {
    const flags = [p.lives === 0 && "OUT", p.onGround && "on ground", p.finished && "finished", p.safeSteps > 0 && `safe for ${p.safeSteps}`].filter(Boolean);
    return `player ${i + 1} (${p.character}): lives=${p.lives} charge=${p.charge} x=${p.x.toFixed(1)} y=${p.y.toFixed(1)} vx=${p.vx.toFixed(2)} vy=${p.vy.toFixed(2)} ${flags.join(", ")}`;
  };
  return [
    `tick ${state.tick}  ${state.status}${paused ? " (paused)" : ""}  camera ${state.cameraX.toFixed(1)}`,
    onScreen,
    ...grid.map((row) => row.join("")),
    ...state.players.map(describe),
    ...(boss ? [`${boss.kind}: ${boss.state} for ${boss.stepsLeft} hits left=${boss.hitsLeft} x=${boss.x.toFixed(1)} y=${boss.y.toFixed(1)} safe for ${boss.safeSteps} lands at ${boss.landingX}`] : []),
    ...(ink ? [`ink: ${ink.state} for ${ink.stepsLeft} x=${ink.x.toFixed(1)} y=${ink.y.toFixed(1)}`] : []),
  ].join("\n");
}

/** Renderer port that shows the last frame as text. It is only written when somebody reads it, because that is slow. */
export class TextRenderer implements Renderer {
  calls = 0;
  lastPaused = false;
  lastMenu: PauseMenu | undefined;
  #lastState: GameState | undefined;

  get lastFrame(): string {
    return this.#lastState ? drawFrame(this.#lastState, this.lastPaused) : "(nothing drawn yet)";
  }

  render(state: GameState, paused: boolean, menu?: PauseMenu): void {
    this.calls += 1;
    this.lastPaused = paused;
    this.lastMenu = menu;
    this.#lastState = state;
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
  /** How many times the players went back to the start screen. */
  startScreens = 0;

  constructor(levels: readonly Level[], playerCount: PlayerCount, startLevel = 1) {
    this.session = createSession({ levels, startLevel, playerCount, inputs: [this.input], renderer: this.renderer, onStartScreen: () => (this.startScreens += 1) });
  }

  /** The selected row of the pause menu, or nothing when it is closed. */
  get selected(): MenuOption | undefined {
    const { menu } = this.session;
    return menu?.options[menu.selected];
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

  /** Everybody who is not out stands, so a script starts from rest. */
  settle(): this {
    return this.until("everybody stands on the ground", (g) => g.state.players.every((p) => p.onGround || p.lives === 0));
  }

  /** Set lives, charge, a place... by hand, so a test starts where its rule starts. */
  set(player: PlayerIndex, values: Partial<Player>): this {
    Object.assign(this.player(player), values);
    return this;
  }

  /** Assert, and show the frame when it fails. */
  expect(condition: boolean, message: string): this {
    if (!condition) assert.fail(`${message}\n${this.frame()}`);
    return this;
  }

  frame(): string {
    return drawFrame(this.state, this.session.paused);
  }
}

/** Plays one level, or several after each other. */
export function play(levels: string | readonly string[], playerCount: PlayerCount = 1, startLevel = 1): Play {
  return new Play([levels].flat().map(parseLevel), playerCount, startLevel);
}

export function bossOf(g: Play): Boss {
  const { boss } = g.state;
  assert.ok(boss, "there is no boss in this game");
  return boss;
}

/** How big his hit area is. */
export const sizeOf = (boss: Boss) => BOSS_SIZE[boss.kind];

/** L3 D4: how far the punch of each boss goes, from his middle. */
export const BOSS_PUNCH_FROM_MIDDLE: Record<Boss["kind"], number> = { hunter: 40, turtleBoss: 40, oldDragon: 66 };
const BOSS_SIGN: Record<Boss["kind"], string> = { hunter: "H", turtleBoss: "T", oldDragon: "D" };

export const fighting = (boss: Boss | undefined): boss is Boss => !!boss && boss.state !== "waiting" && boss.state !== "defeated";

/** True when a box of this size overlaps a solid tile. A player when no size is given. */
export function insideSolid(level: Level, p: Point, width = PLAYER_WIDTH, height = PLAYER_HEIGHT): boolean {
  const last = (edge: number) => Math.ceil(edge / TILE) - 1;
  for (let ty = Math.floor(p.y / TILE); ty <= last(p.y + height); ty++) {
    for (let tx = Math.floor(p.x / TILE); tx <= last(p.x + width); tx++) {
      if (level.solid(tx, ty)) return true;
    }
  }
  return false;
}

/** Flat ground, with things standing on it at the given columns. */
export function flat(width: number, things: Record<number, string>): string {
  const row = Array.from({ length: width }, (_, x) => things[x] ?? ".").join("");
  return ["", "", "", row].map((r) => r.padEnd(width, ".")).join("\n") + "\n" + "#".repeat(width);
}

export const centre = (x: number) => x + PLAYER_WIDTH / 2;
export const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

/** A fruit that this player touches. */
export function putFruit(g: Play, i: PlayerIndex = 0, special = false): void {
  g.state.fruits.push({ x: g.player(i).x, y: g.player(i).y, special });
}

/** A mushroom that stands still, so a test decides exactly where it is. On the ground of flat() when no y is given. */
export function putMushroom(g: Play, x: number, y = 4 * TILE - ENEMY_SIZE) {
  const mushroom = { kind: "mushroom" as const, x, y, vx: 0, vy: 0, home: { x, y } };
  g.state.enemies.push(mushroom);
  return mushroom;
}

/** Solid ground under every pixel of the player's feet. */
export function fullyOnGround(g: Play, i: PlayerIndex): boolean {
  const p = g.player(i);
  const row = Math.round((p.y + PLAYER_HEIGHT) / TILE);
  return near(p.y + PLAYER_HEIGHT, row * TILE, 0.01) && [p.x, p.x + PLAYER_WIDTH - 0.01].every((x) => g.state.level.solid(Math.floor(x / TILE), row));
}

export const samePlace = (g: Play) => g.player(0).x === g.player(1).x && g.player(0).y === g.player(1).y;

/** Remembers the last place where a player stood with their whole width on solid ground. Call the result after every step. */
export function trackSafeGround(g: Play, i: PlayerIndex): { x: number; y: number; update: () => void } {
  const last = {
    x: Number.NaN,
    y: Number.NaN,
    update: () => {
      const p = g.player(i);
      if (p.onGround && fullyOnGround(g, i)) Object.assign(last, { x: p.x, y: p.y });
    },
  };
  last.update();
  return last;
}

/** The arena of fight(): flat ground, the last 20 of 40 tiles. */
export const ARENA = { left: 20 * TILE, middle: 30 * TILE, right: 40 * TILE, ground: 4 * TILE } as const;

/** A level with this boss at the end. The players are at the start, far from the arena. */
export const bossLevel = (kind: Boss["kind"]) => flat(40, { 1: "P", 36: BOSS_SIGN[kind] });

/** Put a player at this place, at rest on the ground or `up` px above it. Call it on every step to keep them there. */
export function putPlayer(g: Play, i: PlayerIndex, x: number, up = 0): Play {
  return g.set(i, { x, y: ARENA.ground - PLAYER_HEIGHT - up, vx: 0, vy: 0, onGround: up === 0 });
}

/** The fight has just started, with the players in the middle of the arena. */
export function fight(kind: Boss["kind"], playerCount: PlayerCount = 1): Play {
  const g = play(bossLevel(kind), playerCount).settle();
  g.state.cameraX = ARENA.left;
  g.state.players.forEach((_, i) => putPlayer(g, i as PlayerIndex, ARENA.middle));
  return g.until("the fight starts", () => fighting(g.state.boss), 5);
}

/** Put a player beside the boss, looking at him, `gap` px away. */
export function besideBoss(g: Play, i: PlayerIndex, side: 1 | -1 = -1, gap = 4): Play {
  const { x } = bossOf(g);
  return putPlayer(g, i, side === 1 ? x + sizeOf(bossOf(g)).width + gap : x - gap - PLAYER_WIDTH).set(i, { facing: side === 1 ? -1 : 1 });
}

/** One punch that counts, whatever happened before. */
export function punchBoss(g: Play, i: PlayerIndex = 0): Play {
  bossOf(g).safeSteps = 0;
  return besideBoss(g, i).tap(i, "punch");
}

/** Put a player in the air just above this thing, falling on it. */
export function dropOn(g: Play, i: PlayerIndex, thing: Point, width: number): Play {
  return g.set(i, { x: thing.x + (width - PLAYER_WIDTH) / 2, y: thing.y - PLAYER_HEIGHT - 2, vx: 0, vy: 3, onGround: false });
}

/** What a careful player does in a fight: run from the mark, the punch and the ink, fetch fruit when it is needed, and punch in between. */
function fightButtons(state: GameState, p: Player, boss: Boss): Button[] {
  const me = centre(p.x);
  const { width } = sizeOf(boss);
  const him = boss.x + width / 2;
  const middle = state.cameraX + VIEW_WIDTH / 2;
  /** Away from this place, or past it when the edge of the screen is too near. */
  const awayFrom = (x: number, distance: number): Button[] => {
    const side = me < x ? -1 : 1;
    const room = side === -1 ? x - state.cameraX : state.cameraX + VIEW_WIDTH - x;
    if (room > distance + PLAYER_WIDTH) return [side === -1 ? "left" : "right", "gather"];
    return [x < middle ? "right" : "left", "gather", "jump"];
  };
  const { ink } = state;
  const inkCentre = ink ? ink.x + INK_SIZE / 2 : 0;
  const inkReach = INK_SIZE / 2 + PLAYER_WIDTH;
  if (ink && Math.abs(me - inkCentre) < inkReach) return awayFrom(inkCentre, inkReach);
  if (boss.state === "jumping" && boss.landingX !== undefined && Math.abs(me - boss.landingX) < AXE_REACH + width) return awayFrom(boss.landingX, AXE_REACH + width);
  const danger = BOSS_PUNCH_FROM_MIDDLE[boss.kind] + PLAYER_WIDTH;
  if ((boss.state === "punchWarning" || boss.state === "punching") && Math.abs(me - him) < danger) return awayFrom(him, danger);
  const { flames } = state;
  const walkTo = (x: number): Button[] => {
    if (flames) {
      const [from, to] = [flames.x - PLAYER_WIDTH, flames.x + flames.width + PLAYER_WIDTH];
      if (me > from && me < to) return [me - from < to - me ? "left" : "right", "gather"];
      const edge = me <= from ? from : to;
      if ((x - edge) * (me - edge) < 0) return ["gather"]; // the flames are in the way
    }
    const inkInTheWay = ink && (inkCentre - me) * (x - me) > 0 && Math.abs(inkCentre - me) < inkReach + TILE / 2 && Math.abs(x - me) > Math.abs(inkCentre - me);
    return inkInTheWay ? ["gather"] : [x < me ? "left" : "right", "gather"];
  };
  // The ground in front of the dragon is about to burn: behind his middle is safe, and he can be hit there.
  if (boss.kind === "oldDragon" && (boss.state === "superWarning" || boss.state === "burning") && (me - him) * boss.facing > 0) return walkTo(him - boss.facing * PLAYER_WIDTH);
  const fruit = state.fruits.find((f) => f.x >= state.cameraX && f.y + TILE > p.y);
  if (fruit && (p.lives <= 3 || state.players.some((other) => other.lives === 0))) return walkTo(fruit.x + TILE / 2);
  const gap = Math.abs(me - him) - (width + PLAYER_WIDTH) / 2;
  if (gap > PUNCH_REACH - 6) return walkTo(him);
  if ((him - me) * p.facing < 0) return walkTo(him);
  return boss.safeSteps === 0 ? ["gather", "punch"] : ["gather"];
}

/** A player who walks right, jumps over walls and gaps, punches mushrooms, gathers everything they touch and fights the boss. */
export function botButtons(state: GameState, index: PlayerIndex): Button[] {
  const p = state.players[index];
  if (!p || p.finished || p.lives === 0) return [];
  if (fighting(state.boss)) return fightButtons(state, p, state.boss);
  if (!p.onGround) return p.vy < 0 ? ["right", "gather", "jump"] : ["right", "gather"];
  const { level } = state;
  const feet = Math.floor((p.y + PLAYER_HEIGHT - 1) / TILE);
  const front = Math.floor((p.x + PLAYER_WIDTH + TILE / 2) / TILE);
  const wall = level.solid(front, feet);
  const gap = Array.from({ length: level.height - feet }, (_, i) => level.solid(front, feet + i)).every((s) => !s);
  const mushroom = state.enemies.some((e) => {
    const ahead = e.x - (p.x + PLAYER_WIDTH);
    return ahead > -TILE && ahead < PUNCH_REACH && Math.abs(e.y + ENEMY_SIZE - (p.y + PLAYER_HEIGHT)) < TILE;
  });
  if (mushroom) return ["gather", "punch"];
  return wall || gap ? ["right", "gather", "jump"] : ["right", "gather"];
}

/** Let bots play until the level is won. */
export function botPlay(game: Play, limit = 60 * 180): Play {
  const lastStep = [new Set<Button>(), new Set<Button>()];
  const think = () => {
    game.state.players.forEach((p, i) => {
      const index = i as PlayerIndex;
      // Jump and punch need a fresh press, so let go for one step after landing or punching.
      const buttons = botButtons(game.state, index).filter(
        (b) => !((b === "jump" && p.onGround) || b === "punch") || !lastStep[i]!.has(b),
      );
      lastStep[i] = new Set(buttons);
      game.release(index, ["left", "right", "jump", "gather", "punch", "superPower"]);
      game.press(index, buttons);
    });
  };
  think();
  return game.until("the bots win the level", (g) => g.state.status !== "playing", limit, think).expect(game.state.status === "won", "the bots lost");
}
