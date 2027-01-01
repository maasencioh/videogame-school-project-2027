// The bytes here come from the protocol notes, not from the production constants, so a wrong constant fails.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as protocol from "../src/adapters/browser/switch2Protocol.ts";
import type { ControllerModel } from "../src/adapters/browser/switch2Protocol.ts";
import type { PlayerInput } from "../src/core/ports.ts";
import { LEFT_STICK, RIGHT_STICK, realReport, report, stick } from "./switch2Report.ts";

const { decodeReport, playerLightCommand } = protocol;
const input = (held: Partial<PlayerInput> = {}): PlayerInput => ({ left: false, right: false, up: false, down: false, jump: false, gather: false, punch: false, superPower: false, start: false, ...held });
const decode = (model: ControllerModel, bytes: Uint8Array) => decodeReport(model, new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));

// byte 4: Y01 X02 B04 A08 R40 ZR80   byte 5: MINUS01 PLUS02 HOME10 CAPTURE20   byte 6: DOWN01 UP02 RIGHT04 LEFT08 L40 ZL80
const Y = [0x01, 0, 0], X = [0x02, 0, 0], B = [0x04, 0, 0], A = [0x08, 0, 0], R = [0x40, 0, 0], ZR = [0x80, 0, 0];
const MINUS = [0, 0x01, 0], PLUS = [0, 0x02, 0], HOME = [0, 0x10, 0], CAPTURE = [0, 0x20, 0];
const DOWN = [0, 0, 0x01], UP = [0, 0, 0x02], RIGHT = [0, 0, 0x04], LEFT = [0, 0, 0x08], L = [0, 0, 0x40], ZL = [0, 0, 0x80];
const ALL = { Y, X, B, A, R, ZR, MINUS, PLUS, HOME, CAPTURE, DOWN, UP, RIGHT, LEFT, L, ZL };

const MAPPING: Record<ControllerModel, Partial<Record<keyof typeof ALL, keyof PlayerInput>>> = {
  pro: { Y: "jump", A: "gather", B: "punch", X: "superPower", PLUS: "start", MINUS: "start", LEFT: "left", RIGHT: "right", UP: "up", DOWN: "down" },
  "joycon-left": { RIGHT: "jump", LEFT: "gather", UP: "punch", DOWN: "superPower", MINUS: "start" },
  "joycon-right": { Y: "jump", A: "gather", B: "punch", X: "superPower", PLUS: "start" },
};

