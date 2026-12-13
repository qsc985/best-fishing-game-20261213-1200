[![Glasswater Ledger on make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![Play Glasswater Ledger](https://make.fun/badge/best-fishing-game-20261213-1200/play.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/qsc985/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/qsc985/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

# 🎣 Glasswater Ledger

One dawn, one wooden dock, twelve kinds of fish — and a ledger that decides
what the day was worth. Cast into a glassy cross-section lake where every
fish is visible under the surface, time your hook-strike to the bite, then
fight the fish on a tension meter: reel too hard and the line snaps, give
too much slack and it shakes free. Every catch is weighed, priced, counted
in your creel and inked into the logbook. Sell the catch, buy better bait
and rods, and finish the day before dusk for a graded ledger page.

Built for the make.fun bounty **"Make the best fishing game"**. Original
idea, art, names and synthesized sound; no libraries, no assets, no network.

## How to play

- **Hold / release Space or mouse** — charge the cast, let go to throw
- **Space / click on the “!”** — strike to hook the biting fish
- **Hold Space / mouse while fighting** — reel in; watch the tension meter
  and keep the needle in the green while the fish surges
- **A / D or ← / →** — walk along the dock (changes your casting reach)
- **1 / 2 / 3** — choose bait (crumb, grub, glow-moth)
- **L** logbook · **S** shop · **H** help · **P** pause · **M** mute ·
  **Enter** start / continue · **R** new day

Twelve original species from the humble Pebble Dace to the legendary
Moonledger Koi, each with its own depth, hours, weight range and price.
Bait and cast distance shift the odds; dawn and dusk bring the rare ones
close. The day runs 06:00–19:00 and every cast spends time, so a good
angler plans: cheap bait early, glow-moths at golden hour, sell before
the light goes.

## Run it

The game is static files under `game/` — serve the folder with any static
server, or use the bundled one (Node 22, standard library only):

```sh
node serve.ts          # http://localhost:8080
```

`main.ts` is the make.fun entry program: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` via the vendored `vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots in `screenshots/` are real renders of the game staged via
`?shot=start|cast|catch|log&seed=7` (see `shots.json`).

## License

MIT — see [LICENSE](LICENSE).
