# Game requirements

## Story

Bugs Bunny and Donkey Kong (DK) were each at home in the forest when a black hole appeared in the sky. Out came Bowser Jr. in his vessel, with Elmer Fudd hanging from it. Their plan was to steal all the fruit of the forest, so they cut down all the trees. Bugs and DK team up to get the fruit back. Behind it all is Bowser Jr.'s grandfather, a very old dragon who wants all the fruit for himself.

## Overview

| Topic | Decision |
|---|---|
| Genre | Adventure, with a fight against a boss in each level |
| Style | Adventurous, like Mario or Zelda |
| View | From the side, with jumps |
| Players | 2, fully cooperative, playing at the same time. One player can also play alone, as Bugs Bunny |
| Setting | A deforested forest |
| Goal | Gather fruit and defeat the three bosses |
| Levels | 3, one per boss |
| Look | Fierce like cartoon villains, not cute. No blood, nothing too scary for a 7-year-old |

## Controls

Each player uses half a controller (one joystick and four buttons).

| Input | Action |
|---|---|
| Joystick | Move |
| Y | Jump |
| A | Gather objects (fruit) |
| B | Normal power |
| X | Super power |

- The left Joy-Con has no Y, A, B or X. Held sideways, its buttons in the same positions do the same jobs.
- On a keyboard:

| Action | Player 1 | Player 2 |
|---|---|---|
| Move | A and D | ← and → |
| Jump | W | ↑ |
| Gather | F | first key to the right of M (`,`) |
| Normal power | G | second key to the right of M (`.`) |
| Super power | H | third key to the right of M (`/`) |

## Playable characters

| Character | Normal power (B) | Super power (X) |
|---|---|---|
| Bugs Bunny | Punch | Frenzy of punches across the whole screen |
| Donkey Kong | Punch | Throws an explosive barrel |

## Lives

- Each player starts with 5 lives. This is also the maximum.
- A player loses 1 life when an enemy or an enemy attack hits them.
- A player with 0 lives is out until their partner brings them back with fruit.
- The game is over when both players are out. A player who plays alone is out, and the game is over, at 0 lives.
- After a game over, the players start the current level again, not the whole game.
- After losing a life, a player cannot be hurt for 2.5 seconds.
- Falling into a pit always costs 1 life. The player comes back on the last safe ground where they stood.
- After a fall, the direction that the player was holding does nothing until they let go of it once. Otherwise, a child who keeps holding the stick walks straight back into the pit.
- Both players start every level with 5 lives and no charge.

## Fruit

A fruit is used as soon as it is gathered. The first rule that applies wins:

1. If the partner is out, the partner comes back with 1 life (one fruit is enough, and this comes before healing).
2. If the player has lost lives, the player recovers 1 life.
3. Otherwise, the player's super power charge goes up by 1.

If lives and charge are both full, the fruit stays on the ground.

### Special fruit

- Special fruits are over the pits, so gathering one takes a brave jump.
- A special fruit counts as 2 fruits: the rules above apply twice. For example, it can bring back the partner and also heal the player.
- If only one of the two can be used, the special fruit is used up. If none can, it stays.

Level 1 has 22 fruits, and 3 of them are special. With 30 the game was too easy, and 15 were too few.

## Super power

- 5 fruits fill the charge.
- It can only be used when the charge is full.
- Using it empties the charge.
- Each player has their own charge.

## Enemies

| Enemy | Role | Normal attack | Super attack | Hits to defeat |
|---|---|---|---|---|
| Champignons | Walk on the ground in the levels | Hurt on contact | None | 1 |
| Flying turtles | Fly in the levels, only a few of them | Hurt on contact | None | 1 |
| Elmer Fudd | Boss of level 1 | Punch | Hit with his axe | 10 |
| Bowser Jr. | Boss of level 2 | Punch | Ink that becomes an ink monster | 15 |
| The old dragon | Final boss, level 3 | Swipe with the back arm | Burns the ground in front of him | 20 |

- Champignons and flying turtles are defeated with normal powers or super powers, or by jumping on them.
- Bosses show a warning before each attack. Only their attacks hurt: touching a boss does not.
- New fruit appears during a boss fight, so that a player can bring back a partner who is out.
- Hits from both players count toward the same boss total.
- A super power counts as 3 hits on a boss.

### Boss fights

- The fight starts when the players reach the end of the level. From then on, the screen stays there until the boss is defeated.
- Bosses walk towards the nearest player. When they are close, they punch.
- A boss that was hit cannot be hit again for a moment, so the fight does not end in two seconds. A super power always counts.
- Jumping on a boss counts as 1 hit. The player bounces off to the side, and the next jump counts only after standing on the ground again.
- **Hunter's super attack:** he raises his axe and jumps slowly towards a player. A mark on the ground shows where he lands. Then the axe comes down. Players who are still there lose a life. After that his axe is stuck for a moment: the best time to punch him.
- **Turtle boss's super attack:** he throws ink towards a player. It makes a puddle, and the ink monster grows out of it.
- Everybody punches with the back arm: it crosses in front of the body, and the front arm stays at rest.

