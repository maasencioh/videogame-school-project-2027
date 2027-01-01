// R7, R8, R10 and R13 are numbers of the first delivery (solo, start button and keys, lost controller, quick taps). Those rules still hold.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { createSwitch2 } from "../src/adapters/browser/switch2.ts";
import { TEXTS } from "../src/adapters/browser/texts.ts";
import type { Language } from "../src/adapters/browser/texts.ts";
import type { PlayerInput } from "../src/core/ports.ts";
import { createFakeBluetooth } from "./fakeBluetooth.ts";
import type { FailAt } from "./fakeBluetooth.ts";
import { LEFT_STICK, report, stick } from "./switch2Report.ts";

const input = (held: Partial<PlayerInput> = {}): PlayerInput => ({ left: false, right: false, up: false, down: false, jump: false, gather: false, punch: false, superPower: false, start: false, ...held });
const light = (mask: number) => [0x09, 0x91, 0x01, 0x07, 0, 0x08, 0, 0, mask, 0, 0, 0, 0, 0, 0, 0];
const P1_LIGHT = light(0x01);
const P2_LIGHT = light(0x03);
const JUMP = report({ buttons: [0x01, 0, 0] }); // Y on a Pro Controller 2
const REST = report();

/** Let every pending promise finish. setImmediate is not one of the fake timers. */
const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
};
const seconds = async (count: number) => {
  for (let i = 0; i < count; i++) {
    mock.timers.tick(1000);
    await flush();
  }
};

function setup() {
  const fake = createFakeBluetooth();
  const dropped: number[] = [];
  const switch2 = createSwitch2(fake.bluetooth as unknown as Bluetooth, (slot) => dropped.push(slot));
  const connect = async (...args: Parameters<typeof fake.createDevice>) => {
    const controller = fake.createDevice(...args);
    fake.picks.push(controller);
    const result = await switch2.connect();
    await flush();
    return { controller, result };
  };
  return { fake, dropped, switch2, connect };
}

