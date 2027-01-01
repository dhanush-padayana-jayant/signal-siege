/* Physics for Signal Siege, derived from BeamScape's beamscape.js (same equations and defaults).
   One change: each site may carry its own array size (site.nx, site.ny) so the player can upgrade sites individually. */
(function (root) {
  const BACK_LOSS_DB = 30.0;
  const DEFAULT_CFG = { nx: 8, ny: 8, mode: "codebook", os: 2, interf: "avg", ptx_dbm: 30, bw_hz: 100e6, nf_db: 7, fc_hz: 28e9, gel_dbi: 5 };
  const log10 = Math.log10;

  function segBlocked(bx, by, bh, px, py, ph, b) {
    const dx = px - bx, dy = py - by;
    let t0 = 0, t1 = 1;
    const axes = [[bx, dx, b.x0, b.x1], [by, dy, b.y0, b.y1]];
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-12) { if (!(o >= lo && o <= hi)) return false; continue; }
      const ta = (lo - o) / d, tb = (hi - o) / d;
      t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
    }
    if (!(t0 <= t1)) return false;
    const z0 = bh + (ph - bh) * t0, z1 = bh + (ph - bh) * t1;
    return Math.min(z0, z1) < b.h;
  }
  function af2(n, d) {
    const s = Math.sin(Math.PI * d / 2), num = Math.sin(Math.PI * n * d / 2);
    const r = Math.abs(s) < 1e-9 ? n : num / s;
    return r * r;
  }
  function bestBeam(n, os, u) {
    const k = n * os; let best = 0;
    for (let i = 0; i < k; i++) best = Math.max(best, af2(n, u - (-1 + (2 * i + 1) / k)));
    return best;
  }
  function arrayGainDb(c, uy, uz, front) {
    const n = c.nx * c.ny; let g;
    if (c.mode === "omni") g = c.gel_dbi;
    else if (c.mode === "ideal") g = c.gel_dbi + 10 * log10(n);
    else if (c.mode === "codebook") g = c.gel_dbi + 10 * log10(bestBeam(c.nx, c.os, uy) * bestBeam(c.ny, c.os, uz) / n);
    else throw new Error("bad mode " + c.mode);
    return front ? g : c.gel_dbi - BACK_LOSS_DB;
  }
  function pathLossDb(d3, los, c) {
    const f = c.fc_hz / 1e9; d3 = Math.max(d3, 10);
    const plLos = 32.4 + 21 * log10(d3) + 20 * log10(f);
    const plNlos = Math.max(plLos, 35.3 * log10(d3) + 22.4 + 21.3 * log10(f));
    return los ? plLos : plNlos;
  }
  /* One UE point. Returns {sinr_db, serving, los, rate_mbps, rsrp_dbm[]} or {inside:true}. */
  function evaluatePoint(scene, cfgIn, px, py) {
    const c = Object.assign({}, DEFAULT_CFG, cfgIn), ph = scene.ue_h == null ? 1.5 : scene.ue_h;
    for (const b of scene.buildings) if (px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1 && b.h > ph) return { inside: true, sinr_db: NaN, rate_mbps: NaN };
    const rs = [], ra = [], rw = [], lo = [];
    for (const s of scene.sites) {
      let blocked = false;
      for (const b of scene.buildings) if (segBlocked(s.x, s.y, s.h, px, py, ph, b)) { blocked = true; break; }
      const d2 = Math.hypot(px - s.x, py - s.y), d3 = Math.hypot(d2, s.h - ph);
      const pl = pathLossDb(d3, !blocked, c), dx = px - s.x, dy = py - s.y, dz = ph - s.h;
      const cs = Object.assign({}, c, { nx: s.nx || c.nx, ny: s.ny || c.ny });
      for (let k = 0; k < 3; k++) {
        const phi = (s.rot + 120 * k) * Math.PI / 180;
        const ux = (Math.cos(phi) * dx + Math.sin(phi) * dy) / d3, uy = (-Math.sin(phi) * dx + Math.cos(phi) * dy) / d3, uz = dz / d3;
        const front = ux > 0;
        rs.push(c.ptx_dbm + arrayGainDb(cs, uy, uz, front) - pl);
        ra.push(c.ptx_dbm + (front ? c.gel_dbi : c.gel_dbi - BACK_LOSS_DB) - pl);
        rw.push(c.ptx_dbm + (front ? (c.mode !== "omni" ? c.gel_dbi + 10 * log10(cs.nx * cs.ny) : c.gel_dbi) : c.gel_dbi - BACK_LOSS_DB) - pl);
        lo.push(!blocked);
      }
    }
    let sv = 0; for (let i = 1; i < rs.length; i++) if (rs[i] > rs[sv]) sv = i;
    const ifr = c.interf === "avg" ? ra : c.interf === "worst" ? rw : null;
    let iMw = 0; if (ifr) for (let i = 0; i < ifr.length; i++) if (i !== sv) iMw += Math.pow(10, ifr[i] / 10);
    const noiseMw = Math.pow(10, (-174 + 10 * log10(c.bw_hz) + c.nf_db) / 10);
    const sinr = 10 * log10(Math.pow(10, rs[sv] / 10) / (iMw + noiseMw));
    return { inside: false, sinr_db: sinr, serving: sv, los: lo[sv], rate_mbps: c.bw_hz * Math.log2(1 + Math.pow(10, sinr / 10)) / 1e6, rsrp_dbm: rs };
  }
  const api = { DEFAULT_CFG, evaluatePoint, arrayGainDb, pathLossDb, segBlocked, af2 };
  root.Physics = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
