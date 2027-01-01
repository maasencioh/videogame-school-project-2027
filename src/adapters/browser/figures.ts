// How everybody looks: the players, the enemies, the first two bosses, the ink and the broken trees.
// Everything looks right, around the middle of the feet, in small units: 1 px for the players and enemies, BOSS_SCALE px for
// the bosses. canvasRenderer.ts decides who stands where and in which pose.
import {
  BOSS_PUNCH_REACH,
  BOSS_SIZE,
  ENEMY_SIZE,
  INK_MONSTER_STEPS,
  INK_PUDDLE_STEPS,
  INK_SIZE,
  PLAYER_WIDTH,
  PUNCH_REACH,
  type Boss,
  type Enemy,
  type Ink,
  type Player,
} from "../../core/game.ts";

export type Ctx = CanvasRenderingContext2D;

export const COLOR = {
  line: "#1c1230",
  tooth: "#fffdf0",
  tongue: "#ff7f96",
  sweat: "#c9f1ff",
  mouth: "#5a0f22",
  eye: "#ffe45c",
  fur: "#eadcc6",
  furShade: "#b99f84",
  furPink: "#b8687c",
  scarf: "#1fa39a",
  scarfShade: "#137a75",
  glove: "#e0274f",
  gloveLight: "#ff6f8e",
  wine: "#8c1c38",
  wineLight: "#b93452",
  wineRim: "#ffb8a4",
  hide: "#b3abb5",
  hideShade: "#7d7484",
  hideDark: "#4b4254",
  gold: "#ffc72e",
  goldShade: "#c98a10",
  scar: "#ffc2ae",
  coat: "#6a4630",
  coatLine: "#3a2319",
  coatLight: "#8d6242",
  skin: "#e0aa80",
  skinShade: "#b57a55",
  beard: "#4c2717",
  beardLight: "#7b4527",
  hat: "#2c5a42",
  hatShade: "#183627",
  leather: "#3a2733",
  steel: "#dfe6ee",
  iron: "#454a5c",
  ironLight: "#747b92",
  ironDark: "#2c2f3e",
  scale: "#4f9a62",
  scaleLight: "#86c97c",
  scaleShade: "#2d6444",
  plate: "#d5cf9a",
  rock: "#7a4a34",
  rockLight: "#a9714f",
  hair: "#1f5fff",
  hairLight: "#74b3ff",
  hairDark: "#123a9e",
  bone: "#efe8d2",
  fire: "#ff6a1f",
  fireLight: "#ffd23f",
  cap: "#2b3f9c",
  capDark: "#1b2766",
  capSpot: "#7fa0f0",
  stem: "#cfd0a8",
  stemShade: "#98a07c",
  shell: "#6a35a8",
  shellLight: "#9a66d8",
  spike: "#d9c9f2",
  turtle: "#d39a35",
  turtleShade: "#96651c",
  wing: "#cfd3e6",
  wingShade: "#8087a8",
  feather: "#ff3b4e",
  ink: "#2c2070",
  inkLight: "#5b4bc4",
  inkEdge: "#b9b0ff",
  inkMouth: "#3fd9d0",
  inkEye: "#e4ff6b",
  fireEdge: "#a82a12",
};

const FULL_CIRCLE = Math.PI * 2;
/** Bosses are drawn in the same small units as the players, and then this much bigger. */
export const BOSS_SCALE = 2;
const WING_FLAP = 0.3;
/** Legs swap every this many px walked. */
const STRIDE = 6;
/** How much the body leans with the arm, in px per px of height. */
const LEAN = 0.12;
/** The ink monster grows and shrinks in this time. */
const GROW_STEPS = 12;
/** Size of a fist that hits. At rest the hands are smaller. */
const FIST_RADIUS = 4;
const BOSS_FIST_RADIUS = 3.2;
/** Here the front of the fist is about PUNCH_REACH away from the player. The lean adds the last px. */
const OUT_X = PLAYER_WIDTH / 2 + PUNCH_REACH - FIST_RADIUS - 1;
/** The same for the bosses. From the middle, both reach equally far. */
const BOSS_OUT_X = (BOSS_SIZE.hunter.width / 2 + BOSS_PUNCH_REACH.hunter) / BOSS_SCALE - BOSS_FIST_RADIUS - 1;

type Spot = readonly [number, number];
interface ArmPose {
  elbow: Spot;
  hand: Spot;
}

/** Everybody punches with the back arm, across the body. The front arm stays near the chest, or does the super attack. */
export interface Arm {
  shoulder: Spot;
  rest: ArmPose;
  /** Pulled back before a punch, or up in the air before a super attack. */
  back: ArmPose;
  out: ArmPose;
  width: number;
  color: string;
  edge: string;
  handRadius: number;
  /** Size of the hand when it hits. */
  fistRadius: number;
}

interface Hand {
  x: number;
  y: number;
  radius: number;
}

/** The same shapes are needed in every frame, so each one is built only once. */
const builtShapes = new Map<string, Path2D>();
export function build(path: string): Path2D {
  let shape = builtShapes.get(path);
  if (!shape) {
    shape = new Path2D(path);
    builtShapes.set(path, shape);
  }
  return shape;
}

/**
 * A shape with a dark line around it. Path has the letters of SVG: M to start, L a line, Q and C a curve, Z to close.
 * Only for paths that do not change from frame to frame: every new one stays in memory.
 */
export function paint(ctx: Ctx, color: string, path: string, line = 0.7, edge = COLOR.line): void {
  const shape = build(path);
  if (line) {
    ctx.lineJoin = "round";
    ctx.strokeStyle = edge;
    ctx.lineWidth = line * 2;
    ctx.stroke(shape);
  }
  ctx.fillStyle = color;
  ctx.fill(shape);
}

export function stroke(ctx: Ctx, color: string, width: number, path: string): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(build(path));
}