/** A message for a parent: a sentence, not a raw browser error. */
const clearMessage = (about: RegExp) => (e: unknown) => {
  assert.ok(e instanceof Error, "an Error is thrown");
  assert.match(e.message, about);
  assert.doesNotMatch(e.message, /UUID|GATT|radio trouble|undefined|\[object/, "no technical text");
  assert.ok(e.message.length > 15, "a full sentence");
  return true;
};

beforeEach(() => mock.timers.enable({ apis: ["setInterval", "setTimeout"] }));
afterEach(() => mock.timers.reset());

describe("R1 controllers: connecting", () => {
  it("GIVEN no controller WHEN polled THEN nobody presses anything", () => {
    const { switch2 } = setup();
    assert.deepEqual(switch2.poll(1), [input()]);
    assert.deepEqual(switch2.poll(2), [input(), input()]);
  });

  it("GIVEN the picker WHEN it opens THEN it shows only Nintendo devices and may use the controller service", async () => {
    const { fake, connect } = setup();
    await connect("pro");
    // Nothing else: Chrome refuses a request with both filters and acceptAllDevices.
    assert.deepEqual(fake.requests, [
      { filters: [{ manufacturerData: [{ companyIdentifier: 0x0553 }] }], optionalServices: ["ab7de9be-89fe-49ad-828f-118f09df7fd0"] },
    ]);
  });

  for (const model of ["pro", "joycon-left", "joycon-right"] as const) {
    it(`GIVEN a ${model} WHEN connected THEN it is recognised and is player 1`, async () => {
      assert.deepEqual((await setup().connect(model)).result, { slot: 0, model });
    });
  }

  it("GIVEN two controllers WHEN connected one after the other THEN they are player 1 and player 2, and their lights show it", async () => {
    const { connect, switch2 } = setup();
    const first = await connect("joycon-left");
    const second = await connect("joycon-right");
    assert.equal(first.result?.slot, 0);
    assert.equal(second.result?.slot, 1);
    assert.deepEqual(first.controller.log.writes[0], P1_LIGHT);
    assert.deepEqual(second.controller.log.writes[0], P2_LIGHT);
    first.controller.send(report({ buttons: [0, 0, 0x04] })); // RIGHT = jump on the left Joy-Con
    second.controller.send(report({ buttons: [0x04, 0, 0] })); // B = punch on the right Joy-Con
    assert.deepEqual(switch2.poll(2), [input({ jump: true }), input({ punch: true })]);
  });

  it("GIVEN two controllers in solo WHEN either is used THEN both control player 1", async () => {
    const { connect, switch2 } = setup();
    const first = await connect("pro");
    const second = await connect("pro");
    second.controller.send(report({ [LEFT_STICK]: stick(4000, 2048) }));
    assert.deepEqual(switch2.poll(1), [input({ right: true })]);
    first.controller.send(JUMP);
    assert.deepEqual(switch2.poll(1), [input({ right: true, jump: true })]);
  });

  it("GIVEN a held button WHEN polled many times THEN it stays pressed until the controller reports its release", async () => {
    const { connect, switch2 } = setup();
    const { controller } = await connect("pro");
    controller.send(JUMP);
    for (let i = 0; i < 5; i++) assert.equal(switch2.poll(1)[0]!.jump, true);
    controller.send(REST);
    switch2.poll(1);
    assert.equal(switch2.poll(1)[0]!.jump, false);
  });

  it("GIVEN a broken short report WHEN it arrives THEN it is ignored and the held buttons stay", async () => {
    const { connect, switch2 } = setup();
    const { controller } = await connect("pro");
    controller.send(JUMP);
    controller.send([1, 2, 3]);
    switch2.poll(1);
    assert.deepEqual(switch2.poll(1), [input({ jump: true })]);
  });
});

describe("R1 controllers: refusing", () => {
  it("GIVEN two controllers WHEN a third is connected THEN it is refused with a clear message and the two go on", async () => {
    const { fake, connect, switch2, dropped } = setup();
    const first = await connect("pro");
    const second = await connect("pro");
    const third = fake.createDevice("pro");
    fake.picks.push(third);
    await assert.rejects(switch2.connect(), clearMessage(/two|2/i));
    await flush();
    assert.equal(third.log.connected, false);
    assert.deepEqual(third.log.writes, []);
    assert.deepEqual(dropped, []);
    first.controller.send(JUMP);
    second.controller.send(JUMP);
    assert.deepEqual(switch2.poll(2), [input({ jump: true }), input({ jump: true })]);
  });

  for (const other of ["headphones", "other-nintendo"] as const) it(`GIVEN ${other} are chosen WHEN connecting THEN the message says what is wrong, they are let go, and player 1 is still free`, async () => {
    const { fake, connect, switch2, dropped } = setup();
    const headphones = fake.createDevice(other);
    fake.picks.push(headphones);
    await assert.rejects(switch2.connect(), clearMessage(/controller/i));
    await flush();
    assert.equal(headphones.log.connected, false);
    assert.ok(headphones.log.disconnectCalls >= 1, "the game should disconnect the wrong device");
    assert.deepEqual(dropped, [], "a device that never was a player does not pause the game");
    assert.equal((await connect("pro")).result?.slot, 0);
  });

  it("GIVEN the picker is cancelled WHEN connecting THEN it is not an error and player 1 is still free", async () => {
    const { fake, connect, switch2, dropped } = setup();
    fake.picks.push(new DOMException("User cancelled the requestDevice() chooser.", "NotFoundError"));
    assert.equal(await switch2.connect(), null);
    assert.deepEqual(dropped, []);
    assert.equal((await connect("pro")).result?.slot, 0);
  });

  it("GIVEN the browser does not allow Bluetooth WHEN connecting THEN that is an error, not a cancelled picker", async () => {
    const { fake, connect, switch2 } = setup();
    fake.picks.push(new DOMException("Access to the feature is disallowed by permissions policy.", "SecurityError"));
    await assert.rejects(switch2.connect(), clearMessage(/./));
    assert.equal((await connect("pro")).result?.slot, 0);
  });

  for (const failAt of ["connect", "service", "characteristic", "notify"] as FailAt[]) {
    it(`GIVEN the connection fails at the ${failAt} step WHEN connecting THEN there is a clear message and nothing is left behind`, async () => {
      const { fake, connect, switch2, dropped } = setup();
      const broken = fake.createDevice("pro", { failAt });
      fake.picks.push(broken);
      await assert.rejects(switch2.connect(), clearMessage(/./));
      await seconds(3);
      assert.equal(broken.log.connected, false, "the device is let go");
      assert.deepEqual(broken.log.writes, [], "no light and no keep-alive");
      assert.deepEqual(dropped, []);
      assert.equal((await connect("pro")).result?.slot, 0, "player 1 is still free");
    });
  }

  /** A connect whose end can be watched, to a controller that only answers when the gate opens. */
  const slowConnect = async () => {
    const all = setup();
    let answer = () => {};
    const controller = all.fake.createDevice("joycon-right", { gate: new Promise<void>((resolve) => (answer = resolve)) });
    all.fake.picks.push(controller);
    const end: { result?: unknown; failure?: unknown } = {};
    void all.switch2.connect().then((result) => (end.result = result), (e) => (end.failure = e));
    await flush();
    return { ...all, controller, end, answer };
  };

  it("GIVEN a controller that answers after 41 seconds, as a real one did, WHEN connecting THEN it is connected", async () => {
    const { end, answer, controller } = await slowConnect();
    await seconds(41);
    assert.deepEqual(end, {});
    answer();
    await flush();
    assert.deepEqual(end.result, { slot: 0, model: "joycon-right" });
    await seconds(60);
    assert.equal(controller.log.connected, true, "the time limit is over once it is connected");
  });

  it("GIVEN a controller that never answers WHEN 60 seconds pass THEN there is a clear message and the slot is free", async () => {
    const { end, connect } = await slowConnect();
    await seconds(59);
    assert.deepEqual(end, {}, "it gets the full 60 seconds");
    await seconds(1);
    clearMessage(/sync/i)(end.failure);
    assert.equal((await connect("pro")).result?.slot, 0);
  });

  it("GIVEN a controller that is still connecting WHEN it is chosen again THEN the message says so and the first try goes on", async () => {
    const { fake, switch2, controller, end, answer } = await slowConnect();
    fake.picks.push(controller);
    await assert.rejects(switch2.connect(), (e) => {
      clearMessage(/still connecting/i)(e);
      assert.match((e as Error).message, /sync/i);
      assert.doesNotMatch((e as Error).message, /already connected/i);
      return true;
    });
    answer();
    await flush();
    assert.deepEqual(end.result, { slot: 0, model: "joycon-right" });
    fake.picks.push(controller);
    await assert.rejects(switch2.connect(), clearMessage(/already connected/i));
    assert.equal(controller.log.connected, true);
  });

  it("GIVEN a connected controller WHEN a minute passes THEN it is still connected", async () => {
    const { connect, dropped } = setup();
    const { controller } = await connect("pro");
    await seconds(60);
    assert.equal(controller.log.connected, true);
    assert.deepEqual(dropped, []);
  });

  for (const dropAt of ["service", "characteristic", "notify"] as FailAt[]) {
    it(`GIVEN the controller switches off at the ${dropAt} step WHEN connecting THEN it does not keep a player slot`, async () => {
      const { fake, connect, switch2 } = setup();
      const gone = fake.createDevice("pro", { dropAt });
      fake.picks.push(gone);
      await assert.rejects(switch2.connect(), clearMessage(/./));
      await seconds(3);
      assert.deepEqual(gone.log.writes, []);
      assert.equal((await connect("pro")).result?.slot, 0);
    });
  }
});

describe("R1 controllers: two connects at the same time", () => {
  const gate = () => {
    let openGate = () => {};
    const promise = new Promise<void>((resolve) => (openGate = resolve));
    return { promise, open: () => openGate() };
  };
  const slots = (results: PromiseSettledResult<{ slot: number } | null>[]) =>
    results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value.slot] : []));

  it("GIVEN the button is clicked twice WHEN both controllers connect THEN they never share a slot, whoever is first", async () => {
    for (const firstDone of [0, 1]) {
      const { fake, switch2 } = setup();
      const gates = [gate(), gate()];
      const controllers = gates.map((g) => fake.createDevice("pro", { gate: g.promise }));
      fake.picks.push(...controllers);
      const both = [switch2.connect(), switch2.connect()];
      const settled = Promise.allSettled(both);
      await flush();
      gates[firstDone]!.open();
      await flush();
      gates[1 - firstDone]!.open();
      const taken = slots(await settled);
      await flush();
      assert.ok(taken.length >= 1, "at least one is connected");
      assert.equal(new Set(taken).size, taken.length, `slots ${taken} are shared`);
      if (taken.length === 2) {
        assert.deepEqual([...taken].sort(), [0, 1]);
        const lights = controllers.map((c) => c.log.writes[0]?.[8]).sort();
        assert.deepEqual(lights, [0x01, 0x03]);
      }
    }
  });

  it("GIVEN one free slot WHEN two connect at once THEN exactly one gets it and the other is refused", async () => {
    const { fake, connect, switch2 } = setup();
    await connect("pro");
    const gates = [gate(), gate()];
    const controllers = gates.map((g) => fake.createDevice("pro", { gate: g.promise }));
    fake.picks.push(...controllers);
    const settled = Promise.allSettled([switch2.connect(), switch2.connect()]);
    await flush();
    for (const g of gates) g.open();
    const results = await settled;
    await flush();
    assert.deepEqual(slots(results), [1]);
    assert.equal(results.filter((r) => r.status === "rejected").length, 1);
    assert.equal(controllers.filter((c) => c.log.connected).length, 1, "the refused one is not left connected");
  });

  it("GIVEN a connect that fails while another one works WHEN both are done THEN the free slot can be used again", async () => {
    const { fake, connect, switch2 } = setup();
    const slow = gate();
    fake.picks.push(fake.createDevice("pro", { gate: slow.promise, failAt: "connect" }), fake.createDevice("pro"));
    const settled = Promise.allSettled([switch2.connect(), switch2.connect()]);
    await flush();
    slow.open();
    const taken = slots(await settled);
    const next = (await connect("pro")).result?.slot;
    assert.deepEqual([...taken, next].sort(), taken.length ? [0, 1] : [0]);
  });

  it("GIVEN a connected controller WHEN the same one is chosen again THEN it does not become player 2 as well", async () => {
    const { fake, connect, switch2 } = setup();
    const { controller } = await connect("pro");
    fake.picks.push(controller);
    await switch2.connect().catch(() => null);
    await flush();
    controller.send(JUMP);
    const pressed = switch2.poll(2).filter((p) => p.jump).length;
    assert.equal(pressed, 1, "one controller plays one player");
    assert.equal((await connect("pro")).result?.slot, 1, "player 2 is still free for somebody else");
  });
});

