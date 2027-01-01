// Connects Switch 2 controllers straight from the page with Web Bluetooth.
import { mergeInputs, NO_INPUT, type InputSource, type PlayerInput } from "../../core/ports.ts";
import {
  COMMAND,
  decodeReport,
  INPUT,
  LEFT_ONLY,
  NINTENDO_COMPANY_ID,
  playerLightCommand,
  RIGHT_ONLY,
  SERVICE,
  type ControllerModel,
} from "./switch2Protocol.ts";

type Slot = 0 | 1;
const SLOTS: readonly Slot[] = [0, 1];

/** macOS drops a controller about 15 s after our last message, so we keep sending its player light. */
const KEEP_ALIVE_MS = 1000;
/**
 * A controller that went back to sleep can leave the browser connecting for ever. The limit is long because a real
 * connect took 41 s: it only finished after sync was pressed again.
 */
const SETUP_TIMEOUT_MS = 60_000;
/** DOMException name: picker closed, or the device does not have the service we asked for. */
const NOT_FOUND = "NotFoundError";

interface Controller {
  device: BluetoothDevice;
  /** False while it is still connecting. */
  ready: boolean;
  input: PlayerInput;
  /** Everything pressed since the last poll, so a very quick tap is not missed. */
  tapped: PlayerInput;
}

export interface Switch2 extends InputSource {
  /** Null when the user closed the picker. Throws an Error with a message to show on the page. */
  connect(): Promise<{ slot: Slot; model: ControllerModel } | null>;
}

export function createSwitch2(bluetooth: Bluetooth, onDisconnect: (slot: Slot) => void): Switch2 {
  const controllers: (Controller | undefined)[] = [undefined, undefined];

  function lowestFreeSlot(): Slot {
    const slot = SLOTS.find((slot) => !controllers[slot]);
    if (slot === undefined) {
      if (controllers.some((controller) => controller?.ready === false)) throw stillConnecting();
      throw new Error("Two controllers are already connected. Turn one off before you connect another.");
    }
    return slot;
  }

  async function connect() {
    lowestFreeSlot(); // refuse a third controller before opening the picker
    const device = await pickDevice(bluetooth);
    if (!device) return null;
    const known = controllers.find((controller) => controller?.device === device);
    if (known) throw known.ready ? new Error("That controller is already connected.") : stillConnecting();

    // Take the slot before the next await, so two quick clicks cannot get the same one.
    const slot = lowestFreeSlot();
    const controller: Controller = { device, ready: false, input: NO_INPUT, tapped: NO_INPUT };
    controllers[slot] = controller;

    const timeout = setTimeout(() => device.gatt?.disconnect(), SETUP_TIMEOUT_MS);
    try {
      const { model, command } = await setUp(controller);
      controller.ready = true;
      const stopLight = keepLightOn(command, slot);
      device.addEventListener(
        "gattserverdisconnected",
        () => {
          stopLight();
          controllers[slot] = undefined;
          onDisconnect(slot);
        },
        { once: true },
      );
      return { slot, model };
    } catch (error) {
      controllers[slot] = undefined;
      device.gatt?.disconnect();
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    connect,
    poll(playerCount) {
      const players: PlayerInput[] = Array.from({ length: playerCount }, () => NO_INPUT);
      controllers.forEach((controller, slot) => {
        if (!controller) return;
        const player = Math.min(slot, playerCount - 1); // solo: both controllers move player 1
        players[player] = mergeInputs(players[player], mergeInputs(controller.input, controller.tapped));
        controller.tapped = NO_INPUT;
      });
      return players;
    },
  };
}

async function pickDevice(bluetooth: Bluetooth): Promise<BluetoothDevice | null> {
  try {
    // Filter by maker, not by name: a controller can show up without a name.
    return await bluetooth.requestDevice({
      filters: [{ manufacturerData: [{ companyIdentifier: NINTENDO_COMPANY_ID }] }],
      optionalServices: [SERVICE],
    });
  } catch (error) {
    if (isNotFound(error)) return null;
    throw new Error("The browser could not open the Bluetooth list. Check that Bluetooth is on and try again.", {
      cause: error,
    });
  }
}

async function setUp(controller: Controller) {
  try {
    const server = await controller.device.gatt?.connect();
    const service = await server?.getPrimaryService(SERVICE);
    const characteristics = (await service?.getCharacteristics()) ?? [];
    const find = (uuid: string) => characteristics.find((characteristic) => characteristic.uuid === uuid);

    const reports = find(INPUT);
    const command = find(COMMAND);
    if (!reports || !command) throw new DOMException("Missing characteristic", NOT_FOUND);
    const model: ControllerModel = find(LEFT_ONLY) ? "joycon-left" : find(RIGHT_ONLY) ? "joycon-right" : "pro";

    reports.addEventListener("characteristicvaluechanged", () => {
      const input = reports.value && decodeReport(model, reports.value);
      if (!input) return;
      controller.input = input;
      controller.tapped = mergeInputs(controller.tapped, input);
    });
    await reports.startNotifications();
    return { model, command };
  } catch (error) {
    const message = isNotFound(error)
      ? "That is not a Switch 2 controller. Pick a Joy-Con 2 or a Pro Controller 2."
      : "Could not connect to the controller. Hold its sync button until the lights flash and try again.";
    throw new Error(message, { cause: error });
  }
}

/** Shows the player number on the controller, again and again to keep the link alive. Returns a stop function. */
function keepLightOn(command: BluetoothRemoteGATTCharacteristic, slot: Slot): () => void {
  let writing = false;
  async function write() {
    if (writing) return; // writes must not overlap
    writing = true;
    try {
      await command.writeValueWithoutResponse(playerLightCommand(slot));
    } catch {
      // One lost write does no harm: the next one comes in a second.
    } finally {
      writing = false;
    }
  }
  void write();
  const timer = setInterval(write, KEEP_ALIVE_MS);
  return () => clearInterval(timer);
}

function stillConnecting(): Error {
  return new Error("The controller is still connecting. Hold its sync button again until the lights flash.");
}

function isNotFound(error: unknown): boolean {
  return (error as Error).name === NOT_FOUND;
}