/** An arm from shoulder to hand. Returns where the hand is, so the caller can draw a fist or a glove there. */
export function limb(ctx: Ctx, arm: Arm, reach: number, line = COLOR.line, lineWidth = 0.7): Hand {
  const { shoulder, rest, width } = arm;
  const target = reach < 0 ? arm.back : arm.out;
  const amount = Math.abs(reach);
  const x = mix(rest.hand[0], target.hand[0], amount);
  const y = mix(rest.hand[1], target.hand[1], amount);
  const elbowX = mix(rest.elbow[0], target.elbow[0], amount);
  const elbowY = mix(rest.elbow[1], target.elbow[1], amount);
  ctx.lineCap = "round";
  for (const [color, lineSize, shift] of [
    [line, width + lineWidth * 2, 0],
    [arm.edge, width, 0],
    // The light falls on the upper side.
    [arm.color, width * 0.68, -0.3],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineSize;
    ctx.beginPath();
    ctx.moveTo(shoulder[0] + shift, shoulder[1] + shift);
    ctx.quadraticCurveTo(elbowX + shift, elbowY + shift, x + shift, y + shift);
    ctx.stroke();
  }
  // The hand grows into a fist on its way out.
  return { x, y, radius: arm.handRadius + (arm.fistRadius - arm.handRadius) * Math.max(reach, -reach / 2) };
}

/** Draws something of size 1 at this hand, with a line that is always equally wide. Turn is where the knuckles point. */
function atHand(ctx: Ctx, { x, y, radius }: Hand, turn: number, draw: (line: number) => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(radius, radius);
  draw(0.7 / radius);
  ctx.restore();
}

/** A big boxing glove with a thumb and a white cuff. */
function drawGlove(ctx: Ctx, hand: Hand, turn: number): void {
  atHand(ctx, hand, turn, (line) => {
    paint(ctx, COLOR.tooth, "M-1.35 -.62 L-.7 -.72 L-.7 .72 L-1.35 .62Z", line);
    paint(ctx, COLOR.glove, "M-.85 -.7 Q-.2 -1.1 .5 -.95 Q1.15 -.75 1.1 0 Q1.1 .85 .3 .95 Q-.5 1 -.85 .7Z", line);
    paint(ctx, COLOR.glove, "M-.6 -.55 Q-.2 -1.35 .45 -1 Q.6 -.6 .1 -.45Z", line * 0.6);
    ellipse(ctx, COLOR.gloveLight, 0.55, -0.1, 0.18, 0.42);
  });
}

/** A bare fist with knuckles, or with claws. */
export function drawFist(ctx: Ctx, color: string, shade: string, hand: Hand, turn: number, claws = false): void {
  atHand(ctx, hand, turn, (line) => {
    if (claws) for (const y of [-0.6, 0, 0.6]) paint(ctx, COLOR.tooth, `M.6 ${y - 0.3} L1.9 ${y + 0.15} L.6 ${y + 0.3}Z`, line * 0.7);
    paint(ctx, color, "M-.95 -.75 L.5 -1 Q1.1 -.85 1.05 -.1 L1 .7 Q.7 1 0 1 L-.9 .8Z", line);
    stroke(ctx, shade, 0.17, "M.35 -.45 L1 -.42 M.35 .05 L1 .05 M.35 .5 L.95 .5");
  });
}

/** A leather band with steel spikes, just behind the hand. */
function drawWristband(ctx: Ctx, hand: Hand, turn: number): void {
  atHand(ctx, hand, turn, (line) => {
    for (const side of [-1, 1]) paint(ctx, COLOR.steel, `M-1.95 ${side * 0.8} L-1.6 ${side * 1.65} L-1.25 ${side * 0.8}Z`, line * 0.8);
    paint(ctx, COLOR.leather, "M-2.15 -.95 L-1.05 -.95 L-1.05 .95 L-2.15 .95Z", line * 0.8);
    circle(ctx, COLOR.steel, -1.6, -0.35, 0.24);
    circle(ctx, COLOR.steel, -1.6, 0.4, 0.24);
  });
}

/** A slanted eye: its inner corner is low, so the look is angry. */
export function drawEye(ctx: Ctx, path: string, pupilX: number, pupilY: number, color = COLOR.tooth, size = 0.5): void {
  paint(ctx, color, path, 0.35);
  ellipse(ctx, COLOR.line, pupilX, pupilY, size, size * 1.15);
}

// --- players ---
/** Reach says where the punching arm is: -1 pulled back, 0 at rest, 1 stretched. */
export function drawFigure(ctx: Ctx, character: Player["character"], reach: number, step: number): void {
  const isRabbit = character === "rabbit";
  if (isRabbit) drawRabbitLegs(ctx, step);
  else drawGorillaLegs(ctx, step);
  ctx.save();
  ctx.transform(1, 0, -LEAN * reach, 1, 0, 0);
  if (isRabbit) drawRabbit(ctx, reach);
  else drawGorilla(ctx, reach);
  ctx.restore();
}

// --- rabbit ---
const RABBIT_BACK: Arm = {
  shoulder: [-2.6, -6.9],
  rest: { elbow: [-6.6, -3.4], hand: [-7, -7.6] },
  back: { elbow: [-8, -4], hand: [-8.5, -8.5] },
  out: { elbow: [8, -5.6], hand: [OUT_X, -7] },
  width: 2.5,
  color: COLOR.fur,
  edge: COLOR.furShade,
  handRadius: 2.6,
  fistRadius: FIST_RADIUS,
};
const RABBIT_FRONT: Arm = {
  ...RABBIT_BACK,
  shoulder: [2.6, -6.6],
  rest: { elbow: [6.4, -3], hand: [8.6, -7.4] },
  back: { elbow: [6.4, -3], hand: [9, -8] },
  out: { elbow: [4.5, -2], hand: [6.6, -4] },
  fistRadius: 2.4,
};

function drawRabbitLegs(ctx: Ctx, step: number): void {
  for (const [hip, foot] of [[-1.6, -4 - step], [1.6, 2.6 + step]]) {
    stroke(ctx, COLOR.line, 3.6, `M${hip} -3.6 L${foot} -1.6`);
    stroke(ctx, COLOR.furShade, 2.2, `M${hip} -3.6 L${foot} -1.6`);
    paint(ctx, COLOR.fur, `M${foot - 1.6} -.1 Q${foot - 1.8} -2 ${foot} -2.1 L${foot + 2.4} -1.5 Q${foot + 3.2} -.9 ${foot + 2.8} -.1Z`, 0.6);
  }
}

function drawRabbit(ctx: Ctx, reach: number): void {
  // The ends of the scarf fly behind him.
  paint(ctx, COLOR.scarfShade, "M-2 -8.4 Q-6 -7.2 -9 -5.4 L-8 -4.6 L-11.5 -3.4 L-10.6 -5 L-13 -5.4 Q-8 -9.8 -2 -9Z", 0.5);
  paint(ctx, COLOR.scarf, "M-2 -7.8 Q-7 -11.4 -11 -9.6 L-10.4 -10.8 L-14.6 -11.6 L-12 -12.8 L-13.4 -14.4 Q-7 -14.6 -2 -9.8Z", 0.5);
  // The ears point back like those of an angry animal. One is torn.
  paint(ctx, COLOR.furShade, "M1.2 -15 Q-.4 -19.4 .6 -23 L1.9 -21.3 L2.6 -23.6 L3.3 -20.6 L2.5 -19.4 L4.9 -19 Q5 -16.6 4 -14.6Z");
  paint(ctx, COLOR.furPink, "M2 -15.4 Q1.2 -18.6 1.7 -20.3 L2.5 -20.2 L1.9 -18.6 L3.6 -17.6 L3.2 -15.2Z", 0);
  paint(ctx, COLOR.fur, "M1.2 -14.9 Q-.2 -20.4 -5.8 -23.6 Q-6.4 -18.4 -2.4 -14Z");
  paint(ctx, COLOR.furPink, "M-.2 -15.2 Q-1.4 -19 -4.7 -21.6 Q-4.6 -18 -1.8 -14.9Z", 0);
  paint(ctx, COLOR.furShade, "M-3 -5.4 L-6 -5.2 L-5 -4 L-6.2 -2.8 L-3 -3Z", 0.5);
  if (reach <= 0) drawGlove(ctx, limb(ctx, RABBIT_BACK, reach), -0.9);
  // Broad chest, small waist.
  paint(ctx, COLOR.fur, "M-4 -8.4 L3.8 -8.4 Q5 -6.2 2.9 -2.8 L-2.8 -2.8 Q-5 -5.6 -4 -8.4Z");
  paint(ctx, COLOR.furShade, "M-3 -2.8 Q-5 -5.6 -4 -8.2 L-2.6 -7 Q-2.8 -4.6 -1.6 -2.8Z", 0);
  stroke(ctx, COLOR.furShade, 0.45, "M1 -6 L1 -3.2 M-.8 -4.6 L2.8 -4.6");
  // Head, with sharp tufts at the cheek.
  paint(ctx, COLOR.fur, "M-3 -13 Q-2 -16.2 1.4 -16.2 Q5 -16.2 5.8 -13 Q7.6 -12 7.3 -10.3 Q6.6 -8 3.6 -7.7 L.6 -7.8 L-1.4 -7.6 L-1.7 -8.8 L-4.2 -8.6 L-3.4 -10.2 L-5.2 -11 L-3.3 -11.8Z");
  paint(ctx, COLOR.furShade, "M-3.2 -9 L-4 -8.8 L-3.2 -10.2 L-4.8 -11 L-3.2 -11.6 L-2.8 -12.6 Q-2.4 -9.6 .8 -8 L-1.2 -7.8 L-1.5 -9Z", 0);
  // Growling: two big front teeth over a dark mouth.
  paint(ctx, COLOR.mouth, "M.5 -10.4 Q3.6 -9.8 7 -10.7 Q6.6 -8.2 4 -8 Q1.4 -8 .5 -10.4Z", 0.35);
  paint(ctx, COLOR.tooth, "M2.9 -10 L4.2 -10.1 L4 -8.4 L3.2 -8.4Z M4.5 -10.1 L5.8 -10.4 L5.3 -8.6 L4.7 -8.4Z M1.1 -10.2 L2.4 -10 L2 -8.8Z M5.9 -10.4 L6.8 -10.6 L6.2 -9.2Z", 0);
  paint(ctx, COLOR.furPink, "M5.3 -11.7 L7.5 -11.8 L6.7 -10.7Z", 0.3);
  drawEye(ctx, "M-.9 -14 L3.3 -12.5 L2.6 -11.2 Q.2 -11 -.9 -14Z", 2.1, -12, COLOR.tooth, 0.42);
  drawEye(ctx, "M7 -14.4 L4.5 -12.9 L4.8 -12 Q6.7 -12 7 -14.4Z", 5.3, -12.7, COLOR.tooth, 0.38);
  paint(ctx, COLOR.line, "M-1.8 -15.3 L-1 -15.6 L3.7 -13.4 L3.3 -12.3 L-1.2 -13.9Z M7.4 -15.9 L7.5 -14.3 L4.5 -12.5 L4.2 -13.5Z", 0);
  // The scarf around the neck, over the chin.
  paint(ctx, COLOR.scarf, "M-4 -8.9 Q.6 -6.9 5 -8.4 L4.7 -6.5 Q.4 -5 -3.8 -6.6Z", 0.5);
  stroke(ctx, COLOR.scarfShade, 0.5, "M-2.8 -7.2 Q.6 -6 3.8 -7");
  drawGlove(ctx, limb(ctx, RABBIT_FRONT, reach), reach > 0 ? -0.6 : -0.9);
  if (reach > 0) drawGlove(ctx, limb(ctx, RABBIT_BACK, reach), 0);
}

// --- gorilla ---
const GORILLA_BACK: Arm = {
  shoulder: [-6.8, -8.8],
  rest: { elbow: [-13, -8.4], hand: [-10.4, -2.8] },
  back: { elbow: [-15, -7], hand: [-11.5, -11] },
  out: { elbow: [5, -6], hand: [OUT_X, -5.8] },
  width: 5,
  color: COLOR.wineLight,
  edge: COLOR.wine,
  handRadius: 2.9,
  fistRadius: FIST_RADIUS,
};
const GORILLA_FRONT: Arm = {
  ...GORILLA_BACK,
  shoulder: [7.4, -8.4],
  rest: { elbow: [13.4, -3], hand: [14, -7] },
  back: { elbow: [13.4, -3], hand: [14, -7.8] },
  out: { elbow: [11, -6], hand: [8, -3.6] },
  fistRadius: 2.9,
};

function drawGorillaLegs(ctx: Ctx, step: number): void {
  for (const x of [-4 - step, 3.4 + step]) {
    paint(ctx, COLOR.wine, `M${x - 2.2} -4.4 L${x + 2.2} -4.4 L${x + 2.4} -1 L${x - 2.5} -1Z`);
    paint(ctx, COLOR.hide, `M${x - 2.6} 0 L${x - 2.4} -1.5 L${x + 2.4} -1.7 Q${x + 3.8} -1 ${x + 3.4} 0Z`, 0.6);
  }
}

function drawGorilla(ctx: Ctx, reach: number): void {
  // A light line around the wine red, or he gets lost in front of the pits and the panel.
  const body = "M-9 -10.6 Q-8.8 -15.4 -3.6 -15.6 L4.6 -15.2 Q8.8 -14.4 8.8 -10.6 Q8.2 -6.4 5.2 -3 L-5.2 -3 Q-8.4 -6.4 -9 -10.6Z";
  // The top of the head is at the back, and the forehead goes down flat to the brow.
  const head = "M-3.4 -13.4 L-5.4 -14.6 L-4 -16 L-6 -18.6 L-4 -19.2 L-5.4 -22.6 L-2.8 -22.4 L-3 -26 L-.2 -24.4 L1.4 -26.4 L2.8 -23.8 L5.4 -24.6 L5.8 -22.2 Q8.4 -21.4 9.6 -19.4 L9.6 -13 Q5 -10.4 1 -11.4 L-1.2 -9.6 L-1.6 -11.6 L-4.8 -11Z";
  paint(ctx, COLOR.wine, body, 1.1, COLOR.wineRim);
  paint(ctx, COLOR.wine, head, 1.1, COLOR.wineRim);
  for (const arm of [GORILLA_BACK, GORILLA_FRONT]) limb(ctx, arm, reach, COLOR.wineRim, 1.3);
  if (reach <= 0) drawFist(ctx, COLOR.hide, COLOR.hideShade, limb(ctx, GORILLA_BACK, reach), reach < 0 ? -0.4 : 1.2);
  paint(ctx, COLOR.wine, body, 0.5);
  paint(ctx, COLOR.wineLight, "M-8 -11.4 Q-7.8 -14.6 -3.6 -14.8 L-1 -14.4 Q-5.4 -13.6 -8 -11.4Z", 0);
  paint(ctx, COLOR.hide, "M-4.4 -10.4 Q1 -11.6 6.6 -10 Q6.6 -6.8 4 -3.8 L-1.8 -3.8 Q-4.4 -7 -4.4 -10.4Z", 0.4);
  stroke(ctx, COLOR.hideShade, 0.6, "M1.2 -8.6 L1.2 -4 M-3.8 -7.4 Q-1 -6.4 1.2 -7.6 Q3.6 -6.4 6 -7.2 M-2 -5.4 L4.4 -5.4");
  // The gold scarf flies over the back shoulder.
  paint(ctx, COLOR.goldShade, "M-4 -12 Q-8 -12.6 -12 -10.6 L-11.6 -12 L-15.6 -12.4 L-13 -14 Q-8 -16.4 -3.4 -14Z", 0.5);
  paint(ctx, COLOR.gold, "M-3 -12.4 Q-8 -17 -12.6 -15.6 L-11.8 -17 L-16 -18.4 L-13.2 -19.4 L-14.2 -21 Q-7 -20.6 -2 -14.4Z", 0.5);
  paint(ctx, COLOR.wine, head, 0.5);
  paint(ctx, COLOR.wineLight, "M-3.4 -18.6 L-3.2 -21.4 L-1.6 -21.6 L-1.6 -23.8 L.2 -23.2 L1.4 -24.4 L2.2 -22.8 Q-1 -21.6 -1.6 -18.8Z", 0);
  ellipse(ctx, COLOR.line, -1.4, -16.6, 1.7, 2.1);
  ellipse(ctx, COLOR.hide, -1.4, -16.6, 1.2, 1.6);
  ellipse(ctx, COLOR.hideDark, -1.2, -16.5, 0.6, 0.9);
  // A dark face with a big pale muzzle.
  paint(ctx, COLOR.hideDark, "M.6 -20 L10.8 -20 L10.8 -16 L9.8 -13 L1.8 -13 L.6 -16.4Z", 0.4);
  paint(ctx, COLOR.hide, "M1 -13.6 Q1.4 -16 4 -16.2 L8.4 -16.2 Q11.6 -15.8 11.8 -13.2 Q11.4 -10.2 7.4 -10 Q1.6 -9.8 1 -13.6Z", 0.4);
  drawEye(ctx, "M1.5 -19.2 L5.1 -17.6 L4.7 -16.3 Q2.4 -16.2 1.5 -19.2Z", 3.9, -17.1, COLOR.eye, 0.42);
  drawEye(ctx, "M10.2 -19.2 L6.7 -17.6 L7 -16.4 Q9.4 -16.4 10.2 -19.2Z", 7.9, -17.1, COLOR.eye, 0.4);
  // The heavy brow hangs over both eyes.
  paint(ctx, COLOR.hideDark, "M.2 -20 Q2.6 -21.4 6 -19.4 Q9 -21.2 11.4 -19.8 L11.2 -18.4 L6 -16.7 L.8 -18.4Z", 0.4);
  stroke(ctx, COLOR.hideShade, 0.5, "M1.4 -19.7 Q3.2 -20.2 5 -19 M7.2 -19 Q9 -20.1 10.5 -19.5");
  // Fur falls over the forehead.
  paint(ctx, COLOR.wine, "M-.8 -19.4 L0 -22.4 L9 -21.8 L10 -19.9 L8.4 -20.8 L7.4 -19.6 L6.2 -21 L4.8 -19.8 L3.6 -21.2 L2 -19.8 L1 -20.6Z", 0);
  paint(ctx, COLOR.hideDark, "M4.4 -16.4 L8 -16.4 L8.8 -14.8 Q6.2 -13.9 3.6 -14.8Z", 0);
  ellipse(ctx, COLOR.line, 5.2, -15.1, 0.55, 0.4);
  ellipse(ctx, COLOR.line, 7.2, -15.1, 0.55, 0.4);
  paint(ctx, COLOR.mouth, "M1.9 -13.8 Q6 -12.8 11 -13.9 Q10.4 -10.7 6.6 -10.7 Q2.6 -10.7 1.9 -13.8Z", 0.35);
  paint(ctx, COLOR.tooth, "M2.5 -13.6 L4.5 -13.3 L3.9 -10.4Z M8.4 -13.3 L10.4 -13.7 L9.5 -10.5Z M4.8 -13.3 L8.1 -13.3 L8 -12.7 L4.9 -12.7Z M4.8 -10.8 L5.4 -12.3 L6 -10.7Z M6.7 -10.7 L7.3 -12.3 L7.9 -10.8Z", 0);
  stroke(ctx, COLOR.scar, 0.6, "M1.4 -23 L3 -19 M3.9 -15.9 L4.1 -15 M.9 -21 L3.4 -22 M1.7 -19.5 L4 -20.3");
  paint(ctx, COLOR.gold, "M-4.8 -12.6 Q-.4 -9.2 3.6 -9.4 Q8 -9.4 10.2 -11.4 L9.4 -8.8 Q6 -6.9 2.6 -7.1 Q-2.6 -7.6 -5.8 -10.8Z", 0.5);
  stroke(ctx, COLOR.goldShade, 0.5, "M-3.6 -10.8 Q-.4 -8.4 3.2 -8.3 Q6.4 -8.3 8.2 -9.3");
  drawFist(ctx, COLOR.hide, COLOR.hideShade, limb(ctx, GORILLA_FRONT, reach), reach > 0 ? -0.4 : -0.9);
  if (reach > 0) drawFist(ctx, COLOR.hide, COLOR.hideShade, limb(ctx, GORILLA_BACK, reach), 0);
}

// --- both bosses ---
/** Tired is the time after an attack: a good moment to hit him. Dizzy is defeated. */
type Mood = "fierce" | "tired" | "dizzy";

export interface BossPose {
  /** -1 pulled back, 0 at rest, 1 stretched. */
  punch: number;
  superArm: number;
  step: number;
  mood: Mood;
  tick: number;
}

// --- hunter ---
const HUNTER_BACK: Arm = {
  shoulder: [-5.2, -9],
  rest: { elbow: [-9.4, -7.4], hand: [-8, -3.6] },
  back: { elbow: [-12.5, -6], hand: [-8.5, -10.5] },
  out: { elbow: [5, -7.5], hand: [BOSS_OUT_X, -6.4] },
  width: 3.6,
  color: COLOR.coatLight,
  edge: COLOR.coat,
  handRadius: 1.9,
  fistRadius: BOSS_FIST_RADIUS,
};
const HUNTER_AXE: Arm = {
  ...HUNTER_BACK,
  shoulder: [5.2, -9],
  rest: { elbow: [9, -7], hand: [9, -4.6] },
  back: { elbow: [10.5, -12], hand: [6.6, -17.5] },
  out: { elbow: [10, -9], hand: [11, -4.5] },
  fistRadius: 1.9,
};

/** How far the axe is turned in each pose of that arm. */
const AXE_ANGLES = { back: -0.7, rest: 0.15, out: 1.95 };

function drawAxe(ctx: Ctx, x: number, y: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  paint(ctx, COLOR.beardLight, "M-.5 3.4 L-.6 -11.6 L.6 -11.6 L.6 3.4Z", 0.5);
  // A long blade with pieces broken out of its edge.
  paint(ctx, COLOR.ironLight, "M-1.6 -11.2 L1 -11.2 L5.4 -14 L6.2 -12 L5.2 -11.2 L6.7 -10 L6.8 -8.2 L5.5 -7.6 L6.6 -6.6 L5.4 -3.4 L1 -6.6 L-1.6 -6.6Z", 0.6);
  paint(ctx, COLOR.steel, "M5.4 -14 L6.2 -12 L5.2 -11.2 L6.7 -10 L6.8 -8.2 L5.5 -7.6 L6.6 -6.6 L5.4 -3.4 L4.2 -5 Q5.6 -8.6 4.2 -12.8Z", 0);
  ctx.restore();
}

function drawHunterLegs(ctx: Ctx, step: number): void {
  for (const x of [-3.2 - step, 3 + step]) paint(ctx, COLOR.leather, `M${x - 1.7} -3.6 L${x + 1.6} -3.6 L${x + 1.7} -1.6 L${x + 3} -1 L${x + 3} 0 L${x - 1.9} 0Z`, 0.5);
}

function drawHunter(ctx: Ctx, punch: number, superArm: number, dizzy: boolean): void {
  const back = () => drawFist(ctx, COLOR.skin, COLOR.skinShade, limb(ctx, HUNTER_BACK, punch), punch > 0 ? 0 : punch < 0 ? -0.4 : 1.2);
  if (punch <= 0) back();
  // A long torn coat with checks.
  paint(ctx, COLOR.coat, "M-7 -8.6 Q-6.6 -11.2 -3.4 -11.4 L4 -11.4 Q7 -11 7 -8.6 L6.2 -5 L6.8 -1.8 L4.8 -2.9 L3.4 -1.4 L1.6 -2.8 L0 -1.5 L-1.8 -2.8 L-3.6 -1.3 L-4.8 -2.8 L-6.8 -1.8 L-6.2 -5Z", 0.6);
  stroke(ctx, COLOR.coatLine, 0.5, "M-4 -10.8 L-4.4 -3.4 M-1 -11 L-1 -3 M2.4 -11 L2.6 -3 M5 -10.6 L5.2 -3.6 M-6.4 -8.4 L6.4 -8.4 M-5.8 -3.8 L5.8 -3.8");
  paint(ctx, COLOR.leather, "M-6.2 -6.2 L6.2 -6.2 L6.2 -4.7 L-6.2 -4.7Z", 0.3);
  paint(ctx, COLOR.steel, "M.2 -6.6 L2.8 -6.6 L2.8 -4.3 L.2 -4.3Z", 0.35);
  paint(ctx, COLOR.skin, "M-3.2 -15.8 L5 -15.8 L5.4 -12 L3 -9.6 L-1 -9.8 L-3.4 -12Z", 0.5);
  paint(ctx, COLOR.beard, "M-3.6 -15 L-4.6 -11.6 L-3.4 -11.2 L-4 -8.6 L-2.2 -9 L-1.8 -6.6 L-.2 -7.8 L1.3 -5.2 L2.5 -7.6 L4.4 -6.4 L4.5 -8.8 L6.2 -8.8 L5.5 -11.2 L6.6 -11.8 L5.4 -15 Q5 -12.6 1.3 -12.6 Q-2.4 -12.6 -3.6 -15Z", 0.5);
  stroke(ctx, COLOR.beardLight, 0.45, "M-2.6 -10.8 L-2.3 -9.8 M0 -9 L.3 -7.6 M2.6 -9 L2.4 -8.2 M4.4 -10.6 L4.6 -9.6");
  paint(ctx, COLOR.mouth, "M-1.2 -11.5 Q1.6 -12.2 4.5 -11.5 L3.9 -9.9 Q1.6 -9.3 -.6 -9.9Z", 0.3);
  paint(ctx, COLOR.tooth, "M-.9 -11.4 Q1.6 -12 4.3 -11.4 L4.1 -10.7 L-.7 -10.7Z", 0);
  stroke(ctx, COLOR.mouth, 0.25, "M.3 -11.7 L.3 -10.7 M1.6 -11.8 L1.6 -10.7 M2.9 -11.7 L2.9 -10.7");
  if (!dizzy) {
    drawEye(ctx, "M-2.3 -15.2 L1.1 -14.2 L.8 -13.2 Q-1.6 -13 -2.3 -15.2Z", 0, -13.9, COLOR.tooth, 0.45);
    drawEye(ctx, "M5.1 -15.2 L2.9 -14.2 L3.1 -13.3 Q4.8 -13.2 5.1 -15.2Z", 3.6, -13.9, COLOR.tooth, 0.42);
  }
  paint(ctx, COLOR.skinShade, "M1.5 -14.6 L2.5 -14.6 L3.7 -12.6 Q2.4 -11.6 1 -12.4Z", 0.3);
  // Eyebrows like two brushes.
  paint(ctx, COLOR.beard, "M-3.5 -17.2 L-2.3 -16.6 L-1.8 -17.2 L-.6 -16.1 L1.8 -15 L1.4 -13.8 L-2.8 -15.1Z M6 -17 L5 -16.6 L4.4 -17 L2.4 -15 L2.7 -13.9 L5.9 -15.2Z", 0.25);
  if (dizzy) {
    for (const x of [-1, 4]) ellipse(ctx, COLOR.tooth, x, -14.3, 1.5, 1.4);
    stroke(ctx, COLOR.line, 0.5, "M-1.8 -15.1 L-.2 -13.5 M-.2 -15.1 L-1.8 -13.5 M3.2 -15.1 L4.8 -13.5 M4.8 -15.1 L3.2 -13.5");
  }
  stroke(ctx, COLOR.scar, 0.5, "M5.4 -13.6 L3.9 -11.9 M4 -13.2 L5.1 -12.2");
  // The hat is old and bent.
  paint(ctx, COLOR.hat, "M-3.8 -17.2 L-2.6 -20.4 L-5.8 -22.6 L-1 -22.4 Q3.6 -21.6 5.4 -17Z", 0.6);
  paint(ctx, COLOR.hatShade, "M-3.8 -17.2 L-3.4 -18.4 Q1 -19.4 5 -18.2 L5.4 -17Z M-2.6 -20.4 L-.8 -21 L-5.4 -22.5Z", 0);
  paint(ctx, COLOR.hat, "M-6.6 -15.9 L-5.6 -17.3 Q.8 -18.6 7 -17 L8.4 -15.4 L6.4 -16 L5.6 -15.6 Q.8 -17 -4.2 -15.9 L-5 -15.3Z", 0.5);
  paint(ctx, COLOR.feather, "M-3.4 -18.2 L-8.2 -20.4 L-6.6 -20.6 L-8 -22.6 Q-4.4 -21.6 -2.4 -18.4Z", 0.4);
  const hand = limb(ctx, HUNTER_AXE, superArm);
  if (!dizzy) drawAxe(ctx, hand.x, hand.y, mix(AXE_ANGLES.rest, superArm < 0 ? AXE_ANGLES.back : AXE_ANGLES.out, Math.abs(superArm)));
  drawFist(ctx, COLOR.skin, COLOR.skinShade, hand, 0);
  if (punch > 0) back();
}

// --- turtle boss in his vessel ---
const TURTLE_BACK: Arm = {
  shoulder: [-2.6, -13],
  rest: { elbow: [-7.6, -12.6], hand: [-8.6, -17] },
  back: { elbow: [-9, -11], hand: [-9.4, -16.4] },
  out: { elbow: [7, -12], hand: [BOSS_OUT_X, -7] },
  width: 2.8,
  color: COLOR.scaleLight,
  edge: COLOR.scale,
  handRadius: 1.8,
  fistRadius: BOSS_FIST_RADIUS,
};
const TURTLE_FRONT: Arm = {
  ...TURTLE_BACK,
  shoulder: [3.4, -11.2],
  rest: { elbow: [7, -11.6], hand: [7.4, -8.8] },
  back: { elbow: [13, -15], hand: [9.4, -24] },
  out: { elbow: [9, -15], hand: [12, -13] },
  fistRadius: 1.8,
};
/** Both arms hang down over the edge. */
const TURTLE_BACK_TIRED: Arm = { ...TURTLE_BACK, rest: { elbow: [-9, -12.4], hand: [-11, -6.4] }, fistRadius: 1.8 };
const TURTLE_FRONT_TIRED: Arm = { ...TURTLE_FRONT, rest: { elbow: [9.6, -11.6], hand: [11.6, -5] } };
const TURTLE_ARM_DOWN: Arm = { ...TURTLE_FRONT, shoulder: [-3, -4], rest: { elbow: [5, -2], hand: [13.6, -1.9] } };
const PANT_SPEED = 0.2;
/** Steps from one drop of sweat to the next. */
const SWEAT_STEPS = 50;
/** Space between the vessel and the ground. */
const HOVER = 2;

function drawVesselFire(ctx: Ctx, tick: number, size: number): void {
  ctx.save();
  ctx.translate(0, -2.4);
  ctx.scale(size, size * (1 + 0.12 * Math.sin(tick * 0.3)));
  paint(ctx, COLOR.fire, "M-3 0 L-3.6 2.2 L-2.2 1.5 L-1.4 3.6 L-.2 2.1 L.6 4.1 L1.5 2.1 L2.6 3.5 L3 1.6 L4.2 2.2 L3.6 0Z", 0.3, COLOR.fireEdge);
  paint(ctx, COLOR.fireLight, "M-2 0 L-1.8 1.2 L-1 2.2 L-.2 1 L.5 2.6 L1.2 1 L2.2 2.1 L2.6 0Z", 0);
  ctx.restore();
}

function drawVessel(ctx: Ctx): void {
  // An exhaust pipe at the back.
  paint(ctx, COLOR.ironLight, "M-7.6 -5 L-10.6 -6.4 L-10.2 -8.4 L-11.8 -9 L-11.2 -10.4 L-8.4 -9.4 L-8.6 -7.4 L-6.8 -6.8Z", 0.5);
  paint(ctx, COLOR.ironLight, "M-3.4 -3.6 L4 -3.6 L3.4 -2 L-2.8 -2Z", 0.5);
  paint(ctx, COLOR.iron, "M-8.4 -9.6 Q-9.6 -7.6 -8.4 -6.4 Q-8 -3.4 -3.6 -2.9 L4 -2.9 Q8 -3.2 8.7 -6 Q7.9 -7.2 9 -7.8 L8.8 -9.6Z", 0.6);
  paint(ctx, COLOR.ironDark, "M-8.4 -6.4 Q-8 -3.4 -3.6 -2.9 L4 -2.9 Q8 -3.2 8.7 -6 Q5 -3.9 0 -4 Q-6 -4 -8.4 -6.4Z", 0);
  stroke(ctx, COLOR.ironLight, 0.5, "M-7.6 -8.6 Q-8.2 -7.4 -7.2 -6.2 M6.6 -5.2 L7.5 -6.2 L6.9 -7");
  // The painted skull, with flames that blow back.
  paint(ctx, COLOR.fire, "M3.6 -4.2 Q-.4 -2.9 -3 -4.2 L-6.4 -4.9 L-4.6 -5.6 L-7.2 -7 L-4.4 -7 L-5.4 -8.8 L-2.4 -8.2 L-1.8 -9.3 L.4 -8.6 L2.2 -9.3 L4 -8 Q5.4 -6 3.6 -4.2Z", 0);
  paint(ctx, COLOR.fireLight, "M3.2 -4.3 L-2.6 -4.6 L-4.4 -5 L-3.2 -5.8 L-5 -6.6 L-2.8 -6.7 L-3 -7.8 L-.6 -7.6 L3.4 -8 Q4.8 -6 3.2 -4.3Z", 0);
  paint(ctx, COLOR.bone, "M-1.6 -6.4 Q-1.6 -8.7 1.3 -8.7 Q4.2 -8.7 4.2 -6.4 L3.5 -5.2 L3.3 -3.5 L-.6 -3.5 L-.8 -5.2Z", 0.35);
  paint(ctx, COLOR.line, "M-.9 -7.2 L.9 -6.5 L.6 -5.5 L-.6 -5.8Z M3.6 -7.2 L1.9 -6.5 L2.1 -5.5 L3.2 -5.8Z M1.4 -5.5 L1 -4.8 L1.8 -4.8Z", 0);
  stroke(ctx, COLOR.line, 0.28, "M.3 -4.4 L.3 -3.6 M1.35 -4.4 L1.35 -3.6 M2.4 -4.4 L2.4 -3.6 M-.6 -4.4 L3.3 -4.4");
  paint(ctx, COLOR.ironLight, "M-9.6 -10.9 L.6 -10.7 L9.8 -11 L9.5 -9.4 L5.4 -9.3 L4.4 -9.7 L3.2 -9.2 L-9.2 -9.2Z", 0.5);
  for (const x of [-7.8, -4.4, -1, 7.8]) circle(ctx, COLOR.line, x, -10.1, 0.42);
}

/** A drop flies off his forehead. */
export function drawSweat(ctx: Ctx, x: number, y: number, tick: number): void {
  const part = (tick % SWEAT_STEPS) / SWEAT_STEPS;
  ctx.save();
  ctx.translate(x + 3 * part, y - 3 * part + 7 * part ** 2);
  paint(ctx, COLOR.sweat, "M0 -2.4 Q1.7 .1 1.4 .9 Q0 2.5 -1.4 .9 Q-1.7 .1 0 -2.4Z", 0.45);
  ctx.restore();
}

function drawTurtleHead(ctx: Ctx, mood: Mood): void {
  // Hair like blue blades, from the forehead down to the neck.
  paint(ctx, COLOR.hair, "M6.6 -19.6 L7.6 -24 L4.8 -22.8 L3 -28 L1.2 -23.6 L-3 -27 L-2.4 -22.6 L-8 -24 L-4.6 -20.2 L-10 -19 L-4.8 -17.6 L-7.6 -14.4 L-2.6 -15.2 L-2.6 -13.2 L1 -15 L2 -19Z", 0.6);
  paint(ctx, COLOR.hairLight, "M5.2 -20.4 L5 -22 L3 -25.6 L1.6 -21.4 L-1.9 -24.7 L-1.2 -20.8 L-5.6 -22.3 L-2.4 -19 L-6.4 -18.7 L-2 -17 L.4 -17.4 L2 -19.6Z", 0);
  // A long head with a hooked beak.
  paint(ctx, COLOR.scale, "M-.6 -15.6 Q-1 -20.4 3.6 -20.6 Q7.4 -20.6 8.4 -18 L11 -17 L11.8 -14.6 L10.2 -15.2 L9.8 -12.9 Q6.6 -11.2 3.2 -11.9 Q-.2 -12.8 -.6 -15.6Z", 0.6);
  paint(ctx, COLOR.scaleLight, "M.6 -18.4 Q1.8 -20 3.8 -20 Q6.8 -20 7.8 -17.8 L10.4 -16.7 L8 -16.6 L4.8 -17.4Z", 0);
  for (const [x, y] of [[0.5, -15.2], [1.4, -14], [0.9, -16.6]]) circle(ctx, COLOR.scaleShade, x, y, 0.35);
  // The widest grin of the game.
  paint(ctx, COLOR.mouth, "M1.6 -17 Q5.6 -14.6 11 -15.6 L9.6 -13.4 Q6 -11.9 3.4 -13 Q1.8 -14 1.6 -17Z", 0.4);
  paint(ctx, COLOR.tooth, "M2 -16.5 L3.3 -15.8 L2.9 -14.6Z M3.5 -15.7 L5.3 -15.2 L4.7 -13Z M5.5 -15.2 L6.8 -15.1 L6.2 -14Z M7 -15.1 L8.3 -15.2 L7.7 -14Z M8.5 -15.2 L10.4 -15.5 L9.5 -13.2Z M5.4 -12.5 L6 -13.7 L6.7 -12.5Z M7 -12.5 L7.6 -13.7 L8.3 -12.7Z M3.4 -13 L3.8 -14 L4.3 -12.7Z", 0);
  circle(ctx, COLOR.line, 9.9, -16.6, 0.3);
  if (mood === "dizzy") stroke(ctx, COLOR.line, 0.6, "M2.6 -19 L4.6 -17.2 M4.6 -19 L2.6 -17.2 M6.4 -19 L8 -17.4 M8 -19 L6.4 -17.4");
  else if (mood === "tired") {
    // Half closed, and the tongue hangs out.
    drawEye(ctx, "M1.9 -18.4 L5.6 -17.6 Q5 -16 3.4 -16.3 Q2 -16.8 1.9 -18.4Z", 4, -16.9, COLOR.eye, 0.42);
    drawEye(ctx, "M7 -17.6 L9 -17.8 Q8.9 -16.5 8 -16.5 Q7.1 -16.6 7 -17.6Z", 8, -17.1, COLOR.eye, 0.38);
    paint(ctx, COLOR.tongue, "M5 -14.2 L8.6 -14.4 Q11.4 -11.6 11.2 -9 Q10.4 -7.4 8.8 -8.4 Q8 -11.4 5 -14.2Z", 0.45);
    stroke(ctx, COLOR.mouth, 0.35, "M7.2 -13.8 Q9.2 -11.8 9.8 -9.8");
  } else {
    drawEye(ctx, "M1.7 -19.6 L5.6 -18 L5 -16.8 Q2.4 -16.8 1.7 -19.6Z", 4.2, -17.7, COLOR.eye, 0.42);
    drawEye(ctx, "M9 -19.5 L6.9 -18 L7.1 -17.1 Q8.8 -17.2 9 -19.5Z", 7.7, -17.8, COLOR.eye, 0.38);
  }
  const brows =
    mood === "fierce"
      ? "M.4 -21 L2 -20.7 L6.4 -18.5 L5.9 -17.3 L1.2 -19.3Z M9.9 -20.8 L9.7 -19.2 L6.9 -17.3 L6.7 -18.5Z"
      : "M.8 -18.6 L1.2 -20 L4.8 -21.2 L5.6 -20 L2 -19Z M10.2 -19 L9.8 -20.2 L7.6 -21.2 L7 -20.2 L9 -19.2Z";
  paint(ctx, COLOR.hairDark, brows, 0.25);
}

function drawTurtleShell(ctx: Ctx): void {
  // The edge of a rough shell, like broken stone.
  paint(ctx, COLOR.rock, "M-3.4 -10.2 L-7 -11 L-5.6 -12.8 L-7.4 -14.6 L-5 -15.4 L-5.2 -17.6 L-2.4 -17 L1 -16 L1 -10.2Z", 0.6);
  stroke(ctx, COLOR.rockLight, 0.5, "M-5 -11.4 L-4.2 -13 L-5 -14.4 M-3.6 -15.6 L-2.8 -13.6");
}

function drawTurtleBoss(ctx: Ctx, { punch, superArm, mood, tick }: BossPose): void {
  const back = () => {
    const hand = limb(ctx, mood === "tired" ? TURTLE_BACK_TIRED : TURTLE_BACK, punch);
    const turn = mood === "tired" ? 1.6 : punch > 0 ? mix(-1.4, 0.35, punch) : -1.4;
    drawWristband(ctx, hand, turn);
    drawFist(ctx, COLOR.scaleLight, COLOR.scaleShade, hand, turn);
  };
  paint(ctx, COLOR.ironDark, "M-9 -10.6 Q0 -13 9 -10.6Z", 0.5);
  drawTurtleShell(ctx);
  if (punch <= 0) back();
  const front = () => {
    const hand = limb(ctx, mood === "tired" ? TURTLE_FRONT_TIRED : TURTLE_FRONT, superArm);
    const turn = superArm === 0 ? 1.5 : superArm < 0 ? -1.5 : 0.2;
    drawWristband(ctx, hand, turn);
    drawFist(ctx, COLOR.scaleLight, COLOR.scaleShade, hand, turn, superArm !== 0);
  };
  // An arm up in the air goes behind his head, so it never hides the grin.
  if (superArm < 0) front();
  paint(ctx, COLOR.scale, "M-3.6 -10 Q-3.8 -14 -1 -15 L4 -14.6 Q5.6 -12.6 5.2 -10Z", 0.5);
  paint(ctx, COLOR.plate, "M-.8 -10 Q-1 -12.8 .8 -14 L4 -13.8 Q4.8 -12 4.6 -10Z", 0.25);
  stroke(ctx, COLOR.scaleShade, 0.4, "M-.6 -11.6 L4.6 -11.6");
  if (mood !== "tired") drawTurtleHead(ctx, mood);
  drawVessel(ctx);
  if (superArm >= 0) front();
  if (mood === "tired") {
    // His head hangs over the edge and goes up and down while he pants.
    ctx.save();
    ctx.translate(-2.6, 5.4 + 0.5 * Math.sin(tick * PANT_SPEED));
    ctx.rotate(0.3);
    drawTurtleHead(ctx, mood);
    ctx.restore();
  }
  if (punch > 0) back();
}

/** The vessel fell over and lies there without fire. He hangs out of it with one arm on the ground. */
function drawDefeatedTurtle(ctx: Ctx): void {
  ctx.save();
  ctx.translate(-13, -5.2);
  ctx.rotate(1.1);
  paint(ctx, COLOR.ironDark, "M-9 -10.6 Q0 -13 9 -10.6Z", 0.5);
  drawTurtleShell(ctx);
  drawVessel(ctx);
  ctx.restore();
  const hand = limb(ctx, TURTLE_ARM_DOWN, 0);
  drawWristband(ctx, hand, 0.1);
  drawFist(ctx, COLOR.scaleLight, COLOR.scaleShade, hand, 0.1);
  ctx.save();
  ctx.translate(-1.4, 10.6);
  ctx.rotate(0.12);
  drawTurtleHead(ctx, "dizzy");
  ctx.restore();
}

/** The hunter and the turtle boss. The old dragon is in dragon.ts. */
export function drawBossFigure(ctx: Ctx, kind: Exclude<Boss["kind"], "oldDragon">, pose: BossPose): void {
  const { punch, superArm, step, mood, tick } = pose;
  const lean = -LEAN * (punch + Math.max(0, superArm));
  ctx.save();
  if (kind === "hunter") {
    if (mood === "dizzy") {
      // He sits on the ground, and his axe lies behind him.
      drawAxe(ctx, -5, -1.2, -Math.PI / 2);
      ctx.translate(0, 1.4);
      ctx.rotate(-0.1);
    } else drawHunterLegs(ctx, step);
    ctx.transform(1, 0, lean, 1, 0, 0);
    drawHunter(ctx, punch, superArm, mood === "dizzy");
    if (mood === "tired") drawSweat(ctx, 7.6, -18, tick);
    if (mood === "dizzy") {
      // The soles of his boots.
      for (const x of [-1.6, 4.4]) {
        paint(ctx, COLOR.leather, `M${x - 2} -1 L${x - 2.4} -4.4 Q${x} -7.4 ${x + 2.4} -4.4 L${x + 2} -1Z`, 0.5);
        stroke(ctx, COLOR.coatLight, 0.5, `M${x - 1.2} -4.4 L${x + 1.2} -4.4 M${x - 1.2} -3.2 L${x + 1.2} -3.2 M${x - 1} -2 L${x + 1} -2`);
      }
    }
  } else if (mood === "dizzy") drawDefeatedTurtle(ctx);
  else {
    ctx.translate(0, -HOVER + 0.4 * Math.sin(tick * 0.08));
    drawVesselFire(ctx, tick, mood === "tired" ? 0.55 : 1);
    // The heavy vessel leans less than he does.
    ctx.transform(1, 0, lean * 0.6, 1, 0, 0);
    drawTurtleBoss(ctx, pose);
    if (mood === "tired") drawSweat(ctx, 9.6, -15.6, tick);
  }
  ctx.restore();
}

// --- small enemies ---
export function drawMushroom(ctx: Ctx, { x, y, vx }: Enemy): void {
  ctx.save();
  ctx.translate(x + ENEMY_SIZE / 2, y + ENEMY_SIZE);
  ctx.scale(vx < 0 ? -1 : 1, 1);
  const step = legStep(x);
  // Roots like claws.
  for (const foot of [-2.8 + step, 2.8 - step]) paint(ctx, COLOR.stemShade, `M${foot - 1.6} -2.4 L${foot - 2.4} 0 L${foot - 0.8} -.8 L${foot + 0.2} 0 L${foot + 1} -.8 L${foot + 2.6} 0 L${foot + 1.6} -2.4Z`, 0.45);
  paint(ctx, COLOR.stem, "M-4 -8 Q-5.2 -3.6 -3.8 -1.6 Q0 -.6 4.4 -1.6 Q5.8 -3.6 4.6 -8Z", 0.5);
  paint(ctx, COLOR.stemShade, "M-4 -8 Q-5.2 -3.6 -3.8 -1.6 L-2 -1.2 Q-3.4 -4 -2.6 -8Z", 0);
  paint(ctx, COLOR.mouth, "M-2.8 -4.6 Q1 -3.6 5 -4.7 Q4.8 -1.9 1.4 -1.8 Q-2 -1.9 -2.8 -4.6Z", 0.35);
  paint(ctx, COLOR.tooth, "M-2.2 -4.3 L-.7 -4 L-1.2 -2.7Z M-.4 -3.9 L1.2 -3.9 L.4 -2.5Z M1.5 -3.9 L3 -4 L2.3 -2.6Z M3.2 -4.1 L4.6 -4.4 L3.9 -2.9Z", 0);
  drawEye(ctx, "M-2.4 -7.6 L1.3 -6.2 L.7 -4.9 Q-1.8 -5 -2.4 -7.6Z", 0, -5.9, COLOR.eye, 0.5);
  drawEye(ctx, "M5 -7.6 L2.5 -6.2 L2.8 -5.1 Q4.7 -5.1 5 -7.6Z", 3.5, -5.9, COLOR.eye, 0.45);
  // A bent, pointed cap with a torn edge, like a frown above the eyes.
  ctx.translate(0, -1.5);
  paint(ctx, COLOR.cap, "M-8.4 -5.8 Q-8 -10.4 -4.2 -12.6 L-5.6 -16.6 Q-1 -15.6 2.4 -13.4 Q7.6 -11 8.6 -5.8 L6.6 -7 L5.4 -6.6 L2 -5.6 L-2.6 -7.4 L-4.4 -5.4 L-5.8 -7.2Z", 0.55);
  paint(ctx, COLOR.capDark, "M-8.2 -6.2 L-5.8 -7.6 L-4.4 -5.8 L-2.6 -7.8 L2 -6 L6.6 -7.4 L8.4 -6.2 Q7.8 -8.2 6.4 -9.6 Q-.2 -7.4 -7.4 -9Z", 0);
  for (const [spotX, spotY, rx, ry] of [[-3.2, -10.8, 1.7, 1.1], [1.6, -11, 1.3, 1], [4.8, -9.4, 0.9, 0.9], [-4, -14.2, 0.7, 0.8]]) ellipse(ctx, COLOR.capSpot, spotX, spotY, rx, ry);
  ctx.restore();
}

function drawWing(ctx: Ctx, x: number, y: number, angle: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle - 0.45);
  paint(ctx, color, "M-1 .6 Q-4.4 -4 -3.6 -10.4 L-2.2 -8.4 L-1 -13 L.4 -9.4 L2 -11.4 L1.9 -7.6 L4 -8.4 L3 -5 L4.6 -4.6 L1.6 .6Z", 0.5);
  stroke(ctx, COLOR.wingShade, 0.5, "M-.4 -.6 L-1.2 -8.6 M.2 -.8 L1 -7.4 M.8 -1 L2.6 -4.8");
  ctx.restore();
}