describe("R1 controller reports", () => {
  it("GIVEN the protocol notes WHEN compared THEN the ids are the documented ones", () => {
    assert.equal(protocol.SERVICE, "ab7de9be-89fe-49ad-828f-118f09df7fd0");
    assert.equal(protocol.INPUT, "ab7de9be-89fe-49ad-828f-118f09df7fd2");
    assert.equal(protocol.COMMAND, "649d4ac9-8eb7-4e6c-af44-1ea54fe5f005");
    assert.equal(protocol.LEFT_ONLY, "cc1bbbb5-7354-4d32-a716-a81cb241a32a");
    assert.equal(protocol.RIGHT_ONLY, "d5a9e01e-2ffc-4cca-b20c-8b67142bf442");
  });

  for (const model of ["pro", "joycon-left", "joycon-right"] as const) {
    it(`GIVEN a ${model} at rest WHEN decoded THEN nothing is pressed`, () => {
      assert.deepEqual(decode(model, report()), input());
    });

    for (const [name, bytes] of Object.entries(ALL)) {
      const button = MAPPING[model][name as keyof typeof ALL];
      it(`GIVEN a ${model} WHEN ${name} is pressed THEN the player gets ${button ?? "nothing"}`, () => {
        assert.deepEqual(decode(model, report({ buttons: bytes })), input(button ? { [button]: true } : {}));
      });
    }

    it(`GIVEN a ${model} WHEN the report has less than 16 bytes THEN it is not a report`, () => {
      for (const length of [0, 4, 15]) assert.equal(decode(model, report({ buttons: [0xff, 0xff, 0xff] }).slice(0, length)), null);
      assert.notEqual(decode(model, report().slice(0, 16)), null);
    });
  }

  const centre = 2048;
  // [model, which stick, x, y, expected]
  const sticks: [ControllerModel, number, number, number, Partial<PlayerInput>][] = [
    ["pro", LEFT_STICK, 4095, centre, { right: true }],
    ["pro", LEFT_STICK, 0, centre, { left: true }],
    ["pro", LEFT_STICK, centre + 450, centre, { right: true }],
    ["pro", LEFT_STICK, centre - 450, centre, { left: true }],
    ["pro", LEFT_STICK, centre + 350, centre, {}],
    ["pro", LEFT_STICK, centre - 350, centre, {}],
    ["pro", LEFT_STICK, centre, 4095, { up: true }],
    ["pro", LEFT_STICK, centre, 0, { down: true }],
    ["pro", LEFT_STICK, centre, centre + 450, { up: true }],
    ["pro", LEFT_STICK, centre, centre - 450, { down: true }],
    ["pro", LEFT_STICK, centre, centre + 350, {}],
    ["pro", LEFT_STICK, centre, centre - 350, {}],
    ["pro", RIGHT_STICK, centre, 4095, {}],
    ["pro", RIGHT_STICK, 4095, centre, {}],
    ["joycon-left", LEFT_STICK, centre, 0, { right: true }],
    ["joycon-left", LEFT_STICK, centre, 4095, { left: true }],
    ["joycon-left", LEFT_STICK, centre, centre - 450, { right: true }],
    ["joycon-left", LEFT_STICK, centre, centre + 450, { left: true }],
    ["joycon-left", LEFT_STICK, centre, centre - 350, {}],
    ["joycon-left", LEFT_STICK, centre, centre + 350, {}],
    // P4: with the rail up, the side of ▶ is up on the left one, and the side of Y on the right one.
    ["joycon-left", LEFT_STICK, 4095, centre, { up: true }],
    ["joycon-left", LEFT_STICK, 0, centre, { down: true }],
    ["joycon-left", LEFT_STICK, centre + 450, centre, { up: true }],
    ["joycon-left", LEFT_STICK, centre - 450, centre, { down: true }],
    ["joycon-left", LEFT_STICK, centre + 350, centre, {}],
    ["joycon-left", LEFT_STICK, centre - 350, centre, {}],
    ["joycon-left", RIGHT_STICK, 4095, centre, {}],
    ["joycon-left", RIGHT_STICK, centre, 0, {}],
    ["joycon-right", RIGHT_STICK, centre, 4095, { right: true }],
    ["joycon-right", RIGHT_STICK, centre, 0, { left: true }],
    ["joycon-right", RIGHT_STICK, centre, centre + 450, { right: true }],
    ["joycon-right", RIGHT_STICK, centre, centre - 450, { left: true }],
    ["joycon-right", RIGHT_STICK, centre, centre + 350, {}],
    ["joycon-right", RIGHT_STICK, centre, centre - 350, {}],
    ["joycon-right", RIGHT_STICK, 4095, centre, { down: true }],
    ["joycon-right", RIGHT_STICK, 0, centre, { up: true }],
    ["joycon-right", RIGHT_STICK, centre + 450, centre, { down: true }],
    ["joycon-right", RIGHT_STICK, centre - 450, centre, { up: true }],
    ["joycon-right", RIGHT_STICK, centre + 350, centre, {}],
    ["joycon-right", RIGHT_STICK, centre - 350, centre, {}],
    ["joycon-right", LEFT_STICK, 4095, centre, {}],
    ["joycon-right", LEFT_STICK, centre, 4095, {}],
  ];
  for (const [model, where, x, y, expected] of sticks) {
    it(`GIVEN a ${model} WHEN the ${where === LEFT_STICK ? "left" : "right"} stick is at (${x}, ${y}) THEN the player gets ${Object.keys(expected)[0] ?? "nothing"}`, () => {
      assert.deepEqual(decode(model, report({ [where]: stick(x, y) })), input(expected));
    });
  }

  it("GIVEN a unused stick field of zeros WHEN a single Joy-Con reports THEN the player does not drift", () => {
    assert.deepEqual(decode("joycon-left", report({ [RIGHT_STICK]: [0, 0, 0] })), input());
    assert.deepEqual(decode("joycon-right", report({ [LEFT_STICK]: [0, 0, 0] })), input());
  });

  it("P4 GIVEN a stick pushed to a corner WHEN decoded THEN both directions count", () => {
    assert.deepEqual(decode("pro", report({ [LEFT_STICK]: stick(3200, 900) })), input({ right: true, down: true }));
    assert.deepEqual(decode("joycon-left", report({ [LEFT_STICK]: stick(3200, 900) })), input({ right: true, up: true }));
    assert.deepEqual(decode("joycon-right", report({ [RIGHT_STICK]: stick(3200, 900) })), input({ left: true, down: true }));
  });

  it("GIVEN stick and buttons together WHEN decoded THEN all of them count", () => {
    assert.deepEqual(decode("pro", report({ buttons: [0x0d, 0x02, 0], [LEFT_STICK]: stick(4000, 2048) })), input({ right: true, jump: true, gather: true, punch: true, start: true }));
  });

  it("GIVEN a report inside a bigger buffer WHEN decoded THEN its own first byte is used", () => {
    const big = new Uint8Array(80).fill(0xff);
    big.set(report({ buttons: A }), 7);
    assert.deepEqual(decodeReport("pro", new DataView(big.buffer, 7, 63)), input({ gather: true }));
  });

  // Recorded from real Joy-Cons 2. Stick positions are (x, y) with the Joy-Con upright; it is played sideways.
  type Real = { buttons?: readonly number[]; stick?: readonly [number, number] };
  const recorded: ["joycon-left" | "joycon-right", string, Real, Partial<PlayerInput>][] = [
    ["joycon-right", "nothing is touched", {}, {}],
    ["joycon-right", "A is held", { buttons: [0x08, 0x00, 0x00, 0xe0] }, { gather: true }],
    ["joycon-right", "X is held", { buttons: [0x02, 0x00, 0x00, 0xe0] }, { superPower: true }],
    ["joycon-right", "B is held", { buttons: [0x04, 0x00, 0x00, 0xe0] }, { punch: true }],
    ["joycon-right", "Y is held", { buttons: [0x01, 0x00, 0x00, 0xe0] }, { jump: true }],
    ["joycon-right", "PLUS is held", { buttons: [0x00, 0x02, 0x00, 0xe0] }, { start: true }],
    ["joycon-right", "the stick is back at rest", { stick: [2105, 1917] }, {}],
    ["joycon-right", "the stick is pushed up", { stick: [2135, 2827] }, { right: true }],
    ["joycon-right", "the stick is pushed up", { stick: [2099, 2873] }, { right: true }],
    ["joycon-right", "the stick is pushed up", { stick: [2157, 2935] }, { right: true }],
    ["joycon-right", "the stick is pushed down", { stick: [2112, 900] }, { left: true }],
    ["joycon-right", "the stick is pushed down", { stick: [2088, 1012] }, { left: true }],
    ["joycon-right", "the stick is pushed down", { stick: [2085, 1181] }, { left: true }],
    ["joycon-right", "the stick is pushed down", { stick: [2110, 1238] }, { left: true }],
    ["joycon-right", "the stick is pushed to the side of Y", { stick: [1200, 1886] }, { up: true }],
    ["joycon-left", "nothing is touched", {}, {}],
    ["joycon-left", "LEFT is held", { buttons: [0x00, 0x00, 0x08, 0xe0] }, { gather: true }],
    ["joycon-left", "DOWN is held", { buttons: [0x00, 0x00, 0x01, 0xe0] }, { superPower: true }],
    ["joycon-left", "UP is held", { buttons: [0x00, 0x00, 0x02, 0xe0] }, { punch: true }],
    ["joycon-left", "RIGHT is held", { buttons: [0x00, 0x00, 0x04, 0xe0] }, { jump: true }],
    ["joycon-left", "MINUS is held", { buttons: [0x00, 0x01, 0x00, 0xe0] }, { start: true }],
    ["joycon-left", "the stick is pushed down", { stick: [2034, 1175] }, { right: true }],
    ["joycon-left", "the stick is pushed down", { stick: [2034, 1386] }, { right: true }],
    ["joycon-left", "the stick is pushed up", { stick: [2034, 3260] }, { left: true }],
    ["joycon-left", "the stick is pushed up", { stick: [2034, 2723] }, { left: true }],
  ];
  for (const [model, what, changes, expected] of recorded) {
    it(`GIVEN a real ${model} WHEN ${what}${changes.stick ? ` (${changes.stick})` : ""} THEN the player gets ${Object.keys(expected)[0] ?? "nothing"}`, () => {
      assert.deepEqual(decode(model, realReport(model, changes)), input(expected));
    });
  }

  it("GIVEN a player slot WHEN its light is set THEN the command is the documented 16 bytes", () => {
    assert.deepEqual([...playerLightCommand(0)], [0x09, 0x91, 0x01, 0x07, 0x00, 0x08, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual([...playerLightCommand(1)], [0x09, 0x91, 0x01, 0x07, 0x00, 0x08, 0x00, 0x00, 0x03, 0, 0, 0, 0, 0, 0, 0]);
  });
});
