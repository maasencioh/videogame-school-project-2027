// The rules of the boss fight: how the boss moves and attacks, and how he is hit.
// This file and game.ts use each other, so nothing here may use game.ts while the files load, only inside functions.
import {
  bounceOff,
  clamp,
  findGround,
  fistOf,
  hasLowFeet,
  isActive,
  overlap,
  GRAVITY,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PUNCH_STEPS,
  FRENZY_STEPS,
  VIEW_WIDTH,
  type Body,
  type GameState,
  type Player,
} from "./game.ts";
import { TILE, type BossKind, type Level, type Point } from "./level.ts";

/** The part of each boss that can be hit, down to the ground: the turtle boss with his vessel, and the shell of the dragon. */
export const BOSS_SIZE: Readonly<Record<BossKind, { width: number; height: number }>> = {
  hunter: { width: 24, height: 28 },
  turtleBoss: { width: 34, height: 44 },
  oldDragon: { width: 56, height: 44 },
};
/** Hits to defeat each boss. Both players count together. */
export const BOSS_HITS: Readonly<Record<BossKind, number>> = { hunter: 10, turtleBoss: 15, oldDragon: 20 };
/** What one super power counts for. */
export const SUPER_HITS = 3;
/** After a punch or a landing, more of them do nothing for this long. Make it longer to make the fights longer. */
export const BOSS_SAFE_STEPS = 45;
/** How far his punch goes in front of his box. From his middle it is 40 px, and 66 px for the long arm of the dragon. */
export const BOSS_PUNCH_REACH: Readonly<Record<BossKind, number>> = { hunter: 28, turtleBoss: 23, oldDragon: 38 };
/** A punch hits this high above the ground, also when the boss is taller, so a jump still goes over it. */
const BOSS_PUNCH_HEIGHT = 28;
/** How far the axe hurts to each side of the landing place. */
export const AXE_REACH = 30;
/** A new fruit appears this often during the fight, while fewer than MAX_BOSS_FRUITS lie in the arena. */
export const BOSS_FRUIT_STEPS = 480;
const MAX_BOSS_FRUITS = 2;

/** As big as a tile, so the ink always lies on solid ground with its whole width. */
export const INK_SIZE = TILE;
/** The middle of the ink in his raised hand: this far in front of his middle, and this high above the ground. */
export const INK_HAND = { ahead: 19, up: 63 };
export const INK_FLY_STEPS = 55;
/** Time to step away from the puddle before the monster grows. */
export const INK_PUDDLE_STEPS = 60;
export const INK_MONSTER_STEPS = 300;

/** The part of the ground that burns, from his middle forwards, and how high the flames hurt. A platform is safe. */
export const FIRE = { near: 28, far: 146, height: TILE };
/** How long he breathes fire. The flames stay longer than that. */
export const BURN_STEPS = 40;
export const FLAME_STEPS = 180;
/** Long enough to walk out of the fire or to jump onto a platform. */
export const FIRE_WARNING_STEPS = 75;
/** A long rest, because it is hard to come near him before. */
export const FIRE_REST_STEPS = 120;

/** Long enough to see the warning and walk out of reach. */
export const PUNCH_WARNING_STEPS = 65;
export const SUPER_WARNING_STEPS = 60;
/** The punch and the axe only hit in the first step. */
export const BOSS_PUNCH_STEPS = 16;
export const AXE_STUCK_STEPS = 80;
/** Slow, so there is time to see the mark and walk away. */
export const BOSS_JUMP_STEPS = 110;
const BOSS_JUMP_HEIGHT = 62;
const THROW_STEPS = 20;
const PUNCH_REST_STEPS = 45;
const THROW_REST_STEPS = 60;
/** Time from one super attack to the next. The ink needs longer, because its monster must be gone first. */
const SUPER_EVERY_STEPS: Readonly<Record<BossKind, number>> = {
  hunter: 330,
  turtleBoss: 480,
  oldDragon: 420,
};
/** The first one comes early, so everybody sees it in every fight. */
const FIRST_SUPER_STEPS = 150;
const BOSS_SPEED: Readonly<Record<BossKind, number>> = { hunter: 0.7, turtleBoss: 0.7, oldDragon: 0.6 };
/** He starts a punch when the player is this near to his middle. Less than his reach, so standing still there gets hit. */
const PUNCH_DISTANCE: Readonly<Record<BossKind, number>> = { hunter: 32, turtleBoss: 32, oldDragon: 56 };
/** A player who lands on him comes down on the other side when there is less room than this beside him. */
const BOUNCE_ROOM = TILE;
/** For drawing: how long a hit shows. */
export const BOSS_HURT_STEPS = 20;
/** Jumps from place to place for the new fruits. It shares no factor with the 20 tiles of the arena, so all get a turn. */
const FRUIT_STRIDE = 7;

