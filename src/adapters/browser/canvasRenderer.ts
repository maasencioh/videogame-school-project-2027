// Draws the game with simple shapes. Everything is in game px; the canvas scales it to the window.
import { ENEMY_SIZE, PLAYER_HEIGHT, PLAYER_WIDTH, VIEW_WIDTH, type GameState, type Player } from "../../core/game.ts";
import { TILE, type Point } from "../../core/level.ts";
import type { Renderer } from "../../core/ports.ts";

type Ctx = CanvasRenderingContext2D;

const COLOR = {
  border: "#1b2a49",
  sky: "#8fd8ff",
  cloud: "#ffffff",
  hill: "#a9e2a0",
  dirt: "#b5763f",
  dirtSpot: "#9a6232",
  grass: "#4fb548",
  coin: "#ffd23f",
  coinEdge: "#d99a00",
  enemy: "#8a4fc9",
  dark: "#2b2140",
  white: "#ffffff",
  fox: "#ff7a2f",
  robot: "#1fa39a",
  robotLight: "#ffe066",
  flag: "#e8396b",
  pole: "#6b5b4b",
  shade: "rgb(27 42 73 / 65%)",
};
const FULL_CIRCLE = Math.PI * 2;
const GRASS_HEIGHT = 4;
/** Hills and clouds repeat after this many px and move slower than the ground. */
const SCENERY_WIDTH = 160;
const SCENERY_SPEED = 0.4;
const COIN_SPIN = 0.08;
/** Legs swap every this many px walked. */
const STRIDE = 6;

