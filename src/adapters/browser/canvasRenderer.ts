// Draws the game with simple shapes. Everything is in game px; the canvas scales it to the window.
import {
  AXE_REACH,
  AXE_STUCK_STEPS,
  BARREL_SIZE,
  BLAST_RADIUS,
  BOSS_HEIGHT,
  BOSS_HITS,
  BOSS_HURT_STEPS,
  BOSS_JUMP_STEPS,
  BOSS_PUNCH_REACH,
  BOSS_PUNCH_STEPS,
  BOSS_WIDTH,
  ENEMY_SIZE,
  EXPLOSION_STEPS,
  FRENZY_STEPS,
  FULL_CHARGE,
  INK_MONSTER_STEPS,
  INK_PUDDLE_STEPS,
  INK_SIZE,
  MAX_LIVES,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PUNCH_REACH,
  PUNCH_STEPS,
  PUNCH_WARNING_STEPS,
  SUPER_WARNING_STEPS,
  VIEW_WIDTH,
  isFighting,
  type Barrel,
  type Boss,
  type Enemy,
  type Explosion,
  type GameState,
  type Ink,
  type Player,
} from "../../core/game.ts";
import { TILE, type Fruit, type Point } from "../../core/level.ts";
import type { MenuOption, PauseMenu, Renderer } from "../../core/ports.ts";
import type { Texts } from "./texts.ts";

type Ctx = CanvasRenderingContext2D;

const COLOR = {
  border: "#1b2a49",
  stump: "#a98a63",
  stumpTop: "#dcc194",
  pit: "#3b2a4d",
  leaf: "#2f8f3a",
  shell: "#8a4fc9",
  shellSpot: "#b184e6",
  turtle: "#f2c14e",
  wing: "#ffffff",
  wingEdge: "#8fa3c4",
  cap: "#2f6fd0",
  capLight: "#8fc1ff",
  stem: "#e9dcc3",
  cheek: "#ff8fa3",
  dark: "#2b2140",
  white: "#ffffff",
  rabbit: "#fff1dc",
  rabbitPink: "#ff9db0",
  rabbitEdge: "#d8b48c",
  scarf: "#1fa39a",
  gorilla: "#8c1c38",
  gorillaEdge: "#ffc9b8",
  gorillaFace: "#d3bfae",
  glove: "#e8396b",
  barrel: "#a4602c",
  barrelBand: "#ffd23f",
  blast: "#ff7a2f",
  coat: "#e0a030",
  coatLine: "#b5761c",
  skin: "#f3c9a5",
  beard: "#7b4527",
  hat: "#2f7d57",
  hatBand: "#1d5239",
  iron: "#dfe6ee",
  mint: "#9fe3b4",
  mintEdge: "#3f8f6c",
  belly: "#fff0c9",
  bossShell: "#e0683c",
  bossShellSpot: "#ffb083",
  captain: "#26356b",
  ink: "#2c2070",
  inkLight: "#5b4bc4",
  inkEdge: "#b9b0ff",
  inkMouth: "#3fd9d0",
  inkEye: "#e4ff6b",
  danger: "#ff3b4e",
  flag: "#e8396b",
  pole: "#6b5b4b",
  heart: "#ff4d6d",
  gold: "#ffd23f",
  goldEdge: "#b87400",
  glow: "rgb(255 244 180 / 60%)",
  empty: "rgb(255 255 255 / 25%)",
  panel: "rgb(27 42 73 / 75%)",
  shade: "rgb(27 42 73 / 65%)",
  menuShade: "rgb(27 42 73 / 88%)",
  menuRow: "#3d5386",
};
interface Place {
  /** From top to bottom. */
  sky: [string, string];
  sun?: string;
  cloud: string;
  hill: string;
  field: string;
  dirt: string;
  dirtSpot: string;
  grass: string;
}

/** One for each level: a day, and an evening. */
const PLACES: Place[] = [
  {
    sky: ["#8fd8ff", "#8fd8ff"],
    cloud: "#ffffff",
    hill: "#c3d79a",
    field: "#b2c788",
    dirt: "#b5763f",
    dirtSpot: "#9a6232",
    grass: "#4fb548",
  },
  {
    sky: ["#5b4a9c", "#ffb07c"],
    sun: "#ffe08a",
    cloud: "#e9a5b8",
    hill: "#9a7fa8",
    field: "#85709b",
    dirt: "#7d5668",
    dirtSpot: "#664456",
    grass: "#3f9a7c",
  },
];
/** Apples, oranges and plums. */
const FRUIT_COLORS = ["#e5383b", "#ff9a1f", "#7b3fb5"];
const FULL_CIRCLE = Math.PI * 2;
const FONT = "system-ui, sans-serif";
const GRASS_HEIGHT = 4;
/** Hills, stumps and clouds repeat after this many px and move slower than the ground. */
const SCENERY_WIDTH = 160;
const SCENERY_SPEED = 0.4;
/** How high the field with the stumps rises from the bottom of the screen. */
const FIELD_HEIGHT = 52;
/** The dark part at the bottom, so nobody takes a pit for a place to walk. */
const PIT_HEIGHT = 30;
/** Where the stumps stand in the field, and how wide they are. */
const STUMPS = [
  [14, 16],
  [58, 22],
  [96, 13],
  [132, 18],
] as const;
const FRUIT_BOB = 0.08;
const SPARKLE_SPEED = 0.06;
const BARREL_SPIN = 0.2;
const WING_FLAP = 0.3;
/** Legs swap every this many px walked. */
const STRIDE = 6;
/** A player who is safe changes between solid and see-through every this many steps. */
const FLICKER_STEPS = 6;
const FLICKER_ALPHA = 0.3;
/** Size of a fist that hits. At rest the hands are smaller. */
const FIST_RADIUS = 4;
/** How far the arm is during a punch: -1 pulled back, 0 at rest, 1 stretched. Stretched early, because a punch hits at once. */
const PUNCH_MOVES = [-1, -1, 0.5, 1, 1, 1, 1, 0.85, 0.65, 0.45, 0.3, 0.15];
/** How much the body leans with the arm, in px per px of height. */
const LEAN = 0.12;
/** The places of the rabbit during the frenzy, as a part of the screen. It jumps from one to the next. */
const FRENZY_PLACES = [
  [0.62, 0.66],
  [0.3, 0.55],
  [0.82, 0.8],
  [0.14, 0.78],
  [0.56, 0.46],
  [0.92, 0.52],
  [0.07, 0.5],
  [0.72, 0.62],
  [0.36, 0.82],
  [0.88, 0.7],
  [0.22, 0.48],
  [0.6, 0.8],
] as const;
/** Steps between two places, and how long a copy stays. Together they fill FRENZY_STEPS. */
const COPY_EVERY = 2;
const COPY_STEPS = FRENZY_STEPS - COPY_EVERY * (FRENZY_PLACES.length + 1);
const COPY_SIZE = 1.35;
/** Bosses are drawn in the same small units as the players, and then this much bigger. */
const BOSS_SCALE = 2;
const BOSS_FLICKER_ALPHA = 0.5;
/** Steps to move an arm of a boss to its next place. */
const ARM_STEPS = 8;
const WARNING_SPEED = 0.15;
const DUST_STEPS = 20;
/** The ink monster grows and shrinks in this time. */
const GROW_STEPS = 12;
const PANEL_WIDTH = 66;
const PANEL_HEIGHT = 23;
const PANEL_MARGIN = 4;
/** Space for words beside the face of a player who is out. */
const PANEL_TEXT_WIDTH = 42;
const SUPER_LABEL_WIDTH = 40;
const LEVEL_LABEL_WIDTH = 58;
const LEVEL_LABEL_HEIGHT = 14;
/** The bar with the health of the boss. */
const HEALTH_WIDTH = 124;
const HEALTH_HEIGHT = 17;
const MENU_WIDTH = 200;
const MENU_ROW_HEIGHT = 17;
/** From one row to the next. */
const MENU_ROW_STEP = 20;
/** Distance between two hearts, and between two fruits of the charge. */
const ICON_GAP = 9;

