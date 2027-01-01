// Puts the pieces together for the browser.
import { createCanvasRenderer } from "./adapters/browser/canvasRenderer.ts";
import { createKeyboard } from "./adapters/browser/keyboard.ts";
import { ControllerError, createSwitch2 } from "./adapters/browser/switch2.ts";
import { TEXTS, type Language, type Texts } from "./adapters/browser/texts.ts";
import { parseLevel } from "./core/level.ts";
import type { InputSource, PlayerCount } from "./core/ports.ts";
import { createSession, type Session } from "./core/session.ts";
import { level1 } from "./levels/level1.ts";
import { level2 } from "./levels/level2.ts";

declare global {
  interface Window {
    /** Only in dev mode, for the browser tests. */
    __game?: Session;
  }
}

const LANGUAGE_KEY = "language";
const DEFAULT_LANGUAGE: Language = "fr";
const LANGUAGES = Object.keys(TEXTS) as Language[];

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const menu = document.querySelector<HTMLElement>("#menu")!;
const soloButton = document.querySelector<HTMLButtonElement>("#solo")!;
const coopButton = document.querySelector<HTMLButtonElement>("#coop")!;
const connectButton = document.querySelector<HTMLButtonElement>("#connect")!;
const controllersText = document.querySelector<HTMLElement>("#controllers")!;
const languageButtons = LANGUAGES.map((name) => document.querySelector<HTMLButtonElement>(`#lang-${name}`)!);

let language = savedLanguage();
const texts = () => TEXTS[language];
/** What the line for the controllers says, in any language, so it can change language too. */
let controllersMessage: (texts: Texts) => string = () => "";

const levels = [level1, level2].map(parseLevel);
const renderer = createCanvasRenderer(canvas, texts);
let session: Session | undefined;

// The browser has no Web Bluetooth when it is not Chrome or Edge, or when the page is not on localhost or https.
const switch2 = navigator.bluetooth && createSwitch2(navigator.bluetooth, onDisconnect, texts);
const inputs: InputSource[] = [createKeyboard(window), ...(switch2 ? [switch2] : [])];

function savedLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return LANGUAGES.find((name) => name === saved) ?? DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE; // the browser can block storage
  }
}

function chooseLanguage(name: Language): void {
  language = name;
  showTexts();
  try {
    localStorage.setItem(LANGUAGE_KEY, name);
  } catch {
    // Blocked or full: the choice still works until the page is closed.
  }
}

/** Fills in every text of the page. index.html only says which text goes where. */
function showTexts(): void {
  document.documentElement.lang = language;
  document.title = texts().title;
  for (const element of document.querySelectorAll<HTMLElement>("[data-text]")) {
    element.textContent = String(texts()[element.dataset.text as keyof Texts]);
  }
  for (const element of document.querySelectorAll<HTMLElement>("[data-label]")) {
    element.ariaLabel = String(texts()[element.dataset.label as keyof Texts]);
  }
  languageButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(LANGUAGES[i] === language)));
  controllersText.textContent = controllersMessage(texts());
}

function tellAboutControllers(message: (texts: Texts) => string): void {
  controllersMessage = message;
  controllersText.textContent = message(texts());
}

/** Only in dev mode, ?level=2 in the address starts there, to try things out. */
function firstLevel(): number {
  const wanted = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get("level")) : 1;
  return levels[wanted - 1] ? wanted : 1;
}

function start(playerCount: PlayerCount): void {
  for (const source of inputs) source.poll(playerCount); // forget keys pressed on the start screen
  session = createSession({ levels, startLevel: firstLevel(), playerCount, inputs, renderer });
  if (import.meta.env.DEV) window.__game = session;
  menu.hidden = true;
  canvas.focus();
}

async function connect(): Promise<void> {
  if (session) canvas.focus(); // so the next Enter goes to the game and does not press this button again
  if (!switch2) {
    tellAboutControllers((texts) => texts.noBluetooth);
    return;
  }
  session?.pause(); // the picker takes the keyboard, so nobody could play; the pause screen says how to go on
  tellAboutControllers((texts) => texts.connecting);
  try {
    const connected = await switch2.connect();
    if (!connected) return tellAboutControllers((texts) => texts.nothingPicked);
    const player = playerOf(connected.slot);
    tellAboutControllers((texts) => texts.connected(player, texts.models[connected.model]));
  } catch (error) {
    if (!(error instanceof ControllerError)) throw error;
    tellAboutControllers((texts) => texts[error.problem]);
  }
}

function onDisconnect(slot: 0 | 1): void {
  session?.pause();
  const player = playerOf(slot);
  tellAboutControllers((texts) => texts.disconnected(player));
}

/** In a solo game every controller moves player 1. */
function playerOf(slot: 0 | 1): number {
  return session?.state.players.length === 1 ? 1 : slot + 1;
}

// Enter on a button clicks it. Keep that Enter away from the game, or it would also pause.
for (const button of [soloButton, coopButton, connectButton, ...languageButtons]) {
  button.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.stopPropagation();
  });
}
soloButton.addEventListener("click", () => start(1));
coopButton.addEventListener("click", () => start(2));
connectButton.addEventListener("click", connect);
languageButtons.forEach((button, i) => button.addEventListener("click", () => chooseLanguage(LANGUAGES[i])));
showTexts();

let lastFrame = 0;
function frame(now: number): void {
  session?.advance(now - lastFrame);
  lastFrame = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
