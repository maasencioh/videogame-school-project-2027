// Keeps the screen awake. Without this it goes to sleep during a game, because a controller does not count as activity.

/** Call it as often as you like: it only asks the browser when the answer changes, or when the page is back in view. */
export function createScreenLock(): (awake: boolean) => void {
  let wanted = false;
  let lock: Promise<WakeLockSentinel | undefined> | undefined;

  async function ask(): Promise<WakeLockSentinel | undefined> {
    try {
      return await navigator.wakeLock.request("screen");
    } catch {
      return undefined; // no support, a low battery or a hidden page: then the screen sleeps as usual
    }
  }

  /** Waits for a lock that is still on its way, so none stays behind. */
  async function letGo(): Promise<void> {
    const old = lock;
    lock = undefined;
    try {
      await (await old)?.release();
    } catch {
      // The browser already took it back.
    }
  }

  // The browser takes the lock back when the page is hidden.
  document.addEventListener("visibilitychange", () => {
    if (!wanted || document.visibilityState !== "visible") return;
    void letGo();
    lock = ask();
  });

  return (awake) => {
    if (awake === wanted) return;
    wanted = awake;
    if (awake) lock = ask();
    else void letGo();
  };
}
