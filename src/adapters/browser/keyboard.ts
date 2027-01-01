import { NO_INPUT, mergeInputs, type InputSource, type PlayerInput } from "../../core/ports.ts";

type Keys = Record<keyof PlayerInput, string>;

// Physical keys (KeyboardEvent.code), so they stay in the same place on any keyboard layout.
const PLAYER_KEYS: readonly Keys[] = [
  {
    left: "KeyA",
    right: "KeyD",
    up: "KeyW",
    down: "KeyS",
    jump: "KeyW",
    gather: "KeyF",
    punch: "KeyG",
    superPower: "KeyH",
    start: "Enter",
  },
  {
    left: "ArrowLeft",
    right: "ArrowRight",
    up: "ArrowUp",
    down: "ArrowDown",
    jump: "ArrowUp",
    gather: "Comma",
    punch: "Period",
    superPower: "Slash",
    start: "Enter",
  },
];
const SCROLL_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

export function createKeyboard(target: EventTarget): InputSource {
  const held = new Set<string>();
  /** Pressed since the last poll, so a very quick tap is not missed. */
  const tapped = new Set<string>();

  function releaseAll(): void {
    held.clear();
    tapped.clear();
  }

  target.addEventListener("keydown", (event) => {
    const { code, metaKey, repeat } = event as KeyboardEvent;
    // macOS sends no keyup while Cmd is down, so a key could stay stuck. Cmd shortcuts are not for the game.
    if (metaKey) return releaseAll();
    if (SCROLL_KEYS.includes(code)) event.preventDefault();
    if (repeat) return;
    held.add(code);
    tapped.add(code);
  });
  target.addEventListener("keyup", (event) => held.delete((event as KeyboardEvent).code));
  target.addEventListener("blur", releaseAll);

  const isDown = (code: string) => held.has(code) || tapped.has(code);
  const read = (keys: Keys): PlayerInput => ({
    left: isDown(keys.left),
    right: isDown(keys.right),
    up: isDown(keys.up),
    down: isDown(keys.down),
    jump: isDown(keys.jump),
    gather: isDown(keys.gather),
    punch: isDown(keys.punch),
    superPower: isDown(keys.superPower),
    start: isDown(keys.start),
  });

  return {
    poll(playerCount) {
      const players = PLAYER_KEYS.map(read);
      tapped.clear();
      return playerCount === 1 ? [players.reduce(mergeInputs, NO_INPUT)] : players;
    },
  };
}
