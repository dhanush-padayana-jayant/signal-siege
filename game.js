/* Signal Siege game logic. Pure and deterministic given a seed: no DOM, no timers. Rendering lives in client.js. */
(function (root) {
  const P = typeof require !== "undefined" && typeof module !== "undefined" ? require("./physics.js") : root.Physics;
  const CFG = { mode: "codebook", os: 2, interf: "avg", ptx_dbm: 30 };
  const COSTS = { site: 110, upgrade: { 8: 120, 16: 240 }, sellback: 0.6 };
  const SIZES = [4, 8, 16], START_SIZE = 4, MAX_SITES = 8, SITE_H = 25, MIN_SITE_DIST = 30;
  const TYPES = { basic: { need_db: 5, rate: 0.3, patience: 9, life: 1 }, streamer: { need_db: 12, rate: 0.8, patience: 6, life: 2 } };
  const TICK = 0.05, EVAL_EVERY = 0.25, NODES = 6, PITCH = 80;

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function makeCity(seed) {
    const rng = mulberry32(seed), buildings = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      if (rng() > 0.85) continue;
      const x0 = i * PITCH + 10, y0 = j * PITCH + 10;
      buildings.push({ x0, y0, x1: x0 + 60, y1: y0 + 60, h: Math.round((10 + rng() * 30) * 10) / 10 });
    }
    return { area: [0, 0, 400, 400], ue_h: 1.5, sites: [], buildings };
  }

  /* waves: n users, spawn gap (s), streamer share, speed (m/s), plus optional events */
  function waveDef(w) {
    const d = { n: 5 + 2.5 * w | 0, gap: Math.max(0.9, 2.6 - 0.12 * w), streamer: w < 3 ? 0 : Math.min(0.5, 0.1 + 0.04 * w), speed: 9 + 0.3 * w, rain: 0, concert: 0, jam: false };
    if (w === 5) d.concert = 16;
    if (w === 8) d.rain = 6;
    if (w === 11) d.jam = true;
    if (w === 13) d.rain = 10;
    return d;
  }
  const LAST_WAVE = 15;

  function newGame(seed = 1) {
    return { seed, rng: mulberry32(seed * 7919 + 1), scene: makeCity(seed), sites: [], users: [], nextId: 1, wave: 0, spawnQ: [], spawnT: 0, money: 450, lives: 25,
      time: 0, evalT: 0, phase: "build", rain_db: 0, jam: null, stats: { servedSec: 0, churned: 0, crossed: 0, earned: 0 }, log: [] };
  }

  const inBuilding = (g, x, y) => g.scene.buildings.some(b => x >= b.x0 - 2 && x <= b.x1 + 2 && y >= b.y0 - 2 && y <= b.y1 + 2);
  const sceneOf = g => Object.assign({}, g.scene, { sites: g.sites.map(s => ({ x: s.x, y: s.y, h: SITE_H, rot: s.rot, nx: s.size, ny: s.size })) });
  const cfgOf = g => Object.assign({}, CFG, { ptx_dbm: CFG.ptx_dbm - g.rain_db });
  const evalAt = (g, x, y) => P.evaluatePoint(sceneOf(g), cfgOf(g), x, y);

  function placeSite(g, x, y) {
    if (g.sites.length >= MAX_SITES) return { ok: false, why: "site limit" };
    if (x < 0 || y < 0 || x > 400 || y > 400) return { ok: false, why: "outside map" };
    if (inBuilding(g, x, y)) return { ok: false, why: "inside a building" };
    if (g.sites.some(s => Math.hypot(s.x - x, s.y - y) < MIN_SITE_DIST)) return { ok: false, why: "too close to another site" };
    if (g.money < COSTS.site) return { ok: false, why: "not enough money" };
    g.money -= COSTS.site; const s = { id: g.nextId++, x, y, rot: 0, size: START_SIZE, spent: COSTS.site }; g.sites.push(s); return { ok: true, site: s };
  }
  function upgradeSite(g, id) {
    const s = g.sites.find(t => t.id === id); if (!s) return { ok: false, why: "no such site" };
    const next = SIZES[SIZES.indexOf(s.size) + 1]; if (!next) return { ok: false, why: "max size" };
    const c = COSTS.upgrade[next]; if (g.money < c) return { ok: false, why: "not enough money" };
    g.money -= c; s.size = next; s.spent += c; return { ok: true, cost: c };
  }
  function rotateSite(g, id, deg) { const s = g.sites.find(t => t.id === id); if (!s) return { ok: false, why: "no such site" }; s.rot = ((s.rot + deg) % 120 + 120) % 120; return { ok: true }; }
  function sellSite(g, id) { const i = g.sites.findIndex(t => t.id === id); if (i < 0) return { ok: false, why: "no such site" }; const back = Math.floor(g.sites[i].spent * COSTS.sellback); g.money += back; g.sites.splice(i, 1); return { ok: true, refund: back }; }

  const nodeXY = (i, j) => [i * PITCH, j * PITCH];
  function neighbors(i, j) { const out = []; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < NODES && b < NODES) out.push([a, b]); } return out; }
  const isEdge = (i, j) => i === 0 || j === 0 || i === NODES - 1 || j === NODES - 1;

  function spawnUser(g, wd, hold = 0, at = null) {
    let i, j;
    if (at) [i, j] = at; else { const side = Math.floor(g.rng() * 4), t = Math.floor(g.rng() * NODES); [i, j] = [[0, t], [NODES - 1, t], [t, 0], [t, NODES - 1]][side]; }
    const [x, y] = nodeXY(i, j), type = g.rng() < wd.streamer ? "streamer" : "basic", T = TYPES[type];
    const u = { id: g.nextId++, type, x, y, ni: i, nj: j, pi: -1, pj: -1, ti: i, tj: j, hops: 5 + Math.floor(g.rng() * 5), speed: wd.speed * (0.85 + 0.3 * g.rng()), unserved: 0, served: false, sinr: NaN, hold, patience: T.patience };
    if (at) { u.x += (g.rng() - 0.5) * 16; u.y += (g.rng() - 0.5) * 16; u.hops = 1 + Math.floor(g.rng() * 2); }
    pickTarget(g, u); g.users.push(u);
  }
  function pickTarget(g, u) {
    const nb = neighbors(u.ni, u.nj), fwd = nb.filter(([a, b]) => !(a === u.pi && b === u.pj)), opts = fwd.length ? fwd : nb, [a, b] = opts[Math.floor(g.rng() * opts.length)];
    u.ti = a; u.tj = b;
  }

  function startWave(g) {
    if (g.phase !== "build") return { ok: false, why: "wave already running" };
    g.wave += 1; const wd = waveDef(g.wave); g.wd = wd; g.phase = "wave"; g.rain_db = wd.rain; g.spawnQ = []; g.spawnT = 0;
    for (let k = 0; k < wd.n; k++) g.spawnQ.push({ at: k * wd.gap });
    if (wd.concert) { const i = 1 + Math.floor(g.rng() * 4), j = 1 + Math.floor(g.rng() * 4); for (let k = 0; k < wd.concert; k++) g.spawnQ.push({ at: 2 + k * 0.15, hold: 18, node: [i, j] }); g.log.push(`wave ${g.wave}: concert crowd at node ${i},${j}`); }
    if (wd.jam) { const i = 1 + Math.floor(g.rng() * 4), j = 1 + Math.floor(g.rng() * 4); g.jam = { x: i * PITCH, y: j * PITCH, r: 70, left: 25, db: 14 }; g.log.push(`wave ${g.wave}: jammer at node ${i},${j}`); }
    if (wd.rain) g.log.push(`wave ${g.wave}: rain -${wd.rain} dB`);
    g.spawnQ.sort((a, b) => a.at - b.at); return { ok: true, wave: g.wave };
  }

  function evaluateUsers(g) {
    const sc = sceneOf(g), cfg = cfgOf(g);
    for (const u of g.users) {
      let s = sc.sites.length ? P.evaluatePoint(sc, cfg, u.x, u.y).sinr_db : -99;
      if (g.jam && Math.hypot(u.x - g.jam.x, u.y - g.jam.y) < g.jam.r) s -= g.jam.db;
      u.sinr = s; u.served = s >= TYPES[u.type].need_db;
    }
  }

  function step(g, dt = TICK) {
    if (g.phase === "won" || g.phase === "lost") return;
    g.time += dt;
    if (g.phase === "wave") {
      g.spawnT += dt;
      while (g.spawnQ.length && g.spawnQ[0].at <= g.spawnT) { const q = g.spawnQ.shift(); spawnUser(g, g.wd, q.hold || 0, q.node || null); }
      if (g.jam) { g.jam.left -= dt; if (g.jam.left <= 0) g.jam = null; }
    }
    g.evalT += dt; if (g.evalT >= EVAL_EVERY) { g.evalT = 0; evaluateUsers(g); }
    for (let k = g.users.length - 1; k >= 0; k--) {
      const u = g.users[k], T = TYPES[u.type];
      if (u.served) { g.stats.servedSec += dt; const e = T.rate * dt; g.money += e; g.stats.earned += e; u.unserved = Math.max(0, u.unserved - dt); } else if (!Number.isNaN(u.sinr)) u.unserved += dt;
      if (u.unserved > u.patience) { g.users.splice(k, 1); g.lives -= T.life; g.stats.churned++; continue; }
      if (u.hold > 0) { u.hold -= dt; continue; }
      const [tx, ty] = nodeXY(u.ti, u.tj), d = Math.hypot(tx - u.x, ty - u.y), mv = u.speed * dt;
      if (d <= mv) {
        u.x = tx; u.y = ty; u.pi = u.ni; u.pj = u.nj; u.ni = u.ti; u.nj = u.tj; u.hops--;
        if (u.hops <= 0 || (isEdge(u.ni, u.nj) && u.hops < 3)) { g.users.splice(k, 1); g.stats.crossed++; g.money += 2; continue; }
        pickTarget(g, u);
      } else { u.x += (tx - u.x) / d * mv; u.y += (ty - u.y) / d * mv; }
    }
    if (g.lives <= 0) { g.phase = "lost"; return; }
    if (g.phase === "wave" && !g.spawnQ.length && !g.users.length) {
      g.money += 60 + 10 * g.wave; g.rain_db = 0; g.jam = null;
      if (g.wave >= LAST_WAVE) g.phase = "won"; else g.phase = "build";
    }
  }

  const api = { CFG, COSTS, SIZES, TYPES, TICK, MAX_SITES, LAST_WAVE, NODES, PITCH, mulberry32, makeCity, waveDef, newGame, placeSite, upgradeSite, rotateSite, sellSite, startWave, step, evalAt, sceneOf, cfgOf, inBuilding, evaluateUsers };
  root.Game = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
