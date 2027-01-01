# videogame-school-project-2027

A small platform game for one or two players. It runs in Chrome on your laptop.

## Run it

You need [Node](https://nodejs.org) 24 or newer and Google Chrome.

```sh
npm install     # only the first time
npm run dev
```

Open the address it prints (<http://localhost:5173>) in Chrome. To change between 1 and 2 players, reload the page.

| Command | What it does |
| --- | --- |
| `npm run dev` | Plays the game. The page reloads when you change a file. |
| `npm test` | Tests the rules, the keyboard and the controllers, without a browser. |
| `npm run test:e2e` | Tests the real page in Chrome. |
| `npm run build` | Checks the types and makes the final files in `dist/`. |

## How to play

Collect coins, jump on enemies, and get to the flag. With two players, both must reach it. You have unlimited lives.

| | Walk | Jump | Run | Pause, go on, play again |
| --- | --- | --- | --- | --- |
| Keyboard, player 1 | A / D | W | Left Shift | Enter |
| Keyboard, player 2 | ← / → | ↑ | Right Shift | Enter |
| Left Joy-Con 2, sideways | Stick | ◀ or ▼ | ▲ or ▶ | − |
| Right Joy-Con 2, sideways | Stick | A or X | B or Y | + |
| Pro Controller 2 | Left stick or ◀ ▶ | A or B | X or Y | + or − |

- Hold jump to jump higher.
- Hold a Joy-Con sideways with the rail (the side that clicks into the console) up.
- With one player, all keys and controllers move player 1.

## Connect a Switch 2 controller

1. Turn the Switch 2 off, or take the controller away from it. Otherwise the controller connects to the console.
2. Do **not** pair the controller in the Mac's Bluetooth settings.
3. In the game, click **Connect controller**. A running game pauses; press Enter, + or − to go on when you are ready.
4. While the list is open, hold the small sync button on the controller until its lights flash. The list shows only
   Nintendo devices, so it stays empty until then.
5. Pick the controller. It may show up as an unknown device.
6. Wait for the "connected" message. If it does not come, hold the sync button again. The game gives up after one minute.

The first controller is player 1 (one light) and the second is player 2 (two lights). If a controller disconnects, the
game pauses. Connect it again the same way.

Nintendo does not document how these controllers work, so a controller update could break this. The keyboard always works.

## Draw a level

Levels are text. Change `src/levels/level1.ts` and save:

| Character | Meaning |
| --- | --- |
| `#` | ground |
| `o` | coin |
| `e` | enemy |
| `P` | start (exactly one) |
| `F` | flag (exactly one) |
| `.` or space | empty |

A walking jump goes 3 tiles up and 4 tiles across. The screen shows 20 tiles across and the full height of the level, so
keep levels about 11 rows high.

## How the code is split

The rules of the game do not know about the browser. They only talk to two small interfaces, called ports. Each platform
writes its own adapters, the code that connects a port to the real thing.

| Where | What |
| --- | --- |
| `src/core/` | The rules: level, movement, enemies, score, pause. No browser code. |
| `src/core/ports.ts` | The ports: `InputSource` (which buttons are down) and `Renderer` (draw this). |
| `src/adapters/browser/` | The browser adapters: keyboard, Switch 2 controllers, canvas. |
| `src/main.ts` | Puts the pieces together. |

To add a platform, write these three things and leave `src/core/` as it is:

1. An `InputSource`: `poll()` returns the buttons of each player.
2. A `Renderer`: `render()` draws the game state.
3. A main file that calls `createSession(...)`, and then `session.advance(ms)` on every frame.

A platform that cannot run JavaScript needs the core translated to its own language.
