# Raclette Rush — Game Brief

*Last updated: 2026-12-08 (the fun additions)*

## The pitch

A cheese wheel breaks loose from an Alpine chalet and races down the mountain. One button:
jump. Every rock, fence, fir tree and cow knocks a slice off the wheel; lose them all and
it's over. Pick up potatoes on the way down (a raclette needs them) and spend them on new
cheeses.

## Player fantasy

The joyful chaos of a runaway wheel: speed, close calls, and the slapstick of a cow
taking a slice. The player should laugh when they fail and want to go again right away.

## Platform and audience

- **Android (Play Store)** first, and playable in a browser. Landscape is recommended;
  portrait works.
- Short sessions (a run lasts 15 to 60 s), for everyone. The humour is about Swiss and
  French cheese, in French and English.

## Pillars

1. **One button, deep timing.** A tap gives a small hop, a long press a big jump. No other
   control, ever.
2. **The wheel is the health bar.** Damage shows on the hero itself, a slice at a time.
3. **Alpine and cheesy.** Every object, bonus and joke comes from the mountain and the
   raclette table (pan, pickle, potatoes, Hérens cows).

## Modes

| Mode | Status | What it is |
|------|--------|------------|
| **Adventure** (the main mode) | built | 10 fixed levels (`data/levels.json`), 500 m to 2,000 m, harder one after the other, and a secret 11th. Each ends at a finish arch; past it, the wheel rolls to a feast table where the guests greet it by the stars it brings. 1 to 3 stars; finishing a level opens the next. |
| **Quick Game** | built | The endless mountain from a random seed, harder the further you go. Goal: the record. |
| **Daily challenge** | built | A Quick Game on the day's mountain: its seed comes from the date (`src/game/daily.ts`), the same for everyone, so friends compare their end screens. The save keeps the day's best. |

### The Adventure

- **Fixed levels.** Each level is a seed, a length, a difficulty, the obstacles it allows, how often kickers and cliffs come, and the space between obstacles. The same seed builds the same mountain every time. A new level is one line in `data/levels.json`.
- **Fair by proof.** `src/game/solver.ts` searches each level for a way through without a single hit (every jump moment and length, going back when stuck); a unit test fails if any level has a spot that cannot be cleared. Levels 3, 7, 10 and 11 had such a spot with a first seed and were given another (with the extras for 3, 7 and 11).
- **Extras.** A level lists the extras it holds (`extras` in `data/levels.json`): a herd crossing (three cows to clear in one big jump; a hit bounces the wheel off their backs for one slice), a marmot (whistles before it pops out of its burrow; hit like a rock), a springboard (a sled on a kicker's lip that throws the wheel very high under an arc of potatoes), a barn (rolled through, potatoes on its shelves, a ceiling to bump into, a roof to roll on). They draw from their own random stream, so a level without them is unchanged; a level gets them twice as often as the Quick Game, which brings each in past a distance (`extras` in `data/config.json`).
- **Snow and night.** Level 7 is snowy: a white slope, and the player's jumps float (lighter gravity during a jump only, less drag). The secret level, "La descente aux lanternes", runs at night by lantern light and holds every extra; it opens once the ten levels all have three stars.
- **The ghost.** Each level keeps the player's best try (a finish beats none, a faster finish a slower one, else the furthest: `src/game/ghost.ts`); it rolls alongside as a see-through wheel on the next try.
- **Stars.** One for reaching the feast, one for half the level's potatoes, one for losing no slice (a hit the pan blocks does not count). A replay never takes stars away.
- **Losing.** The wheel breaks: the level starts again from the top.
- **The guests.** Seven friends of the owner, drawn after a photo (`src/render/guests.ts`, sheet `design/art/convives-v2.png`), stand behind a table for seven. They are described by their looks in the code, never by name. They greet the wheel by its stars: arms up for three, clapping for two, a shrug for one (and one asleep face down in the plate).
- **The finish.** The slope eases off before the line and lies flat after it; nothing to dodge or pick up near the line. The camera frames the arch and the table and comes closer while the guests cheer (`finish.celebrate` seconds), then the end screen shows the stars.
- **Shared with the Quick Game.** Potatoes and missions count in both; the record is the Quick Game's.
- **Difficulty, from the bot** (`npm run sim`), with the extras: an imperfect bot clears levels 1–4 and 8 every time, 5–7 50 % to 100 % of the time, level 9 10–20 %, level 10 every time and level 11 60–90 %. The order no longer follows the numbers (the herds make 5 and 9 harder): to check in playtests before tuning.

## The loop

Run → potatoes + mission rewards → shop (new cheese, or an accessory to wear) → run with new
strengths → longer runs → harder missions.

The fun on the way: a chain of potatoes picked up in one flight pays on landing (from the 4th,
one more each: "Gourmand !", "Glouton !", "Raclette party !"); a cow hit kicks, runs off or rings
its bell; the turbo pickle melts the wheel, which leaves a trail of cheese.

## Systems

| System | Where | Notes |
|--------|-------|-------|
| Terrain | `src/game/terrain.ts` | Seeded; slopes, kickers, cliffs, flats; obstacles, potatoes and bonuses along the way |
| Run | `src/game/run.ts` | Physics from the prototype, unchanged in feel; variable jump; jump buffer and coyote time |
| Levels | `src/game/levels.ts`, `src/game/solver.ts`, `data/levels.json` | Stars, unlocking, the fairness solver |
| Fair terrain | `src/game/terrain.ts` | A landing zone after each kicker or cliff, a smooth run-up before each obstacle, a least gap after tall and short obstacles |
| Bonuses | `src/game/run.ts` | Pan (absorbs one hit), magnet (8 s), turbo pickle (3 s, smashes obstacles), wedge (+1 slice, or +10 potatoes when the wheel is whole) |
| Cheeses | `data/cheeses.json` | Valais (start), Tomme, Emmental, Gruyère, Tête de Moine: slices, size, jump, magnet |
| Missions | `src/game/missions.ts`, `data/missions.json` | 3 active; per run or cumulative; the list loops with bigger targets |
| Tutorial | `src/game/run.ts` | The first run: three obstacles placed by hand, time slows until the player jumps |
| Save | `src/game/save.ts` | localStorage; a broken save falls back to defaults |
| Sound | `src/audio.ts` | All synthesised: rumble, effects, a Ländler in 3/4 |

Every value is in `data/config.json`.

## Balance — first numbers

**Landing zones (decided 2026-11-23).** A wheel thrown by a kicker or a cliff flies for up
to 2.6 s and cannot jump, so an obstacle where it lands was a hit nobody could avoid:
23–27 % of the bot's hits. After every kicker or cliff the terrain now makes a calm
slope of `spawn.landingZone` units (700: about 9 landings in 10 at full speed) with no
obstacle and no new launch. Unavoidable hits fell to 4–8 %.

From `npm run sim` (a bot, 40 runs per level), with the landing zones: about
**1,700 m and 48 potatoes a run**. Shop prices (150 / 400 / 700 / 1200) therefore mean
about 3, 8, 15 and 25 runs, mission rewards aside. A bot is not a player: check these
in playtests before raising the prices.

## Out of scope for now

Online leaderboards, ads, in-app purchases, multiplayer.
