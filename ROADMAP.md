# Roadmap

The contract between the two workstreams is `game.js` (state and actions) and `physics.js` (`evaluatePoint`). Rendering reads the game state; it should never change rules.

## A. Visuals and feel (Yogith)
- [ ] First task: a 3D view (Three.js or an engine export): extruded buildings from `g.scene.buildings`, towers at `g.sites`, users as animated characters walking the streets, beams drawn as cones from each sector.
- [ ] Juice: build/upgrade animations, signal pulses travelling to served users, churn effects, rain and jammer visuals.
- [ ] Sound and music (effects for build, wave start, churn; rising tension when lives are low).
- [ ] Touch controls and a responsive layout for phones.
- [ ] A proper menu, tutorial, and a settings panel (colour-blind palette, speed).

## B. Rules, balance and ML (Dhanush)
- [ ] Fix the late-game economy (money piles up): operating cost per second that grows with array size, or capacity limits per site.
- [ ] More wave events and new user types (IoT sensors, vehicles), plus a second map.
- [ ] Human playtesting and difficulty modes; tune with real play data instead of only the bot.
- [ ] Train a stronger agent (reinforcement learning) and use it as an "AI coach" that suggests placements.
- [ ] Save/load and a daily seed with a shared leaderboard.

## Shared
- [ ] Decide on a package layout and build tooling (the repo is flat because it was first published through the web uploader).
- [ ] Automated UI test with Playwright.
