# Contributing

1. `npm test` must pass before and after your change (Node 18+, no dependencies).
2. Pick a task from `ROADMAP.md` and open an issue first so we do not overlap.
3. Rules live in `game.js`; keep it free of DOM code so tests and the bot can run it headless. Rendering goes in `client.js` or a new renderer.
4. Balance changes: rerun `node bot.js` and paste the new results in your pull request. Report results as they are.
5. Do not present simulated numbers as real measurements.
