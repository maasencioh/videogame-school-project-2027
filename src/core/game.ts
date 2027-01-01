// The rules of the game. No clock, no randomness: same level + same inputs = same result.
import {
  createBoss,
  hitBoss,
  isFighting,
  isHurtByBoss,
  loseHits,
  moveBoss,
  startOrEndFight,
  BOSS_SIZE,
  SUPER_HITS,
  type Boss,
  type Flames,
  type Ink,
} from "./boss.ts";
import { TILE, type Fruit, type Level, type Point } from "./level.ts";
import { NO_INPUT, type PlayerCount, type PlayerInput } from "./ports.ts";

export * from "./boss.ts";

/** Visible width in px. The visible height is the whole level. */
export const VIEW_WIDTH = 320;
export const PLAYER_WIDTH = 12;
export const PLAYER_HEIGHT = 14;
export const ENEMY_SIZE = 14;
/** Not bigger than a player, so a barrel always starts where the player fits: never inside a wall. */
export const BARREL_SIZE = 12;

/** At the start of a level, and never more. */
export const MAX_LIVES = 5;
/** Fruits needed for one super power. */
export const FULL_CHARGE = 5;
/** After losing a life or coming back, enemies cannot hurt the player for 2.5 s. */
export const SAFE_STEPS = 150;
/** How far a punch goes in front of the player's box. Long, so a child does not have to be exact. */
export const PUNCH_REACH = 20;
export const BLAST_RADIUS = 64;
/** How far a flying turtle goes to each side of its start, and up and down from there. */
export const FLY_RANGE = 40;
export const FLY_WAVE = 8;

/** How long the effects stay on screen. They only hit in their first step. */
export const PUNCH_STEPS = 12;
export const FRENZY_STEPS = 45;
export const EXPLOSION_STEPS = 24;

// Speeds are px per step (1/60 s). Keep them all under one TILE, so nothing can pass through a wall.
const WALK_SPEED = 1.5;
const ACCELERATION = 0.2;
export const GRAVITY = 0.2;
const MAX_FALL_SPEED = 6;
/** Jumps about 3.5 tiles high when held. */
const JUMP_SPEED = 4.8;
/** Letting go of jump slows the rise to this, so a tap is a small hop. */
const SHORT_JUMP_SPEED = 2.5;
const BOUNCE_SPEED = 3.5;
/** Sideways after landing on a boss. Faster than a boss walks, so the player comes down beside him. */
const BOUNCE_OFF_SPEED = 2.5;
const ENEMY_SPEED = 0.5;
/** Steps for one time up and down. */
const FLY_WAVE_STEPS = 120;
/** A bit more than the wave needs, so a turtle that had to wait for a ceiling or floor catches up gently. */
const FLY_RISE_SPEED = 0.6;
/** A barrel lands about 6 tiles away on flat ground. */
const BARREL_SPEED = 3;
const BARREL_LIFT = 3;

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Player extends Body {
  character: "rabbit" | "gorilla";
  /** 0 means out: not in play until the partner gathers a fruit. */
  lives: number;
  /** Fruits gathered for the super power. */
  charge: number;
  /** Steps left in which enemies cannot hurt the player. */
  safeSteps: number;
  onGround: boolean;
  facing: 1 | -1;
  /** Reached the flag: held exactly there, counts as standing, cannot be hurt. */
  finished: boolean;
  /** The last place where the whole width stood on the ground. */
  safePlace: Point;
  /** The buttons of the last step, so holding one does not jump, punch or use the super power again. */
  held: PlayerInput;
  /** Directions held during a fall into a pit. They do nothing until released, or the player walks straight back in. */
  blocked: Pick<PlayerInput, "left" | "right">;
  /** Rising from a jump (not from a bounce), so letting go cuts it short. */
  jumping: boolean;
  /** The side to which a boss threw the player off, until they stand on the ground again. Otherwise 0. */
  bounceOff: 1 | -1 | 0;
  /** Steps left to draw the punch and the frenzy. */
  punchSteps: number;
  frenzySteps: number;
}

