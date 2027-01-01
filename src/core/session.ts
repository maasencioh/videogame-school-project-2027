// Runs one game: turns real time into fixed steps, reads the inputs, handles pause and restart.
import { createGame, step, type GameState } from "./game.ts";
import type { Level } from "./level.ts";
import { mergeInputs, NO_INPUT, type InputSource, type PlayerCount, type PlayerInput, type Renderer } from "./ports.ts";

export const STEP_MS = 1000 / 60;
/** After a hidden tab or a slow moment, skip the lost time instead of fast-forwarding. */
const MAX_CATCH_UP_MS = 250;
/** Keeps rounding errors from losing a step, e.g. in 250 / STEP_MS. */
const ROUNDING = 1e-6;

export interface Session {
  readonly state: GameState;
  readonly paused: boolean;
  /** Call once per frame with the time since the last frame. */
  advance(elapsedMs: number): void;
  pause(): void;
}

export function createSession(opts: {
  level: Level;
  playerCount: PlayerCount;
  inputs: readonly InputSource[];
  renderer: Renderer;
}): Session {
  const { level, playerCount, inputs, renderer } = opts;
  let state = createGame(level, playerCount);
  let paused = false;
  let startHeld = false;
  let pendingMs = 0;

  function pollAll(): PlayerInput[] {
    const polled = inputs.map((source) => source.poll(playerCount));
    return state.players.map((_, i) => polled.reduce((all, players) => mergeInputs(all, players[i]), NO_INPUT));
  }

  function runStep(): void {
    const players = pollAll();
    const start = players.some((input) => input.start);
    if (start && !startHeld) {
      if (state.status !== "playing") state = createGame(level, playerCount);
      else paused = !paused;
    }
    startHeld = start;
    if (!paused) step(state, players);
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