export function createCanvasRenderer(canvas: HTMLCanvasElement, texts: () => Texts): Renderer {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the game.");

  return {
    render(state, _paused, menu) {
      const words = texts();
      const viewHeight = state.level.height * TILE;
      const scale = fitCanvas(canvas, viewHeight);
      const snap = (x: number) => Math.round(x * scale) / scale;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = COLOR.border;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const left = Math.floor((canvas.width - VIEW_WIDTH * scale) / 2);
      const top = Math.floor((canvas.height - viewHeight * scale) / 2);
      ctx.setTransform(scale, 0, 0, scale, left, top);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_WIDTH, viewHeight);
      ctx.clip();
      const place = PLACES[(state.levelNumber - 1) % PLACES.length];
      drawScenery(ctx, place, state.cameraX, viewHeight);

      ctx.save();
      ctx.translate(-snap(state.cameraX), 0);
      drawGround(ctx, place, state);
      if (state.level.flag) drawFlag(ctx, state.level.flag);
      if (state.boss?.state === "jumping") drawLandingMark(ctx, state.boss);
      for (const fruit of state.fruits) drawFruit(ctx, fruit, state.tick);
      for (const enemy of state.enemies) {
        if (enemy.kind === "mushroom") drawMushroom(ctx, enemy);
        else drawFlyingTurtle(ctx, enemy, state.tick);
      }
      // After a win nothing moves any more, so the last punch or blast must not stay on screen.
      const won = state.status === "won";
      // Behind the players, so a big blast or the frenzy never hides them.
      for (const explosion of won ? [] : state.explosions) drawExplosion(ctx, explosion);
      if (state.boss) drawBoss(ctx, state.boss, state.tick);
      for (const player of state.players) {
        if (player.frenzySteps > 0 && player.lives > 0 && !won) drawFrenzy(ctx, player, state.cameraX, viewHeight);
      }
      for (const player of state.players) {
        if (player.lives > 0) drawPlayer(ctx, won ? { ...player, punchSteps: 0, frenzySteps: 0, safeSteps: 0 } : player);
      }
      if (state.ink) drawInk(ctx, state.ink, state.tick);
      for (const barrel of state.barrels) drawBarrel(ctx, barrel, state.tick);
      ctx.restore();

      state.players.forEach((player, i) => {
        const x = i === 0 ? PANEL_MARGIN : VIEW_WIDTH - PANEL_MARGIN - PANEL_WIDTH;
        drawPanel(ctx, player, x, words, state.status === "lost");
      });
      // The title of the pause menu is at the same place.
      if (!menu) {
        drawLevelLabel(ctx, words.level(state.levelNumber));
        if (isFighting(state.boss)) drawHealth(ctx, state.boss, words[state.boss.kind]);
      }
      if (won) drawWon(ctx, state, words);
      else if (state.status === "lost") drawMessage(ctx, viewHeight, words.gameOver, words.tryAgain);
      else if (menu) drawMenu(ctx, viewHeight, menu, words);
      ctx.restore();
    },
  };
}

