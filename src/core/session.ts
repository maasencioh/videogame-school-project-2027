// Runs one game: turns real time into fixed steps, reads the inputs, handles the pause menu, restart and the next level.
import { createGame, step, type GameState } from "./game.ts";
import type { Level } from "./level.ts";
import {
  NO_INPUT,
  pollAll,
  type InputSource,
  type MenuOption,
  type PauseMenu,
  type PlayerCount,
  type PlayerInput,
  type Renderer,
} from "./ports.ts";

export type { MenuOption, PauseMenu } from "./ports.ts";

export const STEP_MS = 1000 / 60;
/** After a hidden tab or a slow moment, skip the lost time instead of fast-forwarding. */
const MAX_CATCH_UP_MS = 250;
/** Keeps rounding errors from losing a step, e.g. in 250 / STEP_MS. */
const ROUNDING = 1e-6;

/** How long the message of a won level stays before the next level starts by itself. */
export const LEVEL_WON_STEPS = 240;

export interface Session {
  readonly state: GameState;
  readonly paused: boolean;
  /** Open while the game is paused. */
  readonly menu: PauseMenu | undefined;
  /** Call once per frame with the time since the last frame. */
  advance(elapsedMs: number): void;
  pause(): void;
}

export function createSession(opts: {
  levels: readonly Level[];
  /** 1 for the first level. */
  startLevel?: number;
  playerCount: PlayerCount;
  inputs: readonly InputSource[];
  renderer: Renderer;
  /** What is already down, e.g. the button that started this game. It does nothing until it is released. */
  held?: readonly PlayerInput[];
  /** Called once when the players go back to the start screen. After that the session does nothing any more. */
  onStartScreen?: () => void;
}): Session {
  const { levels, startLevel = 1, playerCount, inputs, renderer, onStartScreen } = opts;
  let wonSteps = 0;
  let state = startGame(startLevel);
  let menu: PauseMenu | undefined;
  let ended = false;
  let pendingMs = 0;
  /** The buttons of the last step, so holding one counts as one press. */
  let held = opts.held ?? Array.from({ length: playerCount }, () => NO_INPUT);
  /** Pressed in a menu and still down. The game does not see these, or the button that confirms would also do its job there. */
  let blocked = held.map((input) => filterButtons(input, isButton));

  function startGame(levelNumber: number): GameState {
    wonSteps = 0;
    return createGame(levels[levelNumber - 1], playerCount, levelNumber, levelNumber === levels.length);
  }

  /** After a lost level the same one again, after a won level the next one, and after the last one the first. */
  function goOn(): void {
    if (state.status === "lost") state = startGame(state.levelNumber);
    else state = startGame(state.isLastLevel ? 1 : state.levelNumber + 1);
  }

  function openMenu(): void {
    const levelRows = levels.map((_, i): MenuOption => ({ action: "level", level: i + 1 }));
    menu = {
      options: [{ action: "continue" }, { action: "restart" }, ...levelRows, { action: "startScreen" }],
      selected: 0,
    };
  }

  function useMenu({ options, selected }: PauseMenu, isPressed: (button: keyof PlayerInput) => boolean): void {
    if (isPressed("gather") || isPressed("start")) {
      menu = undefined;
      confirm(options[selected]);
      return;
    }
    // The players share one selection: while one of them holds up, down does nothing, and the other way round.
    const isHeld = (button: keyof PlayerInput) => held.some((input) => input[button]);
    const move = Number(isPressed("down") && !isHeld("up")) - Number(isPressed("up") && !isHeld("down"));
    menu = { options, selected: (selected + move + options.length) % options.length };
  }

  function confirm(option: MenuOption): void {
    if (option.action === "restart") state = startGame(state.levelNumber);
    else if (option.action === "level") state = startGame(option.level);
    else if (option.action === "startScreen") {
      ended = true;
      onStartScreen?.();
    }
  }

  function runStep(): void {
    const players = pollAll(inputs, playerCount);
    const pressed = players.map((input, i) => filterButtons(input, (button) => !held[i][button]));
    const isPressed = (button: keyof PlayerInput) => pressed.some((input) => input[button]);
    blocked = players.map((input, i) =>
      filterButtons(input, (button) => blocked[i][button] || (menu !== undefined && isButton(button) && pressed[i][button])),
    );
    held = players;

    if (menu) useMenu(menu, isPressed);
    else if (isPressed("start")) {
      if (state.status === "playing") openMenu();
      else goOn();
    }
    if (menu || ended) return;
    step(
      state,
      players.map((input, i) => filterButtons(input, (button) => !blocked[i][button])),
    );
    if (state.status === "won" && !state.isLastLevel && ++wonSteps > LEVEL_WON_STEPS) goOn();
  }

  return {
    get state() {
      return state;
    },
    get paused() {
      return menu !== undefined;
    },
    get menu() {
      return menu;
    },
    advance(elapsedMs) {
      pendingMs = Math.min(pendingMs + elapsedMs, MAX_CATCH_UP_MS);
      const steps = Math.floor(pendingMs / STEP_MS + ROUNDING);
      pendingMs -= steps * STEP_MS;
      for (let i = 0; i < steps && !ended; i++) runStep();
      if (!ended) renderer.render(state, menu !== undefined, menu);
    },
    pause() {
      if (state.status !== "playing" || menu || ended) return;
      held = pollAll(inputs, playerCount); // what is down now was not meant for the menu
      openMenu();
    },
  };
}

/** Leaves only the buttons for which keep says yes. */
function filterButtons(input: PlayerInput, keep: (button: keyof PlayerInput) => boolean): PlayerInput {
  const buttons = Object.keys(NO_INPUT) as (keyof PlayerInput)[];
  return Object.fromEntries(buttons.map((button) => [button, input[button] && keep(button)])) as unknown as PlayerInput;
}

/** Left and right are not: who holds the stick while the game goes on, walks on. */
function isButton(button: keyof PlayerInput): boolean {
  return button !== "left" && button !== "right";
}
