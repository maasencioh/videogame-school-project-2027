// Draws the game with simple shapes. Everything is in game px; the canvas scales it to the window.
import {
  AXE_REACH,
  AXE_STUCK_STEPS,
  BARREL_SIZE,
  BLAST_RADIUS,
  BOSS_HITS,
  BOSS_HURT_STEPS,
  BOSS_JUMP_STEPS,
  BOSS_PUNCH_STEPS,
  BOSS_SIZE,
  EXPLOSION_STEPS,
  FIRE_WARNING_STEPS,
  FRENZY_STEPS,
  FULL_CHARGE,
  INK_HAND,
  INK_SIZE,
  MAX_LIVES,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  PUNCH_REACH,
  PUNCH_STEPS,
  PUNCH_WARNING_STEPS,
  SUPER_WARNING_STEPS,
  VIEW_WIDTH,
  burningGround,
  clamp,
  isFighting,
  type Barrel,
  type Boss,
  type Explosion,
  type GameState,
  type Player,
} from "../../core/game.ts";
import { TILE, type Fruit, type Level, type Point } from "../../core/level.ts";
import type { MenuOption, PauseMenu, Renderer } from "../../core/ports.ts";
import { drawBreath, drawDragon, drawEmbers, drawFlames, drawGlow } from "./dragon.ts";
import {
  BOSS_SCALE,
  burst,
  circle,
  drawBossFigure,
  drawFigure,
  drawFlyingTurtle,
  drawInk,
  drawInkBall,
  drawMushroom,
  drawStump,
  ellipse,
  legStep,
  rect,
  shape,
  type Ctx,
  type Wood,
} from "./figures.ts";
import type { Texts } from "./texts.ts";

const COLOR = {
  border: "#1b2a49",
  pit: "#3b2a4d",
  leaf: "#2f8f3a",
  stem: "#e9dcc3",
  dark: "#2b2140",
  white: "#ffffff",
  glove: "#e8396b",
  barrel: "#a4602c",
  barrelBand: "#ffd23f",
  blast: "#ff7a2f",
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
  tree: Wood;
  dirt: string;
  dirtSpot: string;
  grass: string;
  /** The forest burns behind the hills, and embers fly. */
  burning?: true;
}