/** Matches the canvas to its size on screen. A whole-number scale keeps edges sharp and tiles without gaps. */
// ponytail: whole-number scale leaves a border on non-retina screens (up to about a quarter). Draw the ground as one
// shape if it must fill the window exactly.
function fitCanvas(canvas: HTMLCanvasElement, viewHeight: number): number {
  const width = Math.round(canvas.clientWidth * devicePixelRatio);
  const height = Math.round(canvas.clientHeight * devicePixelRatio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return Math.max(1, Math.floor(Math.min(width / VIEW_WIDTH, height / viewHeight)));
}

function drawScenery(ctx: Ctx, place: Place, cameraX: number, viewHeight: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, viewHeight - FIELD_HEIGHT);
  place.sky.forEach((color, i) => sky.addColorStop(i, color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_WIDTH, viewHeight);
  if (place.sun) circle(ctx, place.sun, VIEW_WIDTH * 0.7, viewHeight - FIELD_HEIGHT - 30, 17);
  const offset = (cameraX * SCENERY_SPEED) % SCENERY_WIDTH;
  for (let x = -offset; x < VIEW_WIDTH + SCENERY_WIDTH; x += SCENERY_WIDTH) {
    circle(ctx, place.hill, x + 40, viewHeight, 76);
    circle(ctx, place.hill, x + 115, viewHeight, 64);
    circle(ctx, place.cloud, x + 70, 34, 9);
    circle(ctx, place.cloud, x + 82, 30, 12);
    circle(ctx, place.cloud, x + 95, 35, 8);
  }
  const fieldY = viewHeight - FIELD_HEIGHT;
  rect(ctx, place.field, 0, fieldY, VIEW_WIDTH, FIELD_HEIGHT);
  for (let x = -offset; x < VIEW_WIDTH; x += SCENERY_WIDTH) {
    for (const [stumpX, width] of STUMPS) drawStump(ctx, x + stumpX, fieldY + 4, width);
  }
  rect(ctx, COLOR.pit, 0, viewHeight - PIT_HEIGHT, VIEW_WIDTH, PIT_HEIGHT);
}

function drawGround(ctx: Ctx, place: Place, { level, cameraX }: GameState): void {
  const firstTile = Math.floor(cameraX / TILE);
  const lastTile = Math.min(level.width - 1, Math.floor((cameraX + VIEW_WIDTH) / TILE));
  for (let ty = 0; ty < level.height; ty++) {
    for (let tx = firstTile; tx <= lastTile; tx++) {
      if (!level.solid(tx, ty)) continue;
      const x = tx * TILE;
      const y = ty * TILE;
      rect(ctx, place.dirt, x, y, TILE, TILE);
      rect(ctx, place.dirtSpot, x + 3, y + 8, 3, 2);
      rect(ctx, place.dirtSpot, x + 10, y + 12, 3, 2);
      if (!level.solid(tx, ty - 1)) rect(ctx, place.grass, x, y, TILE, GRASS_HEIGHT);
    }
  }
}

function drawFlag(ctx: Ctx, { x, y }: Point): void {
  rect(ctx, COLOR.pole, x + 3, y, 2, TILE);
  shape(ctx, COLOR.flag, [x + 5, y], [x + 16, y + 4], [x + 5, y + 9]);
}

/** What is left of a tree. x is the middle and y the bottom. */
function drawStump(ctx: Ctx, x: number, y: number, width: number): void {
  const half = width / 2;
  const top = y - width * 0.7;
  shape(ctx, COLOR.stump, [x - half, top], [x + half, top], [x + half + 3, y], [x - half - 3, y]);
  ellipse(ctx, COLOR.stumpTop, x, top, half, width / 6);
  ellipse(ctx, COLOR.stump, x, top, half * 0.6, width / 10);
  ellipse(ctx, COLOR.stumpTop, x, top, half * 0.4, width / 15);
}

function drawFruit(ctx: Ctx, { x, y, special }: Fruit, tick: number): void {
  const middleX = x + TILE / 2;
  const middleY = y + 9 + Math.sin(tick * FRUIT_BOB + x);
  if (special) drawSpecialFruit(ctx, middleX, middleY, tick);
  else drawFruitShape(ctx, FRUIT_COLORS[(x / TILE) % FRUIT_COLORS.length], middleX, middleY, 5);
}

/** Big and golden, with ×2 on it and sparkles that slowly grow and shrink around it. */
function drawSpecialFruit(ctx: Ctx, x: number, y: number, tick: number): void {
  circle(ctx, COLOR.glow, x, y, 11);
  drawFruitShape(ctx, COLOR.goldEdge, x, y, 8);
  circle(ctx, COLOR.gold, x, y, 7.2);
  text(ctx, COLOR.dark, "×2", x, y + 0.5, 8);
  [
    [-9, -6],
    [10, -3],
    [-6, 9],
    [8, 8],
  ].forEach(([sparkleX, sparkleY], i) => {
    const size = 1.5 + 1.5 * Math.sin(tick * SPARKLE_SPEED + i * 1.6);
    burst(ctx, COLOR.white, x + sparkleX, y + sparkleY, size, 4);
  });
}

function drawFruitShape(ctx: Ctx, color: string, x: number, y: number, radius: number): void {
  rect(ctx, COLOR.pole, x - radius * 0.1, y - radius * 1.5, radius * 0.25, radius * 0.8);
  ellipse(ctx, COLOR.leaf, x + radius * 0.55, y - radius * 1.2, radius * 0.5, radius * 0.25);
  circle(ctx, color, x, y, radius);
  circle(ctx, COLOR.white, x - radius * 0.4, y - radius * 0.4, radius * 0.22);
}

/** Draws looking right, around the middle of the feet, and mirrors when it walks left. */
function drawMushroom(ctx: Ctx, { x, y, vx }: Enemy): void {
  ctx.save();
  ctx.translate(x + ENEMY_SIZE / 2, y + ENEMY_SIZE);
  ctx.scale(vx < 0 ? -1 : 1, 1);
  const step = legStep(x);
  ellipse(ctx, COLOR.dark, -2.5 + step, -1, 2, 1);
  ellipse(ctx, COLOR.dark, 2.5 - step, -1, 2, 1);
  ellipse(ctx, COLOR.stem, 0, -4, 4, 3.2);
  rect(ctx, COLOR.stem, -3, -8, 6, 4);
  // The cap hangs down a little at the sides, with its pale underside in the middle.
  ctx.fillStyle = COLOR.cap;
  ctx.beginPath();
  ctx.moveTo(-7.5, -6);
  ctx.bezierCurveTo(-7.5, -11, -3.5, -14.5, 0, -14.5);
  ctx.bezierCurveTo(3.5, -14.5, 7.5, -11, 7.5, -6);
  ctx.quadraticCurveTo(0, -9, -7.5, -6);
  ctx.fill();
  ellipse(ctx, COLOR.capLight, -2.8, -11.2, 1.8, 1.1);
  circle(ctx, COLOR.capLight, 1.8, -12, 0.6);
  circle(ctx, COLOR.capLight, 3.8, -9.8, 0.7);
  circle(ctx, COLOR.dark, 0.2, -5.2, 0.9);
  circle(ctx, COLOR.dark, 2.9, -5.2, 0.9);
  circle(ctx, COLOR.cheek, -1.4, -3.6, 0.8);
  ctx.restore();
}

/** Draws looking right, around the middle of the belly, and mirrors when the turtle flies left. */
function drawFlyingTurtle(ctx: Ctx, { x, y, vx }: Enemy, tick: number): void {
  ctx.save();
  ctx.translate(x + ENEMY_SIZE / 2, y + ENEMY_SIZE);
  ctx.scale(vx < 0 ? -1 : 1, 1);
  const flap = Math.sin(tick * WING_FLAP) * 0.7;
  drawWing(ctx, 1.5, -8, flap + 0.5);
  rect(ctx, COLOR.turtle, -5, -3, 3, 2.5);
  rect(ctx, COLOR.turtle, 2, -3, 3, 2.5);
  shape(ctx, COLOR.turtle, [-6, -4], [-9, -2.5], [-5, -2.5]);
  circle(ctx, COLOR.turtle, 6.5, -6.5, 3);
  circle(ctx, COLOR.dark, 7.5, -7.2, 0.9);
  halfEllipse(ctx, COLOR.shell, -1, -3, 6.5, 9);
  circle(ctx, COLOR.shellSpot, -1, -9, 1.9);
  circle(ctx, COLOR.shellSpot, -4.3, -5.6, 1.5);
  circle(ctx, COLOR.shellSpot, 2.3, -5.6, 1.5);
  drawWing(ctx, -2, -8, flap);
  ctx.restore();
}

/** A wing that starts at this place and points up and back. */
function drawWing(ctx: Ctx, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle - 0.6);
  ellipse(ctx, COLOR.wingEdge, 0, -5, 3.1, 6.1);
  ellipse(ctx, COLOR.wing, 0, -5, 2.4, 5.4);
  rect(ctx, COLOR.wingEdge, -0.3, -8, 0.6, 5);
  ctx.restore();
}

/** Draws looking right, around the middle of the feet, and mirrors when the player looks left. */
function drawPlayer(ctx: Ctx, player: Player): void {
  const { frenzySteps, punchSteps } = player;
  ctx.save();
  if (Math.floor(player.safeSteps / FLICKER_STEPS) % 2 === 1) ctx.globalAlpha = FLICKER_ALPHA;
  ctx.translate(player.x + PLAYER_WIDTH / 2, player.y + PLAYER_HEIGHT);
  ctx.scale(player.facing, 1);
  let reach = 0;
  if (punchSteps > 0) reach = PUNCH_MOVES[Math.floor(((PUNCH_STEPS - punchSteps) * PUNCH_MOVES.length) / PUNCH_STEPS)];
  if (frenzySteps > 0) {
    // So fast that it shakes, with lines on both sides.
    ctx.translate(Math.sin(frenzySteps * 2), 0);
    for (const [lineX, lineY] of [
      [-16, -15],
      [-18, -9],
      [-15, -3],
      [10, -18],
      [11, -2],
    ]) {
      rect(ctx, COLOR.white, lineX + 2 * Math.sin(frenzySteps + lineY), lineY, 6, 1);
    }
  }
  drawFigure(ctx, player.character, reach, player.onGround ? legStep(player.x) : 1);
  ctx.restore();
}

/** The whole character. Reach says where the punching arm is, as in PUNCH_MOVES. */
function drawFigure(ctx: Ctx, character: Player["character"], reach: number, step: number): void {
  rect(ctx, COLOR.dark, -4 - step, -3, 3, 3);
  rect(ctx, COLOR.dark, 1 + step, -3, 3, 3);
  ctx.save();
  ctx.transform(1, 0, -LEAN * reach, 1, 0, 0);
  drawCharacter(ctx, character, reach);
  ctx.restore();
}

function drawCharacter(ctx: Ctx, character: Player["character"], reach: number): void {
  if (character === "rabbit") drawRabbit(ctx);
  else drawGorilla(ctx);
  drawArm(ctx, ARMS[character], reach);
}

/** The same arm on the other side, at rest. */
function drawFrontArm(ctx: Ctx, arm: Arm): void {
  ctx.save();
  ctx.scale(-1, 1);
  drawArm(ctx, arm, 0);
  ctx.restore();
}