export function drawFlyingTurtle(ctx: Ctx, { x, y, vx }: Enemy, tick: number): void {
  ctx.save();
  ctx.translate(x + ENEMY_SIZE / 2, y + ENEMY_SIZE);
  ctx.scale(vx < 0 ? -1 : 1, 1);
  const flap = Math.sin(tick * WING_FLAP) * 0.7;
  drawWing(ctx, 1.5, -8, flap + 0.6, COLOR.wingShade);
  paint(ctx, COLOR.turtleShade, "M-6 -4.6 L-10.4 -2.6 L-6.6 -2.2Z M-5.4 -3.6 L-6 -.2 L-4.8 -.9 L-3.8 0 L-2.6 -.9 L-2 -3.6Z M1.6 -3.6 L1 -.2 L2.2 -.9 L3.2 0 L4.4 -.9 L5 -3.6Z", 0.45);
  paint(ctx, COLOR.turtle, "M3.4 -4 L3.6 -8 Q4.4 -11 7.6 -10.8 Q10.2 -10.4 10.8 -8 L12.2 -6.8 L11.8 -5.2 L10.4 -5.8 Q9 -2.8 5.6 -3.2Z", 0.5);
  paint(ctx, COLOR.mouth, "M6 -6.3 Q8.6 -5.5 11.4 -6.2 Q9.6 -3.4 7.2 -4Z", 0.3);
  paint(ctx, COLOR.tooth, "M6.6 -6.2 L7.9 -5.9 L7.5 -4.7Z M8.2 -5.9 L9.5 -5.9 L8.9 -4.6Z M9.7 -5.9 L11 -6.1 L10.3 -4.7Z", 0);
  drawEye(ctx, "M5.6 -9.9 L9.4 -8.4 L8.7 -7.1 Q6.3 -7.2 5.6 -9.9Z", 8, -8, COLOR.eye, 0.5);
  paint(ctx, COLOR.line, "M5 -10.9 L9.9 -8.9 L9.6 -7.9 L5.2 -9.7Z", 0);
  // Spikes out of every plate of the shell.
  paint(ctx, COLOR.spike, "M-8 -4.4 L-10.6 -7.6 L-6.6 -7.6Z M-7.2 -7.6 L-8 -12 L-3.8 -10.4Z M-4 -10.6 L-1.8 -15 L.2 -10.8Z M.6 -10.4 L4.2 -12.6 L4 -8Z", 0.5);
  paint(ctx, COLOR.shell, "M-8 -3.2 Q-8.2 -11.8 -1.2 -12 Q5 -11.6 5.4 -3.2 Q-1.2 -1.8 -8 -3.2Z", 0.5);
  paint(ctx, COLOR.shellLight, "M-3.4 -10 L.6 -10 L1.6 -7.4 L-1.2 -5.4 L-4.2 -7.4Z M-6.6 -7.6 L-5.2 -7 L-3.4 -4.2 L-7 -4Z M2.8 -7 L4 -7 L4.6 -4 L.8 -4.2Z", 0);
  drawWing(ctx, -2, -7.6, flap, COLOR.wing);
  ctx.restore();
}