describe("R1 controllers: keep-alive", () => {
  it("GIVEN a connected controller WHEN time passes THEN its light is sent again every second", async () => {
    const { connect } = setup();
    const { controller } = await connect("pro");
    assert.deepEqual(controller.log.writes, [P1_LIGHT]);
    mock.timers.tick(900);
    await flush();
    assert.equal(controller.log.writes.length, 1);
    mock.timers.tick(100);
    await flush();
    assert.equal(controller.log.writes.length, 2);
    await seconds(20);
    assert.equal(controller.log.writes.length, 22);
    for (const write of controller.log.writes) assert.deepEqual(write, P1_LIGHT);
  });

  it("GIVEN a write that fails WHEN time passes THEN the game goes on and tries again", async () => {
    const { connect, switch2, dropped } = setup();
    const { controller } = await connect("pro");
    controller.log.writeMode = "fail";
    await seconds(3);
    assert.equal(controller.log.writes.length, 4);
    controller.log.writeMode = "ok";
    await seconds(2);
    assert.equal(controller.log.writes.length, 6);
    assert.deepEqual(dropped, []);
    controller.send(JUMP);
    assert.equal(switch2.poll(1)[0]!.jump, true);
  });

  it("GIVEN a slow write WHEN the next second comes THEN a second write is not started until the first is done", async () => {
    const { connect } = setup();
    const { controller } = await connect("pro");
    controller.log.writeMode = "wait";
    await seconds(5);
    assert.equal(controller.log.mostWritesAtOnce, 1);
    assert.equal(controller.log.writes.length, 2);
    controller.log.writeMode = "ok";
    controller.finishWrites();
    await flush();
    await seconds(3);
    assert.ok(controller.log.writes.length >= 5, "writing goes on after the slow one");
    assert.equal(controller.log.mostWritesAtOnce, 1);
  });
});