export interface Enemy extends Body {
  kind: "mushroom" | "flyingTurtle";
  /** Where it started. A flying turtle stays around this place. */
  home: Point;
}
export type Barrel = Body;

/** Only for drawing: the blast hits at once. x and y are the centre. */
export interface Explosion extends Point {
  stepsLeft: number;
}

export interface GameState {
  level: Level;
  /** Shown on screen: 1 for the first level. */
  levelNumber: number;
  /** Winning this level wins the game. */
  isLastLevel: boolean;
  players: Player[];
  enemies: Enemy[];
  fruits: Fruit[];
  barrels: Barrel[];
  explosions: Explosion[];
  boss?: Boss;
  /** At most one at a time. */
  ink?: Ink;
  /** The fire of the old dragon. At most one at a time. */
  flames?: Flames;
  cameraX: number;
  /** "won" means this level. */
  status: "playing" | "won" | "lost";
  /** Steps since the start. */
  tick: number;
}

export function createGame(level: Level, playerCount: PlayerCount, levelNumber = 1, isLastLevel = true): GameState {
  const state: GameState = {
    level,
    levelNumber,
    isLastLevel,
    players: Array.from({ length: playerCount }, (_, i) => ({
      ...startPlace(level, i),
      vx: 0,
      vy: 0,
      character: i === 0 ? "rabbit" : "gorilla",
      lives: MAX_LIVES,
      charge: 0,
      safeSteps: 0,
      onGround: false,
      facing: 1,
      finished: false,
      safePlace: startPlace(level, i),
      held: NO_INPUT,
      blocked: NO_INPUT,
      jumping: false,
      bounceOff: 0,
      punchSteps: 0,
      frenzySteps: 0,
    })),
    enemies: [
      ...level.enemies.map((point) => createEnemy("mushroom", point)),
      ...level.flyingTurtles.map((point) => createEnemy("flyingTurtle", point)),
    ],
    fruits: [...level.fruits],
    barrels: [],
    explosions: [],
    boss: createBoss(level),
    cameraX: 0,
    status: "playing",
    tick: 0,
  };
  moveCamera(state);
  return state;
}

function createEnemy(kind: Enemy["kind"], point: Point): Enemy {
  const body = standingAt(point, ENEMY_SIZE);
  return { ...body, vx: -ENEMY_SPEED, kind, home: { x: body.x, y: body.y } };
}

/** Runs exactly 1/60 s. Does nothing once the level is won or lost. */
export function step(state: GameState, inputs: readonly PlayerInput[]): void {
  if (state.status !== "playing") return;
  state.tick++;
  fadeEffects(state);
  moveEnemies(state);
  moveBoss(state);
  state.players.forEach((player, i) => {
    const input = inputs[i] ?? NO_INPUT;
    if (isActive(player)) {
      movePlayer(state, player, input);
      if (state.level.flag && touches(player, state.level.flag, TILE)) {
        Object.assign(player, { finished: true, onGround: true, vx: 0, vy: 0, safeSteps: 0 });
      } else {
        attack(state, player, input);
      }
    }
    player.held = { ...input };
  });
  // Each rule below runs for all players before the next one, so it does not matter who is player 1.
  moveBarrels(state);
  touchEnemies(state);
  hitBoss(state);
  fallIntoPits(state);
  gatherFruit(state, inputs);
  moveCamera(state);
  startOrEndFight(state);

  const playersLeft = state.players.filter((player) => player.lives > 0);
  if (state.boss?.state === "defeated") state.status = "won"; // also when the last player is out in the same step
  else if (playersLeft.length === 0) state.status = "lost";
  else if (playersLeft.every((player) => player.finished)) state.status = "won";
}

export function isActive(player: Player): boolean {
  return player.lives > 0 && !player.finished;
}

function fadeEffects(state: GameState): void {
  for (const player of state.players) {
    player.punchSteps = Math.max(0, player.punchSteps - 1);
    player.frenzySteps = Math.max(0, player.frenzySteps - 1);
  }
  for (const explosion of state.explosions) explosion.stepsLeft--;
  state.explosions = state.explosions.filter((explosion) => explosion.stepsLeft > 0);
}