export interface Boss extends Body {
  kind: BossKind;
  facing: 1 | -1;
  hitsLeft: number;
  /** Steps left in which punches and landings do nothing. */
  safeSteps: number;
  state:
    | "waiting"
    | "walking"
    | "punchWarning"
    | "punching"
    | "superWarning"
    | "jumping"
    | "throwing"
    | "burning"
    | "resting"
    | "defeated";
  /** Steps left in this state. 0 when it has no fixed length. */
  stepsLeft: number;
  /** Middle of the place where the hunter comes down. Set from take-off until he pulls his axe out again. */
  landingX?: number;
  /** His y when he stands. The arena is flat. */
  groundY: number;
  /** Steps until the next super attack. */
  superIn: number;
  /** Steps since the fight started. */
  fightSteps: number;
  /** Steps left to draw a hit. */
  hurtSteps: number;
}

/** The turtle boss throws it, it lies there as a puddle, and then the monster grows out of it. Only the monster hurts. */
export interface Ink extends Body {
  state: "flying" | "puddle" | "monster";
  stepsLeft: number;
}

/** x and y are the top left corner of the part that hurts. */
export interface Flames extends Point {
  width: number;
  stepsLeft: number;
}

export function createBoss(level: Level): Boss | undefined {
  if (!level.boss) return undefined;
  const { kind, x } = level.boss;
  const groundY = findGround(level, level.boss) - BOSS_SIZE[kind].height;
  return {
    x: keepInArena(level, kind, x),
    y: groundY,
    vx: 0,
    vy: 0,
    kind,
    facing: -1,
    hitsLeft: BOSS_HITS[kind],
    safeSteps: 0,
    state: "waiting",
    stepsLeft: 0,
    groundY,
    superIn: FIRST_SUPER_STEPS,
    fightSteps: 0,
    hurtSteps: 0,
  };
}

export function isFighting(boss: Boss | undefined): boss is Boss {
  return boss !== undefined && boss.state !== "waiting" && boss.state !== "defeated";
}

/** The last screen of the level. */
export function arenaX(level: Level): number {
  return Math.max(0, level.width * TILE - VIEW_WIDTH);
}

/** Runs before the players move, like the enemies. */
export function moveBoss(state: GameState): void {
  const { boss } = state;
  moveInk(state);
  if (state.flames) state.flames.stepsLeft--;
  if (state.flames?.stepsLeft === 0) state.flames = undefined;
  if (!isFighting(boss)) return;
  boss.fightSteps++;
  boss.superIn = Math.max(0, boss.superIn - 1);
  boss.safeSteps = Math.max(0, boss.safeSteps - 1);
  boss.hurtSteps = Math.max(0, boss.hurtSteps - 1);
  if (boss.fightSteps % BOSS_FRUIT_STEPS === 0) growFruit(state, boss);

  const target = nearestPlayer(state, boss);
  if (!target) return;
  if (boss.state === "walking") {
    walk(state, boss, target);
    return;
  }
  if (boss.state === "jumping") {
    boss.vy += jumpGravity();
    boss.x += boss.vx;
    boss.y += boss.vy;
  }
  boss.stepsLeft--;
  if (boss.stepsLeft === 0) startNextState(state, boss, target);
}

/** One attack always ends before the next one starts, because only a walking boss starts one. */
function walk(state: GameState, boss: Boss, target: Player): void {
  const distance = middleOf(target) - middleOf(boss);
  const speed = BOSS_SPEED[boss.kind];
  boss.vx = clamp(distance, -speed, speed);
  if (Math.abs(distance) > speed) boss.facing = distance > 0 ? 1 : -1;

  if (boss.superIn === 0 && !state.ink) {
    boss.superIn = SUPER_EVERY_STEPS[boss.kind];
    setState(boss, "superWarning", boss.kind === "oldDragon" ? FIRE_WARNING_STEPS : SUPER_WARNING_STEPS);
  } else if (isInFront(boss, target, PUNCH_DISTANCE[boss.kind])) setState(boss, "punchWarning", PUNCH_WARNING_STEPS);
  else boss.x = keepInArena(state.level, boss.kind, boss.x + boss.vx);
}

function startNextState(state: GameState, boss: Boss, target: Player): void {
  switch (boss.state) {
    case "punchWarning":
      return setState(boss, "punching", BOSS_PUNCH_STEPS);
    case "punching":
      return setState(boss, "resting", PUNCH_REST_STEPS);
    case "superWarning":
      if (boss.kind === "hunter") {
        takeOff(state.level, boss, target);
      } else if (boss.kind === "oldDragon") {
        const y = floorOf(boss) - FIRE.height;
        state.flames = { ...burningGround(state.level, boss), y, stepsLeft: FLAME_STEPS };
        setState(boss, "burning", BURN_STEPS);
      } else {
        throwInk(state, boss, target);
        setState(boss, "throwing", THROW_STEPS);
      }
      return;
    case "jumping":
      boss.y = boss.groundY;
      return setState(boss, "resting", AXE_STUCK_STEPS);
    case "throwing":
      return setState(boss, "resting", THROW_REST_STEPS);
    case "burning":
      return setState(boss, "resting", FIRE_REST_STEPS);
    default:
      boss.landingX = undefined;
      return setState(boss, "walking", 0);
  }
}