describe("R10 disconnect", () => {
  it("GIVEN held buttons WHEN the controller drops THEN they are released, the game is told once, and the keep-alive stops", async () => {
    const { connect, switch2, dropped } = setup();
    const { controller } = await connect("pro");
    controller.send(report({ buttons: [0x0f, 0, 0x04] }));
    controller.drop();
    assert.deepEqual(dropped, [0]);
    assert.deepEqual(switch2.poll(1), [input()]);
    const { length } = controller.log.writes;
    await seconds(5);
    assert.equal(controller.log.writes.length, length);
    assert.deepEqual(dropped, [0]);
  });

  it("GIVEN player 1's controller drops WHEN another connects THEN it is player 1, and player 2 kept playing", async () => {
    const { connect, switch2, dropped } = setup();
    const first = await connect("joycon-left");
    const second = await connect("pro");
    first.controller.drop();
    assert.deepEqual(dropped, [0]);
    second.controller.send(JUMP);
    assert.deepEqual(switch2.poll(2), [input(), input({ jump: true })]);
    const again = await connect("joycon-right");
    assert.deepEqual(again.result, { slot: 0, model: "joycon-right" });
    assert.deepEqual(again.controller.log.writes[0], P1_LIGHT);
    assert.deepEqual(switch2.poll(2), [input(), input({ jump: true })]);
  });

  it("GIVEN the same controller WHEN it drops and is connected again THEN it works, with one report read once", async () => {
    const { fake, connect, switch2, dropped } = setup();
    await connect("pro");
    const { controller } = await connect("pro");
    controller.drop();
    assert.deepEqual(dropped, [1]);
    fake.picks.push(controller);
    assert.deepEqual(await switch2.connect(), { slot: 1, model: "pro" });
    await flush();
    controller.send(JUMP);
    assert.deepEqual(switch2.poll(2), [input(), input({ jump: true })]);
    const before = controller.log.writes.length;
    await seconds(3);
    assert.equal(controller.log.writes.length, before + 3, "one keep-alive, not two");
    controller.drop();
    assert.deepEqual(dropped, [1, 1]);
  });

  it("GIVEN both drop WHEN they come back THEN the first one back is player 1", async () => {
    const { connect, dropped } = setup();
    const first = await connect("pro");
    const second = await connect("pro");
    second.controller.drop();
    first.controller.drop();
    assert.deepEqual(dropped, [1, 0]);
    assert.equal((await connect("pro")).result?.slot, 0);
    assert.equal((await connect("pro")).result?.slot, 1);
  });

  it("GIVEN a write is still open WHEN the controller drops THEN nothing breaks and a new one works", async () => {
    const { connect } = setup();
    const { controller } = await connect("pro");
    controller.log.writeMode = "wait";
    await seconds(1);
    controller.drop();
    controller.log.writeMode = "fail";
    controller.finishWrites();
    await seconds(2);
    const next = await connect("pro");
    await seconds(2);
    assert.equal(next.controller.log.writes.length, 3);
  });
});