function moveEnemies(state: GameState): void {
  const { level } = state;
  for (const enemy of state.enemies) {
    if (enemy.kind === "flyingTurtle") {
      fly(state, enemy);
      continue;
    }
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

/** Left and right around its start, with a wave up and down. Turns at walls, and never enters the ground. */
function fly({ level, tick }: GameState, turtle: Enemy): void {
  const speed = turtle.vx;
  const hitWall = moveX(level, turtle, ENEMY_SIZE, ENEMY_SIZE);
  const distance = turtle.x - turtle.home.x;
  const atTheEnd = Math.abs(distance) >= FLY_RANGE && distance * speed > 0;
  turtle.x = clamp(turtle.x, turtle.home.x - FLY_RANGE, turtle.home.x + FLY_RANGE);
  turtle.vx = hitWall || atTheEnd ? -speed : speed;

  const waveY = turtle.home.y - FLY_WAVE * Math.sin((tick / FLY_WAVE_STEPS) * Math.PI * 2);
  turtle.vy = clamp(waveY - turtle.y, -FLY_RISE_SPEED, FLY_RISE_SPEED);
  if (hitsSolid(level, turtle.x, turtle.y + turtle.vy, ENEMY_SIZE, ENEMY_SIZE)) turtle.vy = 0;
  turtle.y += turtle.vy;
}

function movePlayer(state: GameState, player: Player, input: PlayerInput): void {
  player.blocked = { left: player.blocked.left && input.left, right: player.blocked.right && input.right };
  const direction = Number(input.right && !player.blocked.right) - Number(input.left && !player.blocked.left);
  if (direction !== 0) player.facing = direction > 0 ? 1 : -1;
  // Thrown off by a boss, the player keeps flying to that side unless they steer.
  player.vx = approach(player.vx, direction * WALK_SPEED || player.bounceOff * BOUNCE_OFF_SPEED, ACCELERATION);

  if (input.jump && !player.held.jump && player.onGround) {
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
  if (player.onGround) player.bounceOff = 0;
  if (player.vy >= 0) player.jumping = false;
  if (player.onGround && isFullyOnGround(state.level, player)) player.safePlace = { x: player.x, y: player.y };
}

/** The punch and the super power. Both work once per press. */
function attack(state: GameState, player: Player, input: PlayerInput): void {
  if (input.punch && !player.held.punch) {
    player.punchSteps = PUNCH_STEPS;
    const fist = fistOf(player);
    state.enemies = state.enemies.filter((enemy) => !overlap(fist, fist.width, PLAYER_HEIGHT, enemy, ENEMY_SIZE));
  }

  if (input.superPower && !player.held.superPower && player.charge >= FULL_CHARGE) {
    player.charge = 0;
    if (player.character === "rabbit") {
      player.frenzySteps = FRENZY_STEPS;
      state.enemies = state.enemies.filter((enemy) => !isOnScreen(state, enemy));
    } else {
      state.barrels.push({ x: player.x, y: player.y, vx: player.facing * BARREL_SPEED, vy: -BARREL_LIFT });
    }
  }
}

/** The part that a punch hits. It starts at the middle of the player, so an enemy that is already too close is also hit. */
export function fistOf({ x, y, facing }: Player): Point & { width: number } {
  return { x: facing > 0 ? x + PLAYER_WIDTH / 2 : x - PUNCH_REACH, y, width: PLAYER_WIDTH / 2 + PUNCH_REACH };
}

/** Barrels fly in an arc. They explode on enemies, a boss and ground, and are gone when they fall into a pit. */
function moveBarrels(state: GameState): void {
  const { level, boss } = state;
  state.barrels = state.barrels.filter((barrel) => {
    barrel.vy = Math.min(barrel.vy + GRAVITY, MAX_FALL_SPEED);
    barrel.x += barrel.vx;
    barrel.y += barrel.vy;
    const hit =
      hitsSolid(level, barrel.x, barrel.y, BARREL_SIZE, BARREL_SIZE) ||
      state.enemies.some((enemy) => overlap(barrel, BARREL_SIZE, BARREL_SIZE, enemy, ENEMY_SIZE)) ||
      (isFighting(boss) &&
        overlap(barrel, BARREL_SIZE, BARREL_SIZE, boss, BOSS_SIZE[boss.kind].width, BOSS_SIZE[boss.kind].height));
    if (hit) explode(state, barrel.x + BARREL_SIZE / 2, barrel.y + BARREL_SIZE / 2);
    return !hit && !isBelowLevel(level, barrel);
  });
}

/** Hits everything that the blast reaches, even with only its edge. */
function explode(state: GameState, x: number, y: number): void {
  state.explosions.push({ x, y, stepsLeft: EXPLOSION_STEPS });
  const reaches = (body: Body, width: number, height: number) => {
    const nearestX = clamp(x, body.x, body.x + width);
    const nearestY = clamp(y, body.y, body.y + height);
    return Math.hypot(nearestX - x, nearestY - y) <= BLAST_RADIUS;
  };
  state.enemies = state.enemies.filter((enemy) => !reaches(enemy, ENEMY_SIZE, ENEMY_SIZE));
  const { boss } = state;
  if (isFighting(boss) && reaches(boss, BOSS_SIZE[boss.kind].width, BOSS_SIZE[boss.kind].height)) loseHits(boss, SUPER_HITS);
}

function touchEnemies(state: GameState): void {
  const players = state.players.filter(isActive);

  // First all landings, so an enemy that one player lands on does not hurt the other in the same step.
  const landedOn = new Set<Enemy>();
  for (const player of players.filter((player) => player.vy > 0)) {
    for (const enemy of state.enemies) {
      if (!touches(player, enemy, ENEMY_SIZE) || hasLowFeet(player, enemy.y + ENEMY_SIZE / 2)) continue;
      landedOn.add(enemy);
      player.vy = -BOUNCE_SPEED;
    }
  }
  state.enemies = state.enemies.filter((enemy) => !landedOn.has(enemy));

  // Rising with the feet above its middle, e.g. bouncing off the enemy next to it, does no harm.
  for (const player of players) {
    if (player.safeSteps > 0) player.safeSteps--;
    else if (
      isHurtByBoss(state, player) ||
      state.enemies.some((enemy) => touches(player, enemy, ENEMY_SIZE) && hasLowFeet(player, enemy.y + ENEMY_SIZE / 2))
    ) {
      loseLife(player);
    }
  }
}

export function hasLowFeet(player: Player, middleY: number): boolean {
  return player.y + PLAYER_HEIGHT >= middleY;
}

function fallIntoPits(state: GameState): void {
  const { level, players } = state;
  const fallen = players.filter((player) => isActive(player) && isBelowLevel(level, player));
  fallen.forEach(loseLife); // all of them first, so nobody comes back beside a partner who is out
  for (const player of fallen.filter(isActive)) {
    const partner = players.find((other) => other !== player && other.lives > 0);
    const fitsOnScreen = !partner || Math.abs(partner.x - player.safePlace.x) <= VIEW_WIDTH - PLAYER_WIDTH;
    comeBack(player, fitsOnScreen ? player.safePlace : besideSafePlace(level, partner));
    player.blocked = { left: player.held.left, right: player.held.right };
  }
}

/** One fruit per step. A special one works twice. It stays when it cannot be used at all. */
function gatherFruit(state: GameState, inputs: readonly PlayerInput[]): void {
  // Who can gather is decided before anybody comes back.
  const gatherers = state.players.filter((player, i) => isActive(player) && inputs[i]?.gather);
  for (const player of gatherers) {
    const fruit = state.fruits.find((fruit) => touches(player, fruit, TILE));
    if (!fruit) continue;
    const used = useFruit(state, player);
    if (fruit.special) useFruit(state, player);
    if (used) state.fruits = state.fruits.filter((other) => other !== fruit);
  }
}

/** First it brings back the partner, then it heals, then it charges the super power. False when nothing needs it. */
function useFruit(state: GameState, player: Player): boolean {
  const partnerOut = state.players.find((other) => other.lives === 0);
  if (partnerOut) {
    partnerOut.lives = 1;
    const place = player.onGround ? beside(state.level, player) : undefined;
    comeBack(partnerOut, place ?? besideSafePlace(state.level, player));
  } else if (player.lives < MAX_LIVES) player.lives++;
  else if (player.charge < FULL_CHARGE) player.charge++;
  else return false;
  return true;
}

function loseLife(player: Player): void {
  player.lives--;
  player.safeSteps = SAFE_STEPS;
}

/** Up and to this side, off a boss. Straight up, the player would land on him again and again without doing anything. */
export function bounceOff(player: Player, side: 1 | -1): void {
  player.vy = -BOUNCE_SPEED;
  player.vx = side * BOUNCE_OFF_SPEED;
  player.bounceOff = side;
}

/** Puts a player back in play, standing still at this place. */
function comeBack(player: Player, { x, y }: Point): void {
  Object.assign(player, { x, y, vx: 0, vy: 0, onGround: true, jumping: false, bounceOff: 0 });
  player.safePlace = { x, y };
  player.safeSteps = SAFE_STEPS;
  player.blocked = NO_INPUT;
}

/** Player 1 starts at P and player 2 beside it, so they do not hide each other. */
function startPlace(level: Level, playerIndex: number): Point {
  const { x, y } = standingAt(level.start, PLAYER_HEIGHT);
  return (playerIndex > 0 && beside(level, { x, y })) || { x, y };
}

/** Beside the last safe place of this player, or exactly there when there is no room beside it. */
function besideSafePlace(level: Level, { safePlace }: Player): Point {
  return beside(level, safePlace) ?? safePlace;
}

/** A free place fully on the ground next to this one, if there is one. */
function beside(level: Level, { x, y }: Point): Point | undefined {
  return [x - PLAYER_WIDTH, x + PLAYER_WIDTH]
    .map((x) => ({ x, y }))
    .find((place) => !hitsSolid(level, place.x, y, PLAYER_WIDTH, PLAYER_HEIGHT) && isFullyOnGround(level, place));
}

/** Solid ground under both ends of a player who stands here. */
function isFullyOnGround(level: Level, { x, y }: Point): boolean {
  const floor = lastTile(y, PLAYER_HEIGHT) + 1;
  return level.solid(Math.floor(x / TILE), floor) && level.solid(lastTile(x, PLAYER_WIDTH), floor);
}

/** Centres the camera on the middle of the players who are not out, without showing anything outside the level. */
function moveCamera(state: GameState): void {
  if (isFighting(state.boss)) return; // it stays at the arena, and nobody can leave the screen
  const active = state.players.filter((player) => player.lives > 0);
  if (active.length === 0) return; // game over: stay where it happened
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
  return overlap(player, PLAYER_WIDTH, PLAYER_HEIGHT, other, size);
}

/** Whether the boxes at a and at b share some space. Without bHeight, b is a square. */
export function overlap(a: Point, width: number, height: number, b: Point, bWidth: number, bHeight = bWidth): boolean {
  return a.x < b.x + bWidth && a.x + width > b.x && a.y < b.y + bHeight && a.y + height > b.y;
}

function isOnScreen({ cameraX }: GameState, enemy: Enemy): boolean {
  return enemy.x < cameraX + VIEW_WIDTH && enemy.x + ENEMY_SIZE > cameraX;
}

function isBelowLevel(level: Level, body: Body): boolean {
  return body.y > level.height * TILE;
}

/** The y of the first ground below the top of this tile, or the bottom of the level when there is none. */
export function findGround(level: Level, { x, y }: Point): number {
  let ty = Math.floor(y / TILE);
  while (ty < level.height && !level.solid(Math.floor(x / TILE), ty)) ty++;
  return ty * TILE;
}

/** Feet on the bottom of the tile at this point. */
export function standingAt(point: Point, height: number): Body {
  return { x: point.x, y: point.y + TILE - height, vx: 0, vy: 0 };
}

function approach(value: number, target: number, amount: number): number {
  return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