interface ArmPose {
  elbow: readonly [number, number];
  hand: readonly [number, number];
}

interface Arm {
  shoulder: readonly [number, number];
  rest: ArmPose;
  back: ArmPose;
  out: ArmPose;
  width: number;
  color: string;
  edge: string;
  handColor: string;
  handRadius: number;
  /** Size of the hand when it hits. */
  fistRadius: number;
}

/** Here the front of the fist is exactly PUNCH_REACH away from the player. The lean adds the last px. */
const OUT_X = PLAYER_WIDTH / 2 + PUNCH_REACH - FIST_RADIUS - 1;

const BOSS_FIST_RADIUS = 3.2;
const BOSS_OUT_X = (BOSS_WIDTH / 2 + BOSS_PUNCH_REACH) / BOSS_SCALE - BOSS_FIST_RADIUS - 1;

/** The punching arms. Everybody punches with the back arm, across the body. The front arm stays at rest. */
const ARMS: Record<Player["character"] | Boss["kind"], Arm> = {
  rabbit: {
    shoulder: [1.5, -5.5],
    rest: { elbow: [4.5, -5], hand: [4.2, -3] },
    back: { elbow: [-5, -3], hand: [5.5, -4.5] },
    out: { elbow: [10, -7.5], hand: [OUT_X, -7.5] },
    width: 2.6,
    color: COLOR.rabbit,
    edge: COLOR.rabbitEdge,
    handColor: COLOR.glove,
    handRadius: 1.6,
    fistRadius: FIST_RADIUS,
  },
  gorilla: {
    shoulder: [-6.3, -8.6],
    rest: { elbow: [-9.5, -6], hand: [-7.6, -2.2] },
    back: { elbow: [-13, -6], hand: [-8.5, -9.5] },
    out: { elbow: [6, -7.5], hand: [OUT_X, -7] },
    width: 4.6,
    color: COLOR.gorilla,
    edge: COLOR.gorillaEdge,
    handColor: COLOR.gorillaFace,
    handRadius: 2.2,
    fistRadius: FIST_RADIUS,
  },
  hunter: {
    shoulder: [-4.6, -7.4],
    rest: { elbow: [-7.6, -5.2], hand: [-6.2, -2.6] },
    back: { elbow: [-11, -5], hand: [-7.5, -8.8] },
    out: { elbow: [5, -7.5], hand: [BOSS_OUT_X, -6.6] },
    width: 3,
    color: COLOR.coat,
    edge: COLOR.coatLine,
    handColor: COLOR.skin,
    handRadius: 1.5,
    fistRadius: BOSS_FIST_RADIUS,
  },
  turtleBoss: {
    shoulder: [-3.4, -7],
    rest: { elbow: [-6.8, -5], hand: [-5.4, -2.6] },
    back: { elbow: [-10, -4.5], hand: [-6.8, -8.4] },
    out: { elbow: [5, -7.5], hand: [BOSS_OUT_X, -6.4] },
    width: 2.6,
    color: COLOR.mint,
    edge: COLOR.mintEdge,
    handColor: COLOR.mint,
    handRadius: 1.5,
    fistRadius: BOSS_FIST_RADIUS,
  },
};

/** The front arms of the bosses, for their super attacks: -1 is up in the air, 1 is down in front. */
const SUPER_ARMS: Record<Boss["kind"], Arm> = {
  hunter: {
    ...ARMS.hunter,
    shoulder: [4.6, -7.4],
    rest: { elbow: [7.6, -6], hand: [7.4, -4] },
    back: { elbow: [9, -12], hand: [5.5, -16.5] },
    out: { elbow: [9, -8], hand: [10, -4.5] },
    fistRadius: 1.6,
  },
  turtleBoss: {
    ...ARMS.turtleBoss,
    shoulder: [3.4, -7],
    rest: { elbow: [6.8, -5], hand: [5.6, -2.6] },
    back: { elbow: [9, -11], hand: [4.5, -16.5] },
    out: { elbow: [7, -9], hand: [11, -8] },
    fistRadius: 1.6,
  },
};
/** How far the axe is turned in each pose of that arm. */
const AXE_ANGLES = { back: -0.7, rest: 0.15, out: 1.95 };

function handPlace({ rest, back, out }: Arm, reach: number): [number, number] {
  const target = reach < 0 ? back : out;
  const amount = Math.abs(reach);
  return [mix(rest.hand[0], target.hand[0], amount), mix(rest.hand[1], target.hand[1], amount)];
}

/** From the shoulder over the elbow to the hand. */
function drawArm(ctx: Ctx, arm: Arm, reach: number): void {
  const target = reach < 0 ? arm.back : arm.out;
  const amount = Math.abs(reach);
  const [handX, handY] = handPlace(arm, reach);
  ctx.lineCap = "round";
  for (const [color, width] of [
    [arm.edge, arm.width + 1.4],
    [arm.color, arm.width],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...arm.shoulder);
    ctx.quadraticCurveTo(
      mix(arm.rest.elbow[0], target.elbow[0], amount),
      mix(arm.rest.elbow[1], target.elbow[1], amount),
      handX,
      handY,
    );
    ctx.stroke();
  }
  // The hand grows into a fist on its way out.
  const growth = Math.max(reach, -reach / 2);
  drawFist(ctx, arm.handColor, handX, handY, arm.handRadius + (arm.fistRadius - arm.handRadius) * growth);
}

/** Long ears, a round tail and a scarf. */
function drawRabbit(ctx: Ctx): void {
  for (const ear of [-2, 2.5]) {
    ellipse(ctx, COLOR.rabbit, ear, -18, 1.9, 5.5);
    ellipse(ctx, COLOR.rabbitPink, ear, -17.5, 0.8, 4);
  }
  circle(ctx, COLOR.white, -5.5, -4, 2);
  ellipse(ctx, COLOR.rabbit, 0, -4.5, 4.8, 3.5);
  circle(ctx, COLOR.rabbit, 0.5, -10, 4.8);
  rect(ctx, COLOR.scarf, -4, -6.5, 8.5, 2);
  rect(ctx, COLOR.scarf, -6, -6.5, 3, 3.5);
  circle(ctx, COLOR.dark, 0.3, -10.8, 0.9);
  circle(ctx, COLOR.dark, 3.7, -10.8, 0.9);
  circle(ctx, COLOR.rabbitPink, 2.2, -8.8, 0.8);
}

/** Broad shoulders, long arms and a small head. The back arm is drawn later, because it crosses the body. */
function drawGorilla(ctx: Ctx): void {
  // First a bit bigger in a light color: dark red alone would get lost in front of the pits and the panel.
  for (const [color, edge] of [
    [COLOR.gorillaEdge, 0.7],
    [COLOR.gorilla, 0],
  ] as const) {
    ellipse(ctx, color, 0, -7, 7.5 + edge, 5.5 + edge);
    circle(ctx, color, 1, -13, 4.5 + edge);
  }
  drawFrontArm(ctx, ARMS.gorilla);
  ellipse(ctx, COLOR.gorillaFace, 1, -5.5, 3.8, 3);
  ellipse(ctx, COLOR.gorillaFace, 2, -12, 3.3, 2.8);
  circle(ctx, COLOR.dark, 0.8, -13, 0.8);
  circle(ctx, COLOR.dark, 3.6, -13, 0.8);
  rect(ctx, COLOR.dark, 0.9, -10.9, 2.6, 0.7);
}

