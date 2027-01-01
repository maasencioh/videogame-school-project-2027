// The old dragon of level 3, his fire, and the burning night behind him. He uses the units and the poses of the other bosses.
import { BOSS_PUNCH_REACH, BOSS_SIZE, FIRE, FLAME_STEPS, VIEW_WIDTH, type Flames } from "../../core/game.ts";
import {
  BOSS_SCALE,
  COLOR,
  build,
  circle,
  drawEye,
  drawFist,
  drawSweat,
  ellipse,
  limb,
  mix,
  paint,
  stroke,
  type Arm,
  type BossPose,
  type Ctx,
} from "./figures.ts";

const ASH = {
  skin: "#77727c",
  skinLight: "#a19ba3",
  skinShade: "#4d4954",
  throat: "#b0a59d",
  stone: "#454652",
  stoneLight: "#686a79",
  stoneDark: "#2b2b36",
  moss: "#74864a",
  mossLight: "#9bad62",
  horn: "#b9a98c",
  hornShade: "#7d6d58",
  beard: "#d9d8dd",
  beardShade: "#9c9aa6",
  scar: "#e6c3b8",
  rim: "#ff9a5c",
  smoke: "#bdb7c2",
};
const HEAT = {
  edge: "#7a1410",
  coal: "#a5330f",
  red: "#e8331a",
  orange: "#ff7a1f",
  yellow: "#ffc62e",
  ember: "#ffd76a",
  white: "#fff6c8",
};

const CLAW_RADIUS = 4;
/** Here the tips of his claws are about as far away as his swipe hurts. */
const CLAW_X = (BOSS_SIZE.oldDragon.width / 2 + BOSS_PUNCH_REACH.oldDragon) / BOSS_SCALE - CLAW_RADIUS * 1.9;
const BACK_ARM: Arm = {
  shoulder: [1, -9],
  rest: { elbow: [-2.4, -5.4], hand: [0.4, -2] },
  back: { elbow: [-7, -9], hand: [-5.4, -15] },
  out: { elbow: [12, -12], hand: [CLAW_X, -6.4] },
  width: 5,
  color: ASH.skinLight,
  edge: ASH.skin,
  handRadius: 2.6,
  fistRadius: CLAW_RADIUS,
};
/** He stands on this one. It never moves. */
const FRONT_ARM: Arm = {
  ...BACK_ARM,
  shoulder: [7.6, -8.6],
  rest: { elbow: [9.4, -5.4], hand: [9.4, -2] },
  width: 4.4,
  color: ASH.skin,
  edge: ASH.skinShade,
};

interface HeadPose {
  /** -1 high and back, 0 as he walks, 1 down at the ground. */
  head: number;
  /** How far the mouth is open. */
  jaw: number;
  /** How much of the fire inside shows, 0 to 1. */
  glow: number;
}

const TIRED: HeadPose = { head: 0.6, jaw: 0.8, glow: 0 };
const DIZZY: HeadPose = { head: 1.3, jaw: 0.5, glow: 0 };
const PANT_SPEED = 0.2;

const SHELL = "M-18.6 -5.4 L-18.2 -10.4 L-15.6 -12.2 L-15.8 -16 L-12 -17.4 L-10.4 -21 L-6.4 -19.8 L-3.4 -22 L-.6 -18.8 L2.6 -18 L3.4 -13.6 L6.6 -11 L6.4 -5.6 Q-6 -2.6 -18.6 -5.4Z";
const CRACKS = "M-15 -9 L-11.6 -10.4 L-10.8 -14.4 L-7.6 -15.6 L-6.4 -19 M-11.6 -10.4 L-8.6 -7.4 L-9 -4.6 M-7.6 -15.6 L-4 -12.6 L-4.8 -9 L-1.6 -6 M-4 -12.6 L.2 -13.4 L1 -16.8 M.2 -13.4 L3.2 -10 L2.4 -6.6";

