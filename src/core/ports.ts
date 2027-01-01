// The doors of the hexagon: what the game needs from the outside world.
// A new platform writes its own InputSource and Renderer.
import type { GameState } from "./game.ts";

export interface PlayerInput {
  left: boolean;
  right: boolean;
  /** Up and down only choose in menus. */
  up: boolean;
  down: boolean;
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
  up: false,
  down: false,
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
    up: a.up || b.up,
    down: a.down || b.down,
    jump: a.jump || b.jump,
    gather: a.gather || b.gather,
    punch: a.punch || b.punch,
    superPower: a.superPower || b.superPower,
    start: a.start || b.start,
  };
}

export interface InputSource {
  /** Returns one input per player. Called once per game step, and when something else than a button pauses the game. */
  poll(playerCount: PlayerCount): PlayerInput[];
}

/** What each player presses on all sources together. */
export function pollAll(sources: readonly InputSource[], playerCount: PlayerCount): PlayerInput[] {
  const polled = sources.map((source) => source.poll(playerCount));
  return Array.from({ length: playerCount }, (_, i) =>
    polled.reduce((all, players) => mergeInputs(all, players[i]), NO_INPUT),
  );
}

export type MenuOption = { action: "continue" | "restart" | "startScreen" } | { action: "level"; level: number };

export interface PauseMenu {
  /** From top to bottom. */
  options: readonly MenuOption[];
  /** Index in options. */
  selected: number;
}

export interface Renderer {
  /** There is a menu when, and only when, the game is paused. */
  render(state: GameState, paused: boolean, menu?: PauseMenu): void;
}