function drawFist(ctx: Ctx, color: string, x: number, y: number, radius: number): void {
  circle(ctx, COLOR.dark, x, y, radius + 0.6);
  circle(ctx, color, x, y, radius);
  // Two lines between the fingers.
  rect(ctx, COLOR.dark, x + radius * 0.2, y - radius * 0.4, radius * 0.7, radius * 0.14);
  rect(ctx, COLOR.dark, x + radius * 0.2, y + radius * 0.2, radius * 0.7, radius * 0.14);
}

/** Draws looking right, around the middle of the feet, and mirrors when he looks left. */
function drawBoss(ctx: Ctx, boss: Boss, tick: number): void {
  const { kind, state, stepsLeft, landingX, hurtSteps } = boss;
  const middleX = boss.x + BOSS_WIDTH / 2;
  const defeated = state === "defeated";
  const axeStuck = state === "resting" && landingX !== undefined;
  const warning = state === "punchWarning" ? PUNCH_WARNING_STEPS : SUPER_WARNING_STEPS;
  // Quickly into the pose of the warning, and then he holds it.
  const raised = -Math.min(1, (warning - stepsLeft + 1) / ARM_STEPS);
  let punch = 0;
  let superArm = 0;
  if (state === "punchWarning") punch = raised;
  else if (state === "punching") punch = Math.min(1, stepsLeft / (BOSS_PUNCH_STEPS / 2));
  else if (state === "superWarning") superArm = raised;
  else if (state === "jumping") superArm = -1;
  else if (state === "throwing") superArm = 1;
  else if (axeStuck) superArm = Math.min(1, stepsLeft / ARM_STEPS);

  ctx.save();
  if (!defeated && Math.floor(boss.safeSteps / FLICKER_STEPS) % 2 === 1) ctx.globalAlpha = BOSS_FLICKER_ALPHA;
  ctx.translate(middleX, boss.y + BOSS_HEIGHT);
  ctx.scale(boss.facing * BOSS_SCALE, BOSS_SCALE);
  if (defeated) {
    // On his back, with the feet in the air.
    ctx.translate(6, -6.5);
    ctx.rotate(-1.5);
  } else {
    const squash = (0.15 * hurtSteps) / BOSS_HURT_STEPS;
    ctx.scale(1 + squash, 1 - squash);
  }

  const step = state === "jumping" ? 1 : state === "walking" ? legStep(boss.x) : 0;
  if (kind === "hunter") {
    rect(ctx, COLOR.dark, -4.2 - step, -3, 3.4, 3);
    rect(ctx, COLOR.dark, 0.8 + step, -3, 3.4, 3);
  }
  ctx.transform(1, 0, -LEAN * (punch + Math.max(0, superArm)), 1, 0, 0);
  if (kind === "hunter") {
    const angle = mix(AXE_ANGLES.rest, superArm < 0 ? AXE_ANGLES.back : AXE_ANGLES.out, Math.abs(superArm));
    if (!defeated) drawAxe(ctx, handPlace(SUPER_ARMS.hunter, superArm), angle);
    drawHunter(ctx, defeated);
  } else {
    drawTurtleBoss(ctx, defeated);
    // In front of the big shell, or nobody would see him walk.
    for (const footX of [-2.4 - step, 3.4 + step]) {
      ellipse(ctx, COLOR.mintEdge, footX, -1.3, 2.6, 1.6);
      ellipse(ctx, COLOR.mint, footX, -1.4, 2.1, 1.1);
    }
    const radius = INK_SIZE / 2 / BOSS_SCALE;
    if (state === "superWarning") drawInkBall(ctx, 0, -BOSS_HEIGHT / BOSS_SCALE - radius, radius * -raised);
  }
  drawArm(ctx, SUPER_ARMS[kind], superArm);
  drawArm(ctx, ARMS[kind], punch);
  ctx.restore();

  if (hurtSteps > 0 && !defeated) burst(ctx, COLOR.gold, middleX + boss.facing * 9, boss.y + 12, 3 + hurtSteps / 4);
  if (defeated) drawDizzyStars(ctx, middleX - boss.facing * 14, boss.groundY - 6, tick);
  if (state === "punchWarning") drawWarning(ctx, COLOR.gold, "!", middleX, boss.y - 20, 7, tick);
  if (state === "superWarning") drawWarning(ctx, COLOR.danger, "!!", middleX, boss.y - 44, 10, tick);
  if (axeStuck) drawDust(ctx, landingX, boss.y + BOSS_HEIGHT, AXE_STUCK_STEPS - stepsLeft);
}

/** A bearded man with a pointed felt hat and a checked coat. */
function drawHunter(ctx: Ctx, dizzy: boolean): void {
  ellipse(ctx, COLOR.coatLine, 0, -5.8, 6, 4.6);
  ellipse(ctx, COLOR.coat, 0, -5.8, 5.4, 4);
  for (const x of [-3, 0, 3]) rect(ctx, COLOR.coatLine, x - 0.25, -9, 0.5, 6.4);
  rect(ctx, COLOR.coatLine, -5, -5.2, 10, 0.5);
  circle(ctx, COLOR.skin, 0.5, -11.5, 3.8);
  // The beard covers the cheeks and hangs on the chest.
  ctx.fillStyle = COLOR.beard;
  ctx.beginPath();
  ctx.moveTo(-3.4, -11.5);
  ctx.quadraticCurveTo(-4.4, -6.5, 0.8, -4.6);
  ctx.quadraticCurveTo(6, -6.5, 4.4, -11.5);
  ctx.quadraticCurveTo(3.4, -9.4, 0.8, -9.7);
  ctx.quadraticCurveTo(-2, -9.4, -3.4, -11.5);
  ctx.fill();
  ellipse(ctx, COLOR.cheek, 1.6, -10.4, 1, 0.8);
  drawEyes(ctx, -0.6, 2.9, -12.2, dizzy);
  shape(ctx, COLOR.beard, [-1.9, -14], [0.5, -13.3], [0.5, -12.9], [-1.9, -13.3]);
  shape(ctx, COLOR.beard, [4.2, -14], [1.8, -13.3], [1.8, -12.9], [4.2, -13.3]);
  shape(ctx, COLOR.hat, [-3.6, -14], [-2.8, -19.6], [4.4, -14]);
  rect(ctx, COLOR.hatBand, -3.6, -15, 7.6, 1.2);
  ellipse(ctx, COLOR.hat, 0.4, -13.9, 5.6, 0.9);
  shape(ctx, COLOR.danger, [-2.4, -14.6], [-5.6, -18.6], [-3.6, -18.2]);
}