- **Old dragon's super attack:** he breathes in and his shell glows, then he burns the ground in front of him. Small flames stay on the ground for 3 seconds and hurt on contact. Players escape by jumping onto a platform or running behind him. After that he catches his breath: the best time to hit him.
- His fire does not burn fruit, because fruit is the only way to bring back a partner who is out.

### Ink monster

- Looks like a hungry plant made of ink. It is our own design, not a copy of a plant from another game.
- It stays where it grew, and hurts on contact.
- Appears during the Bowser Jr. fight, when he uses his super attack.
- It cannot be defeated. Players must avoid it.
- It disappears by itself after 5 seconds.

## Levels

Each level has two parts:

1. **Exploration:** players cross the forest, gather fruit and face champignons and flying turtles.
2. **Boss fight:** players fight the boss. Defeating it wins the level.

| Level | Boss | After winning |
|---|---|---|
| 1 | Elmer Fudd | Level 2 starts |
| 2 | Bowser Jr. | Level 3 starts |
| 3 | The old dragon | The game is won |

Level 3 is the burnt forest at night, a bit harder than level 2, with 22 fruits, 3 of them special.

## Screen

- During the game: the number of the level at the top, the lives and charge of each player, and the health of the boss.
- Start screen: the story in a few lines, and the controls.

### Languages

- Every text that players see is in French, English or Spanish.
- The start screen has a button for each language. French is the first choice.
- The game remembers the language for the next time.

## Pause menu

Pausing the game shows a menu. It works with the stick and buttons of a controller, and with the keyboard.

| Option | What it does |
|---|---|
| Continue | Goes on with the game |
| Restart the level | Starts the current level again |
| Level 1, Level 2, Level 3 | Starts that level. All levels can be chosen from the beginning |
| Back to the start screen | Lets the players change between 1 and 2 players |

- Stick up or down chooses an option. A, + or − confirms it. On the keyboard: W and S, or the up and down arrows, and Enter, F or `,`.
- Continue is chosen first, so pressing + or − twice pauses and goes on, as before.
- The start screen also works with a controller: the stick chooses 1 or 2 players, and A, + or − starts.

## Screen stays awake

The screen of the computer does not go to sleep while somebody is playing, also when they only use controllers. When the game is paused or on the start screen, it can sleep as usual.

## Delivery

1. Characters, lives, fruit, powers, champignons, flying turtles, and the exploration part of level 1. It ends at a flag for now.
2. Both bosses, the ink monster and level 2.
3. The pause menu.
4. The fierce new look: both heroes with two arms and a scarf, and Bowser Jr. with blue hair in a flying vessel with a skull and flames.
5. Level 3 with the old dragon.

## Not included

Sound, animated story scenes, saving progress, and online play.

## Acceptance criteria

### Fruit and lives

- **Given** a player has 4 lives, **when** they gather a fruit, **then** they have 5 lives and their charge does not change.
- **Given** a player has 5 lives and a charge of 2, **when** they gather a fruit, **then** their charge is 3.
- **Given** one player is out, **when** the other gathers a fruit, **then** the first player returns with 1 life.
- **Given** a player has 4 lives and a charge of 2, **when** they gather a special fruit, **then** they have 5 lives and a charge of 3.
- **Given** a player has 5 lives, **when** a champignon or a flying turtle touches them, **then** they have 4 lives.
- **Given** one player is out and the other has 1 life, **when** the second is hit, **then** the game is over.
- **Given** the game is over in level 2, **when** the players start again, **then** they are at the start of level 2 with 5 lives each.
- **Given** a player lost a life less than 2.5 seconds ago, **when** a champignon or a flying turtle touches them, **then** they lose nothing.
- **Given** a player has 5 lives, **when** they fall into a pit, **then** they come back on the last safe ground with 4 lives.

### Powers

- **Given** a charge of 4, **when** the player presses X, **then** nothing happens.
- **Given** a charge of 5, **when** the player presses X, **then** the super power is used and the charge is 0.
- **Given** a champignon or a flying turtle is within reach, **when** the player presses B, **then** it is defeated.
- **Given** a champignon or a flying turtle, **when** a player lands on it, **then** it is defeated and the player bounces.

### Bosses

- **Given** Elmer Fudd has taken 9 hits, **when** either player hits him, **then** he is defeated and level 2 starts.
- **Given** Bowser Jr. has taken 14 hits, **when** either player hits him, **then** he is defeated and level 3 starts.
- **Given** the old dragon has taken 19 hits, **when** either player hits him, **then** he is defeated and the game is won.
- **Given** a fruit is on the ground, **when** the old dragon burns the ground, **then** the fruit stays.
- **Given** the ink monster is on screen, **when** a player hits it, **then** it is not defeated.
- **Given** the ink monster appeared 5 seconds ago, **when** the time runs out, **then** it disappears.

## Character rights

Bugs Bunny and Elmer Fudd belong to Warner Bros. Donkey Kong, Bowser Jr. and the Koopas belong to Nintendo.

This repository is public, so the game only uses our own simple shapes drawn in code, with neutral names:

| In this document | In the game |
|---|---|
| Bugs Bunny | Rabbit |
| Donkey Kong | Gorilla, dark red like wine |
| Koopas (now only as the flying ones) | Flying turtles |
| Elmer Fudd | Hunter |
| Bowser Jr. | Turtle boss |
| His grandfather | The old dragon |