/** His super attack moves the head and not an arm: up while he breathes in, and down at the ground while he burns it. */
export function drawDragon(ctx: Ctx, { punch, superArm, step, mood, tick }: BossPose): void {
  const fire = Math.abs(superArm);
  const fierce: HeadPose = { head: superArm, jaw: 0.25 + 0.6 * Math.max(fire, Math.abs(punch) / 2), glow: fire };
  const { head, jaw, glow } = mood === "tired" ? TIRED : mood === "dizzy" ? DIZZY : fierce;
  ctx.save();
  // Defeated, he lies on his belly.
  if (mood === "dizzy") ctx.translate(0, 2.8);
  // Where the head is, compared with the pose at rest.
  const headX = head > 0 ? 3.4 + head * 2 : 3.4 + head * 6;
  const headY = head > 0 ? -3.4 + head * 11.6 : -3.4 + head * 1.6;
  const neckPath = `M1 -10.4 Q${9 + headX * 0.5} ${-8.6 + headY * 0.2} ${10 + headX} ${-18.6 + headY}`;
  const shadow = (path: string) => paint(ctx, ASH.stone, path, 1.3, ASH.rim);
  if (glow > 0) {
    const light = ctx.createRadialGradient(0, 0, 6, 0, 0, 26);
    light.addColorStop(0, `rgb(255 122 31 / ${0.8 * glow})`);
    light.addColorStop(1, "rgb(255 122 31 / 0%)");
    ctx.save();
    ctx.translate(-5, -14);
    ctx.scale(1, 0.56);
    ctx.fillStyle = light;
    ctx.fillRect(-26, -26, 52, 52);
    ctx.restore();
  }
  // A thin light of fire around him, or he gets lost in the night.
  shadow(SHELL);
  stroke(ctx, ASH.rim, 9.6, neckPath);

  // Tail with a club of stone.
  paint(ctx, ASH.skinShade, "M-15 -7.4 Q-19.6 -7.4 -21 -12 L-23.6 -11 Q-22.4 -3 -15 -3Z", 0.6);
  paint(ctx, ASH.stone, "M-24.8 -10.4 L-26 -13.8 L-23.4 -15 L-22.8 -18 L-20 -15.4 L-18.4 -12.6 L-20.6 -10.2 L-22.4 -8.8Z", 0.6);
  stroke(ctx, ASH.stoneLight, 0.6, "M-24 -12.8 L-22.2 -13.6 L-21.6 -15.4");

  // Legs at the back, like old trees.
  for (const [x, color] of [[-5.8 + step, ASH.skinShade], [-14.4 - step, ASH.skin]] as const) {
    paint(ctx, color, `M${x - 3} -6.6 L${x + 3.4} -6.6 L${x + 3} -1.4 L${x + 3.8} 0 L${x - 3.4} 0 L${x - 3.2} -2Z`, 0.6);
    for (const toe of [-1.6, 0.9, 3.2]) paint(ctx, COLOR.tooth, `M${x + toe - 0.7} -.9 L${x + toe + 1.1} .1 L${x + toe - 0.9} .1Z`, 0.3);
  }
  drawFist(ctx, ASH.skinShade, ASH.stoneDark, limb(ctx, FRONT_ARM, 0), 0.3, true);
  paint(ctx, ASH.throat, "M-14 -5.4 L7 -7.6 L7.6 -4.4 Q-3 -1 -14 -3.4Z", 0.5);

  // Neck. The plates of the throat light up from inside.
  stroke(ctx, COLOR.line, 8.2, neckPath);
  stroke(ctx, ASH.skin, 6.8, neckPath);
  ctx.save();
  ctx.translate(1.5, 0.9);
  stroke(ctx, mixColor(ASH.throat, HEAT.orange, glow), 3, neckPath);
  if (glow > 0) stroke(ctx, HEAT.ember, 1.5 * glow, neckPath);
  ctx.restore();
  ctx.save();
  ctx.setLineDash([0.5, 2]);
  ctx.lineCap = "butt";
  ctx.strokeStyle = ASH.skinShade;
  ctx.lineWidth = 6.2;
  ctx.stroke(build(neckPath));
  ctx.restore();

  // The shell is a piece of old mountain: stone, moss and cracks.
  paint(ctx, ASH.stone, SHELL, 0.7);
  paint(ctx, ASH.stoneLight, "M-15 -12 L-15 -15.6 L-11.4 -16.8 L-11.6 -11Z M-9.8 -20 L-7 -19 L-8 -16.2 L-10.8 -15.4Z M-3.4 -21 L-1 -18.4 L.2 -14.2 L-3.8 -13.4 L-5.6 -18.8Z M2 -17.2 L2.8 -13.4 L1 -13.8Z", 0);
  paint(ctx, ASH.stoneDark, "M-18.4 -5.6 L-18 -8.6 L-9 -6.8 L-1.6 -5.4 L6.4 -8.4 L6.3 -5.7 Q-6 -2.8 -18.4 -5.6Z", 0);
  stroke(ctx, glow > 0 ? HEAT.coal : ASH.stoneDark, 1.5, CRACKS);
  stroke(ctx, glow > 0 ? HEAT.orange : HEAT.coal, mix(0.45, 1.1, glow), CRACKS);
  if (glow > 0.3) stroke(ctx, HEAT.ember, 0.5 * glow, CRACKS);
  // Moss hangs over the top.
  paint(ctx, ASH.moss, "M-15.9 -16 L-12 -17.5 L-10.6 -21 L-8.4 -20.5 L-9 -18.2 L-10.2 -18.6 L-10.6 -15.6 L-11.8 -16.6 L-12.6 -13.8 L-13.6 -16 L-14.8 -14.4Z M-4.6 -21 L-3.4 -22.1 L-.6 -18.9 L2.6 -18.1 L2.8 -16 L1.4 -17 L.8 -15.2 L-.6 -17.6 L-2 -16.6 L-2.6 -19.4Z", 0.25);
  stroke(ctx, ASH.mossLight, 0.6, "M-14.6 -16.2 L-12 -17 L-11 -19.6 M-3.4 -21.2 L-1 -18.6 L1.6 -18");

  const arm = () => drawFist(ctx, ASH.skinLight, ASH.skinShade, limb(ctx, BACK_ARM, punch), punch > 0 ? 0.25 : punch < 0 ? -1 : 0.3, true);
  if (punch <= 0) arm();
  ctx.save();
  ctx.translate(headX, headY + (mood === "tired" ? 0.5 * Math.sin(tick * PANT_SPEED) : 0));
  // In the breath-in pose he looks up a little, at the ground he looks straight ahead.
  ctx.translate(9, -19);
  ctx.rotate(head < 0 ? head * 0.25 : 0.06 * head);
  ctx.translate(-9, 19);
  drawDragonHead(ctx, { head, jaw, glow }, mood, tick);
  ctx.restore();
  if (mood === "tired") drawSweat(ctx, 19 + headX, -24 + headY, tick);
  if (punch > 0) arm();
  ctx.restore();
}

