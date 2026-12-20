# Selat Runner — ring flight over the archipelago coast

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/ahmadzul/selat-runner-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/ahmadzul/selat-runner-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

A complete flight game for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).
Take off from the little coastal strip at Pantai Kecil, thread twelve
glowing rings up the shore, over the mountain ridge and down the river,
then bring the aircraft home and land her on RWY 36. Three sorties:
a clear dawn run, a dusk storm crossing with gusting crosswind and rain,
and a night lantern run flown by instruments and ring-light.

## Play it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

Plain static files under `game/` — no build step, no network requests.
Every scene is painted and every sound synthesized by its own code:
a projected heightfield island (sea, curving shore, patchwork fields,
winding river, forest, rocky ridge), scattered trees and a lit town,
a lighthouse with a rotating beam, wind turbines, boats, clouds,
and a chase or cockpit view with a fully lit instrument panel.

| Input | In the air |
| --- | --- |
| W / S | Throttle up / down |
| Mouse, or ← → ↑ ↓ | Bank and pitch (mouse steers toward the pointer) |
| F / G | Flaps / landing gear |
| Space | Wheel brake |
| C | Chase ⇄ cockpit camera |
| P / Esc | Pause |
| R / M | Restart sortie / mute |
| 1 · 2 · 3 / click | Choose a sortie in the menu |

## The flying

- **A real circuit** — takeoff roll, rotate at 120 km/h, twelve rings
  scored on centre accuracy, then a judged landing: sink rate, bank,
  surface and stopping on the runway all count, graded S to D.
- **Throttle discipline** — climbing bleeds speed, stalls drop the nose,
  flaps and gear add drag, and fuel burns faster at full throttle.
  The storm sortie starts with less of it.
- **Weather that pushes** — the dusk squall gusts across the ridge with
  rain and lightning; the night run lights the runway edge lights,
  approach bar, town windows and the lighthouse beam.
- **Instruments lit** — compass tape, speed and altitude tapes,
  artificial horizon, throttle and airspeed dials, fuel/hull bars,
  gear/flap lamps, a live minimap and next-ring guidance with distance,
  altitude and turn arrow.
- **Honest endings** — ditch in the sea, bog in a field, strike a
  wingtip, or roll home on fumes; each ending says what happened.

## Layout

- `game/` — the playable game (`index.html` + `src/` ES modules, one job
  each: config, world, state, render, hud, input, audio, shots, main)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library
- `screenshots/` — four renders of the game's own code
  (`?shot=cover|runway|cockpit|victory`)
- `serve.ts` — tiny static server for local play