/** The captain of the ship, with a round shell, a white moustache and a captain's cap. */
function drawTurtleBoss(ctx: Ctx, dizzy: boolean): void {
  shape(ctx, COLOR.mintEdge, [-6, -3.5], [-10, -1.2], [-5, -1.5]);
  circle(ctx, COLOR.dark, -2, -6.6, 6.5);
  circle(ctx, COLOR.bossShell, -2, -6.6, 6);
  for (const [x, y] of [
    [-5.6, -9.4],
    [-6.4, -5.4],
    [-2.4, -11],
  ]) {
    circle(ctx, COLOR.bossShellSpot, x, y, 1.3);
  }
  ellipse(ctx, COLOR.mintEdge, 0.8, -5.6, 4.9, 4.4);
  ellipse(ctx, COLOR.belly, 1, -5.5, 4.3, 3.9);
  rect(ctx, COLOR.bossShellSpot, -2.4, -5.8, 6.8, 0.4);
  rect(ctx, COLOR.bossShellSpot, -1.9, -3.8, 5.8, 0.4);
  circle(ctx, COLOR.mintEdge, 1.6, -11.6, 4.1);
  circle(ctx, COLOR.mint, 1.6, -11.6, 3.6);
  ellipse(ctx, COLOR.mint, 4.6, -10.8, 2.2, 1.7);
  circle(ctx, COLOR.cheek, -0.2, -10.3, 0.8);
  ellipse(ctx, COLOR.white, 2.9, -9.5, 1.7, 0.8);
  ellipse(ctx, COLOR.white, 5.7, -9.5, 1.7, 0.8);
  drawEyes(ctx, 1.5, 4.3, -12.6, dizzy);
  ellipse(ctx, COLOR.white, 1.4, -16.4, 4.6, 1.8);
  rect(ctx, COLOR.captain, -2.2, -16, 7.2, 1.7);
  ellipse(ctx, COLOR.dark, 4.4, -14.3, 2.7, 0.7);
  circle(ctx, COLOR.gold, 1.6, -15.9, 1);
}

/** Two dots, or two crosses when he is defeated. */
function drawEyes(ctx: Ctx, left: number, right: number, y: number, dizzy: boolean): void {
  for (const x of [left, right]) {
    if (!dizzy) {
      circle(ctx, COLOR.dark, x, y, 0.8);
      continue;
    }
    ctx.strokeStyle = COLOR.dark;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x - 0.9, y - 0.9);
    ctx.lineTo(x + 0.9, y + 0.9);
    ctx.moveTo(x - 0.9, y + 0.9);
    ctx.lineTo(x + 0.9, y - 0.9);
    ctx.stroke();
  }
}

/** The hand holds it near the end of the handle. */
function drawAxe(ctx: Ctx, [x, y]: readonly [number, number], angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  rect(ctx, COLOR.dark, -0.9, -10.4, 1.8, 13.4);
  rect(ctx, COLOR.barrel, -0.5, -10, 1, 12.6);
  shape(ctx, COLOR.dark, [-1.6, -10.3], [0.5, -10.3], [5.3, -12.4], [5.3, -4.2], [0.5, -6.2], [-1.6, -6.2]);
  shape(ctx, COLOR.iron, [-1, -9.7], [0.7, -9.7], [4.7, -11.4], [4.7, -5.2], [0.7, -6.8], [-1, -6.8]);
  ctx.restore();
}

/** Grows and shrinks a little, slowly enough for everybody's eyes. */
function drawWarning(ctx: Ctx, color: string, sign: string, x: number, y: number, radius: number, tick: number): void {
  const size = radius * (1 + 0.1 * Math.sin(tick * WARNING_SPEED));
  circle(ctx, COLOR.dark, x, y, size + 1);
  circle(ctx, color, x, y, size);
  text(ctx, color === COLOR.danger ? COLOR.white : COLOR.dark, sign, x, y + 0.5, size * 1.6);
}

/** Exactly the part of the ground where the axe will hurt. It gets stronger while he comes down. */
function drawLandingMark(ctx: Ctx, { landingX = 0, groundY, stepsLeft }: Boss): void {
  const near = 1 - stepsLeft / BOSS_JUMP_STEPS;
  const y = groundY + BOSS_HEIGHT;
  ctx.save();
  ctx.globalAlpha = 0.3;
  rect(ctx, COLOR.danger, landingX - AXE_REACH, y - TILE, AXE_REACH * 2, TILE);
  ctx.globalAlpha = 0.45 + 0.4 * near;
  rect(ctx, COLOR.danger, landingX - AXE_REACH, y, AXE_REACH * 2, 5);
  ellipse(ctx, COLOR.dark, landingX, y + 2.5, 4 + 10 * near, 2);
  ctx.restore();
  const arrowY = y - 30 - 4 * Math.abs(Math.sin(stepsLeft * WARNING_SPEED));
  shape(ctx, COLOR.dark, [landingX - 9, arrowY - 9], [landingX + 9, arrowY - 9], [landingX, arrowY + 2]);
  shape(ctx, COLOR.danger, [landingX - 7, arrowY - 8], [landingX + 7, arrowY - 8], [landingX, arrowY]);
}

/** Flies up at both sides when the axe hits the ground. */
function drawDust(ctx: Ctx, x: number, y: number, age: number): void {
  if (age >= DUST_STEPS) return;
  const part = age / DUST_STEPS;
  ctx.save();
  ctx.globalAlpha = 1 - part;
  for (const side of [-1, 1]) {
    for (const [far, high] of [
      [0.45, 5],
      [0.7, 9],
      [1, 4],
    ]) {
      circle(ctx, COLOR.stem, x + side * AXE_REACH * far * (0.6 + 0.4 * part), y - high * (0.4 + part), 5 - 2 * part);
    }
  }
  ctx.restore();
}

/** Around the head of a defeated boss. */
function drawDizzyStars(ctx: Ctx, x: number, y: number, tick: number): void {
  for (let i = 0; i < 3; i++) {
    const angle = tick * SPARKLE_SPEED + (i * FULL_CIRCLE) / 3;
    burst(ctx, COLOR.gold, x + 11 * Math.cos(angle), y + 3.5 * Math.sin(angle), 3.5, 5);
  }
}

function drawInk(ctx: Ctx, { x, y, state, stepsLeft, vx }: Ink, tick: number): void {
  const middleX = x + INK_SIZE / 2;
  const floorY = y + INK_SIZE;
  if (state === "flying") {
    for (const [behind, size] of [
      [5, 3],
      [9, 2],
    ]) {
      circle(ctx, COLOR.ink, middleX - vx * behind, y + INK_SIZE / 2 + Math.sin(tick + behind), size);
    }
    drawInkBall(ctx, middleX, y + INK_SIZE / 2, INK_SIZE / 2);
    return;
  }
  ellipse(ctx, COLOR.inkEdge, middleX, floorY, 11, 3.6);
  ellipse(ctx, COLOR.ink, middleX, floorY, 10, 2.8);
  if (state === "puddle") {
    // The bubbles get bigger and rise higher, until the monster comes out.
    const ready = 1 - stepsLeft / INK_PUDDLE_STEPS;
    for (const [i, bubbleX] of [-6, 0, 5].entries()) {
      const bubbleY = floorY - 2 - ((tick * 0.03 + i / 3) % 1) * 9 * ready;
      circle(ctx, COLOR.inkEdge, middleX + bubbleX, bubbleY, 1.6 + 1.2 * ready);
      circle(ctx, COLOR.inkLight, middleX + bubbleX, bubbleY, 1 + 1.2 * ready);
    }
    return;
  }
  const size = Math.min(1, (INK_MONSTER_STEPS - stepsLeft + 2) / GROW_STEPS, stepsLeft / GROW_STEPS);
  drawInkMonster(ctx, middleX, floorY, size, tick);
}

function drawInkBall(ctx: Ctx, x: number, y: number, radius: number): void {
  circle(ctx, COLOR.inkEdge, x, y, radius);
  circle(ctx, COLOR.ink, x, y, radius * 0.88);
  ellipse(ctx, COLOR.inkLight, x - radius * 0.3, y - radius * 0.35, radius * 0.3, radius * 0.2);
}

