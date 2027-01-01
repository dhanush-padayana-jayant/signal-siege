const test = require("node:test"), assert = require("node:assert/strict");
const G = require("./game.js"), P = require("./physics.js"), bot = require("./bot.js");

test("city generation is deterministic and streets stay free", () => {
  assert.deepEqual(G.makeCity(3), G.makeCity(3)); assert.notDeepEqual(G.makeCity(3), G.makeCity(4));
  const g = G.newGame(3);
  for (let i = 0; i < G.NODES; i++) for (let j = 0; j < G.NODES; j++) assert.equal(G.inBuilding(g, i * G.PITCH, j * G.PITCH), false);
});

test("placing sites enforces cost, terrain and spacing", () => {
  const g = G.newGame(1), b = g.scene.buildings[0];
  assert.equal(G.placeSite(g, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2).why, "inside a building");
  assert.ok(G.placeSite(g, 80, 80).ok); assert.equal(g.money, 450 - G.COSTS.site);
  assert.equal(G.placeSite(g, 90, 80).why, "too close to another site");
  assert.equal(G.placeSite(g, -5, 80).why, "outside map");
  g.money = 10; assert.equal(G.placeSite(g, 240, 240).why, "not enough money");
});

test("upgrades cost money, stop at the top, and selling refunds 60% of spend", () => {
  const g = G.newGame(1); g.money = 1000; const s = G.placeSite(g, 80, 80).site; const m0 = g.money;
  assert.ok(G.upgradeSite(g, s.id).ok); assert.equal(s.size, 8); assert.equal(m0 - g.money, G.COSTS.upgrade[8]);
  assert.ok(G.upgradeSite(g, s.id).ok); assert.equal(s.size, 16); assert.equal(G.upgradeSite(g, s.id).why, "max size");
  const spent = s.spent, before = g.money; assert.equal(G.sellSite(g, s.id).refund, Math.floor(spent * 0.6)); assert.equal(g.money - before, Math.floor(spent * 0.6)); assert.equal(g.sites.length, 0);
});

test("bigger arrays give a stronger signal at the same spot", () => {
  const g = G.newGame(1); g.money = 5000; const s = G.placeSite(g, 240, 240).site; const vals = [];
  for (const size of G.SIZES) { s.size = size; vals.push(G.evalAt(g, 240, 200).sinr_db); }
  assert.ok(vals[0] < vals[1] && vals[1] < vals[2], vals.join());
});

test("rain lowers SINR and a jammer zone pushes users out of service", () => {
  const g = G.newGame(1); g.money = 5000; G.placeSite(g, 240, 240); const dry = G.evalAt(g, 240, 200).sinr_db; g.rain_db = 10; const wet = G.evalAt(g, 240, 200).sinr_db; assert.ok(wet < dry - 2);
  g.rain_db = 0; g.phase = "wave"; g.wd = G.waveDef(1); g.spawnQ = [{ at: 999 }];
  g.users.push({ id: 99, type: "basic", x: 240, y: 200, ni: 3, nj: 2, pi: -1, pj: -1, ti: 3, tj: 3, hops: 9, speed: 0, unserved: 0, served: false, sinr: NaN, hold: 99, patience: 9 });
  G.evaluateUsers(g); assert.equal(g.users[0].served, true);
  g.jam = { x: 240, y: 200, r: 70, left: 25, db: 40 }; G.evaluateUsers(g); assert.equal(g.users[0].served, false);
});

test("served users earn money; unserved users churn after their patience and cost a life", () => {
  const g = G.newGame(1); g.money = 5000; G.placeSite(g, 240, 240); g.phase = "wave"; g.wd = G.waveDef(1); g.spawnQ = [{ at: 999 }];
  const mk = (id, x, y) => ({ id, type: "basic", x, y, ni: 3, nj: 3, pi: -1, pj: -1, ti: 3, tj: 3, hops: 99, speed: 0, unserved: 0, served: false, sinr: NaN, hold: 999, patience: 9 });
  g.users.push(mk(1, 240, 230)); const m0 = g.money; for (let i = 0; i < 100; i++) G.step(g); assert.ok(g.money > m0 + 1);
  const h = G.newGame(1); h.phase = "wave"; h.wd = G.waveDef(1); h.spawnQ = [{ at: 999 }]; h.users.push(mk(2, 10, 10)); const lives = h.lives;
  for (let i = 0; i < 400; i++) G.step(h); assert.equal(h.users.length, 0); assert.equal(h.lives, lives - 1); assert.equal(h.stats.churned, 1);
});

test("the simulation is deterministic for a seed", () => {
  const a = bot.play(2, { smart: false }), b = bot.play(2, { smart: false });
  assert.equal(a.wave, b.wave); assert.equal(a.stats.churned, b.stats.churned); assert.equal(Math.round(a.time * 100), Math.round(b.time * 100));
});

test("balance: doing nothing loses early; a greedy bot can win", () => {
  const idle = bot.play(1, { smart: false }); assert.equal(idle.phase, "lost"); assert.ok(idle.wave <= 4);
  const wins = [1, 3].map(s => bot.play(s).phase); assert.deepEqual(wins, ["won", "won"]);
});

test("waves escalate and events appear on the documented waves", () => {
  assert.ok(G.waveDef(10).n > G.waveDef(1).n); assert.equal(G.waveDef(5).concert, 16); assert.equal(G.waveDef(8).rain, 6); assert.ok(G.waveDef(11).jam); assert.equal(G.waveDef(13).rain, 10);
});

test("winning requires clearing the last wave with lives left", () => {
  const g = G.newGame(1); g.wave = G.LAST_WAVE - 1; g.phase = "build"; G.startWave(g); g.spawnQ = []; g.users = []; G.step(g); assert.equal(g.phase, "won");
});