/** One for each level: a day, an evening and a night. */
const PLACES: Place[] = [
  {
    sky: ["#8fd8ff", "#8fd8ff"],
    cloud: "#ffffff",
    hill: "#c3d79a",
    field: "#b2c788",
    tree: { bark: "#6d4d38", shade: "#4c3328", broken: "#c49a66" },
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
    tree: { bark: "#553a5c", shade: "#3a2545", broken: "#b0809a" },
    dirt: "#7d5668",
    dirtSpot: "#664456",
    grass: "#3f9a7c",
  },
  {
    sky: ["#150f2c", "#8a2a22"],
    cloud: "#3a2638",
    hill: "#5b2530",
    field: "#6a2f38",
    tree: { bark: "#2c1d28", shade: "#1a1019", broken: "#b4512c" },
    dirt: "#3f2a34",
    dirtSpot: "#2b1c26",
    grass: "#a59aa4",
    burning: true,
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
/** A player who is safe changes between solid and see-through every this many steps. */
const FLICKER_STEPS = 6;
const FLICKER_ALPHA = 0.3;
/** How far the arm is during a punch: -1 pulled back, 0 at rest, 1 stretched. Stretched early, because a punch hits at once. */
const PUNCH_MOVES = [-1, -1, 0.5, 1, 1, 1, 1, 0.85, 0.65, 0.45, 0.3, 0.15];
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
const BOSS_FLICKER_ALPHA = 0.5;
/** The part around the feet that a figure can fill, also with an arm or an axe stretched out. Before its own scale. */
const PICTURE = { x: -36, y: -38, width: 72, height: 46 };
let pictureCtx: Ctx | undefined;
/** Steps to move an arm of a boss to its next place. */
const ARM_STEPS = 8;
const WARNING_SPEED = 0.15;
/** The sign for a punch is this high above the ground, just over the head. */
const SIGN_HEIGHT: Readonly<Record<Boss["kind"], number>> = { hunter: 58, turtleBoss: 72, oldDragon: 76 };
/** Where the stars turn around the head of a defeated boss: in front of his middle, and above the ground. */
const DIZZY_PLACE: Readonly<Record<Boss["kind"], { ahead: number; up: number }>> = {
  hunter: { ahead: -4, up: 42 },
  turtleBoss: { ahead: 8, up: 34 },
  oldDragon: { ahead: 36, up: 34 },
};
/** Space that a defeated boss needs at each side of his middle. */
const LYING_ROOM: Readonly<Record<Boss["kind"], number>> = { hunter: 38, turtleBoss: 38, oldDragon: 66 };
const DUST_STEPS = 20;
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
const MENU_ROW_STEP = 19;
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
      drawScenery(ctx, place, state.cameraX, viewHeight, state.tick);

      ctx.save();
      ctx.translate(-snap(state.cameraX), 0);
      drawGround(ctx, place, state);
      if (state.level.flag) drawFlag(ctx, state.level.flag);
      if (state.boss?.state === "jumping") drawLandingMark(ctx, state.boss);
      if (state.boss?.kind === "oldDragon" && state.boss.state === "superWarning") drawFireMark(ctx, state.level, state.boss);
      for (const fruit of state.fruits) drawFruit(ctx, fruit, state.tick);
      for (const enemy of state.enemies) {
        if (enemy.kind === "mushroom") drawMushroom(ctx, enemy);
        else drawFlyingTurtle(ctx, enemy, state.tick);
      }
      // After a win nothing moves any more, so the last punch or blast must not stay on screen.
      const won = state.status === "won";
      // Behind the players, so a big blast or the frenzy never hides them.
      for (const explosion of won ? [] : state.explosions) drawExplosion(ctx, explosion);
      if (state.boss) drawBoss(ctx, state.boss, state.cameraX, state.tick);
      if (state.flames) drawFlames(ctx, state.flames, state.tick);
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

function drawScenery(ctx: Ctx, place: Place, cameraX: number, viewHeight: number, tick: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, viewHeight - FIELD_HEIGHT);
  place.sky.forEach((color, i) => sky.addColorStop(i, color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_WIDTH, viewHeight);
  if (place.sun) circle(ctx, place.sun, VIEW_WIDTH * 0.7, viewHeight - FIELD_HEIGHT - 30, 17);
  if (place.burning) drawGlow(ctx, viewHeight);
  const offset = (cameraX * SCENERY_SPEED) % SCENERY_WIDTH;
  for (let x = -offset; x < VIEW_WIDTH + SCENERY_WIDTH; x += SCENERY_WIDTH) {
    circle(ctx, place.hill, x + 40, viewHeight, 76);
    circle(ctx, place.hill, x + 115, viewHeight, 64);
    circle(ctx, place.cloud, x + 70, 34, 9);
    circle(ctx, place.cloud, x + 82, 30, 12);
    circle(ctx, place.cloud, x + 95, 35, 8);
  }
  const fieldY = viewHeight - FIELD_HEIGHT;
  if (place.burning) drawEmbers(ctx, fieldY, tick);
  rect(ctx, place.field, 0, fieldY, VIEW_WIDTH, FIELD_HEIGHT);
  for (let x = -offset; x < VIEW_WIDTH; x += SCENERY_WIDTH) {
    for (const [stumpX, width] of STUMPS) drawStump(ctx, x + stumpX, fieldY + 4, width, place.tree);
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

/** Draws looking right, around the middle of the feet, and mirrors when the player looks left. */
function drawPlayer(ctx: Ctx, player: Player): void {
  const { frenzySteps, punchSteps } = player;
  ctx.save();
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
  const step = player.onGround ? legStep(player.x) : 1;
  const alpha = isSeeThrough(player.safeSteps) ? FLICKER_ALPHA : 1;
  drawFaded(ctx, alpha, (to) => drawFigure(to, player.character, reach, step));
  ctx.restore();
}

function isSeeThrough(safeSteps: number): boolean {
  return Math.floor(safeSteps / FLICKER_STEPS) % 2 === 1;
}

/** A figure has many layers. One finished picture of it can be see-through without showing the layers below. */
function drawFaded(ctx: Ctx, alpha: number, draw: (to: Ctx) => void): void {
  if (alpha === 1) draw(ctx);
  else drawPicture(ctx, takePicture(ctx, draw), alpha);
}

/** Draws on a hidden canvas, as sharp as on the screen. The next picture replaces it. */
function takePicture(ctx: Ctx, draw: (to: Ctx) => void): HTMLCanvasElement {
  pictureCtx ??= document.createElement("canvas").getContext("2d")!;
  const { canvas } = pictureCtx;
  const scale = ctx.getTransform().d;
  // This also clears it.
  canvas.width = Math.ceil(PICTURE.width * scale);
  canvas.height = Math.ceil(PICTURE.height * scale);
  pictureCtx.setTransform(scale, 0, 0, scale, -PICTURE.x * scale, -PICTURE.y * scale);
  draw(pictureCtx);
  return canvas;
}

function drawPicture(ctx: Ctx, picture: HTMLCanvasElement, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(picture, PICTURE.x, PICTURE.y, PICTURE.width, PICTURE.height);
  ctx.restore();
}

/** Draws looking right, around the middle of the feet, and mirrors when he looks left. */
function drawBoss(ctx: Ctx, boss: Boss, cameraX: number, tick: number): void {
  const { kind, state, stepsLeft, landingX, hurtSteps, facing } = boss;
  const feetY = boss.y + BOSS_SIZE[kind].height;
  const defeated = state === "defeated";
  let middleX = boss.x + BOSS_SIZE[kind].width / 2;
  // He needs more room when he lies down, and all of him must be on the screen.
  if (defeated) middleX = clamp(middleX, cameraX + LYING_ROOM[kind], cameraX + VIEW_WIDTH - LYING_ROOM[kind]);
  const axeStuck = state === "resting" && landingX !== undefined;
  const superWarning = kind === "oldDragon" ? FIRE_WARNING_STEPS : SUPER_WARNING_STEPS;
  const warning = state === "punchWarning" ? PUNCH_WARNING_STEPS : superWarning;
  // Quickly into the pose of the warning, and then he holds it.
  const raised = -Math.min(1, (warning - stepsLeft + 1) / ARM_STEPS);
  let punch = 0;
  let superArm = 0;
  if (state === "punchWarning") punch = raised;
  else if (state === "punching") punch = Math.min(1, stepsLeft / (BOSS_PUNCH_STEPS / 2));
  else if (state === "superWarning") superArm = raised;
  else if (state === "jumping") superArm = -1;
  else if (state === "throwing" || state === "burning") superArm = 1;
  else if (axeStuck) superArm = Math.min(1, stepsLeft / ARM_STEPS);

  ctx.save();
  ctx.translate(middleX, feetY);
  ctx.scale(facing * BOSS_SCALE, BOSS_SCALE);
  if (!defeated) {
    const squash = (0.15 * hurtSteps) / BOSS_HURT_STEPS;
    ctx.scale(1 + squash, 1 - squash);
  }
  const step = state === "jumping" ? 1 : state === "walking" ? legStep(boss.x) : 0;
  const mood = defeated ? "dizzy" : state === "resting" && !axeStuck ? "tired" : "fierce";
  const alpha = !defeated && isSeeThrough(boss.safeSteps) ? BOSS_FLICKER_ALPHA : 1;
  const pose = { punch, superArm, step, mood, tick } as const;
  if (state === "burning") drawBreath(ctx, tick);
  drawFaded(ctx, alpha, (to) => (kind === "oldDragon" ? drawDragon(to, pose) : drawBossFigure(to, kind, pose)));
  ctx.restore();

  if (state === "superWarning" && kind === "turtleBoss") {
    drawInkBall(ctx, middleX + facing * INK_HAND.ahead, feetY - INK_HAND.up, (INK_SIZE / 2) * -raised);
  }
  if (hurtSteps > 0 && !defeated) burst(ctx, COLOR.gold, middleX + facing * 9, feetY - 16, 3 + hurtSteps / 4);
  if (defeated) drawDizzyStars(ctx, middleX + facing * DIZZY_PLACE[kind].ahead, feetY - DIZZY_PLACE[kind].up, tick);
  const signY = feetY - SIGN_HEIGHT[kind];
  if (state === "punchWarning") drawWarning(ctx, COLOR.gold, "!", middleX, signY, 7, tick);
  if (state === "superWarning") drawWarning(ctx, COLOR.danger, "!!", middleX, signY - 18, 10, tick);
  if (axeStuck) drawDust(ctx, landingX, feetY, AXE_STUCK_STEPS - stepsLeft);
}

/** Grows and shrinks a little, slowly enough for everybody's eyes. */
function drawWarning(ctx: Ctx, color: string, sign: string, x: number, y: number, radius: number, tick: number): void {
  const size = radius * (1 + 0.1 * Math.sin(tick * WARNING_SPEED));
  circle(ctx, COLOR.dark, x, y, size + 1);
  circle(ctx, color, x, y, size);
  text(ctx, color === COLOR.danger ? COLOR.white : COLOR.dark, sign, x, y + 0.5, size * 1.6);
}

/** A red mark on the ground, and as high as the attack hurts. It gets stronger while the attack comes near. */
function drawDangerousGround(ctx: Ctx, x: number, y: number, width: number, near: number): void {
  ctx.save();
  ctx.globalAlpha = 0.3;
  rect(ctx, COLOR.danger, x, y - TILE, width, TILE);
  ctx.globalAlpha = 0.45 + 0.4 * near;
  rect(ctx, COLOR.danger, x, y, width, 5);
  ctx.restore();
}

/** Exactly the part of the ground that the dragon will burn. */
function drawFireMark(ctx: Ctx, level: Level, boss: Boss): void {
  const { x, width } = burningGround(level, boss);
  drawDangerousGround(ctx, x, boss.groundY + BOSS_SIZE.oldDragon.height, width, 1 - boss.stepsLeft / FIRE_WARNING_STEPS);
}

/** Exactly the part of the ground where the axe will hurt. It gets stronger while he comes down. */
function drawLandingMark(ctx: Ctx, { landingX = 0, groundY, stepsLeft }: Boss): void {
  const near = 1 - stepsLeft / BOSS_JUMP_STEPS;
  const y = groundY + BOSS_SIZE.hunter.height;
  drawDangerousGround(ctx, landingX - AXE_REACH, y, AXE_REACH * 2, near);
  ellipse(ctx, COLOR.shade, landingX, y + 2.5, 4 + 10 * near, 2);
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
  ctx.scale(COPY_SIZE, COPY_SIZE);
  const copy = takePicture(ctx, (to) => drawFigure(to, "rabbit", 1, 1));
  ctx.restore();
  ctx.save();
  for (let i = 1; i < path.length; i++) {
    const age = FRENZY_STEPS - player.frenzySteps - (i - 1) * COPY_EVERY;
    if (age < 0 || age >= COPY_STEPS) continue;
    drawFrenzyCopy(ctx, copy, path[i - 1], path[i], 1 - age / COPY_STEPS);
  }
  ctx.restore();
}

/** One copy that came from the place before: a trail, a smear of fainter copies behind it, and a hit at the fist. */
function drawFrenzyCopy(ctx: Ctx, copy: HTMLCanvasElement, from: Point, to: Point, left: number): void {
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
    ctx.translate(to.x + (from.x - to.x) * behind, to.y + (from.y - to.y) * behind);
    ctx.scale(facing * COPY_SIZE, COPY_SIZE);
    drawPicture(ctx, copy, alpha * left);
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
  ctx.translate(9.5, 20);
  ctx.scale(0.5, 0.5);
  drawFaded(ctx, out ? FLICKER_ALPHA : 1, (to) => drawFigure(to, player.character, 0, 0));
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
  const top = 28;
  const height = isLastLevel ? 72 : 60;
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
