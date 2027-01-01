// The doors of the hexagon: what the game needs from the outside world.
// A new platform writes its own InputSource and Renderer.
import type { GameState } from "./game.ts";

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  gather: boolean;
  punch: boolean;
  superPower: boolean;
  start: boolean;
}

export type PlayerCount = 1 | 2;

export const NO_INPUT: PlayerInput = Object.freeze({
  left: false,
  right: false,
  jump: false,
  gather: false,
  punch: false,
  superPower: false,
  start: false,
});

/** A button is down when it is down in either input. */
export function mergeInputs(a: PlayerInput, b: PlayerInput): PlayerInput {
  return {
    left: a.left || b.left,
    right: a.right || b.right,
    jump: a.jump || b.jump,
    gather: a.gather || b.gather,
    punch: a.punch || b.punch,
    superPower: a.superPower || b.superPower,
    start: a.start || b.start,
  };
}

export interface InputSource {
  /** Returns one input per player. Called once per game step. */
  poll(playerCount: PlayerCount): PlayerInput[];
}

export interface Renderer {
  render(state: GameState, paused: boolean): void;
}
