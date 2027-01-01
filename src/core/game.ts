// The rules of the game. No clock, no randomness: same level + same inputs = same result.
import { TILE, type Level, type Point } from "./level.ts";
import { NO_INPUT, type PlayerCount, type PlayerInput } from "./ports.ts";

/** Visible width in px. The visible height is the whole level. */
export const VIEW_WIDTH = 320;
export const PLAYER_WIDTH = 12;
export const PLAYER_HEIGHT = 14;
export const ENEMY_SIZE = 14;

// Speeds are px per step (1/60 s). Keep them all under one TILE, so nothing can pass through a wall.
const WALK_SPEED = 1.5;
const RUN_SPEED = 2.5;
const ACCELERATION = 0.2;
const GRAVITY = 0.2;
const MAX_FALL_SPEED = 6;
/** Jumps about 3.5 tiles high when held. */
const JUMP_SPEED = 4.8;
/** Letting go of jump slows the rise to this, so a tap is a small hop. */
const SHORT_JUMP_SPEED = 2.5;
const BOUNCE_SPEED = 3.5;
const ENEMY_SPEED = 0.5;

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Player extends Body {
  onGround: boolean;
  facing: 1 | -1;
  /** Reached the flag: held exactly there, counts as standing, cannot be hurt. */
  finished: boolean;
  /** Out of play until the partner stands on the ground. */
  waiting: boolean;
  /** Jump was down in the last step, so holding it does not jump again. */
  jumpHeld: boolean;
  /** Rising from a jump (not from a bounce), so letting go cuts it short. */
  jumping: boolean;
}

export type Enemy = Body;

export interface GameState {
  level: Level;
  players: Player[];
  enemies: Enemy[];
  coins: Point[];
  score: number;
  cameraX: number;
  status: "playing" | "won";
  /** Steps since the start. */
  tick: number;
}

export function createGame(level: Level, playerCount: PlayerCount): GameState {
  const state: GameState = {
    level,
    players: Array.from({ length: playerCount }, (_, i) => ({
      ...startPlace(level, i),
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1,
      finished: false,
      waiting: false,
      jumpHeld: false,
      jumping: false,
    })),
    enemies: level.enemies.map((point) => ({ ...standingAt(point, ENEMY_SIZE), vx: -ENEMY_SPEED })),
    coins: [...level.coins],
    score: 0,
    cameraX: 0,
    status: "playing",
    tick: 0,
  };
  moveCamera(state);
  return state;
}

/** Runs exactly 1/60 s. Does nothing once the level is won. */
export function step(state: GameState, inputs: readonly PlayerInput[]): void {
  if (state.status === "won") return;
  state.tick++;
  moveEnemies(state);
  state.players.forEach((player, i) => {
    const input = inputs[i] ?? NO_INPUT;
    if (!player.waiting && !player.finished) {
      movePlayer(state, player, input);
      touchThings(state, player);
    }
    player.jumpHeld = input.jump;
  });
  respawnWaiting(state);
  moveCamera(state);
  if (state.players.every((player) => player.finished)) state.status = "won";
}

function moveEnemies(state: GameState): void {
  const { level } = state;
  for (const enemy of state.enemies) {
    const speed = enemy.vx;
    if (moveX(level, enemy, ENEMY_SIZE, ENEMY_SIZE)) enemy.vx = -speed;
    if (fall(level, enemy, ENEMY_SIZE, ENEMY_SIZE)) {
      const frontX = enemy.vx < 0 ? enemy.x : enemy.x + ENEMY_SIZE;
      const groundAhead = level.solid(Math.floor(frontX / TILE), Math.floor((enemy.y + ENEMY_SIZE) / TILE));
      if (!groundAhead) enemy.vx = -enemy.vx;
    }
  }
  state.enemies = state.enemies.filter((enemy) => !isBelowLevel(level, enemy));
}

function movePlayer(state: GameState, player: Player, input: PlayerInput): void {
  const direction = Number(input.right) - Number(input.left);
  if (direction !== 0) player.facing = direction > 0 ? 1 : -1;
  player.vx = approach(player.vx, direction * (input.run ? RUN_SPEED : WALK_SPEED), ACCELERATION);

  if (input.jump && !player.jumpHeld && player.onGround) {
    player.vy = -JUMP_SPEED;
    player.jumping = true;
  } else if (player.jumping && !input.jump) {
    player.vy = Math.max(player.vy, -SHORT_JUMP_SPEED);
    player.jumping = false;
  }

  moveX(state.level, player, PLAYER_WIDTH, PLAYER_HEIGHT);
  // Nobody leaves the screen sideways: a leader waits at the edge for the other player.
  player.x = clamp(player.x, state.cameraX, state.cameraX + VIEW_WIDTH - PLAYER_WIDTH);
  player.onGround = fall(state.level, player, PLAYER_WIDTH, PLAYER_HEIGHT);
  if (player.vy >= 0) player.jumping = false;
}

