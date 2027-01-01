/* A simple greedy player used for balance checks and tests: spends money where it raises coverage of the street network most per dollar. */
const G = require("./game.js"), P = require("./physics.js");

function streetPoints(step = 16) {
  const pts = [];
  for (let a = 0; a <= 400; a += G.PITCH) for (let t = 0; t <= 400; t += step) { pts.push([a, t]); pts.push([t, a]); }
  return pts;
}
const PTS = streetPoints();
function coverageScore(g, need = 8) {
  const sc = G.sceneOf(g), cfg = G.cfgOf(g); let s = 0;
  for (const [x, y] of PTS) { const r = sc.sites.length ? P.evaluatePoint(sc, cfg, x, y) : { sinr_db: -99 }; s += Math.max(0, Math.min(1, (r.sinr_db - 0) / need)) * 0.5 + (r.sinr_db >= 12 ? 0.5 : 0); }
  return s / PTS.length;
}
function candidates() { const c = []; for (let i = 0; i < G.NODES; i++) for (let j = 0; j < G.NODES; j++) { c.push([i * G.PITCH, j * G.PITCH]); if (i < G.NODES - 1) c.push([i * G.PITCH + 40, j * G.PITCH]); if (j < G.NODES - 1) c.push([i * G.PITCH, j * G.PITCH + 40]); } return c; }
const CANDS = candidates();

function clone(g) { return { ...g, sites: g.sites.map(s => ({ ...s })), scene: g.scene }; }
function bestAction(g) {
  const base = coverageScore(g); let best = null;
  const consider = (cost, mk, label) => { if (g.money < cost) return; const h = clone(g); mk(h); const gain = (coverageScore(h) - base) / cost; if (!best || gain > best.gain) best = { gain, label, mk }; };
  for (const [x, y] of CANDS) if (!G.inBuilding(g, x, y) && g.sites.length < G.MAX_SITES && !g.sites.some(s => Math.hypot(s.x - x, s.y - y) < 30)) consider(G.COSTS.site, h => { h.sites.push({ id: -1, x, y, rot: 0, size: 4, spent: 0 }); }, `place ${x},${y}`);
  for (const s of g.sites) { const nx = G.SIZES[G.SIZES.indexOf(s.size) + 1]; if (nx) consider(G.COSTS.upgrade[nx], h => { h.sites.find(t => t.id === s.id).size = nx; }, `upgrade ${s.id}`); }
  return best;
}
function act(g) {
  let n = 0;
  for (;;) {
    const a = bestAction(g); if (!a || a.gain <= 0) break;
    if (a.label.startsWith("place")) { const [x, y] = a.label.slice(6).split(",").map(Number); if (!G.placeSite(g, x, y).ok) break; }
    else { if (!G.upgradeSite(g, +a.label.slice(8)).ok) break; }
    if (++n > 20) break;
  }
}
function play(seed = 1, { smart = true, maxTime = 4000 } = {}) {
  const g = G.newGame(seed);
  while (g.phase !== "won" && g.phase !== "lost" && g.time < maxTime) {
    if (g.phase === "build") { if (smart) act(g); G.startWave(g); }
    G.step(g);
  }
  return g;
}
module.exports = { play, act, coverageScore };
if (require.main === module) {
  for (const seed of [1, 2, 3, 4, 5]) for (const smart of [false, true]) { const g = play(seed, { smart }); console.log(`seed ${seed} ${smart ? "bot " : "idle"}: ${g.phase} at wave ${g.wave}, lives ${g.lives}, sites ${g.sites.length}, money ${Math.round(g.money)}, churned ${g.stats.churned}`); }
}
