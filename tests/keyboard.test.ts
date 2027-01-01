// R7, R8, R10 and R13 are numbers of the first delivery (solo, start button and keys, lost controller, quick taps). Those rules still hold.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createKeyboard } from "../src/adapters/browser/keyboard.ts";
import type { PlayerInput } from "../src/core/ports.ts";

const input = (held: Partial<PlayerInput> = {}): PlayerInput => ({ left: false, right: false, up: false, down: false, jump: false, gather: false, punch: false, superPower: false, start: false, ...held });

function setup() {
  const target = new EventTarget();
  const keyboard = createKeyboard(target);
  const send = (type: string, code: string, extra: object = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, ...extra });
    target.dispatchEvent(event);
    return event;
  };
  return {
    keyboard,
    down: (code: string, extra?: object) => send("keydown", code, extra),
    up: (code: string) => send("keyup", code),
    blur: () => target.dispatchEvent(new Event("blur")),
  };
}

// One key can do two jobs: W and the up arrow jump in the game and go up in the menu.
const P1 = { KeyA: ["left"], KeyD: ["right"], KeyW: ["jump", "up"], KeyS: ["down"], KeyF: ["gather"], KeyG: ["punch"], KeyH: ["superPower"] } as const;
const P2 = { ArrowLeft: ["left"], ArrowRight: ["right"], ArrowUp: ["jump", "up"], ArrowDown: ["down"], Comma: ["gather"], Period: ["punch"], Slash: ["superPower"] } as const;
const pressed = (buttons: readonly (keyof PlayerInput)[]) => input(Object.fromEntries(buttons.map((button) => [button, true])));

describe("R1 keyboard", () => {
  it("GIVEN no key WHEN polled THEN there is one empty input per player", () => {
    const { keyboard } = setup();
    assert.deepEqual(keyboard.poll(1), [input()]);
    assert.deepEqual(keyboard.poll(2), [input(), input()]);
  });

  for (const [player, keys] of [[0, P1], [1, P2]] as const) {
    for (const [code, buttons] of Object.entries(keys)) {
      it(`P4 GIVEN co-op WHEN ${code} is held THEN only player ${player + 1} gets ${buttons.join(" and ")}, until it is released`, () => {
        const { keyboard, down, up } = setup();
        const expected = [input(), input()];
        expected[player] = pressed(buttons);
        down(code);
        assert.deepEqual(keyboard.poll(2), expected);
        assert.deepEqual(keyboard.poll(2), expected, "still held");
        up(code);
        assert.deepEqual(keyboard.poll(2), [input(), input()]);
      });

      it(`P4 GIVEN solo WHEN ${code} is held THEN player 1 gets ${buttons.join(" and ")}`, () => {
        const { keyboard, down } = setup();
        down(code);
        assert.deepEqual(keyboard.poll(1), [pressed(buttons)]);
      });
    }
  }

  it("GIVEN solo WHEN both sets hold the same button and one lets go THEN it is still held", () => {
    const { keyboard, down, up } = setup();
    down("KeyD");
    down("ArrowRight");
    up("KeyD");
    assert.equal(keyboard.poll(1)[0]!.right, true);
    keyboard.poll(1);
    assert.equal(keyboard.poll(1)[0]!.right, true);
  });

  it("GIVEN several keys at once WHEN polled THEN both players get all of theirs", () => {
    const { keyboard, down } = setup();
    for (const code of ["KeyD", "KeyW", "KeyF", "KeyH", "ArrowLeft", "ArrowUp", "Comma", "Period"]) down(code);
    assert.deepEqual(keyboard.poll(2), [
      input({ right: true, jump: true, up: true, gather: true, superPower: true }),
      input({ left: true, jump: true, up: true, gather: true, punch: true }),
    ]);
  });

  it("GIVEN Enter WHEN pressed THEN start is reported in solo and in co-op", () => {
    for (const players of [1, 2] as const) {
      const { keyboard, down, up } = setup();
      down("Enter");
      assert.ok(keyboard.poll(players).some((p) => p.start));
      up("Enter");
      assert.ok(keyboard.poll(players).every((p) => !p.start));
    }
  });

  it("GIVEN held keys WHEN the window loses focus THEN every key is released", () => {
    const { keyboard, down, blur } = setup();
    for (const code of [...Object.keys(P1), ...Object.keys(P2), "Enter"]) down(code);
    keyboard.poll(2);
    blur();
    assert.deepEqual(keyboard.poll(2), [input(), input()]);
  });

  it("GIVEN a held key WHEN a Cmd shortcut is used THEN no key stays stuck, because macOS hides the release", () => {
    const { keyboard, down } = setup();
    down("KeyD");
    down("MetaLeft", { metaKey: true });
    down("KeyA", { metaKey: true });
    assert.deepEqual(keyboard.poll(2), [input(), input()]);
    down("KeyA");
    assert.equal(keyboard.poll(2)[0]!.left, true, "the keys work again after the shortcut");
  });

  it("GIVEN the arrow keys WHEN pressed THEN the browser is told not to scroll, and other keys keep working", () => {
    const { down } = setup();
    for (const code of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) assert.equal(down(code).defaultPrevented, true, code);
    for (const code of ["F5", "Tab", "KeyR", "Escape"]) assert.equal(down(code).defaultPrevented, false, code);
  });

  it("GIVEN a key the game does not use WHEN pressed THEN nothing happens", () => {
    const { keyboard, down } = setup();
    // Shift was the run button, which is gone. Keys are physical positions, so the character "," itself is no code.
    for (const code of ["ShiftLeft", "ShiftRight", "KeyZ", "KeyM", ",", "", "toString", "__proto__"]) down(code);
    assert.deepEqual(keyboard.poll(2), [input(), input()]);
  });
});

describe("R13 keyboard timing", () => {
  it("GIVEN a key pressed and released between two polls WHEN polled THEN it counts for exactly one poll", () => {
    const codes = { ...P1, ...P2, Enter: ["start"] } as const;
    for (const [code, [button]] of Object.entries(codes)) {
      const { keyboard, down, up } = setup();
      keyboard.poll(2);
      down(code);
      up(code);
      assert.ok(keyboard.poll(2).some((p) => p[button]), `${code} was lost`);
      assert.ok(!keyboard.poll(2).some((p) => p[button]), `${code} is stuck`);
    }
  });

  it("GIVEN a quick tap by player 2 WHEN polled in co-op THEN player 2 gets it", () => {
    const { keyboard, down, up } = setup();
    down("ArrowUp");
    up("ArrowUp");
    assert.deepEqual(keyboard.poll(2), [input(), input({ jump: true, up: true })]);
  });

  it("GIVEN a held key that repeats WHEN released after a poll THEN it is not reported again", () => {
    const { keyboard, down, up } = setup();
    down("KeyW");
    keyboard.poll(1);
    down("KeyW", { repeat: true });
    keyboard.poll(1);
    up("KeyW");
    assert.equal(keyboard.poll(1)[0]!.jump, false);
  });
});
