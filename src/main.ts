// Puts the pieces together for the browser.
import { createCanvasRenderer } from "./adapters/browser/canvasRenderer.ts";
import { createKeyboard } from "./adapters/browser/keyboard.ts";
import { createSwitch2 } from "./adapters/browser/switch2.ts";
import type { ControllerModel } from "./adapters/browser/switch2Protocol.ts";
import { parseLevel } from "./core/level.ts";
import type { InputSource, PlayerCount } from "./core/ports.ts";
import { createSession, type Session } from "./core/session.ts";
import { level1 } from "./levels/level1.ts";

declare global {
  interface Window {
    /** Only in dev mode, for the browser tests. */
    __game?: Session;
  }
}

const MODEL_NAMES: Record<ControllerModel, string> = {
  "joycon-left": "left Joy-Con 2",
  "joycon-right": "right Joy-Con 2",
  pro: "Pro Controller 2",
};

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const menu = document.querySelector<HTMLElement>("#menu")!;
const soloButton = document.querySelector<HTMLButtonElement>("#solo")!;
const coopButton = document.querySelector<HTMLButtonElement>("#coop")!;
const connectButton = document.querySelector<HTMLButtonElement>("#connect")!;
const controllersText = document.querySelector<HTMLElement>("#controllers")!;

const level = parseLevel(level1);
const renderer = createCanvasRenderer(canvas);
let session: Session | undefined;

// The browser has no Web Bluetooth when it is not Chrome or Edge, or when the page is not on localhost or https.
const switch2 = navigator.bluetooth && createSwitch2(navigator.bluetooth, onDisconnect);
const inputs: InputSource[] = [createKeyboard(window), ...(switch2 ? [switch2] : [])];

function start(playerCount: PlayerCount): void {
  for (const source of inputs) source.poll(playerCount); // forget keys pressed on the start screen
  session = createSession({ level, playerCount, inputs, renderer });
  if (import.meta.env.DEV) window.__game = session;
  menu.hidden = true;
  canvas.focus();
}

async function connect(): Promise<void> {
  if (session) canvas.focus(); // so the next Enter goes to the game and does not press this button again
  if (!switch2) {
    controllersText.textContent = "This browser cannot connect controllers. Open the game in Chrome on a computer.";
    return;
  }
  session?.pause(); // the picker takes the keyboard, so nobody could play; the pause screen says how to go on
  controllersText.textContent =
    "Hold the sync button until the lights flash, and pick the controller in the list. Still waiting after that? Hold sync again.";
  try {
    const connected = await switch2.connect();
    controllersText.textContent = connected
      ? `Player ${playerOf(connected.slot)}: ${MODEL_NAMES[connected.model]} connected.`
      : "No controller picked. If the list was empty, hold the sync button while the list is open, and check that Bluetooth is on.";
  } catch (error) {
    controllersText.textContent = (error as Error).message;
  }
}

function onDisconnect(slot: 0 | 1): void {
  session?.pause();
  controllersText.textContent = `Player ${playerOf(slot)}: controller disconnected. Click "Connect controller" to connect it again.`;
}

/** In a solo game every controller moves player 1. */
function playerOf(slot: 0 | 1): number {
  return session?.state.players.length === 1 ? 1 : slot + 1;
}

// Enter on a button clicks it. Keep that Enter away from the game, or it would also pause.
for (const button of [soloButton, coopButton, connectButton]) {
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.stopPropagation();
  });
}
soloButton.addEventListener("click", () => start(1));
coopButton.addEventListener("click", () => start(2));
connectButton.addEventListener("click", connect);

let lastFrame = 0;
function frame(now: number): void {
  session?.advance(now - lastFrame);
  lastFrame = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