function touchThings(state: GameState, player: Player): void {
  const coinsLeft = state.coins.filter((coin) => !touches(player, coin, TILE));
  state.score += state.coins.length - coinsLeft.length;
  state.coins = coinsLeft;

  if (touches(player, state.level.flag, TILE)) {
    Object.assign(player, { finished: true, onGround: true, vx: 0, vy: 0 });
    return;
  }

  const falling = player.vy > 0;
  const feet = player.y + PLAYER_HEIGHT;
  for (const enemy of state.enemies.filter((enemy) => touches(player, enemy, ENEMY_SIZE))) {
    if (feet >= enemy.y + ENEMY_SIZE / 2) {
      player.waiting = true;
    } else if (falling) {
      state.enemies = state.enemies.filter((other) => other !== enemy);
      player.vy = -BOUNCE_SPEED;
    } // else rising with the feet above its middle, e.g. bouncing off the enemy next to it: no harm
  }

  if (isBelowLevel(state.level, player)) player.waiting = true;
}

function respawnWaiting(state: GameState): void {
  const { level, players } = state;
  const partner = players.find((player) => !player.waiting);
  if (partner && !partner.onGround) return;
  players.forEach((player, i) => {
    if (!player.waiting) return;
    const place = partner ? beside(level, partner) : startPlace(level, i);
    Object.assign(player, place, { vx: 0, vy: 0, onGround: partner !== undefined, jumping: false, waiting: false });
  });
}

/** Player 1 starts at P and player 2 beside it, so they do not hide each other. */
function startPlace(level: Level, playerIndex: number): Point {
  const { x, y } = standingAt(level.start, PLAYER_HEIGHT);
  return playerIndex === 0 ? { x, y } : beside(level, { x, y });
}

/** A free place fully on the ground next to the partner, or the partner's own place when there is none. */
function beside(level: Level, partner: Point): Point {
  const { y } = partner;
  const floor = lastTile(y, PLAYER_HEIGHT) + 1;
  const x = [partner.x - PLAYER_WIDTH, partner.x + PLAYER_WIDTH].find(
    (x) =>
      !hitsSolid(level, x, y, PLAYER_WIDTH, PLAYER_HEIGHT) &&
      level.solid(Math.floor(x / TILE), floor) &&
      level.solid(lastTile(x, PLAYER_WIDTH), floor),
  );
  return { x: x ?? partner.x, y };
}

/** Centres the camera on the middle of the active players, without showing anything outside the level. */
function moveCamera(state: GameState): void {
  const active = state.players.filter((player) => !player.waiting);
  const middle = active.reduce((sum, player) => sum + player.x + PLAYER_WIDTH / 2, 0) / active.length;
  state.cameraX = clamp(middle - VIEW_WIDTH / 2, 0, Math.max(0, state.level.width * TILE - VIEW_WIDTH));
}

/** Moves sideways by vx and stops at walls. Returns true when it hit one. */
function moveX(level: Level, body: Body, width: number, height: number): boolean {
  body.x += body.vx;
  if (!hitsSolid(level, body.x, body.y, width, height)) return false;
  body.x = body.vx > 0 ? lastTile(body.x, width) * TILE - width : (Math.floor(body.x / TILE) + 1) * TILE;
  body.vx = 0;
  return true;
}

/** Applies gravity, moves by vy and stops at floors and ceilings. Returns true when it stands on a floor. */
function fall(level: Level, body: Body, width: number, height: number): boolean {
  body.vy = Math.min(body.vy + GRAVITY, MAX_FALL_SPEED);
  body.y += body.vy;
  if (!hitsSolid(level, body.x, body.y, width, height)) return false;
  const landed = body.vy > 0;
  body.y = landed ? lastTile(body.y, height) * TILE - height : (Math.floor(body.y / TILE) + 1) * TILE;
  body.vy = 0;
  return landed;
}

function hitsSolid(level: Level, x: number, y: number, width: number, height: number): boolean {
  for (let ty = Math.floor(y / TILE); ty <= lastTile(y, height); ty++) {
    for (let tx = Math.floor(x / TILE); tx <= lastTile(x, width); tx++) {
      if (level.solid(tx, ty)) return true;
    }
  }
  return false;
}

/** The last tile that something of this size at this position reaches into. */
function lastTile(position: number, size: number): number {
  return Math.ceil((position + size) / TILE) - 1;
}

function touches(player: Player, other: Point, size: number): boolean {
  return (
    player.x < other.x + size &&
    player.x + PLAYER_WIDTH > other.x &&
    player.y < other.y + size &&
    player.y + PLAYER_HEIGHT > other.y
  );
}

function isBelowLevel(level: Level, body: Body): boolean {
  return body.y > level.height * TILE;
}

/** Feet on the bottom of the tile at this point. */
function standingAt(point: Point, height: number): Body {
  return { x: point.x, y: point.y + TILE - height, vx: 0, vy: 0 };
}

function approach(value: number, target: number, amount: number): number {
  return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