function setState(boss: Boss, next: Boss["state"], steps: number): void {
  Object.assign(boss, { state: next, stepsLeft: steps, vx: 0, vy: 0 });
}

/** An arc that ends with his middle where the player is now. Nothing is in his way: he jumps over the platforms. */
function takeOff(level: Level, boss: Boss, target: Player): void {
  const { width } = BOSS_SIZE[boss.kind];
  const landing = keepInArena(level, boss.kind, middleOf(target) - width / 2);
  setState(boss, "jumping", BOSS_JUMP_STEPS);
  boss.landingX = landing + width / 2;
  boss.vx = (landing - boss.x) / BOSS_JUMP_STEPS;
  boss.vy = (-jumpGravity() * (BOSS_JUMP_STEPS + 1)) / 2;
  if (boss.vx !== 0) boss.facing = boss.vx > 0 ? 1 : -1;
}

/** The ground in front of him that his fire reaches, without the part outside the arena. */
export function burningGround(level: Level, boss: Boss): { x: number; width: number } {
  const ends = [FIRE.near, FIRE.far].map((far) =>
    clamp(middleOf(boss) + boss.facing * far, arenaX(level), level.width * TILE),
  );
  const x = Math.min(...ends);
  return { x, width: Math.max(...ends) - x };
}

function jumpGravity(): number {
  return (8 * BOSS_JUMP_HEIGHT) / BOSS_JUMP_STEPS ** 2;
}

/** An arc to the ground where the player is now, or below the player when they are in the air. */
function throwInk(state: GameState, boss: Boss, target: Player): void {
  const from = {
    x: middleOf(boss) + boss.facing * INK_HAND.ahead - INK_SIZE / 2,
    y: floorOf(boss) - INK_HAND.up - INK_SIZE / 2,
  };
  const x = Math.floor(middleOf(target) / TILE) * TILE;
  const y = findGround(state.level, { x, y: target.y }) - INK_SIZE;
  state.ink = {
    ...from,
    vx: (x - from.x) / INK_FLY_STEPS,
    vy: (y - from.y) / INK_FLY_STEPS - (GRAVITY * (INK_FLY_STEPS + 1)) / 2,
    state: "flying",
    stepsLeft: INK_FLY_STEPS,
  };
}

function moveInk(state: GameState): void {
  const { ink } = state;
  if (!ink) return;
  if (ink.state === "flying") {
    ink.vy += GRAVITY;
    ink.x += ink.vx;
    ink.y += ink.vy;
  }
  ink.stepsLeft--;
  if (ink.stepsLeft > 0) return;
  if (ink.state === "flying") {
    // Exactly on its tile, without the rounding errors of the flight.
    const x = Math.round(ink.x / TILE) * TILE;
    const y = Math.round(ink.y / TILE) * TILE;
    state.ink = { x, y, vx: 0, vy: 0, state: "puddle", stepsLeft: INK_PUDDLE_STEPS };
  } else if (ink.state === "puddle") {
    Object.assign(ink, { state: "monster", stepsLeft: INK_MONSTER_STEPS });
  } else state.ink = undefined;
}

/** So a player can always bring back a partner who is out. */
function growFruit(state: GameState, boss: Boss): void {
  const { level, ink } = state;
  const left = arenaX(level);
  const inArena = state.fruits.filter((fruit) => fruit.x >= left);
  if (inArena.length >= MAX_BOSS_FRUITS) return;
  const y = floorOf(boss) - TILE;
  const places: Point[] = [];
  for (let x = left; x < level.width * TILE; x += TILE) {
    const free = !level.solid(x / TILE, y / TILE) && level.solid(x / TILE, y / TILE + 1);
    const taken = [...inArena, ...(ink ? [ink] : [])].some((other) => overlap(other, TILE, TILE, { x, y }, TILE));
    if (free && !taken) places.push({ x, y });
  }
  const place = places[((boss.fightSteps / BOSS_FRUIT_STEPS) * FRUIT_STRIDE) % places.length];
  if (place) state.fruits.push({ ...place, special: false });
}

