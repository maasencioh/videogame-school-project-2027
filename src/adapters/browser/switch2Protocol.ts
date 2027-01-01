// What we know about how Switch 2 controllers talk over Bluetooth. Pure functions only.
// Nintendo does not document this. Credit for working it out:
//   ndeadly/switch2_controller_research, Matheusnugas/Joy2Cloud (MIT), Peterksharma/switch2mac
import type { PlayerInput } from "../../core/ports.ts";

export type ControllerModel = "joycon-left" | "joycon-right" | "pro";

export const SERVICE = "ab7de9be-89fe-49ad-828f-118f09df7fd0";
/** Sends us button reports. */
export const INPUT = "ab7de9be-89fe-49ad-828f-118f09df7fd2";
/** We write commands here. */
export const COMMAND = "649d4ac9-8eb7-4e6c-af44-1ea54fe5f005";
/** Exists only on a left Joy-Con 2. */
export const LEFT_ONLY = "cc1bbbb5-7354-4d32-a716-a81cb241a32a";
/** Exists only on a right Joy-Con 2. */
export const RIGHT_ONLY = "d5a9e01e-2ffc-4cca-b20c-8b67142bf442";
/** Nintendo's Bluetooth company number, which the controllers send out while they look for a console. */
export const NINTENDO_COMPANY_ID = 0x0553;

const MIN_REPORT_BYTES = 16;
const BUTTONS_OFFSET = 4;
const LEFT_STICK_OFFSET = 10;
const RIGHT_STICK_OFFSET = 13;

// ponytail: fixed centre and a wide dead zone, no per-controller calibration. Enough for
// four directions; read the factory calibration if the game ever needs fine stick control.
const STICK_CENTRE = 2048;
// Measured on a real right Joy-Con 2: rests 131 from the centre, and a normal push to the weaker side goes 779 or more.
// 400 is far from both.
const STICK_THRESHOLD = 400;

const Y = 1 << 0;
const X = 1 << 1;
const B = 1 << 2;
const A = 1 << 3;
const MINUS = 1 << 8;
const PLUS = 1 << 9;
const DOWN = 1 << 16;
const UP = 1 << 17;
const RIGHT = 1 << 18;
const LEFT = 1 << 19;

/** Stick position from the centre: x grows right, y grows up. */
function stick(report: DataView, offset: number): { x: number; y: number } {
  const low = report.getUint8(offset);
  const middle = report.getUint8(offset + 1);
  const high = report.getUint8(offset + 2);
  return {
    x: (low | ((middle & 0x0f) << 8)) - STICK_CENTRE,
    y: ((middle >> 4) | (high << 4)) - STICK_CENTRE,
  };
}

/** Returns null when the report is too short to read. */
export function decodeReport(model: ControllerModel, report: DataView): PlayerInput | null {
  if (report.byteLength < MIN_REPORT_BYTES) return null;
  const buttons = report.getUint32(BUTTONS_OFFSET, true);
  const down = (mask: number) => (buttons & mask) !== 0;

  switch (model) {
    case "pro": {
      const { x, y } = stick(report, LEFT_STICK_OFFSET);
      return {
        left: x < -STICK_THRESHOLD || down(LEFT),
        right: x > STICK_THRESHOLD || down(RIGHT),
        up: y > STICK_THRESHOLD || down(UP),
        down: y < -STICK_THRESHOLD || down(DOWN),
        jump: down(Y),
        gather: down(A),
        punch: down(B),
        superPower: down(X),
        start: down(PLUS | MINUS),
      };
    }
    // Joy-Cons are held sideways with the rail up, so the stick's up/down becomes left/right, and its left/right up/down.
    case "joycon-left": {
      const { x, y } = stick(report, LEFT_STICK_OFFSET);
      return {
        left: y > STICK_THRESHOLD,
        right: y < -STICK_THRESHOLD,
        up: x > STICK_THRESHOLD,
        down: x < -STICK_THRESHOLD,
        // No Y, A, B, X here: the buttons in the same places do the same jobs.
        jump: down(RIGHT),
        gather: down(LEFT),
        punch: down(UP),
        superPower: down(DOWN),
        start: down(MINUS),
      };
    }
    case "joycon-right": {
      const { x, y } = stick(report, RIGHT_STICK_OFFSET);
      return {
        left: y < -STICK_THRESHOLD,
        right: y > STICK_THRESHOLD,
        up: x < -STICK_THRESHOLD,
        down: x > STICK_THRESHOLD,
        jump: down(Y),
        gather: down(A),
        punch: down(B),
        superPower: down(X),
        start: down(PLUS),
      };
    }
  }
}

/** One light for player 1, two lights for player 2. */
const LIGHT_MASKS = [0x01, 0x03] as const;

export function playerLightCommand(slot: 0 | 1): Uint8Array<ArrayBuffer> {
  return Uint8Array.of(0x09, 0x91, 0x01, 0x07, 0x00, 0x08, 0x00, 0x00, LIGHT_MASKS[slot], 0, 0, 0, 0, 0, 0, 0);
}