describe("R13 controllers: timing", () => {
  it("GIVEN a press and release between two polls WHEN polled THEN each counts for exactly one poll", async () => {
    const presses = {
      jump: report({ buttons: [0x01, 0, 0] }),
      gather: report({ buttons: [0x08, 0, 0] }),
      punch: report({ buttons: [0x04, 0, 0] }),
      superPower: report({ buttons: [0x02, 0, 0] }),
      start: report({ buttons: [0, 0x02, 0] }),
      left: report({ [LEFT_STICK]: stick(0, 2048) }),
      right: report({ [LEFT_STICK]: stick(4095, 2048) }),
    };
    const { connect, switch2 } = setup();
    const { controller } = await connect("pro");
    for (const [button, press] of Object.entries(presses)) {
      controller.send(press);
      controller.send(REST);
      assert.deepEqual(switch2.poll(1), [input({ [button]: true })], `${button} was lost`);
      assert.deepEqual(switch2.poll(1), [input()], `${button} is stuck`);
    }
  });
});

describe("R21 controllers: errors in the language of the moment", () => {
  const LANGUAGES = ["fr", "en", "es"] as const;
  type ErrorText = "tooManyControllers" | "alreadyConnected" | "stillConnecting" | "listDidNotOpen" | "wrongDevice" | "couldNotConnect";

  const speaking = () => {
    const fake = createFakeBluetooth();
    const now = { language: "en" as Language };
    const switch2 = createSwitch2(fake.bluetooth as unknown as Bluetooth, () => {}, () => TEXTS[now.language]);
    const pick = (...devices: (ReturnType<typeof fake.createDevice> | DOMException)[]) => fake.picks.push(...devices);
    /** Connects and gives the message of the error. */
    const failure = async () => {
      const error = await switch2.connect().then(() => null, (e: unknown) => e);
      assert.ok(error instanceof Error, "an Error is thrown");
      return error.message;
    };
    return { fake, now, switch2, pick, failure };
  };
  type Setup = ReturnType<typeof speaking>;

  const causes: Record<ErrorText, (s: Setup) => Promise<string>> = {
    tooManyControllers: async ({ fake, switch2, pick, failure }) => {
      pick(fake.createDevice("pro"), fake.createDevice("pro"), fake.createDevice("pro"));
      await switch2.connect();
      await switch2.connect();
      return failure();
    },
    alreadyConnected: async ({ fake, switch2, pick, failure }) => {
      const controller = fake.createDevice("pro");
      pick(controller, controller);
      await switch2.connect();
      return failure();
    },
    stillConnecting: async ({ fake, switch2, pick, failure }) => {
      const controller = fake.createDevice("pro", { gate: new Promise(() => {}) });
      pick(controller, controller);
      void switch2.connect().catch(() => {});
      await flush();
      return failure();
    },
    listDidNotOpen: ({ pick, failure }) => {
      pick(new DOMException("Access to the feature is disallowed by permissions policy.", "SecurityError"));
      return failure();
    },
    wrongDevice: ({ fake, pick, failure }) => {
      pick(fake.createDevice("headphones"));
      return failure();
    },
    couldNotConnect: ({ fake, pick, failure }) => {
      pick(fake.createDevice("pro", { failAt: "connect" }));
      return failure();
    },
  };

  for (const [name, cause] of Object.entries(causes)) {
    it(`GIVEN the error "${name}" WHEN it happens in each language THEN the message is in that language`, async () => {
      const messages = new Set<string>();
      for (const language of LANGUAGES) {
        const s = speaking();
        s.now.language = language;
        const message = await cause(s);
        assert.equal(message, TEXTS[language][name as ErrorText]);
        messages.add(message);
      }
      assert.equal(messages.size, 3, "three different sentences");
    });
  }

  it("GIVEN a controller that never answers WHEN 60 seconds pass THEN the message is in the language chosen in the meantime", async () => {
    const { fake, now, pick, failure } = speaking();
    pick(fake.createDevice("pro", { gate: new Promise(() => {}) }));
    now.language = "fr";
    const message = failure();
    await flush();
    now.language = "es";
    await seconds(60);
    assert.equal(await message, TEXTS.es.couldNotConnect);
  });

  it("GIVEN two errors WHEN the language changes in between THEN each is in the language of its own moment", async () => {
    const { fake, now, pick, failure } = speaking();
    for (const language of ["fr", "es", "en"] as const) {
      now.language = language;
      pick(fake.createDevice("headphones"));
      assert.equal(await failure(), TEXTS[language].wrongDevice);
    }
  });
});
