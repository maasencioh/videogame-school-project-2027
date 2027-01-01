/** Tile size in px. All positions are px: x grows right, y grows down, top-left corner of the thing. */
export const TILE = 16;

export interface Point {
  x: number;
  y: number;
}

export interface Fruit extends Point {
  /** Counts as 2 fruits. */
  special: boolean;
}

export interface Level {
  /** In tiles. */
  width: number;
  /** In tiles. */
  height: number;
  /** True left and right of the level, false above and below it. */
  solid(tx: number, ty: number): boolean;
  fruits: readonly Fruit[];
  /** The mushrooms. */
  enemies: readonly Point[];
  flyingTurtles: readonly Point[];
  start: Point;
  flag: Point;
}

const isBlank = (line: string) => line.trim() === "";

/** Reads a level drawn as text: # ground, o fruit, * special fruit, e mushroom, t flying turtle, P start, F flag, space or . empty. */
export function parseLevel(text: string): Level {
  const lines = text.split(/\r?\n/);
  const first = lines.findIndex((line) => !isBlank(line));
  if (first === -1) throw new Error("The level is empty.");
  const rows = lines.slice(first, lines.findLastIndex((line) => !isBlank(line)) + 1);

  const fruits: Fruit[] = [];
  const enemies: Point[] = [];
  const flyingTurtles: Point[] = [];
  const starts: Point[] = [];
  const flags: Point[] = [];

  rows.forEach((row, ty) => {
    [...row].forEach((char, tx) => {
      const point = { x: tx * TILE, y: ty * TILE };
      switch (char) {
        case "#":
        case ".":
        case " ":
          break;
        case "o":
        case "*":
          fruits.push({ ...point, special: char === "*" });
          break;
        case "e":
          enemies.push(point);
          break;
        case "t":
          flyingTurtles.push(point);
          break;
        case "P":
          starts.push(point);
          break;
        case "F":
          flags.push(point);
          break;
        default:
          throw new Error(`Unknown character "${char}" at line ${first + ty + 1}, column ${tx + 1}.`);
      }
    });
  });

  const width = Math.max(...rows.map((row) => row.length));
  return {
    width,
    height: rows.length,
    solid: (tx, ty) => tx < 0 || tx >= width || rows[ty]?.[tx] === "#",
    fruits,
    enemies,
    flyingTurtles,
    start: exactlyOne(starts, "P (start)"),
    flag: exactlyOne(flags, "F (flag)"),
  };
}

function exactlyOne(points: Point[], name: string): Point {
  if (points.length !== 1) throw new Error(`The level needs exactly one ${name}, but it has ${points.length}.`);
  return points[0];
}