/** Whether an attack of the boss, the ink monster or a flame hits this player now. Touching the boss himself does nothing. */
export function isHurtByBoss({ boss, ink, flames }: GameState, player: Player): boolean {
  if (ink?.state === "monster" && overlap(player, PLAYER_WIDTH, PLAYER_HEIGHT, ink, INK_SIZE)) return true;
  if (flames && overlap(player, PLAYER_WIDTH, PLAYER_HEIGHT, flames, flames.width, FIRE.height)) return true;
  if (!boss) return false;
  if (boss.state === "punching" && boss.stepsLeft === BOSS_PUNCH_STEPS) {
    return isInFront(boss, player, BOSS_SIZE[boss.kind].width / 2 + BOSS_PUNCH_REACH[boss.kind]);
  }
  const axeComesDown = boss.state === "resting" && boss.landingX !== undefined && boss.stepsLeft === AXE_STUCK_STEPS;
  if (!axeComesDown) return false;
  const nearestX = clamp(boss.landingX!, player.x, player.x + PLAYER_WIDTH);
  const height = floorOf(boss) - (player.y + PLAYER_HEIGHT);
  return Math.abs(nearestX - boss.landingX!) < AXE_REACH && height <= TILE;
}

/** Counts the punches, landings and frenzies of this step. Barrels count where they explode. */
export function hitBoss(state: GameState): void {
  const { boss } = state;
  if (!isFighting(boss)) return;
  const { width, height } = BOSS_SIZE[boss.kind];
  const wasSafe = boss.safeSteps > 0;
  for (const player of state.players.filter(isActive)) {
    const landed =
      player.vy > 0 &&
      overlap(player, PLAYER_WIDTH, PLAYER_HEIGHT, boss, width, height) &&
      !hasLowFeet(player, boss.y + height / 2);
    // Only the first landing counts until the player has stood on the ground again.
    const landedAgain = landed && player.bounceOff !== 0;
    if (landed) bounceOff(player, sideWithRoom(state.level, boss, player));

    const fist = fistOf(player);
    const punched = player.punchSteps === PUNCH_STEPS && overlap(fist, fist.width, PLAYER_HEIGHT, boss, width, height);
    if (((landed && !landedAgain) || punched) && !wasSafe) {
      loseHits(boss, 1);
      boss.safeSteps = BOSS_SAFE_STEPS;
    }
    if (player.frenzySteps === FRENZY_STEPS) loseHits(boss, SUPER_HITS);
  }
}

/** The side of the boss where the player already is, or the other one at the edge of the arena. */
function sideWithRoom(level: Level, boss: Boss, player: Player): 1 | -1 {
  if (boss.x - arenaX(level) < BOUNCE_ROOM) return 1;
  if (level.width * TILE - (boss.x + BOSS_SIZE[boss.kind].width) < BOUNCE_ROOM) return -1;
  return middleOf(player) < middleOf(boss) ? -1 : 1;
}

export function loseHits(boss: Boss, hits: number): void {
  boss.hitsLeft = Math.max(0, boss.hitsLeft - hits);
  boss.hurtSteps = BOSS_HURT_STEPS;
}

/** At the end of a step: the fight starts when the camera shows the whole arena, and ends when no hits are left. */
export function startOrEndFight(state: GameState): void {
  const { boss } = state;
  if (!boss) return;
  if (boss.state === "waiting" && state.cameraX >= arenaX(state.level)) setState(boss, "walking", 0);
  if (isFighting(boss) && boss.hitsLeft === 0) {
    setState(boss, "defeated", 0);
    boss.y = boss.groundY; // nothing moves after this, so he must not hang in the air
    state.ink = undefined;
    state.flames = undefined;
  }
}

/** Whether the player is where his fist goes, from his middle to this far in front of it. Only near the ground. */
function isInFront(boss: Boss, player: Player, reach: number): boolean {
  const x = middleOf(boss) - (boss.facing > 0 ? 0 : reach);
  const y = floorOf(boss) - BOSS_PUNCH_HEIGHT;
  return overlap({ x, y }, reach, BOSS_PUNCH_HEIGHT, player, PLAYER_WIDTH, PLAYER_HEIGHT);
}

function nearestPlayer(state: GameState, boss: Boss): Player | undefined {
  const distance = (player: Player) => Math.abs(middleOf(player) - middleOf(boss));
  return state.players.filter(isActive).sort((a, b) => distance(a) - distance(b))[0];
}

function keepInArena(level: Level, kind: BossKind, x: number): number {
  return clamp(x, arenaX(level), level.width * TILE - BOSS_SIZE[kind].width);
}

function middleOf(body: Boss | Player): number {
  return body.x + ("kind" in body ? BOSS_SIZE[body.kind].width : PLAYER_WIDTH) / 2;
}

/** The ground below him, also while he jumps. */
function floorOf(boss: Boss): number {
  return boss.groundY + BOSS_SIZE[boss.kind].height;
}
