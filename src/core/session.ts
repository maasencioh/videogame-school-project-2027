// Runs one game: turns real time into fixed steps, reads the inputs, handles pause, restart and the next level.
import { createGame, step, type GameState } from "./game.ts";
import type { Level } from "./level.ts";
import { mergeInputs, NO_INPUT, type InputSource, type PlayerCount, type PlayerInput, type Renderer } from "./ports.ts";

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
}): Session {
  const { levels, startLevel = 1, playerCount, inputs, renderer } = opts;
  let wonSteps = 0;
  let state = startGame(startLevel);
  let paused = false;
  let startHeld = false;
  let pendingMs = 0;

  function startGame(levelNumber: number): GameState {
    wonSteps = 0;
    return createGame(levels[levelNumber - 1], playerCount, levelNumber, levelNumber === levels.length);
  }

  /** After a lost level the same one again, after a won level the next one, and after the last one the first. */
  function goOn(): void {
    if (state.status === "lost") state = startGame(state.levelNumber);
    else state = startGame(state.isLastLevel ? 1 : state.levelNumber + 1);
  }

  function pollAll(): PlayerInput[] {
    const polled = inputs.map((source) => source.poll(playerCount));
    return state.players.map((_, i) => polled.reduce((all, players) => mergeInputs(all, players[i]), NO_INPUT));
  }

  function runStep(): void {
    const players = pollAll();
    const start = players.some((input) => input.start);
    if (start && !startHeld) {
      if (state.status !== "playing") goOn();
      else paused = !paused;
    }
    startHeld = start;
    if (!paused) step(state, players);
    if (state.status === "won" && !state.isLastLevel && ++wonSteps > LEVEL_WON_STEPS) goOn();
  }

  return {
    get state() {
      return state;
    },
    get paused() {
      return paused;
    },
    advance(elapsedMs) {
      pendingMs = Math.min(pendingMs + elapsedMs, MAX_CATCH_UP_MS);
      const steps = Math.floor(pendingMs / STEP_MS + ROUNDING);
      pendingMs -= steps * STEP_MS;
      for (let i = 0; i < steps; i++) runStep();
      renderer.render(state, paused);
    },
    pause() {
      if (state.status === "playing") paused = true;
    },
  };
}
