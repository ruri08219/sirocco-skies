# sirocco-skies

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ruri08219/sirocco-skies/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ruri08219/sirocco-skies/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Sirocco Skies** — fly the Kestrel over the Coral Isles, built for the make.fun bounty "Make the best flight game". Take off from Home Cay, thread rings over terraced fields and a volcano cone, mind fuel and hull, and grease the landing back onto the strip.

## The sortie

- **Three missions:** Island Ring Tour (six rings, morning), Volcano Slalom (eight tighter rings in gusts), Dusk Delivery (two rings, a low drop over the lighthouse, tight fuel at sunset).
- **Real flight feel:** throttle, bank-driven turns, stall with a dropping nose, wind and gusts, gear, and landings judged by descent, speed, bank and where the wheels touch. Crashes name their cause.
- **Decisions in the air:** rings pay 500 (750 dead-centre), clipping the rim costs hull, fuel burns with throttle, and the debrief pays for fuel, hull and time left.
- **Two cameras:** chase view with the Kestrel in frame, or the cockpit seat with the nose, wing tips and a lit six-gauge panel — airspeed, attitude, altimeter, compass card, VSI, fuel, throttle quadrant and warning lamps.
- **HUD:** altitude, speed and heading readouts, a compass tape, objective ribbon with steering arrow, ring pips, a live minimap and a radio-altitude callout on final.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests, no assets — every island, cloud and engine note is drawn or synthesized by the game's own code.

**Controls:** WASD / arrows or mouse to steer, R/F (or Shift/Ctrl, mouse wheel) for throttle, G gear, C camera, P pause, H help, M mute, R restarts a sortie.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

## Source map

- `game/src/config.js` — tuning, island map, skies, missions and scoring
- `game/src/terrain.js` — the height field, ground colours, props and clouds
- `game/src/flight.js` — physics step, stall, ring passes, landing judgement
- `game/src/render.js` — perspective projection, terrain mesh, water, strip, rings
- `game/src/aircraft.js` — the Kestrel airframe, cockpit frame, exhaust
- `game/src/hud.js` — HUD readouts, instrument panel, minimap, banners
- `game/src/input.js` — keyboard stick, mouse steering, one-shot commands
- `game/src/audio.js` — synthesized engine, wind and chimes
- `game/src/shots.js` — the four screenshot scenes
- `game/src/main.js` — loop, screens and sortie flow

---

<sub>Entered on [make.fun](https://make.fun/?ref=e2sxs7f4&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
