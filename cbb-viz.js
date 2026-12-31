/* Sports Labs CBB Interactive Visualizations (purely additive, lazy-loaded, side-nav integrated) */
(function () {
  "use strict";
  if (window.__CBB_VIZ_INIT__) return;
  window.__CBB_VIZ_INIT__ = true;

  const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = v => typeof v === "number" && Number.isFinite(v);
  const f1 = v => num(v) ? v.toFixed(1) : "—";
  const pct = v => num(v) ? Math.round(v * 100) + "%" : "—";
  const fmtTip = t => t ? new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET" : "—";

  const IS_BET_LAB = !!document.getElementById("cbb-hub-out");
  const VIEWS = [
    ["upset-radar", "🎯 Upset Radar Map"],
    ["matchup-analyzer", "⚔️ Matchup Efficiency Lab"],
    ["game-flow", "📈 Live Game Flow"],
    ["prop-hurdles", "🔥 Prop Hurdle Trends"]
  ];

  let DATA = null, POSTED = {}, GAME_LOGS = null, LOADING = null, LOGS_PROM = null;
  let root = null, activeView = null;
  const ST = {
    radarY: "pace",
    radarTier: "all",
    radarConf: "all",
    radarSel: null,
    matchA: null,
    matchB: null,
    matchGame: null,
    matchNeutral: false,
    gfFilter: "all",
    gfSearch: "",
    gfSel: null,
    hCat: "ALL",
    hSort: "hit",
    hSearch: "",
    hOpen: null,
    hDotIdx: null
  };

  const CSS = `<style id="cbb-viz-css">
body.cbb-viz-on #tab-out,body.cbb-viz-on #sched-out,body.cbb-viz-on #gm-out,body.cbb-viz-on #out,body.cbb-viz-on #qrib,body.cbb-viz-on #crib,body.cbb-viz-on #top-ctl,body.cbb-viz-on #cbb-hub-out{display:none!important}
#cbb-viz-root{margin:12px 0 24px;color:#e6ebf5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
#cbb-viz-root *{box-sizing:border-box}
.cv-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;padding:12px 14px;background:linear-gradient(135deg,#11192b 0%,#16233d 100%);border:1px solid #263859;border-radius:16px}
.cv-title{font-size:18px;font-weight:800;letter-spacing:-.01em;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cv-sub{font-size:12px;color:#8fa3c4;margin-top:2px}
.cv-pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.cv-pill{appearance:none;-webkit-appearance:none;background:#131d31;color:#9eb2d4;border:1px solid #273859;border-radius:999px;padding:7px 13px;font:700 12px/1.1 system-ui;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;gap:6px;transition:all .15s ease;text-decoration:none}
.cv-pill:hover{color:#fff;border-color:#44649c;background:#1a2844}
.cv-pill.on{background:linear-gradient(135deg,#53e3a6,#3fa9ff);color:#04131c;border-color:transparent;box-shadow:0 0 16px rgba(83,227,166,.28)}
.cv-pill.alt.on{background:#3fa9ff;color:#04131c}
.cv-pill.ghost{background:rgba(19,29,49,.65);color:#cbd5e1}
.cv-ctl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;background:#101726;border:1px solid #22304a;border-radius:14px;margin-bottom:12px}
.cv-input,.cv-select{appearance:none;-webkit-appearance:none;background:#162035;color:#e6ebf5;border:1px solid #2a3c5f;border-radius:999px;padding:7px 14px;font:600 12.5px system-ui;min-height:36px;outline:none}
.cv-input:focus,.cv-select:focus{border-color:#53e3a6;box-shadow:0 0 0 2px rgba(83,227,166,.18)}
.cv-select{padding-right:28px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='%238fa3c4' viewBox='0 0 16 16'%3E%3Cpath d='M4 6l4 4 4-4z'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center}
.cv-grid2{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(300px,1fr);gap:14px;align-items:start}
@media(max-width:940px){.cv-grid2{grid-template-columns:1fr}}
.cv-panel{background:#111827;border:1px solid #22304a;border-radius:16px;padding:14px;box-shadow:0 8px 28px rgba(0,0,0,.22)}
.cv-panel h3{margin:0 0 8px;font-size:15px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.cv-badge{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:#18243b;border:1px solid #2b3f63;color:#c7d8f5;white-space:nowrap}
.cv-badge.ok{background:rgba(83,227,166,.14);border-color:rgba(83,227,166,.45);color:#53e3a6}
.cv-badge.warn{background:rgba(255,176,32,.14);border-color:rgba(255,176,32,.45);color:#ffc452}
.cv-badge.bad{background:rgba(255,93,108,.15);border-color:rgba(255,93,108,.45);color:#ff7a87}
.cv-badge.info{background:rgba(63,169,255,.15);border-color:rgba(63,169,255,.45);color:#6ec0ff}
.cv-svg-wrap{width:100%;overflow:hidden;border-radius:12px;background:radial-gradient(circle at 75% 20%,rgba(63,169,255,.08),transparent 55%),#0b111d;border:1px solid #1d2a42}
.viz-dot{cursor:pointer;transition:r .15s ease,opacity .15s ease}
.viz-dot:hover{opacity:1}
.cv-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:10px 0}
.cv-kpi{background:#152035;border:1px solid #243554;border-radius:12px;padding:9px 11px}
.cv-kpi .l{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#8fa3c4;font-weight:800}
.cv-kpi .v{font-size:18px;font-weight:900;color:#fff;margin-top:2px}
.cv-kpi .s{font-size:11px;color:#8fa3c4;margin-top:1px}
.viz-bar-row{background:#141e32;border:1px solid #21304c;border-radius:12px;padding:10px 12px;margin-bottom:8px;cursor:pointer;transition:border-color .15s}
.viz-bar-row:hover{border-color:#3b588a}
.viz-bar-hd{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;margin-bottom:6px;gap:8px}
.viz-bar-track{display:grid;grid-template-columns:1fr 1fr;gap:4px;height:10px;background:#0b111d;border-radius:999px;padding:2px}
.viz-bar-l{display:flex;justify-content:flex-end;overflow:hidden;border-radius:999px 0 0 999px}
.viz-bar-r{display:flex;justify-content:flex-start;overflow:hidden;border-radius:0 999px 999px 0}
.viz-bar-fill-a{height:100%;background:linear-gradient(90deg,#3fa9ff,#60d5ff);border-radius:999px}
.viz-bar-fill-b{height:100%;background:linear-gradient(90deg,#53e3a6,#22c55e);border-radius:999px}
.viz-gf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;margin-top:12px}
.viz-gf-card{background:#131c2e;border:1px solid #233352;border-radius:14px;padding:11px 13px;cursor:pointer;transition:all .15s ease;display:flex;flex-direction:column;gap:7px}
.viz-gf-card:hover{border-color:#44649c;transform:translateY(-1px)}
.viz-gf-card.sel{border-color:#53e3a6;box-shadow:0 0 0 1px rgba(83,227,166,.4),0 8px 24px rgba(0,0,0,.3)}
.viz-h-row{background:#131c2e;border:1px solid #233352;border-radius:14px;padding:11px 13px;margin-bottom:8px;cursor:pointer;transition:border-color .15s}
.viz-h-row:hover{border-color:#44649c}
.viz-h-row.open{border-color:#53e3a6;background:#152238}
.viz-h-main{display:grid;grid-template-columns:minmax(180px,1.3fr) minmax(130px,1fr) minmax(140px,1fr) auto;gap:10px;align-items:center}
@media(max-width:760px){.viz-h-main{grid-template-columns:1fr 1fr;gap:8px}}
.cv-strip{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:10px;scrollbar-width:thin}.cv-strip .cv-pill{flex:0 0 auto;white-space:nowrap}
.cv-plink{color:#e6ebf5;font-weight:800;text-decoration:none;border-bottom:1px dashed rgba(83,227,166,.45)}
.cv-plink:hover{color:#53e3a6}
.sl-viz-hd{color:#53e3a6!important;letter-spacing:.08em}
.sl-side a.cv-cur{background:rgba(83,227,166,.14)!important;color:#53e3a6!important;border-left:2px solid #53e3a6}
.cv-empty{padding:20px;text-align:center;color:#8fa3c4;border:1px dashed #263859;border-radius:14px;font-size:13px}
</style>`;

  function getHashView() {
    const m = /^#viz=([a-z0-9-]+)$/i.exec(location.hash || "");
    if (!m) return null;
    return VIEWS.some(v => v[0] === m[1]) ? m[1] : null;
  }

  function ensureData() {
    if (DATA) return Promise.resolve(DATA);
    if (LOADING) return LOADING;
    const dataUrl = IS_BET_LAB ? "./data/cbb_hub.json" : "./data/cbb.json";
    LOADING = Promise.all([
      fetch(dataUrl).then(r => r.json()),
      fetch("./data/posted_lines.json").then(r => r.ok ? r.json() : { games: {} }).catch(() => ({ games: {} }))
    ]).then(([d, pl]) => {
      DATA = d;
      POSTED = (pl && pl.games) || {};
      return DATA;
    });
    return LOADING;
  }

  function ensureGameLogs() {
    if (IS_BET_LAB) return Promise.resolve(null);
    if (GAME_LOGS) return Promise.resolve(GAME_LOGS);
    if (LOGS_PROM) return LOGS_PROM;
    LOGS_PROM = fetch("./data/game_logs.json")
      .then(r => r.ok ? r.json() : null)
      .then(d => { GAME_LOGS = d; return d; })
      .catch(() => null);
    return LOGS_PROM;
  }

  function postedInfo(gameId) {
    const g = POSTED[String(gameId)];
    if (!g || !g.has_line || typeof g.dog_spread !== "number") return null;
    const n = Math.round(g.dog_spread * 10) / 10;
    return {
      val: n,
      txt: (n > 0 ? "+" : "") + n.toFixed(1),
      book: /^Book [A-Z]$/.test(g.book || "") ? g.book : "",
      details: g.details || ""
    };
  }

  function playerLinkHtml(id, name, tid) {
    if (!IS_BET_LAB) {
      return `<a href="#" class="plink cv-plink" data-cbb-player="${E(id || name)}"${tid ? ` data-cbb-tid="${E(tid)}"` : ""}>${E(name)}</a>`;
    }
    return `<span class="cv-plink" data-player-name="${E(name)}">${E(name)}</span>`;
  }

  function mountSidebar() {
    const side = document.querySelector(".sl-side");
    if (!side || side.querySelector(".sl-viz-hd")) return !!side;
    const brand = side.querySelector(".sl-brand");
    const frag = document.createDocumentFragment();
    const h = document.createElement("h4");
    h.className = "sl-viz-hd";
    h.textContent = "CBB Visuals";
    frag.appendChild(h);
    VIEWS.forEach(([key, label]) => {
      const a = document.createElement("a");
      a.href = "#viz=" + key;
      a.dataset.cvKey = key;
      a.textContent = label;
      a.addEventListener("click", ev => {
        ev.preventDefault();
        if (window.innerWidth < 768) document.body.classList.remove("sl-open");
        if (location.hash !== "#viz=" + key) location.hash = "#viz=" + key;
        else syncView();
      });
      frag.appendChild(a);
    });
    if (brand && brand.nextSibling) side.insertBefore(frag, brand.nextSibling);
    else side.prepend(frag);
    updateSidebarActive();
    return true;
  }

  function updateSidebarActive() {
    document.querySelectorAll(".sl-side a[data-cv-key]").forEach(a => {
      a.classList.toggle("cv-cur", a.dataset.cvKey === activeView);
    });
  }

  function closeViz() {
    activeView = null;
    document.body.classList.remove("cbb-viz-on");
    if (root) root.hidden = true;
    updateSidebarActive();
    if (/^#viz=/.test(location.hash)) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function syncView() {
    const v = getHashView();
    activeView = v;
    updateSidebarActive();
    if (!v) {
      document.body.classList.remove("cbb-viz-on");
      if (root) root.hidden = true;
      return;
    }
    document.body.classList.add("cbb-viz-on");
    if (!root) {
      root = document.createElement("section");
      root.id = "cbb-viz-root";
      root.setAttribute("aria-live", "polite");
      const anchor = document.getElementById("cbb-tabs") || document.getElementById("main-tabs");
      if (anchor) anchor.after(root);
      else document.querySelector(".w")?.prepend(root);
      wireEvents();
    }
    root.hidden = false;
    if (!DATA) {
      root.innerHTML = `<div class="cv-panel"><div class="cv-empty">Loading interactive CBB visualization data…</div></div>`;
      ensureData().then(render).catch(() => {
        root.innerHTML = `<div class="cv-panel"><div class="cv-empty">Could not load CBB data.</div></div>`;
      });
    } else {
      render();
    }
  }

  function topBar(subText) {
    return `<div class="cv-top">
      <div>
        <div class="cv-title">🏀 CBB Interactive Visuals <span class="cv-badge ok">Live Data</span></div>
        <div class="cv-sub">${E(subText)}</div>
      </div>
      <div class="cv-pills">
        ${VIEWS.map(([k, l]) => `<button type="button" class="cv-pill${activeView === k ? " on" : ""}" data-cv-nav="${k}">${l}</button>`).join("")}
        <button type="button" class="cv-pill ghost" data-cv-close="1">← Back to Hub</button>
      </div>
    </div>`;
  }

  /* ================= VIEW 1: UPSET RADAR MAP ================= */
  function renderUpsetRadar() {
    const all = (DATA.upset_radar || []).slice();
    const confs = Array.from(new Set(all.map(u => u.dog_conf).filter(Boolean))).sort();
    let list = all.filter(u => {
      if (ST.radarTier === "high" && !/HIGH/i.test(u.tier || "")) return false;
      if (ST.radarTier === "watch" && /HIGH/i.test(u.tier || "")) return false;
      if (ST.radarTier === "posted" && !postedInfo(u.id)) return false;
      if (ST.radarConf !== "all" && u.dog_conf !== ST.radarConf) return false;
      return true;
    });
    if (!ST.radarSel || !list.some(u => String(u.id) === String(ST.radarSel))) {
      ST.radarSel = list.length ? String(list[0].id) : null;
    }
    const sel = list.find(u => String(u.id) === String(ST.radarSel)) || null;

    const W = 760, H = 360, PL = 58, PR = 24, PT = 24, PB = 44;
    const xMin = 0.15, xMax = 0.80;
    const yKey = ST.radarY;
    const yVal = u => yKey === "pace" ? (Number(u.pace) || 68) : yKey === "spread" ? (parseFloat(u.sl_spread_dog) || 0) : (Number(u.upset_score) || 50);
    const yVals = list.map(yVal);
    let yMin = yKey === "pace" ? 60 : yKey === "spread" ? -12 : 30;
    let yMax = yKey === "pace" ? 80 : yKey === "spread" ? 16 : 102;
    if (yVals.length) {
      yMin = Math.min(yMin, Math.floor(Math.min(...yVals) - 2));
      yMax = Math.max(yMax, Math.ceil(Math.max(...yVals) + 2));
    }
    const sx = x => PL + ((Math.max(xMin, Math.min(xMax, x)) - xMin) / (xMax - xMin)) * (W - PL - PR);
    const sy = y => H - PB - ((y - yMin) / (yMax - yMin || 1)) * (H - PT - PB);
    const yLabel = yKey === "pace" ? "Projected Pace (Possessions)" : yKey === "spread" ? "Model Spread (Underdog)" : "Upset Radar Score";

    const xTicks = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
    const yStep = (yMax - yMin) / 4;
    const yTicks = [0, 1, 2, 3, 4].map(i => yMin + i * yStep);

    const gridSvg = xTicks.map(t => {
      const x = sx(t);
      return `<line x1="${x}" y1="${PT}" x2="${x}" y2="${H - PB}" stroke="#1d2c47" stroke-dasharray="3,4"/>
        <text x="${x}" y="${H - PB + 18}" fill="#8fa3c4" font-size="11" text-anchor="middle">${Math.round(t * 100)}%</text>`;
    }).join("") + yTicks.map(t => {
      const y = sy(t);
      return `<line x1="${PL}" y1="${y}" x2="${W - PR}" y2="${y}" stroke="#1d2c47" stroke-dasharray="3,4"/>
        <text x="${PL - 8}" y="${y + 4}" fill="#8fa3c4" font-size="11" text-anchor="end">${t.toFixed(0)}</text>`;
    }).join("");

    const midX = sx(0.5);
    const dotsSvg = list.map(u => {
      const cx = sx(Number(u.dog_win_prob) || 0.35);
      const cy = sy(yVal(u));
      const isSel = sel && String(sel.id) === String(u.id);
      const isHigh = /HIGH/i.test(u.tier || "");
      const hasLine = !!postedInfo(u.id);
      const col = isHigh ? "#ff5d6c" : "#ffb020";
      return `<g>
        ${isSel ? `<circle cx="${cx}" cy="${cy}" r="16" fill="${col}" opacity="0.22"/>` : ""}
        ${hasLine ? `<circle cx="${cx}" cy="${cy}" r="11" fill="none" stroke="#53e3a6" stroke-width="2" stroke-dasharray="3,2"/>` : ""}
        <circle class="viz-dot" data-radar-id="${E(u.id)}" cx="${cx}" cy="${cy}" r="${isSel ? 9 : 6.5}" fill="${col}" stroke="${isSel ? "#ffffff" : "#0b111d"}" stroke-width="${isSel ? 2.5 : 1.5}" opacity="${isSel ? 1 : 0.88}">
          <title>${E(u.dog)} vs ${E(u.fav)} · Model Win ${pct(u.dog_win_prob)} · ${yLabel}: ${f1(yVal(u))}</title>
        </circle>
        ${isSel || hasLine ? `<text x="${cx}" y="${cy - 13}" fill="#e6ebf5" font-size="11" font-weight="800" text-anchor="middle">${E(u.dog_ab || u.dog)}</text>` : ""}
      </g>`;
    }).join("");

    const detailHtml = sel ? (() => {
      const pl = postedInfo(sel.id);
      const dogP = Math.round((Number(sel.dog_win_prob) || 0) * 100);
      const favP = 100 - dogP;
      return `<div class="cv-panel">
        <h3>
          <span>${E(sel.dog)} ${sel.dog_rk ? "#" + sel.dog_rk : ""} vs ${E(sel.fav)} ${sel.fav_rk ? "#" + sel.fav_rk : ""}</span>
          <span class="cv-badge ${/HIGH/i.test(sel.tier || "") ? "bad" : "warn"}">${E(sel.tier || "Watch")}</span>
        </h3>
        <div class="cv-sub">${fmtTip(sel.start)} · ${E(sel.venue || (sel.neutral ? "Neutral" : "Campus"))}${sel.tv ? " · " + E(sel.tv) : ""}</div>
        <div class="cv-kpis">
          <div class="cv-kpi"><div class="l">Model Dog Win %</div><div class="v" style="color:#53e3a6">${dogP}%</div><div class="s">${E(sel.fav_ab)} ${favP}%</div></div>
          <div class="cv-kpi"><div class="l">Model Spread</div><div class="v">${E(sel.sl_spread_dog)}</div><div class="s">${E(sel.dog_ab)} side</div></div>
          <div class="cv-kpi"><div class="l">Posted Line</div><div class="v" style="color:${pl ? "#6ec0ff" : "#8fa3c4"}">${pl ? E(pl.txt) : "No line"}</div><div class="s">${pl && pl.book ? E(pl.book) : "Unposted"}</div></div>
          <div class="cv-kpi"><div class="l">Projected Pace</div><div class="v">${f1(Number(sel.pace))}</div><div class="s">Poss / game</div></div>
        </div>
        <div style="margin:10px 0">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;margin-bottom:4px">
            <span style="color:#53e3a6">${E(sel.dog_ab)} ${dogP}%</span>
            <span style="color:#8fa3c4">Win Probability Split</span>
            <span style="color:#6ec0ff">${E(sel.fav_ab)} ${favP}%</span>
          </div>
          <div style="height:10px;border-radius:999px;background:#1a2640;overflow:hidden;display:flex">
            <div style="width:${dogP}%;background:linear-gradient(90deg,#53e3a6,#34d399)"></div>
            <div style="width:${favP}%;background:linear-gradient(90deg,#3fa9ff,#2563eb)"></div>
          </div>
        </div>
        ${sel.dog_star ? `<div style="margin:10px 0;font-size:12.5px;color:#cbd5e1">🔑 Dog Catalyst: ${playerLinkHtml(sel.dog_star.id, sel.dog_star.n, sel.dog_id)} <span class="cv-badge">${f1(sel.dog_star.usg)}% USG</span></div>` : ""}
        ${(sel.triggers || []).length ? `<div style="display:flex;flex-direction:column;gap:5px;margin:10px 0">${sel.triggers.slice(0, 4).map(t => `<div style="font-size:12px;background:#152035;border:1px solid #243554;border-radius:10px;padding:7px 10px;color:#dbeafe">${E(t)}</div>`).join("")}</div>` : ""}
        <div class="cv-pills" style="margin-top:12px">
          <button type="button" class="cv-pill on" data-open-match="${E(sel.dog_id)}:${E(sel.fav_id)}">⚔️ Open in Efficiency Lab</button>
          <a class="cv-pill" href="${IS_BET_LAB ? "https://cbblab.sportslabshq.com/" : ""}game.html?id=${E(sel.id)}"${IS_BET_LAB ? ' target="_blank" rel="noopener"' : ""}>📋 Full Game Sheet ↗</a>
        </div>
      </div>`;
    })() : `<div class="cv-panel"><div class="cv-empty">No games match this filter.</div></div>`;

    return topBar("Tap any dot on the radar to inspect model win probability, tempo, real posted lines (Book A only), and upset triggers.")
      + `<div class="cv-ctl">
          <span style="font-size:11.5px;font-weight:800;color:#8fa3c4;text-transform:uppercase">Y-Axis:</span>
          <div class="cv-pills">
            <button type="button" class="cv-pill${ST.radarY === "pace" ? " on" : ""}" data-ry="pace">Pace (AdjT)</button>
            <button type="button" class="cv-pill${ST.radarY === "spread" ? " on" : ""}" data-ry="spread">Model Spread</button>
            <button type="button" class="cv-pill${ST.radarY === "score" ? " on" : ""}" data-ry="score">Upset Score</button>
          </div>
          <span style="font-size:11.5px;font-weight:800;color:#8fa3c4;text-transform:uppercase;margin-left:8px">Filter:</span>
          <div class="cv-pills">
            <button type="button" class="cv-pill alt${ST.radarTier === "all" ? " on" : ""}" data-rt="all">All (${all.length})</button>
            <button type="button" class="cv-pill alt${ST.radarTier === "high" ? " on" : ""}" data-rt="high">High Alert</button>
            <button type="button" class="cv-pill alt${ST.radarTier === "posted" ? " on" : ""}" data-rt="posted">Posted Line Only</button>
          </div>
          <select class="cv-select" data-rc="1" aria-label="Filter by conference">
            <option value="all">All Conferences</option>
            ${confs.map(c => `<option value="${E(c)}"${ST.radarConf === c ? " selected" : ""}>${E(c)}</option>`).join("")}
          </select>
        </div>
        <div class="cv-grid2">
          <div class="cv-panel">
            <h3><span>Interactive Upset Scatter (${list.length} games)</span><span class="cv-badge ok">Green ring = Real Posted Line</span></h3>
            <div class="cv-svg-wrap">
              <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="CBB Upset Radar Scatter Chart">
                ${gridSvg}
                <line x1="${midX}" y1="${PT}" x2="${midX}" y2="${H - PB}" stroke="#53e3a6" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="5,4"/>
                <text x="${midX + 6}" y="${PT + 14}" fill="#53e3a6" font-size="10.5" font-weight="700">50% Coin-Flip Line</text>
                ${dotsSvg}
                <text x="${(PL + W - PR) / 2}" y="${H - 8}" fill="#9eb2d4" font-size="11.5" font-weight="700" text-anchor="middle">Model Underdog Win Probability (%)</text>
                <text x="16" y="${(PT + H - PB) / 2}" fill="#9eb2d4" font-size="11.5" font-weight="700" text-anchor="middle" transform="rotate(-90 16 ${(PT + H - PB) / 2})">${E(yLabel)}</text>
              </svg>
            </div>
            <div class="cv-strip" style="margin-top:10px;margin-bottom:0">
              ${list.slice(0, 14).map(u => `<button type="button" class="cv-pill${sel && String(sel.id) === String(u.id) ? " on" : ""}" data-radar-id="${E(u.id)}">${E(u.dog_ab)} vs ${E(u.fav_ab)} · ${pct(u.dog_win_prob)}</button>`).join("")}
            </div>
          </div>
          ${detailHtml}
        </div>`;
  }

  /* ================= VIEW 2: MATCHUP EFFICIENCY LAB ================= */
  function renderMatchupAnalyzer() {
    const teams = (DATA.teams || []).filter(t => t.status === "ok" && num(t.adjO) && num(t.adjD)).sort((a, b) => a.team.localeCompare(b.team));
    const byId = new Map(teams.map(t => [Number(t.id), t]));
    const games = (DATA.games || []).filter(g => byId.has(Number(g.away_tid)) && byId.has(Number(g.home_tid)));
    if (!ST.matchA || !byId.has(Number(ST.matchA))) {
      const g0 = games.find(g => g.game_state !== "final") || games[0];
      if (g0) { ST.matchA = g0.away_tid; ST.matchB = g0.home_tid; ST.matchGame = g0.id; ST.matchNeutral = !!g0.neutral; }
      else if (teams.length >= 2) { ST.matchA = teams[0].id; ST.matchB = teams[1].id; }
    }
    const A = byId.get(Number(ST.matchA)) || teams[0];
    const B = byId.get(Number(ST.matchB)) || teams[1];
    const curGame = games.find(g => (Number(g.away_tid) === Number(A.id) && Number(g.home_tid) === Number(B.id)) || (Number(g.away_tid) === Number(B.id) && Number(g.home_tid) === Number(A.id)));

    const hca = ST.matchNeutral ? 0 : 3.2;
    const avgPace = ((Number(A.adjT) || 68) + (Number(B.adjT) || 68)) / 2;
    const emDiff = (Number(A.adjEM) - Number(B.adjEM)) - hca;
    const marginA = (emDiff * avgPace) / 100;
    const winA = 1 / (1 + Math.exp(-marginA / 6.8));
    const ptsA = ((Number(A.adjO) + Number(B.adjD)) / 2 - 100 + 100) * (avgPace / 100) - (ST.matchNeutral ? 0 : 1.6);
    const ptsB = ((Number(B.adjO) + Number(A.adjD)) / 2) * (avgPace / 100) + (ST.matchNeutral ? 0 : 1.6);

    const metrics = [
      ["adjEM", "Adjusted Efficiency Margin (AdjEM)", 1, v => (v > 0 ? "+" : "") + v.toFixed(1), -20, 42],
      ["adjO", "Adjusted Offense (AdjO)", 1, v => v.toFixed(1), 92, 132],
      ["adjD", "Adjusted Defense (AdjD · lower is better)", -1, v => v.toFixed(1), 88, 118],
      ["adjT", "Adjusted Tempo (AdjT · poss/40m)", 0, v => v.toFixed(1), 60, 78],
      ["efg", "Effective FG% (eFG%)", 1, v => (v * 100).toFixed(1) + "%", 0.44, 0.60],
      ["threeRate", "3-Point Attempt Rate (3PAr)", 0, v => (v * 100).toFixed(1) + "%", 0.25, 0.52],
      ["threePct", "3-Point Accuracy (3P%)", 1, v => (v * 100).toFixed(1) + "%", 0.28, 0.42],
      ["orbPct", "Offensive Rebound % (ORB%)", 1, v => (v * 100).toFixed(1) + "%", 0.20, 0.40]
    ];

    const barsHtml = metrics.map(([k, label, dir, fmt, lo, hi]) => {
      const va = Number(A[k]), vb = Number(B[k]);
      if (!Number.isFinite(va) || !Number.isFinite(vb)) return "";
      const norm = v => Math.max(8, Math.min(100, ((v - lo) / (hi - lo)) * 100));
      const wa = dir === -1 ? 108 - norm(va) : norm(va);
      const wb = dir === -1 ? 108 - norm(vb) : norm(vb);
      const edgeA = dir === 0 ? 0 : (dir === 1 ? va - vb : vb - va);
      const badge = dir === 0 ? `<span class="cv-badge">Style</span>` : edgeA > 0.001 ? `<span class="cv-badge info">${E(A.ab)} edge</span>` : edgeA < -0.001 ? `<span class="cv-badge ok">${E(B.ab)} edge</span>` : `<span class="cv-badge">Even</span>`;
      return `<div class="viz-bar-row">
        <div class="viz-bar-hd">
          <span style="color:#6ec0ff">${E(A.ab)} ${fmt(va)}</span>
          <span style="color:#cbd5e1">${E(label)} ${badge}</span>
          <span style="color:#53e3a6">${fmt(vb)} ${E(B.ab)}</span>
        </div>
        <div class="viz-bar-track">
          <div class="viz-bar-l"><div class="viz-bar-fill-a" style="width:${Math.min(100, Math.max(8, wa))}%"></div></div>
          <div class="viz-bar-r"><div class="viz-bar-fill-b" style="width:${Math.min(100, Math.max(8, wb))}%"></div></div>
        </div>
      </div>`;
    }).join("");

    return topBar("Compare any slate game or any two of 365 D-I teams across tempo, offensive/defensive efficiency, and Four Factors.")
      + `<div class="cv-strip">
          ${games.slice(0, 14).map(g => `<button type="button" class="cv-pill${Number(ST.matchA) === Number(g.away_tid) && Number(ST.matchB) === Number(g.home_tid) ? " on" : ""}" data-mg="${E(g.id)}">${E(g.away)} @ ${E(g.home)}${g.away_rk || g.home_rk ? " ★" : ""}</button>`).join("")}
        </div>
        <div class="cv-ctl">
          <select class="cv-select" data-ma="1" aria-label="Team A">${teams.map(t => `<option value="${t.id}"${Number(t.id) === Number(A.id) ? " selected" : ""}>${E(t.team)} (${E(t.conf)})</option>`).join("")}</select>
          <button type="button" class="cv-pill" data-mswap="1">⇄ Swap</button>
          <select class="cv-select" data-mb="1" aria-label="Team B">${teams.map(t => `<option value="${t.id}"${Number(t.id) === Number(B.id) ? " selected" : ""}>${E(t.team)} (${E(t.conf)})</option>`).join("")}</select>
          <button type="button" class="cv-pill alt${ST.matchNeutral ? " on" : ""}" data-mneut="1">${ST.matchNeutral ? "🏟️ Neutral Court" : "🏠 Home Court (" + E(B.ab) + ")"}</button>
        </div>
        <div class="cv-panel" style="margin-bottom:14px">
          <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;text-align:center">
            <div>
              <div style="font-size:18px;font-weight:900;color:#6ec0ff">${E(A.team)} ${A.ap ? "#" + A.ap : ""}</div>
              <div class="cv-sub">${E(A.conf)} · AdjEM ${(A.adjEM > 0 ? "+" : "") + f1(A.adjEM)} · Tempo ${f1(A.adjT)}</div>
              <div style="font-size:26px;font-weight:900;margin-top:4px">${ptsA.toFixed(1)}</div>
            </div>
            <div>
              <div class="cv-badge ok" style="margin-bottom:6px">Proj Pace ${avgPace.toFixed(1)}</div>
              <div style="font-size:12px;color:#8fa3c4">Model Spread</div>
              <div style="font-size:16px;font-weight:900">${marginA >= 0 ? E(A.ab) + " -" + marginA.toFixed(1) : E(B.ab) + " -" + Math.abs(marginA).toFixed(1)}</div>
              <div class="cv-sub">Total ${(ptsA + ptsB).toFixed(1)}</div>
            </div>
            <div>
              <div style="font-size:18px;font-weight:900;color:#53e3a6">${E(B.team)} ${B.ap ? "#" + B.ap : ""}</div>
              <div class="cv-sub">${E(B.conf)} · AdjEM ${(B.adjEM > 0 ? "+" : "") + f1(B.adjEM)} · Tempo ${f1(B.adjT)}</div>
              <div style="font-size:26px;font-weight:900;margin-top:4px">${ptsB.toFixed(1)}</div>
            </div>
          </div>
          <div style="margin-top:12px">
            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;margin-bottom:4px">
              <span style="color:#6ec0ff">${E(A.ab)} ${Math.round(winA * 100)}% Win Prob</span>
              <span style="color:#53e3a6">${Math.round((1 - winA) * 100)}% ${E(B.ab)}</span>
            </div>
            <div style="height:10px;border-radius:999px;background:#0b111d;overflow:hidden;display:flex">
              <div style="width:${Math.round(winA * 100)}%;background:linear-gradient(90deg,#3fa9ff,#60d5ff)"></div>
              <div style="width:${100 - Math.round(winA * 100)}%;background:linear-gradient(90deg,#53e3a6,#22c55e)"></div>
            </div>
          </div>
          ${curGame && (curGame.badges || []).length ? `<div class="cv-pills" style="margin-top:10px">${curGame.badges.map(b => `<span class="cv-badge">${E(b.txt)}</span>`).join("")}</div>` : ""}
        </div>
        <div class="cv-panel">
          <h3><span>Efficiency &amp; Tempo Breakdown</span><span class="cv-badge">Ratings: barttorvik.com</span></h3>
          ${barsHtml}
        </div>`;
  }

  /* ================= VIEW 3: LIVE GAME FLOW ================= */
  function renderGameFlow() {
    const games = (DATA.games || []).slice();
    const q = ST.gfSearch.trim().toLowerCase();
    const list = games.filter(g => {
      if (ST.gfFilter === "live" && g.game_state !== "live") return false;
      if (ST.gfFilter === "scheduled" && g.game_state !== "scheduled") return false;
      if (ST.gfFilter === "final" && g.game_state !== "final") return false;
      if (ST.gfFilter === "top25" && !g.away_rk && !g.home_rk) return false;
      if (q && !(String(g.away_name || "").toLowerCase().includes(q) || String(g.home_name || "").toLowerCase().includes(q) || String(g.away || "").toLowerCase().includes(q) || String(g.home || "").toLowerCase().includes(q))) return false;
      return true;
    });
    if (!ST.gfSel || !list.some(g => String(g.id) === String(ST.gfSel))) {
      const pref = list.find(g => g.game_state === "live") || list.find(g => g.game_state === "scheduled") || list[0];
      ST.gfSel = pref ? String(pref.id) : null;
    }
    const sel = list.find(g => String(g.id) === String(ST.gfSel)) || null;

    const counts = {
      all: games.length,
      live: games.filter(g => g.game_state === "live").length,
      scheduled: games.filter(g => g.game_state === "scheduled").length,
      final: games.filter(g => g.game_state === "final").length,
      top25: games.filter(g => g.away_rk || g.home_rk).length
    };

    const panelHtml = sel ? (() => {
      const hw = Math.round((Number(sel.home_win) || 0.5) * 100);
      const aw = 100 - hw;
      const hasScore = num(sel.home_score) && num(sel.away_score);
      const actTotal = hasScore ? sel.home_score + sel.away_score : null;
      const projTotal = Number(sel.total) || 145;
      const pacePct = Math.max(10, Math.min(100, (((Number(sel.pace) || 68) - 58) / 22) * 100));
      const starters = (arr, tid) => (arr || []).slice(0, 5).map(p => `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid #1d2a42;font-size:12.5px">
        <span>${playerLinkHtml(p.id, p.n, tid)} <span style="color:#8fa3c4;font-size:11px">${E(p.pos || "")}</span></span>
        <span style="color:#cbd5e1;font-weight:700">${f1(p.min)}m · ${f1(p.usg)}% USG</span>
      </div>`).join("") || '<div class="cv-sub">Lineup pending</div>';

      return `<div class="cv-panel">
        <h3>
          <span>${sel.away_rk ? "#" + sel.away_rk + " " : ""}${E(sel.away_name)} @ ${sel.home_rk ? "#" + sel.home_rk + " " : ""}${E(sel.home_name)}</span>
          <span class="cv-badge ${sel.game_state === "live" ? "bad" : sel.game_state === "final" ? "info" : "ok"}">${E((sel.game_state || "scheduled").toUpperCase())}</span>
        </h3>
        <div class="cv-sub">${fmtTip(sel.start)} · ${E(sel.venue || "")}${sel.tv ? " · " + E(sel.tv) : ""}</div>
        <div class="cv-kpis">
          <div class="cv-kpi"><div class="l">${E(sel.away)} Score / Win%</div><div class="v" style="color:#6ec0ff">${hasScore ? sel.away_score : aw + "%"}</div><div class="s">Pregame ${aw}%</div></div>
          <div class="cv-kpi"><div class="l">${E(sel.home)} Score / Win%</div><div class="v" style="color:#53e3a6">${hasScore ? sel.home_score : hw + "%"}</div><div class="s">Pregame ${hw}%</div></div>
          <div class="cv-kpi"><div class="l">Total (Act vs Proj)</div><div class="v">${actTotal != null ? actTotal + " / " + f1(projTotal) : f1(projTotal)}</div><div class="s">Spread ${E(sel.home)} ${Number(sel.spread_home) > 0 ? "+" : ""}${f1(Number(sel.spread_home))}</div></div>
          <div class="cv-kpi"><div class="l">Tempo Meter</div><div class="v">${f1(Number(sel.pace))}</div><div class="s">Poss / 40 min</div></div>
        </div>
        <div style="margin:10px 0">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;margin-bottom:4px">
            <span style="color:#6ec0ff">${E(sel.away)} ${aw}%</span>
            <span style="color:#8fa3c4">Win Probability Bar</span>
            <span style="color:#53e3a6">${hw}% ${E(sel.home)}</span>
          </div>
          <div style="height:12px;border-radius:999px;background:#0b111d;overflow:hidden;display:flex">
            <div style="width:${aw}%;background:linear-gradient(90deg,#3fa9ff,#60d5ff)"></div>
            <div style="width:${hw}%;background:linear-gradient(90deg,#53e3a6,#22c55e)"></div>
          </div>
        </div>
        <div style="margin:10px 0">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#8fa3c4;margin-bottom:4px"><span>Slow (60)</span><span>Game Pace Thermometer (${f1(Number(sel.pace))} poss)</span><span>Fast (78)</span></div>
          <div style="height:8px;border-radius:999px;background:linear-gradient(90deg,#3fa9ff,#53e3a6,#ffb020,#ff5d6c);position:relative">
            <span style="position:absolute;top:-4px;left:calc(${pacePct}% - 7px);width:14px;height:16px;border-radius:999px;background:#fff;border:2px solid #0b111d"></span>
          </div>
        </div>
        <div class="cv-grid2" style="margin-top:12px;grid-template-columns:1fr 1fr">
          <div style="background:#141e32;border:1px solid #22304a;border-radius:12px;padding:10px"><div style="font-size:12px;font-weight:800;color:#6ec0ff;margin-bottom:6px">${E(sel.away_name)} Projected Starters</div>${starters(sel.away_starters, sel.away_tid)}</div>
          <div style="background:#141e32;border:1px solid #22304a;border-radius:12px;padding:10px"><div style="font-size:12px;font-weight:800;color:#53e3a6;margin-bottom:6px">${E(sel.home_name)} Projected Starters</div>${starters(sel.home_starters, sel.home_tid)}</div>
        </div>
        <div class="cv-pills" style="margin-top:12px">
          <button type="button" class="cv-pill on" data-open-match="${E(sel.away_tid)}:${E(sel.home_tid)}">⚔️ Compare in Efficiency Lab</button>
        </div>
      </div>`;
    })() : `<div class="cv-panel"><div class="cv-empty">No games match this filter.</div></div>`;

    return topBar("Explore live, upcoming, and final CBB game flows with win probability, tempo thermometers, and clickable starter projections.")
      + `<div class="cv-ctl">
          <div class="cv-pills">
            <button type="button" class="cv-pill${ST.gfFilter === "all" ? " on" : ""}" data-gf="all">All (${counts.all})</button>
            <button type="button" class="cv-pill${ST.gfFilter === "live" ? " on" : ""}" data-gf="live">🔴 Live (${counts.live})</button>
            <button type="button" class="cv-pill${ST.gfFilter === "scheduled" ? " on" : ""}" data-gf="scheduled">Upcoming (${counts.scheduled})</button>
            <button type="button" class="cv-pill${ST.gfFilter === "final" ? " on" : ""}" data-gf="final">Final (${counts.final})</button>
            <button type="button" class="cv-pill${ST.gfFilter === "top25" ? " on" : ""}" data-gf="top25">★ Top 25 (${counts.top25})</button>
          </div>
          <input class="cv-input" data-gfs="1" value="${E(ST.gfSearch)}" placeholder="Search team…" style="margin-left:auto">
        </div>
        ${panelHtml}
        <div class="viz-gf-grid">
          ${list.slice(0, 24).map(g => {
            const hw = Math.round((Number(g.home_win) || 0.5) * 100);
            const hasS = num(g.home_score) && num(g.away_score);
            return `<div class="viz-gf-card${sel && String(sel.id) === String(g.id) ? " sel" : ""}" data-gfsel="${E(g.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#8fa3c4">
                <span>${fmtTip(g.start)}</span>
                <span class="cv-badge ${g.game_state === "live" ? "bad" : g.game_state === "final" ? "info" : "ok"}">${E(g.game_state || "scheduled")}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-weight:800;font-size:13.5px">
                <span>${g.away_rk ? "#" + g.away_rk + " " : ""}${E(g.away_name)}</span>
                <span style="color:#6ec0ff">${hasS ? g.away_score : (100 - hw) + "%"}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-weight:800;font-size:13.5px">
                <span>${g.home_rk ? "#" + g.home_rk + " " : ""}${E(g.home_name)}</span>
                <span style="color:#53e3a6">${hasS ? g.home_score : hw + "%"}</span>
              </div>
              <div style="height:5px;border-radius:999px;background:#0b111d;overflow:hidden;display:flex">
                <div style="width:${100 - hw}%;background:#3fa9ff"></div>
                <div style="width:${hw}%;background:#53e3a6"></div>
              </div>
            </div>`;
          }).join("")}
        </div>`;
  }

  /* ================= VIEW 4: PROP HURDLE TRENDS ================= */
  function extractPlayerLogs(pid, cat) {
    if (!GAME_LOGS) return [];
    const colIdx = cat === "PTS" ? 3 : cat === "REB" ? 4 : cat === "AST" ? 5 : -1;
    const out = [];
    for (const [gid, g] of Object.entries(GAME_LOGS)) {
      const rows = g && g.rows;
      if (!rows) continue;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (String(r[1]) === String(pid)) {
          const val = colIdx >= 0 ? Number(r[colIdx]) : (Number(r[3]) + Number(r[4]) + Number(r[5]));
          out.push({ gid, date: (g.start || "").slice(0, 10), min: Number(r[2]) || 0, pts: Number(r[3]) || 0, reb: Number(r[4]) || 0, ast: Number(r[5]) || 0, val });
          break;
        }
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
  }

  function renderPropHurdles() {
    const all = (DATA.prop_hurdles || []).slice();
    const q = ST.hSearch.trim().toLowerCase();
    let list = all.filter(h => {
      if (ST.hCat !== "ALL" && h.cat !== ST.hCat) return false;
      if (q && !(String(h.n || "").toLowerCase().includes(q) || String(h.team || "").toLowerCase().includes(q) || String(h.conf || "").toLowerCase().includes(q))) return false;
      return true;
    });
    list.sort((a, b) => {
      if (ST.hSort === "margin") return ((b.proj || 0) - (b.line || 0)) - ((a.proj || 0) - (a.line || 0));
      if (ST.hSort === "usg") return (b.usg || 0) - (a.usg || 0);
      return (b.p_hit || 0) - (a.p_hit || 0) || (b.usg || 0) - (a.usg || 0);
    });

    const cats = ["ALL", "PTS", "REB", "AST", "PRA"];
    const rowsHtml = list.slice(0, 35).map(h => {
      const key = h.id + "|" + h.cat + "|" + h.line;
      const isOpen = ST.hOpen === key;
      const line = Number(h.line) || 0;
      const proj = Number(h.proj) || 0;
      const maxBar = Math.max(line * 1.6, proj * 1.2, 10);
      const linePct = Math.min(95, (line / maxBar) * 100);
      const projPct = Math.min(98, (proj / maxBar) * 100);
      const hitPct = Math.round((Number(h.p_hit) || 0) * 100);

      let drawer = "";
      if (isOpen) {
        const logs = GAME_LOGS ? extractPlayerLogs(h.id, h.cat) : [];
        let chartHtml = "";
        if (!IS_BET_LAB && !GAME_LOGS) {
          chartHtml = '<div class="cv-sub" style="margin-top:8px">Loading real ESPN box-score game logs…</div>';
        } else if (logs.length) {
          const W = 520, H = 130, P = 24;
          const mx = Math.max(line * 1.3, ...logs.map(x => x.val), 5);
          const bw = Math.max(14, Math.floor((W - P * 2) / logs.length) - 6);
          const ly = H - P - (line / mx) * (H - P * 2);
          const bars = logs.map((g, idx) => {
            const x = P + idx * ((W - P * 2) / logs.length) + 3;
            const bh = Math.max(3, (g.val / mx) * (H - P * 2));
            const y = H - P - bh;
            const hit = g.val > line;
            return `<g>
              <rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${hit ? "#53e3a6" : "#ff5d6c"}" opacity="0.9">
                <title>${g.date}: ${g.val} (${g.pts}p/${g.reb}r/${g.ast}a in ${g.min}m)</title>
              </rect>
              <text x="${x + bw / 2}" y="${y - 4}" fill="#e6ebf5" font-size="10" font-weight="800" text-anchor="middle">${g.val}</text>
              <text x="${x + bw / 2}" y="${H - 6}" fill="#8fa3c4" font-size="9" text-anchor="middle">${g.date.slice(5)}</text>
            </g>`;
          }).join("");
          chartHtml = `<div style="margin-top:10px">
            <div style="font-size:11.5px;font-weight:700;color:#8fa3c4;margin-bottom:5px">Real Game-by-Game Box Scores (Last ${logs.length} · Hurdle ${line})</div>
            <div class="cv-svg-wrap"><svg viewBox="0 0 ${W} ${H}" width="100%">
              <line x1="${P}" y1="${ly}" x2="${W - P}" y2="${ly}" stroke="#ffb020" stroke-width="1.8" stroke-dasharray="5,4"/>
              <text x="${W - P}" y="${ly - 4}" fill="#ffb020" font-size="10" font-weight="800" text-anchor="end">Line ${line}</text>
              ${bars}
            </svg></div>
          </div>`;
        }
        drawer = `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #22304a">
          <div class="cv-kpis" style="margin:0">
            <div class="cv-kpi"><div class="l">L10 Record</div><div class="v" style="color:#53e3a6">${E(h.l10_est || "—")}</div></div>
            <div class="cv-kpi"><div class="l">Season Record</div><div class="v">${E(h.szn_est || "—")}</div></div>
            <div class="cv-kpi"><div class="l">Usage / Min Share</div><div class="v">${f1(h.usg)}%</div><div class="s">${f1(h.proj_min)} min (${f1(h.min_share)}%)</div></div>
            <div class="cv-kpi"><div class="l">Proj vs Hurdle</div><div class="v" style="color:#6ec0ff">${f1(proj)} vs ${line}</div><div class="s">+${(proj - line).toFixed(1)} margin</div></div>
          </div>
          ${h.execution_thesis ? `<div style="margin-top:8px;font-size:12px;color:#cbd5e1">${E(h.execution_thesis)}</div>` : ""}
          ${chartHtml}
        </div>`;
      }

      return `<div class="viz-h-row${isOpen ? " open" : ""}" data-hkey="${E(key)}">
        <div class="viz-h-main">
          <div style="display:flex;align-items:center;gap:10px">
            ${h.hs ? `<img src="${E(h.hs)}" alt="" width="34" height="34" style="border-radius:999px;background:#0b111d;object-fit:cover;border:1px solid #2b3f63" loading="lazy">` : ""}
            <div>
              <div>${playerLinkHtml(h.id, h.n, h.tid)}</div>
              <div class="cv-sub">${E(h.team)} · ${E(h.conf)} · ${E(h.pos || "")} · ${f1(h.usg)}% USG</div>
            </div>
          </div>
          <div>
            <span class="cv-badge info">${E(h.hurdle)}</span>
            <div class="cv-sub" style="margin-top:3px">L10: <b style="color:#53e3a6">${E(h.l10_est || "—")}</b> · Szn: ${E(h.szn_est || "—")}</div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#8fa3c4;margin-bottom:3px"><span>Line ${line}</span><b style="color:#e6ebf5">Proj ${f1(proj)}</b></div>
            <div style="height:10px;border-radius:999px;background:#0b111d;position:relative;overflow:hidden">
              <div style="width:${projPct}%;height:100%;background:linear-gradient(90deg,#3fa9ff,#53e3a6);border-radius:999px"></div>
              <span style="position:absolute;top:0;bottom:0;left:${linePct}%;width:2px;background:#ffb020"></span>
            </div>
          </div>
          <div style="text-align:right">
            <span class="cv-badge ok">${hitPct}% Hit</span>
          </div>
        </div>
        ${drawer}
      </div>`;
    }).join("") || '<div class="cv-empty">No prop hurdles match this filter.</div>';

    return topBar("Explore CBB Prop Hurdle hit rates, projected cushion vs line, and real game-by-game box score trends. Tap any player row to expand.")
      + `<div class="cv-ctl">
          <div class="cv-pills">
            ${cats.map(c => `<button type="button" class="cv-pill${ST.hCat === c ? " on" : ""}" data-hc="${c}">${c === "ALL" ? "All Markets (" + all.length + ")" : c}</button>`).join("")}
          </div>
          <div class="cv-pills" style="margin-left:6px">
            <button type="button" class="cv-pill alt${ST.hSort === "hit" ? " on" : ""}" data-hs="hit">Sort: Hit %</button>
            <button type="button" class="cv-pill alt${ST.hSort === "margin" ? " on" : ""}" data-hs="margin">Cushion</button>
            <button type="button" class="cv-pill alt${ST.hSort === "usg" ? " on" : ""}" data-hs="usg">Usage %</button>
          </div>
          <input class="cv-input" data-hq="1" value="${E(ST.hSearch)}" placeholder="Search player or team…" style="margin-left:auto">
        </div>
        <div>${rowsHtml}</div>`;
  }

  function render() {
    if (!root || !DATA || !activeView) return;
    if (activeView === "upset-radar") root.innerHTML = renderUpsetRadar();
    else if (activeView === "matchup-analyzer") root.innerHTML = renderMatchupAnalyzer();
    else if (activeView === "game-flow") root.innerHTML = renderGameFlow();
    else if (activeView === "prop-hurdles") root.innerHTML = renderPropHurdles();
  }

  function wireEvents() {
    root.addEventListener("click", ev => {
      const t = ev.target;
      if (t.closest("a.plink, a[data-cbb-player]")) return; // let existing side profile handle player link
      const nav = t.closest("[data-cv-nav]");
      if (nav) { location.hash = "#viz=" + nav.dataset.cvNav; return; }
      if (t.closest("[data-cv-close]")) { closeViz(); return; }
      const ry = t.closest("[data-ry]");
      if (ry) { ST.radarY = ry.dataset.ry; render(); return; }
      const rt = t.closest("[data-rt]");
      if (rt) { ST.radarTier = rt.dataset.rt; render(); return; }
      const rdot = t.closest("[data-radar-id]");
      if (rdot) { ST.radarSel = rdot.dataset.radarId; render(); return; }
      const om = t.closest("[data-open-match]");
      if (om) {
        const [a, b] = om.dataset.openMatch.split(":");
        ST.matchA = Number(a); ST.matchB = Number(b); ST.matchNeutral = false;
        location.hash = "#viz=matchup-analyzer";
        return;
      }
      const mg = t.closest("[data-mg]");
      if (mg) {
        const g = (DATA.games || []).find(x => String(x.id) === mg.dataset.mg);
        if (g) { ST.matchA = g.away_tid; ST.matchB = g.home_tid; ST.matchNeutral = !!g.neutral; render(); }
        return;
      }
      if (t.closest("[data-mswap]")) { [ST.matchA, ST.matchB] = [ST.matchB, ST.matchA]; render(); return; }
      if (t.closest("[data-mneut]")) { ST.matchNeutral = !ST.matchNeutral; render(); return; }
      const gf = t.closest("[data-gf]");
      if (gf) { ST.gfFilter = gf.dataset.gf; render(); return; }
      const gfs = t.closest("[data-gfsel]");
      if (gfs) { ST.gfSel = gfs.dataset.gfsel; render(); return; }
      const hc = t.closest("[data-hc]");
      if (hc) { ST.hCat = hc.dataset.hc; render(); return; }
      const hs = t.closest("[data-hs]");
      if (hs) { ST.hSort = hs.dataset.hs; render(); return; }
      const hr = t.closest("[data-hkey]");
      if (hr) {
        const k = hr.dataset.hkey;
        ST.hOpen = ST.hOpen === k ? null : k;
        render();
        if (ST.hOpen && !IS_BET_LAB && !GAME_LOGS) {
          ensureGameLogs().then(() => { if (activeView === "prop-hurdles") render(); });
        }
      }
    });

    root.addEventListener("change", ev => {
      const t = ev.target;
      if (t.dataset.rc) { ST.radarConf = t.value; render(); }
      else if (t.dataset.ma) { ST.matchA = Number(t.value); render(); }
      else if (t.dataset.mb) { ST.matchB = Number(t.value); render(); }
    });

    root.addEventListener("input", ev => {
      const t = ev.target;
      if (t.dataset.gfs) { ST.gfSearch = t.value; render(); }
      else if (t.dataset.hq) { ST.hSearch = t.value; render(); }
    });
  }

  function boot() {
    document.head.insertAdjacentHTML("beforeend", CSS);
    // Close viz cleanly if user clicks any existing hub tab
    document.addEventListener("click", ev => {
      if (ev.target.closest("#cbb-tabs button, #main-tabs button")) {
        if (activeView) closeViz();
      }
    });
    mountSidebar();
    // The CBB Lab sidebar redraws itself on hash changes, which drops the injected
    // group. Re-inject whenever that happens. mountSidebar is idempotent.
    const obs = new MutationObserver(() => { mountSidebar(); });
    obs.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("hashchange", () => { mountSidebar(); syncView(); });
    syncView();
  }

  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
