# Signal Siege

A tower-defense game where the towers are **5G base stations**. Users walk the streets of a city; keep them connected long enough and you earn money, let them lose signal and they give up. Survive 15 waves, including a concert crowd, heavy rain and a jammer.

![screenshot](screenshot.png)

**Play:** open `index.html` in a browser (no build, no server). Add `?seed=7` to the address for a different city.

## How to play

- Click an empty street to build a site ($110). Each site has three sector panels. Click a site to select it, then upgrade (`U`), rotate (`R`) or sell (`Del`).
- Basic users (circles) need 5 dB SINR; streamers (squares) need 12 dB and pay more. A user who is out of service for too long gives up and costs you a life (streamers cost two).
- Bigger arrays (4x4, 8x8, 16x16) focus the beam and reach further, but cost more and still get blocked by buildings. Rotating a site changes which streets its three sectors point down.
- Events: wave 5 concert crowd (16 extra users stand still at one intersection), wave 8 rain (-6 dB), wave 11 jammer (large dead zone for 25 s), wave 13 heavy rain (-10 dB).
- `Space` starts the next wave. The hover label shows the SINR under the cursor.

## How it works

The signal model is the [BeamScape](https://github.com/dhanush-padayana-jayant/beamscape) physics: 28 GHz urban path loss with line-of-sight and blocked links, 3-sector panels, DFT-codebook beams and interference. `physics.js` is derived from BeamScape's `beamscape.js` with one change: each site has its own array size. Rain is modelled as lower transmit power and the jammer as a fixed SINR penalty inside a circle, both simplifications.

| File | Role |
|---|---|
| `game.js` | All rules: city, waves, economy, users. Pure and deterministic per seed |
| `physics.js` | Signal model |
| `client.js`, `index.html` | Canvas rendering and input |
| `bot.js` | A greedy player used to check the balance |
| `game.test.js` | 10 tests (`npm test`, needs Node 18+) |

## Balance check (honest version)

`node bot.js` plays 5 seeds with a greedy bot (spends money where street coverage rises most per dollar) and with an idle player:

```
seed 1 idle: lost at wave 3, lives 0, sites 0, money 600, churned 23
seed 1 bot : won at wave 15, lives 21, sites 8, money 9607, churned 4
seed 2 idle: lost at wave 3, lives 0, sites 0, money 600, churned 24
seed 2 bot : won at wave 15, lives 6, sites 8, money 9071, churned 11
seed 3 idle: lost at wave 3, lives 0, sites 0, money 600, churned 23
seed 3 bot : won at wave 15, lives 16, sites 8, money 9312, churned 5
seed 4 idle: lost at wave 3, lives 0, sites 0, money 600, churned 23
seed 4 bot : lost at wave 13, lives 0, sites 6, money 6751, churned 13
seed 5 idle: lost at wave 3, lives 0, sites 0, money 600, churned 24
seed 5 bot : won at wave 15, lives 16, sites 6, money 8745, churned 5
```

Idle players always lose by wave 3. The simple bot wins most seeds and loses on heavy rain in one, so a human who rotates sites and plans for events may do better, but that has not been tested. The difficulty curve has only been tuned with that bot, not with human playtesting. Late in the game money piles up (the bot ends with thousands), so the late-game economy is too generous; that is a known issue listed in `ROADMAP.md`.

## Limits

- Single-player, 2D, no sound, no save game, mouse and keyboard only.
- The signal model is a simplified simulation, not a planning tool.
- The interface was checked in headless Chromium screenshots; there is no automated UI test.

## Who does what

- **Dhanush Padayana Jayant:** game rules, signal model, balance bot, ML ideas in `ROADMAP.md`.
- **Yogith G:** 3D rendering, visual effects, sound and game feel, plus the ideas in `ROADMAP.md`.

MIT licence.