function drawDragonHead(ctx: Ctx, { head, jaw, glow }: HeadPose, mood: BossPose["mood"], tick: number): void {
  // The other horn broke off long ago.
  paint(ctx, ASH.hornShade, "M11.4 -24 L10.6 -28.4 L12 -27.4 L12.8 -29.4 L13.8 -27.6 L15 -28.2 L15 -23.8Z", 0.55);
  // Lower jaw with the long beard. It turns around the corner of the mouth.
  ctx.save();
  ctx.translate(10.4, -18.4);
  ctx.rotate(jaw * 0.5);
  ctx.translate(-10.4, 18.4);
  paint(ctx, glow > 0.3 ? HEAT.orange : COLOR.mouth, "M9.4 -20 L21 -19.6 L20 -17 L10 -16.6Z", 0.4);
  // With his head down, the beard lies on the ground.
  ctx.save();
  ctx.translate(0, -16.4);
  ctx.scale(1, 1 - 0.62 * Math.max(0, head));
  ctx.translate(0, 16.4);
  paint(ctx, ASH.beardShade, "M8 -17.4 L6.8 -11.6 L8.6 -12.6 L8.4 -6.4 L11 -10.4 L12.4 -4.8 L14 -10 L16.2 -7.4 L16.4 -11.6 L18.6 -11 L19.6 -15.6Z", 0.55);
  paint(ctx, ASH.beard, "M9.4 -16.6 L9 -12.4 L10.2 -12.8 L10.2 -9.6 L12 -12 L12.6 -7.4 L14 -12 L15.4 -10 L15.8 -13 L17.6 -12.6 L18.6 -15.8Z", 0);
  ctx.restore();
  paint(ctx, ASH.skin, "M8.4 -18.6 L21 -17.8 L20.4 -15.6 Q15 -14 10 -15.4Z", 0.5);
  paint(ctx, COLOR.tooth, "M12.4 -17.9 L13.2 -19.6 L14 -17.8Z M15 -17.8 L15.8 -19.4 L16.6 -17.7Z M18.2 -17.6 L19.6 -20.4 L20.2 -17.6Z", 0.25);
  // It hangs out while he pants, and lies on the ground when he does.
  if (mood === "tired") paint(ctx, COLOR.tongue, "M14.6 -18.2 L18.6 -18 Q20.6 -14.4 19.6 -11.4 Q18.2 -10 17 -11.6 Q17 -15 14.6 -18.2Z", 0.45);
  if (mood === "dizzy") paint(ctx, COLOR.tongue, "M16 -19 Q21 -20 25.4 -18.8 Q26.6 -17 24.4 -16.2 Q20 -16.6 16 -17Z", 0.45);
  ctx.restore();
  // Upper head: a long bony snout.
  paint(ctx, ASH.skin, "M6.4 -19.4 Q6.4 -25 11 -25.6 L15 -24.8 L19 -23 L21.4 -23.4 L23.4 -21.4 L23 -19 L20 -18.9 L12 -18.4 Q8 -16.4 6.4 -19.4Z", 0.65);
  paint(ctx, ASH.skinLight, "M9 -24 L14.6 -24 L19 -22.2 L21.4 -22.6 L22.4 -21.2 L18 -21 L12.6 -22Z", 0);
  paint(ctx, COLOR.tooth, "M12.8 -18.8 L13.6 -16.8 L14.4 -18.9Z M15.6 -19 L16.5 -17 L17.3 -19Z M20 -19.1 L21.1 -15.6 L22.4 -19.1Z", 0.25);
  stroke(ctx, ASH.skinShade, 0.5, "M17.4 -20.4 L14 -20.2 M18.6 -19.6 L14.6 -19.4");
  ellipse(ctx, COLOR.line, 21.6, -21.5, 0.75, 0.5);
  if (glow > 0.3) ellipse(ctx, HEAT.orange, 21.6, -21.5, 0.5, 0.35);
  // The eye glows like a coal. The scar goes right through it.
  if (mood === "dizzy") {
    ellipse(ctx, COLOR.tooth, 13.2, -21.3, 2, 1.8);
    stroke(ctx, COLOR.line, 0.6, "M12.1 -22.4 L14.3 -20.2 M14.3 -22.4 L12.1 -20.2");
  } else if (mood === "tired") {
    drawEye(ctx, "M11 -21.6 L15.4 -21.4 Q14.6 -19.8 13 -19.8 Q11.4 -20 11 -21.6Z", 13.6, -20.8, HEAT.ember, 0.5);
  } else drawEye(ctx, "M10.8 -23 L15.6 -21.4 L14.6 -20 Q11.6 -19.8 10.8 -23Z", 13.9, -21.1, HEAT.ember, 0.5);
  stroke(ctx, ASH.scar, 0.6, "M12.4 -25.4 L13 -22.6 M12.2 -19.6 L11.6 -17.8 M11.6 -24 L13.6 -24.6 M11 -18.6 L12.8 -18.4");
  // Eyebrows like those of an old man, blown back.
  paint(ctx, ASH.beard, "M16.8 -22 L16 -20.6 L12.6 -22.4 L9.4 -23 L5.4 -26.6 L8.6 -25.8 L7.4 -28.8 L11 -26.4 L11.6 -28 L13.8 -24.8Z", 0.45);
  // A thick horn that turns once around, like that of a ram.
  const turns: [string, number][] = [["M9.6 -23.4 Q3.6 -28.4 .6 -23.6", 4.2], ["M.6 -23.6 Q-1.4 -18.4 3.4 -16.6", 3.4], ["M3.4 -16.6 Q7.4 -16 7.6 -19.4", 2.3], ["M7.6 -19.4 Q7.4 -21.6 5.4 -21", 1.2]];
  for (const [path, width] of turns) stroke(ctx, COLOR.line, width + 1.2, path);
  for (const [path, width] of turns) stroke(ctx, ASH.hornShade, width, path);
  ctx.save();
  ctx.translate(0.1, -0.35);
  for (const [path, width] of turns) stroke(ctx, ASH.horn, width * 0.62, path);
  ctx.restore();
  stroke(ctx, ASH.hornShade, 0.5, "M6.4 -27.4 L7 -24 M3 -27 L4.4 -23.8 M-.8 -24.2 L2.2 -23 M-1.4 -20.8 L1.8 -20.8 M.6 -17 L2.8 -18.8");
  // Smoke from the nose.
  ctx.save();
  for (const [i, part] of [0.15, 0.45, 0.8].entries()) {
    ctx.globalAlpha = 0.6 * (1 - part);
    circle(ctx, ASH.smoke, 23 + part * 3 + Math.sin(tick * 0.05 + i), -23 - part * 9, 0.9 + part * 2);
  }
  ctx.restore();
}