// --- ink ---
/** Flying, as a puddle, or as the monster. */
export function drawInk(ctx: Ctx, { x, y, state, stepsLeft, vx }: Ink, tick: number): void {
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

export function drawInkBall(ctx: Ctx, x: number, y: number, radius: number): void {
  circle(ctx, COLOR.inkEdge, x, y, radius);
  circle(ctx, COLOR.ink, x, y, radius * 0.88);
  ellipse(ctx, COLOR.inkLight, x - radius * 0.3, y - radius * 0.35, radius * 0.3, radius * 0.2);
}

/** A hungry plant of dripping ink: leaves with thorns, and a bud that opens in the middle like a beak, with an eye on each half. */
function drawInkMonster(ctx: Ctx, x: number, y: number, size: number, tick: number): void {
  const sway = Math.sin(tick * 0.07);
  const open = 0.3 + 0.2 * Math.sin(tick * 0.12);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  for (const [edge, color] of [[0.8, COLOR.inkEdge], [0, COLOR.ink]] as const) {
    stroke(ctx, color, 3.4 + edge * 2, "M0 0 L0 -7");
    for (const side of [-1, 1]) {
      // Both leaves go up and down like a wave.
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(-0.06 * side * sway);
      paint(ctx, color, "M0 0 Q4 -7 7 -4 L7.6 -8.4 L9 -4.8 L13 -7 L11 -2 L12.4 0 L8.6 -.6 Q5 .6 0 0Z", edge, color);
      ctx.restore();
    }
  }
  circle(ctx, COLOR.inkMouth, 0, -9.5, 3.6);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(0, -6);
    ctx.scale(side, 1);
    ctx.rotate(open);
    for (const [edge, color] of [[0.8, COLOR.inkEdge], [0, COLOR.ink]] as const) {
      paint(ctx, color, "M0 0 C9 0 10 -9 1.4 -17.4 L1.6 -13.4 L-1.6 -12 L1.4 -10.2 L-2 -8.6 L1.4 -7 L-1.8 -5.2 L1.2 -3.6 L-1 -2Z", edge, color);
    }
    paint(ctx, COLOR.inkEye, "M2 -6.4 L5.9 -9.6 Q6.8 -6 3.8 -5.2 Q2.4 -5.4 2 -6.4Z", 0);
    ellipse(ctx, COLOR.line, 3.9, -6.6, 0.6, 1);
    ellipse(ctx, COLOR.inkLight, 5, -3 + sway * side, 0.6, 1.2);
    ctx.restore();
  }
  ctx.restore();
}

