// A pretend Web Bluetooth with pretend controllers, used by the unit tests and, in the page, by the browser tests.
// Everything lives inside one function with no outside names, because Playwright sends its source text to the page.
// Ids are written out again on purpose: a wrong id in the game must fail.

export type FakeModel = "pro" | "joycon-left" | "joycon-right" | "headphones" | "other-nintendo";
export type FailAt = "connect" | "service" | "characteristic" | "notify";

export function createFakeBluetooth() {
  const SERVICE = "ab7de9be-89fe-49ad-828f-118f09df7fd0";
  const INPUT = "ab7de9be-89fe-49ad-828f-118f09df7fd2";
  const COMMAND = "649d4ac9-8eb7-4e6c-af44-1ea54fe5f005";
  const LEFT_ONLY = "cc1bbbb5-7354-4d32-a716-a81cb241a32a";
  const RIGHT_ONLY = "d5a9e01e-2ffc-4cca-b20c-8b67142bf442";

  function createDevice(model: FakeModel, options: { failAt?: FailAt; gate?: Promise<unknown>; dropAt?: FailAt } = {}) {
    const device = new EventTarget();
    const log = {
      /** Every command the game wrote, as plain numbers. */
      writes: [] as number[][],
      writesAtOnce: 0,
      mostWritesAtOnce: 0,
      disconnectCalls: 0,
      connected: false,
      /** What the next writes do. "wait" keeps them open until finishWrites() is called. */
      writeMode: "ok" as "ok" | "fail" | "wait",
    };
    let notifying = false;
    let open: (() => void)[] = [];
    let abortConnect = () => {};
    const error = (name: string, message: string) => new DOMException(message, name);

    const drop = () => {
      if (!log.connected) return;
      log.connected = false;
      notifying = false;
      device.dispatchEvent(new Event("gattserverdisconnected"));
    };
    const reach = async (stage: FailAt) => {
      if (stage === "connect") {
        // As in the browser: disconnect() while connecting makes connect() fail.
        const aborted = new Promise((_, reject) => (abortConnect = () => reject(error("AbortError", "GATT connection aborted"))));
        await Promise.race([options.gate, aborted]);
      }
      if (options.failAt === stage) throw error("NetworkError", `radio trouble (${stage})`);
      if (options.dropAt === stage) drop();
      if (stage !== "connect" && !log.connected) throw error("NetworkError", "GATT Server is disconnected.");
    };

    const write = async (data: BufferSource) => {
      if (!log.connected) throw error("NetworkError", "GATT Server is disconnected.");
      const view = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
      log.writes.push([...view]);
      log.writesAtOnce += 1;
      log.mostWritesAtOnce = Math.max(log.mostWritesAtOnce, log.writesAtOnce);
      try {
        if (log.writeMode === "wait") await new Promise<void>((resolve) => open.push(resolve));
        if (log.writeMode === "fail") throw error("NetworkError", "GATT operation failed for unknown reason.");
      } finally {
        log.writesAtOnce -= 1;
      }
    };

    const makeCharacteristic = (uuid: string) => {
      const characteristic = new EventTarget() as EventTarget & Record<string, unknown>;
      return Object.assign(characteristic, {
        uuid,
        value: undefined as DataView | undefined,
        startNotifications: async () => {
          await reach("notify");
          notifying = true;
          return characteristic;
        },
        stopNotifications: async () => characteristic,
        writeValueWithoutResponse: write,
      });
    };
    // "other-nintendo" has the service but sends no button reports we know.
    const ids = model === "other-nintendo" ? [COMMAND] : [INPUT, COMMAND];
    if (model === "joycon-left") ids.push(LEFT_ONLY);
    if (model === "joycon-right") ids.push(RIGHT_ONLY);
    const characteristics = new Map(ids.map((id) => [id, makeCharacteristic(id)]));

    const service = {
      uuid: SERVICE,
      getCharacteristic: async (uuid: string) => {
        await reach("characteristic");
        const found = characteristics.get(uuid);
        if (!found) throw error("NotFoundError", `No Characteristics matching UUID ${uuid} found in Service.`);
        return found;
      },
      getCharacteristics: async () => {
        await reach("characteristic");
        return [...characteristics.values()];
      },
    };
    const gatt = {
      get connected() {
        return log.connected;
      },
      connect: async () => {
        await reach("connect");
        log.connected = true;
        return gatt;
      },
      disconnect: () => {
        log.disconnectCalls += 1;
        abortConnect();
        drop();
      },
      getPrimaryService: async (uuid: string) => {
        await reach("service");
        if (model === "headphones" || uuid !== SERVICE) throw error("NotFoundError", `No Services matching UUID ${uuid} found in Device.`);
        return service;
      },
    };
    Object.assign(device, { id: Math.random().toString(36), name: null, gatt });

    return {
      device,
      log,
      /** The controller switches off or goes out of reach. */
      drop,
      /** The controller sends one report. Nothing arrives before the game asked for notifications. */
      send: (bytes: ArrayLike<number>) => {
        const characteristic = characteristics.get(INPUT);
        if (!characteristic || !notifying) return;
        characteristic.value = new DataView(Uint8Array.from(bytes).buffer);
        characteristic.dispatchEvent(new Event("characteristicvaluechanged"));
      },
      finishWrites: () => {
        const finish = open;
        open = [];
        for (const resolve of finish) resolve();
      },
    };
  }

  type Device = ReturnType<typeof createDevice>;
  const picks: (Device | DOMException)[] = [];
  const requests: unknown[] = [];
  return {
    createDevice,
    /** What the person chooses in the next pickers: a device, or an error such as a cancelled picker. */
    picks,
    requests,
    bluetooth: {
      requestDevice: async (options: unknown) => {
        requests.push(options);
        const pick = picks.shift();
        if (!pick) throw new DOMException("User cancelled the requestDevice() chooser.", "NotFoundError");
        if (pick instanceof DOMException) throw pick;
        return pick.device;
      },
    },
  };
}