/** From his mouth down to the ground, for the pose with his head down. The flames on the ground are not part of it. */
export function drawBreath(ctx: Ctx, tick: number): void {
  ctx.save();
  ctx.translate(25, -8.6);
  ctx.scale(1 + 0.05 * Math.sin(tick * FLAME_SPEED), 1);
  paint(ctx, HEAT.red, "M0 -2 Q8 -4.6 15 -3.4 L13.6 -.6 L20 .4 L16.4 2.6 L23 5 L18 8.6 L4 8.6 Q3.6 3.4 -.8 1.6Z", 0.6, HEAT.edge);
  paint(ctx, HEAT.orange, "M0 -1.2 Q7 -3 12 -1.8 L11.4 .6 L16 1.6 L14 3.6 L18.6 6 L15 8.6 L6 8.6 Q4.6 3 0 1.2Z", 0);
  paint(ctx, HEAT.yellow, "M.4 -.6 Q6 -1.4 9.4 0 L9 2 L13 3.6 L11.6 5.4 L14 8.6 L8 8.6 Q6 3 .4 .8Z", 0);
  ctx.restore();
}

/** One tongue of fire is about this wide, in px. */
const TONGUE_WIDTH = 10;
const FLAME_SPEED = 0.15;
/** In the last steps the flames get smaller. */
const FLAMES_END_STEPS = 40;

