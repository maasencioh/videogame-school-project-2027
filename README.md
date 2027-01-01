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

A black hole opened over the forest. The turtle boss and the hunter came out and cut down all the trees to steal the fruit.
Rabbit (player 1) and Gorilla (player 2) get it back. Gather fruit, defeat the mushrooms and flying
turtles, and get to the flag.

| | Move | Jump | Gather | Punch | Super power | Pause, go on, play again |
| --- | --- | --- | --- | --- | --- | --- |
| Keyboard, player 1 | A / D | W | F | G | H | Enter |
| Keyboard, player 2 | ← / → | ↑ | 1st key right of M | 2nd key right of M | 3rd key right of M | Enter |
| Left Joy-Con 2, sideways | Stick | ▶ | ◀ | ▲ | ▼ | − |
| Right Joy-Con 2, sideways | Stick | Y | A | B | X | + |
| Pro Controller 2 | Left stick or ◀ ▶ | Y | A | B | X | + or − |

- Each player has 5 lives. An enemy or a pit costs 1. After that, enemies cannot hurt you for 1.5 seconds.
- Hold gather and touch a fruit to use it. It brings back a partner who is out. Otherwise it gives you 1 life, and with all
  5 lives it charges your super power.
- The golden fruits marked ×2 count as 2 fruits. They hang over pits: hold gather while you jump across.
- 5 fruits fill the charge. Rabbit then hits every enemy on the screen, and Gorilla throws a barrel that explodes.
- Mushrooms walk and turtles fly. Punch them or jump on them to defeat them.
- The level is won when every player who is not out is at the flag. When everybody is out, the level starts again.
- The start screen changes the language: French (the default), English or Spanish. All texts are in
  `src/adapters/browser/texts.ts`.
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
| `o` | fruit |
| `*` | special fruit, counts as 2 |
| `e` | mushroom, walks on the ground |
| `t` | turtle, flies around this place |
| `P` | start (exactly one) |
| `F` | flag (exactly one) |
| `.` or space | empty |

A jump goes 3 tiles up and 4 tiles across. The screen shows 20 tiles across and the full height of the level, so
keep levels about 11 rows high.

## How the code is split

The rules of the game do not know about the browser. They only talk to two small interfaces, called ports. Each platform
writes its own adapters, the code that connects a port to the real thing.

| Where | What |
| --- | --- |
| `src/core/` | The rules: level, movement, lives, fruit, powers, enemies, pause. No browser code. |
| `src/core/ports.ts` | The ports: `InputSource` (which buttons are down) and `Renderer` (draw this). |
| `src/adapters/browser/` | The browser adapters: keyboard, Switch 2 controllers, canvas, texts. |
| `src/main.ts` | Puts the pieces together. |

To add a platform, write these three things and leave `src/core/` as it is:

1. An `InputSource`: `poll()` returns the buttons of each player.
2. A `Renderer`: `render()` draws the game state.
3. A main file that calls `createSession(...)`, and then `session.advance(ms)` on every frame.

A platform that cannot run JavaScript needs the core translated to its own language.