/** A hungry plant of dripping ink: wavy leaves, and a bud with two glowing eyes that opens in the middle like a beak. */
function drawInkMonster(ctx: Ctx, x: number, y: number, size: number, tick: number): void {
  const sway = Math.sin(tick * 0.07);
  const open = 0.2 + 0.2 * Math.sin(tick * 0.12);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.lineCap = "round";
  for (const [edge, color] of [
    [0.8, COLOR.inkEdge],
    [0, COLOR.ink],
  ] as const) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.4 + edge * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -7);
    ctx.stroke();
    for (const side of [-1, 1]) {
      // A leaf with a pointed end that goes up and down like a wave.
      ctx.beginPath();
      ctx.moveTo(0, edge);
      ctx.bezierCurveTo(side * 4, -7 - edge, side * 7, -2 - edge, side * (12 + edge * 2), -7 - side * sway - edge);
      ctx.bezierCurveTo(side * 10, 2 + edge, side * 5, edge, 0, edge);
      ctx.fill();
    }
  }
  circle(ctx, COLOR.inkMouth, 0, -9.5, 3.4);
  for (const side of [-1, 1]) {
    // One half of the bud, with its own eye. Both turn around the top of the stem.
    ctx.save();
    ctx.translate(0, -6);
    ctx.scale(side, 1);
    ctx.rotate(open);
    for (const [edge, color] of [
      [0.8, COLOR.inkEdge],
      [0, COLOR.ink],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-edge, edge);
      ctx.bezierCurveTo(9 + edge, edge, 10 + edge, -9, -edge, -16 - edge * 2);
      // The inner side has teeth like a saw.
      for (let toothY = -13; toothY < 0; toothY += 3) {
        ctx.lineTo(1.6 - edge, toothY);
        ctx.lineTo(-edge, toothY + 1.5);
      }
      ctx.fill();
    }
    ellipse(ctx, COLOR.inkEye, 3.7, -7, 1.6, 1.9);
    circle(ctx, COLOR.dark, 3.5, -6.7, 0.8);
    ellipse(ctx, COLOR.inkLight, 5, -3 + sway * side, 0.6, 1.2);
    ctx.restore();
  }
  ctx.restore();
}

function drawBarrel(ctx: Ctx, { x, y, vx }: Barrel, tick: number): void {
  const half = BARREL_SIZE / 2;
  ctx.save();
  ctx.translate(x + half, y + half);
  ctx.rotate(tick * BARREL_SPIN * Math.sign(vx));
  ellipse(ctx, COLOR.barrel, 0, 0, half, half - 1);
  rect(ctx, COLOR.barrelBand, -3.5, -4.5, 1.5, 9);
  rect(ctx, COLOR.barrelBand, 2, -4.5, 1.5, 9);
  circle(ctx, COLOR.glove, 0, 0, 1.6);
  ctx.restore();
}

function drawExplosion(ctx: Ctx, { x, y, stepsLeft }: Explosion): void {
  const left = stepsLeft / EXPLOSION_STEPS;
  // Almost the whole part that it hit from the first moment, then it fades.
  const radius = BLAST_RADIUS * (1 - left / 10);
  ctx.save();
  ctx.globalAlpha = left * 0.9;
  circle(ctx, COLOR.blast, x, y, radius);
  circle(ctx, COLOR.gold, x, y, radius * 0.7);
  circle(ctx, COLOR.white, x, y, radius * 0.4 * left);
  ctx.restore();
}

/**
 * The rabbit is so fast that it seems to be everywhere: it starts at its own place, punches all over the screen and comes
 * back. Every copy fades slowly and nothing flashes, which can be bad for some eyes.
 */
function drawFrenzy(ctx: Ctx, player: Player, cameraX: number, viewHeight: number): void {
  const home: Point = { x: player.x + PLAYER_WIDTH / 2, y: player.y + PLAYER_HEIGHT };
  const last = FRENZY_PLACES.length + 1;
  const places = FRENZY_PLACES.map(([partX, partY], i): Point => {
    // Near the rabbit at the start and the end, far away in the middle.
    const spread = Math.sqrt(Math.sin(((i + 1) / last) * Math.PI));
    return {
      x: home.x + (cameraX + partX * VIEW_WIDTH - home.x) * spread,
      y: home.y + (partY * viewHeight - home.y) * spread,
    };
  });
  const path = [home, ...places, home];

  ctx.save();
  for (let i = 1; i < path.length; i++) {
    const age = FRENZY_STEPS - player.frenzySteps - (i - 1) * COPY_EVERY;
    if (age < 0 || age >= COPY_STEPS) continue;
    drawFrenzyCopy(ctx, path[i - 1], path[i], 1 - age / COPY_STEPS);
  }
  ctx.restore();
}

/** One copy that came from the place before: a trail, a smear of fainter copies behind it, and a hit at the fist. */
function drawFrenzyCopy(ctx: Ctx, from: Point, to: Point, left: number): void {
  const facing = to.x < from.x ? -1 : 1;
  const middle = (PLAYER_HEIGHT / 2) * COPY_SIZE;
  ctx.globalAlpha = 0.45 * left;
  shape(ctx, COLOR.white, [from.x, from.y - middle], [to.x, to.y - middle - 7], [to.x, to.y - middle + 7]);

  for (const [behind, alpha] of [
    [0.16, 0.2],
    [0.08, 0.35],
    [0, 0.8],
  ]) {
    ctx.save();
    ctx.globalAlpha = alpha * left;
    ctx.translate(to.x + (from.x - to.x) * behind, to.y + (from.y - to.y) * behind);
    ctx.scale(facing * COPY_SIZE, COPY_SIZE);
    drawFigure(ctx, "rabbit", 1, 1);
    ctx.restore();
  }

  ctx.globalAlpha = left;
  const fist = (PLAYER_WIDTH / 2 + PUNCH_REACH) * COPY_SIZE;
  burst(ctx, COLOR.gold, to.x + facing * (fist + 2), to.y - 7.5 * COPY_SIZE, 6 * left, 5);
}

/** Face, lives and charge of one player. */
function drawPanel(ctx: Ctx, player: Player, x: number, words: Texts, gameOver: boolean): void {
  const full = player.charge >= FULL_CHARGE;
  const out = player.lives === 0;
  ctx.save();
  ctx.translate(x, PANEL_MARGIN);
  if (full && !out) rect(ctx, COLOR.gold, -1.5, -1.5, PANEL_WIDTH + 3, PANEL_HEIGHT + 3);
  rect(ctx, COLOR.panel, 0, 0, PANEL_WIDTH, PANEL_HEIGHT);

  ctx.save();
  ctx.translate(10, 20);
  ctx.scale(0.75, 0.75);
  if (out) ctx.globalAlpha = FLICKER_ALPHA;
  drawCharacter(ctx, player.character, 0);
  ctx.restore();

  if (out) {
    text(ctx, COLOR.heart, words.out, 42.5, 8, 10, PANEL_TEXT_WIDTH);
    if (!gameOver) text(ctx, COLOR.white, words.needsFruit, 42.5, 17.5, 5.6, PANEL_TEXT_WIDTH);
  } else {
    for (let i = 0; i < MAX_LIVES; i++) {
      drawHeart(ctx, i < player.lives ? COLOR.heart : COLOR.empty, 24 + i * ICON_GAP, 7);
    }
    for (let i = 0; i < FULL_CHARGE; i++) {
      const iconX = 24 + i * ICON_GAP;
      if (i < player.charge) drawFruitShape(ctx, full ? COLOR.gold : FRUIT_COLORS[1], iconX, 17.5, 2.8);
      else circle(ctx, COLOR.empty, iconX, 17.5, 2.8);
    }
    if (full) {
      rect(ctx, COLOR.gold, (PANEL_WIDTH - SUPER_LABEL_WIDTH) / 2, PANEL_HEIGHT + 1, SUPER_LABEL_WIDTH, 9);
      text(ctx, COLOR.dark, words.superReady, PANEL_WIDTH / 2, PANEL_HEIGHT + 5.5, 7, SUPER_LABEL_WIDTH);
    }
  }
  ctx.restore();
}