/** On the ground, over exactly the width that hurts. Every tongue grows and shrinks slowly, and nothing flashes. */
export function drawFlames(ctx: Ctx, { x, y, width, stepsLeft }: Flames, tick: number): void {
  const count = Math.max(1, Math.round(width / TONGUE_WIDTH));
  const step = width / count;
  // They come up fast, and at the end they stay big enough to see that they still hurt.
  const size = Math.min(1, (FLAME_STEPS - stepsLeft + 4) / 10, 0.5 + stepsLeft / (2 * FLAMES_END_STEPS));
  for (const [color, part, line] of [
    [HEAT.red, 1, 0.9],
    [HEAT.orange, 0.74, 0],
    [HEAT.yellow, 0.48, 0],
    [HEAT.white, 0.22, 0],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const wave = 1 + 0.16 * Math.sin(tick * FLAME_SPEED + i * 2.1);
      ctx.save();
      ctx.translate(x + (i + 0.5) * step, y + FIRE.height);
      ctx.scale((step / TONGUE_WIDTH) * mix(0.4, 1, part), size * part * wave);
      paint(ctx, color, "M-5 0 Q-6 -6 -2.6 -9.4 Q-2.8 -6.8 -1.2 -6.4 Q-1.8 -13 2.2 -17.4 Q1.8 -12 4 -9.6 Q6.4 -5.6 5 0Z", line, HEAT.edge);
      ctx.restore();
    }
  }
}

/** Far away, the forest still burns. */
export function drawGlow(ctx: Ctx, viewHeight: number): void {
  const light = ctx.createRadialGradient(190, viewHeight - 40, 10, 190, viewHeight - 40, 190);
  light.addColorStop(0, "rgb(255 120 40 / 95%)");
  light.addColorStop(0.45, "rgb(226 62 34 / 60%)");
  light.addColorStop(1, "rgb(200 40 40 / 0%)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, VIEW_WIDTH, viewHeight);
}

const EMBER_COUNT = 46;
/** They rise slowly, in px per step. */
const EMBER_SPEED = 0.08;

export function drawEmbers(ctx: Ctx, skyHeight: number, tick: number): void {
  for (let i = 0; i < EMBER_COUNT; i++) {
    const x = (i * 73.7) % VIEW_WIDTH;
    const y = skyHeight - ((i * 76.6 + tick * EMBER_SPEED * (1 + (i % 3) / 2)) % skyHeight);
    circle(ctx, i % 3 ? HEAT.orange : HEAT.ember, x, y, 0.5 + (i % 4) * 0.25);
  }
}

function mixColor(from: string, to: string, amount: number): string {
  const parts = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const end = parts(to);
  return `rgb(${parts(from).map((part, i) => Math.round(mix(part, end[i], amount))).join(" ")})`;
}