// --- forest ---
export interface Wood {
  bark: string;
  shade: string;
  /** The fresh wood where the tree broke. */
  broken: string;
}

/** What is left of a tree. A thin one is torn off higher up. x is the middle and y the bottom. */
export function drawStump(ctx: Ctx, x: number, y: number, width: number, wood: Wood): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / 16, width / 16);
  if (width < 15) {
    stroke(ctx, wood.bark, 3, "M4 -20 L11 -28 L12 -33");
    stroke(ctx, wood.bark, 2, "M-4 -14 L-10 -21");
    paint(ctx, wood.broken, "M-7 -29 L-6 -37 L-3.6 -32 L-1.6 -42 L.6 -33 L3 -38 L4.6 -32 L7 -35 L7 -28Z", 0);
    paint(ctx, wood.bark, "M-11 0 L-7.4 -3 L-7.6 -33 L-5 -28 L-2.4 -33 L0 -28 L3.4 -33 L5 -29 L7.6 -34 L7.4 -3 L11 0 L4 -1 L1 1 L-4 -1Z", 0);
    paint(ctx, wood.shade, "M-11 0 L-7.4 -3 L-7.6 -33 L-5 -28 L-4.6 -1Z", 0);
    stroke(ctx, wood.shade, 1, "M1 -25 L2 -15 L.6 -3 M5 -22 L4.6 -9");
  } else {
    paint(ctx, wood.broken, "M-7 -7 L-6 -15 L-3.6 -10 L-1.6 -20 L.6 -11 L3 -16 L4.6 -10 L7 -13 L7 -6Z", 0);
    paint(ctx, wood.bark, "M-11 0 L-7.4 -3 L-7.6 -11 L-5 -6 L-2.4 -11 L0 -6 L3.4 -11 L5 -7 L7.6 -12 L7.4 -3 L11 0 L4 -1 L1 1 L-4 -1Z", 0);
    paint(ctx, wood.shade, "M-11 0 L-7.4 -3 L-7.6 -11 L-5 -6 L-4.6 -1Z", 0);
    stroke(ctx, wood.shade, 1, "M1.4 -5.6 L2.2 -3.6 L1.4 -1.6");
  }
  ctx.restore();
}

// --- simple shapes, also for the rest of the picture ---
export function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** 0 or 1, depending on how far something walked. */
export function legStep(x: number): number {
  return Math.floor(x / STRIDE) % 2;
}

export function rect(ctx: Ctx, color: string, x: number, y: number, width: number, height: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

export function circle(ctx: Ctx, color: string, x: number, y: number, radius: number): void {
  ellipse(ctx, color, x, y, radius, radius);
}

export function ellipse(ctx: Ctx, color: string, x: number, y: number, radiusX: number, radiusY: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, FULL_CIRCLE);
  ctx.fill();
}

export function shape(ctx: Ctx, color: string, ...points: [number, number][]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.fill();
}

/** A star. With few points it is thin, like a sparkle. */
export function burst(ctx: Ctx, color: string, x: number, y: number, radius: number, pointCount = 10): void {
  const points = Array.from({ length: pointCount * 2 }, (_, i): [number, number] => {
    const angle = (i * Math.PI) / pointCount;
    const length = i % 2 === 0 ? radius : radius * (pointCount > 4 ? 0.65 : 0.3);
    return [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
  });
  shape(ctx, color, ...points);
}
