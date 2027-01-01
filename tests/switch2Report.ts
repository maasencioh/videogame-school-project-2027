// Hand-made Switch 2 controller reports, byte by byte from the protocol notes.
export const LEFT_STICK = 10;
export const RIGHT_STICK = 13;

/** Three bytes: low 8 bits of x, then high 4 bits of x with low 4 bits of y, then high 8 bits of y. */
export const stick = (x: number, y: number): number[] => [x & 0xff, (x >> 8) | ((y & 0x0f) << 4), y >> 4];

/** The first 16 bytes of reports recorded from real Joy-Cons 2 at rest. */
const REAL_REPORTS = {
  "joycon-left": { start: "45 25 00 00 00 00 00 e0 ff 0f f2 87 89 ff f7 7f", stickAt: LEFT_STICK },
  "joycon-right": { start: "41 0e 00 00 00 00 00 e0 ff 0f ff f7 7f 3e 18 79", stickAt: RIGHT_STICK },
};

/** A real report, with other button bytes (4 to 7) or another measured position of the Joy-Con's own stick. */
export function realReport(
  model: keyof typeof REAL_REPORTS,
  changes: { buttons?: readonly number[]; stick?: readonly [number, number] } = {},
): Uint8Array<ArrayBuffer> {
  const { start, stickAt } = REAL_REPORTS[model];
  const bytes = new Uint8Array(63);
  bytes.set(start.split(" ").map((byte) => Number.parseInt(byte, 16)));
  if (changes.buttons) bytes.set(changes.buttons, 4);
  if (changes.stick) bytes.set(stick(...changes.stick), stickAt);
  return bytes;
}

/** 63 bytes: buttons at byte 4, left stick at 10, right stick at 13. Sticks are centred (2048 = 00 08 80). */
export function report(parts: { buttons?: readonly number[]; [LEFT_STICK]?: number[]; [RIGHT_STICK]?: number[] } = {}): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(63);
  bytes.set(parts.buttons ?? [0, 0, 0], 4);
  bytes[7] = 0xe0; // a real controller always sets the top three button bits
  bytes.set(parts[LEFT_STICK] ?? [0x00, 0x08, 0x80], LEFT_STICK);
  bytes.set(parts[RIGHT_STICK] ?? [0x00, 0x08, 0x80], RIGHT_STICK);
  return bytes;
}