export function createCanvasRenderer(canvas: HTMLCanvasElement): Renderer {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the game.");

  return {
    render(state, paused) {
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
      drawScenery(ctx, state.cameraX, viewHeight);

      ctx.save();
      ctx.translate(-snap(state.cameraX), 0);
      drawGround(ctx, state);
      drawFlag(ctx, state.level.flag);
      for (const coin of state.coins) drawCoin(ctx, coin, state.tick);
      for (const enemy of state.enemies) drawEnemy(ctx, enemy);
      state.players.forEach((player, i) => {
        if (!player.waiting) drawPlayer(ctx, player, i === 0 ? drawFox : drawRobot);
      });
      ctx.restore();

      drawScore(ctx, state.score);
      if (state.status === "won") drawMessage(ctx, viewHeight, "You did it!", "Press Enter, + or − to play again");
      else if (paused) drawMessage(ctx, viewHeight, "Paused", "Press Enter, + or − to go on");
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

function drawScenery(ctx: Ctx, cameraX: number, viewHeight: number): void {
  ctx.fillStyle = COLOR.sky;
  ctx.fillRect(0, 0, VIEW_WIDTH, viewHeight);
  const offset = (cameraX * SCENERY_SPEED) % SCENERY_WIDTH;
  for (let x = -offset; x < VIEW_WIDTH + SCENERY_WIDTH; x += SCENERY_WIDTH) {
    circle(ctx, COLOR.hill, x + 40, viewHeight, 62);
    circle(ctx, COLOR.hill, x + 105, viewHeight, 46);
    circle(ctx, COLOR.cloud, x + 70, 34, 9);
    circle(ctx, COLOR.cloud, x + 82, 30, 12);
    circle(ctx, COLOR.cloud, x + 95, 35, 8);
  }
}

function drawGround(ctx: Ctx, { level, cameraX }: GameState): void {
  const firstTile = Math.floor(cameraX / TILE);
  const lastTile = Math.min(level.width - 1, Math.floor((cameraX + VIEW_WIDTH) / TILE));
  for (let ty = 0; ty < level.height; ty++) {
    for (let tx = firstTile; tx <= lastTile; tx++) {
      if (!level.solid(tx, ty)) continue;
      const x = tx * TILE;
      const y = ty * TILE;
      rect(ctx, COLOR.dirt, x, y, TILE, TILE);
      rect(ctx, COLOR.dirtSpot, x + 3, y + 8, 3, 2);
      rect(ctx, COLOR.dirtSpot, x + 10, y + 12, 3, 2);
      if (!level.solid(tx, ty - 1)) rect(ctx, COLOR.grass, x, y, TILE, GRASS_HEIGHT);
    }
  }
}

function drawFlag(ctx: Ctx, { x, y }: Point): void {
  rect(ctx, COLOR.pole, x + 3, y, 2, TILE);
  shape(ctx, COLOR.flag, [x + 5, y], [x + 16, y + 4], [x + 5, y + 9]);
}

function drawCoin(ctx: Ctx, { x, y }: Point, tick: number): void {
  const width = 1.5 + 3 * Math.abs(Math.cos(tick * COIN_SPIN));
  ellipse(ctx, COLOR.coinEdge, x + TILE / 2, y + TILE / 2, width + 1, 6);
  ellipse(ctx, COLOR.coin, x + TILE / 2, y + TILE / 2, width, 5);
}

function drawEnemy(ctx: Ctx, { x, y, vx }: Point & { vx: number }): void {
  ctx.save();
  ctx.translate(x + ENEMY_SIZE / 2, y);
  const step = legStep(x);
  rect(ctx, COLOR.dark, -5 + step, 11, 4, 3);
  rect(ctx, COLOR.dark, 1 - step, 11, 4, 3);
  ellipse(ctx, COLOR.enemy, 0, 7, 7, 6);
  const look = vx < 0 ? -1 : 1;
  for (const eye of [-3, 3]) {
    circle(ctx, COLOR.white, eye, 6, 2.2);
    circle(ctx, COLOR.dark, eye + look, 6, 1.1);
  }
  ctx.restore();
}

/** Draws looking right, around the middle of the feet, and mirrors when the player looks left. */
function drawPlayer(ctx: Ctx, player: Player, drawBody: (ctx: Ctx) => void): void {
  ctx.save();
  ctx.translate(player.x + PLAYER_WIDTH / 2, player.y + PLAYER_HEIGHT);
  ctx.scale(player.facing, 1);
  const step = player.onGround ? legStep(player.x) : 1;
  rect(ctx, COLOR.dark, -4 - step, -3, 3, 3);
  rect(ctx, COLOR.dark, 1 + step, -3, 3, 3);
  drawBody(ctx);
  ctx.restore();
}

/** Player 1: a round fox with pointy ears. */
function drawFox(ctx: Ctx): void {
  shape(ctx, COLOR.fox, [-5, -8], [-5, -15], [0, -11]);
  shape(ctx, COLOR.fox, [5, -8], [5, -15], [0, -11]);
  ellipse(ctx, COLOR.fox, 0, -7, 6, 5.5);
  ellipse(ctx, COLOR.white, 2, -4.5, 3.5, 2.5);
  circle(ctx, COLOR.dark, 0, -8, 1);
  circle(ctx, COLOR.dark, 4, -8, 1);
}

/** Player 2: a square robot with an antenna. */
function drawRobot(ctx: Ctx): void {
  rect(ctx, COLOR.dark, -0.5, -15, 1, 3);
  circle(ctx, COLOR.robotLight, 0, -15, 1.5);
  rect(ctx, COLOR.robot, -6, -12, 12, 10);
  rect(ctx, COLOR.dark, -3, -10, 8, 4);
  rect(ctx, COLOR.robotLight, -1, -9, 2, 2);
  rect(ctx, COLOR.robotLight, 2, -9, 2, 2);
}

function drawScore(ctx: Ctx, score: number): void {
  drawCoin(ctx, { x: 4, y: 4 }, 0);
  ctx.fillStyle = COLOR.dark;
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`× ${score}`, 21, 12.5);
}

function drawMessage(ctx: Ctx, viewHeight: number, title: string, hint: string): void {
  rect(ctx, COLOR.shade, 0, 0, VIEW_WIDTH, viewHeight);
  ctx.fillStyle = COLOR.white;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 28px system-ui, sans-serif";
  ctx.fillText(title, VIEW_WIDTH / 2, viewHeight / 2 - 12);
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.fillText(hint, VIEW_WIDTH / 2, viewHeight / 2 + 16);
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

function shape(ctx: Ctx, color: string, ...points: [number, number][]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.fill();
}