/** At the top, in the middle between the panels of the players. */
function drawLevelLabel(ctx: Ctx, label: string): void {
  const x = (VIEW_WIDTH - LEVEL_LABEL_WIDTH) / 2;
  rect(ctx, COLOR.panel, x, PANEL_MARGIN, LEVEL_LABEL_WIDTH, LEVEL_LABEL_HEIGHT);
  text(ctx, COLOR.white, label, VIEW_WIDTH / 2, PANEL_MARGIN + LEVEL_LABEL_HEIGHT / 2 + 0.5, 10, LEVEL_LABEL_WIDTH);
}

function drawHeart(ctx: Ctx, color: string, x: number, y: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  // One path for the whole heart, so a see-through heart has no darker parts.
  ctx.moveTo(x, y + 3.6);
  ctx.bezierCurveTo(x - 6, y - 0.5, x - 3, y - 5, x, y - 1.6);
  ctx.bezierCurveTo(x + 3, y - 5, x + 6, y - 0.5, x, y + 3.6);
  ctx.fill();
}

/** Above the ground, so everybody sees the boss lying there. */
function drawWon(ctx: Ctx, { level, isLastLevel, levelNumber }: GameState, words: Texts): void {
  const top = 32;
  const height = isLastLevel ? 78 : 60;
  const middle = top + height / 2;
  const x = VIEW_WIDTH / 2;
  rect(ctx, COLOR.shade, 0, top, VIEW_WIDTH, height);
  if (!isLastLevel) {
    text(ctx, COLOR.gold, words.won, x, middle - 9, 28);
    text(ctx, COLOR.white, words.nextLevel(levelNumber + 1), x, middle + 17, 12);
    return;
  }
  text(ctx, COLOR.gold, level.boss ? words.gameWon : words.won, x, middle - 17, 32);
  if (level.boss) text(ctx, COLOR.white, words.gameWonStory, x, middle + 10, 10, VIEW_WIDTH - 16);
  text(ctx, COLOR.white, words.playAgain, x, middle + 27, 11);
}

/** The name of the boss, and one box for each hit that he can still take. */
function drawHealth(ctx: Ctx, boss: Boss, name: string): void {
  const x = (VIEW_WIDTH - HEALTH_WIDTH) / 2;
  const y = PANEL_MARGIN + LEVEL_LABEL_HEIGHT + 2;
  rect(ctx, COLOR.panel, x, y, HEALTH_WIDTH, HEALTH_HEIGHT);
  text(ctx, COLOR.white, name, VIEW_WIDTH / 2, y + 5, 7, HEALTH_WIDTH - 6);
  const hits = BOSS_HITS[boss.kind];
  const width = (HEALTH_WIDTH - 6) / hits;
  for (let i = 0; i < hits; i++) {
    rect(ctx, i < boss.hitsLeft ? COLOR.danger : COLOR.empty, x + 3 + i * width, y + 9.5, width - 1, 5);
  }
}

function drawMessage(ctx: Ctx, viewHeight: number, title: string, hint: string): void {
  rect(ctx, COLOR.shade, 0, 0, VIEW_WIDTH, viewHeight);
  text(ctx, COLOR.white, title, VIEW_WIDTH / 2, viewHeight / 2 - 12, 28);
  text(ctx, COLOR.white, hint, VIEW_WIDTH / 2, viewHeight / 2 + 16, 11);
}

/** The chosen row is bigger and golden, and has an arrow at each side, so its color is not the only sign. */
function drawMenu(ctx: Ctx, viewHeight: number, { options, selected }: PauseMenu, words: Texts): void {
  const x = VIEW_WIDTH / 2;
  rect(ctx, COLOR.menuShade, 0, 0, VIEW_WIDTH, viewHeight);
  const firstY = viewHeight / 2 - ((options.length - 1) * MENU_ROW_STEP) / 2 + 2;
  text(ctx, COLOR.white, words.paused, x, firstY - 26, 20);
  options.forEach((option, i) => {
    const y = firstY + i * MENU_ROW_STEP;
    const chosen = i === selected;
    const width = MENU_WIDTH + (chosen ? 16 : 0);
    rect(ctx, chosen ? COLOR.gold : COLOR.menuRow, x - width / 2, y - MENU_ROW_HEIGHT / 2, width, MENU_ROW_HEIGHT);
    text(ctx, chosen ? COLOR.dark : COLOR.white, optionName(option, words), x, y + 0.5, chosen ? 12 : 11, MENU_WIDTH - 20);
    if (!chosen) return;
    for (const side of [-1, 1]) {
      const tipX = x + side * (width / 2 - 12);
      shape(ctx, COLOR.dark, [tipX, y], [tipX + side * 6, y - 5], [tipX + side * 6, y + 5]);
    }
  });
  const lastY = firstY + (options.length - 1) * MENU_ROW_STEP;
  text(ctx, COLOR.white, words.menuController, x, lastY + 20, 9, VIEW_WIDTH - 12);
  text(ctx, COLOR.white, words.menuKeyboard, x, lastY + 32, 9, VIEW_WIDTH - 12);
}

function optionName(option: MenuOption, words: Texts): string {
  switch (option.action) {
    case "continue":
      return words.continueGame;
    case "restart":
      return words.restartLevel;
    case "level":
      return words.level(option.level);
    case "startScreen":
      return words.toStartScreen;
  }
}

/** Bold text with its middle at this place. It gets narrower when it does not fit, e.g. with another font. */
function text(ctx: Ctx, color: string, words: string, x: number, y: number, size: number, maxWidth = VIEW_WIDTH): void {
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.fillText(words, x, y, maxWidth);
}

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** 0 or 1, depending on how far something walked. */
function legStep(x: number): number {
  return Math.floor(x / STRIDE) % 2;
}

function rect(ctx: Ctx, color: string, x: number, y: number, width: number, height: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function circle(ctx: Ctx, color: string, x: number, y: number, radius: number): void {
  ellipse(ctx, color, x, y, radius, radius);
}

function ellipse(ctx: Ctx, color: string, x: number, y: number, radiusX: number, radiusY: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, FULL_CIRCLE);
  ctx.fill();
}

/** Only the top half, flat below. */
function halfEllipse(ctx: Ctx, color: string, x: number, y: number, radiusX: number, radiusY: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, Math.PI, FULL_CIRCLE);
  ctx.fill();
}

function shape(ctx: Ctx, color: string, ...points: [number, number][]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.fill();
}

/** A star. With few points it is thin, like a sparkle. */
function burst(ctx: Ctx, color: string, x: number, y: number, radius: number, pointCount = 10): void {
  const points = Array.from({ length: pointCount * 2 }, (_, i): [number, number] => {
    const angle = (i * Math.PI) / pointCount;
    const length = i % 2 === 0 ? radius : radius * (pointCount > 4 ? 0.65 : 0.3);
    return [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
  });
  shape(ctx, color, ...points);
}
