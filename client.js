/* Signal Siege client: canvas rendering and input. All rules live in game.js. */
(function () {
  const G = Game, cv = document.getElementById("c"), ctx = cv.getContext("2d"), W = cv.width, $ = id => document.getElementById(id);
  const seed = +(new URLSearchParams(location.search).get("seed")) || 1 + Math.floor(Math.random() * 1e6) % 999;
  let g = G.newGame(seed), speed = 1, sel = null, showHeat = true, toastT = 0, acc = 0, last = performance.now(), hover = null;
  window.__game = () => g;   // for tests and debugging
  const m2 = v => v / 400 * W, inv = v => v / W * 400;
  const N = 50, heat = new Float32Array(N * N).fill(NaN); let heatIdx = 0, heatDirty = true, heatSig = "";
  const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const cmap = v => { const t = Math.min(1, Math.max(0, (v + 10) / 45)) * 4, i = Math.min(3, Math.floor(t)), f = t - i; return stops[i].map((a, k) => a + (stops[i + 1][k] - a) * f | 0); };
  const sig = () => g.rain_db + "|" + g.sites.map(s => [s.x, s.y, s.rot, s.size].join()).join(";");
  const toast = t => { $("toast").textContent = t; toastT = 3; };

  function heatWork() {
    const s = sig(); if (s !== heatSig) { heatSig = s; heatIdx = 0; }
    if (heatIdx >= N * N) return;
    const sc = G.sceneOf(g), cfg = G.cfgOf(g);
    for (let n = 0; n < 500 && heatIdx < N * N; n++, heatIdx++) {
      const i = heatIdx % N, j = Math.floor(heatIdx / N), x = (i + .5) / N * 400, y = (j + .5) / N * 400;
      heat[heatIdx] = sc.sites.length ? (G.inBuilding(g, x, y) ? NaN : Physics.evaluatePoint(sc, cfg, x, y).sinr_db) : NaN;
    }
  }
  function draw() {
    ctx.fillStyle = "#010409"; ctx.fillRect(0, 0, W, W);
    if (showHeat) { const cell = W / N; ctx.globalAlpha = .7; for (let k = 0; k < N * N; k++) { const v = heat[k]; if (Number.isNaN(v)) continue; const [r, gg, b] = cmap(v); ctx.fillStyle = `rgb(${r},${gg},${b})`; ctx.fillRect((k % N) * cell, W - (Math.floor(k / N) + 1) * cell, cell + .5, cell + .5); } ctx.globalAlpha = 1; }
    ctx.strokeStyle = "#21262d"; ctx.lineWidth = 16; ctx.lineCap = "butt";   // street hint
    for (let a = 0; a <= 400; a += 80) { ctx.beginPath(); ctx.moveTo(m2(a), 0); ctx.lineTo(m2(a), W); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, W - m2(a)); ctx.lineTo(W, W - m2(a)); ctx.stroke(); }
    for (const b of g.scene.buildings) { const s = Math.min(1, b.h / 45); ctx.fillStyle = `rgb(${24 + 36 * s},${27 + 36 * s},${34 + 40 * s})`; ctx.fillRect(m2(b.x0), W - m2(b.y1), m2(b.x1 - b.x0), m2(b.y1 - b.y0)); ctx.strokeStyle = "#484f58"; ctx.lineWidth = 1; ctx.strokeRect(m2(b.x0), W - m2(b.y1), m2(b.x1 - b.x0), m2(b.y1 - b.y0)); }
    if (g.jam) { ctx.fillStyle = "rgba(255,60,60,.22)"; ctx.strokeStyle = "#ff4d4d"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m2(g.jam.x), W - m2(g.jam.y), m2(g.jam.r), 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#ff8080"; ctx.font = "bold 13px system-ui"; ctx.fillText("JAMMER " + Math.ceil(g.jam.left) + "s", m2(g.jam.x) - 40, W - m2(g.jam.y)); }
    for (const s of g.sites) {
      const x = m2(s.x), y = W - m2(s.y); ctx.strokeStyle = s === sel ? "#fff" : "rgba(255,255,255,.6)"; ctx.lineWidth = s === sel ? 2.5 : 1.2;
      for (let k = 0; k < 3; k++) { const a = (s.rot + 120 * k) * Math.PI / 180; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 34 * Math.cos(a), y - 34 * Math.sin(a)); ctx.stroke(); }
      ctx.fillStyle = "#ff4d4d"; ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x + 9, y + 7); ctx.lineTo(x - 9, y + 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui"; ctx.fillText(s.size + "x" + s.size, x - 12, y + 22);
    }
    for (const u of g.users) {
      const f = Math.min(1, u.unserved / u.patience), x = m2(u.x), y = W - m2(u.y); ctx.fillStyle = u.served ? "#3fb950" : f > .6 ? "#f85149" : "#f0883e";
      if (u.type === "streamer") ctx.fillRect(x - 7, y - 7, 14, 14); else { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); }
      if (!u.served && f > 0) { ctx.fillStyle = "#000"; ctx.fillRect(x - 7, y - 11, 14, 3); ctx.fillStyle = "#f85149"; ctx.fillRect(x - 7, y - 11, 14 * f, 3); }
    }
    if (hover && g.sites.length) { const r = G.evalAt(g, hover.x, hover.y); if (!r.inside && !G.inBuilding(g, hover.x, hover.y)) { ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(m2(hover.x) + 10, W - m2(hover.y) - 26, 92, 20); ctx.fillStyle = "#e6edf3"; ctx.font = "12px system-ui"; ctx.fillText("SINR " + r.sinr_db.toFixed(1) + " dB", m2(hover.x) + 15, W - m2(hover.y) - 12); } }
  }
  function ui() {
    $("wv").textContent = g.wave; $("mo").textContent = "$" + Math.floor(g.money); $("li").textContent = g.lives; $("us").textContent = g.users.length;
    $("start").disabled = g.phase !== "build"; $("start").textContent = g.phase === "build" ? `Start wave ${g.wave + 1}` : g.phase === "wave" ? "Wave in progress" : "Game over";
    const has = !!sel && g.sites.includes(sel), next = has && G.SIZES[G.SIZES.indexOf(sel.size) + 1];
    $("up").disabled = !has || !next || g.money < G.COSTS.upgrade[next]; $("up").textContent = next ? `Upgrade to ${next}x${next} ($${G.COSTS.upgrade[next]})` : "Upgrade (max)"; $("rot").disabled = !has; $("sell").disabled = !has;
    $("sell").textContent = has ? `Sell (+$${Math.floor(sel.spent * G.COSTS.sellback)})` : "Sell";
    $("sel").innerHTML = has ? `<b>${sel.size}x${sel.size} panels</b>, rotation ${sel.rot}&deg;` : "<small>Click empty street to build a site ($110). Click a site to select it.</small>";
    $("log").innerHTML = g.log.slice(-6).map(t => "<div>" + t + "</div>").join("");
    if ((g.phase === "won" || g.phase === "lost") && $("over").style.display !== "flex") { $("over").style.display = "flex"; $("ot").textContent = g.phase === "won" ? "The city stays connected!" : `Lost on wave ${g.wave}`; $("os").textContent = `Served user-seconds: ${Math.round(g.stats.servedSec)}. Users who gave up: ${g.stats.churned}. Reached their destination: ${g.stats.crossed}.`; }
  }
  const pos = e => { const r = cv.getBoundingClientRect(), f = W / r.width; return { x: inv((e.clientX - r.left) * f), y: 400 - inv((e.clientY - r.top) * f) }; };
  cv.addEventListener("mousemove", e => hover = pos(e)); cv.addEventListener("mouseleave", () => hover = null);
  cv.addEventListener("click", e => {
    const p = pos(e), hit = g.sites.find(s => Math.hypot(s.x - p.x, s.y - p.y) < 14);
    if (hit) { sel = hit; return; }
    const r = G.placeSite(g, p.x, p.y); if (r.ok) sel = r.site; else toast("Cannot build: " + r.why);
  });
  const doUp = () => { if (sel) { const r = G.upgradeSite(g, sel.id); if (!r.ok) toast(r.why); } }, doRot = () => sel && G.rotateSite(g, sel.id, 20), doSell = () => { if (sel) { G.sellSite(g, sel.id); sel = null; } }, doStart = () => { const r = G.startWave(g); if (!r.ok) toast(r.why); };
  $("up").onclick = doUp; $("rot").onclick = doRot; $("sell").onclick = doSell; $("start").onclick = doStart; $("heat").onclick = () => { showHeat = !showHeat; $("heat").textContent = "Heatmap: " + (showHeat ? "on" : "off"); };
  document.querySelectorAll("[data-sp]").forEach(b => b.onclick = () => speed = +b.dataset.sp);
  addEventListener("keydown", e => { if (e.key === " ") { e.preventDefault(); doStart(); } else if (e.key === "u" || e.key === "U") doUp(); else if (e.key === "r" || e.key === "R") doRot(); else if (e.key === "Delete" || e.key === "Backspace") doSell(); });
  function frame(t) {
    acc += Math.min(0.25, (t - last) / 1000) * speed; last = t;
    while (acc >= G.TICK) { G.step(g); acc -= G.TICK; }
    if (toastT > 0 && (toastT -= 1 / 60) <= 0) $("toast").textContent = "";
    heatWork(); draw(); ui(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
