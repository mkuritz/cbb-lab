/* CBB Hub · Game matchup page (game.html?id=<game id>). Display-only; reads data/cbb.json, data/lineups.json and
   data/schedule_snapshot.json. Works for any Division I game in the schedule snapshot: a published model card is used
   when the game is on the featured slate, otherwise the same ratings formula the daily slate build uses. */
(function (root) {
  'use strict';
  var HCA = 1.6, SD_MARGIN = 12.2, SD_TOTAL = 11, AVG_EFF = 104, PACE_K = 0.983, N_SIM = 10000;
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function erf(x) {
    var s = x < 0 ? -1 : 1; x = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * x);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  function phi(x) { return 0.5 * (1 + erf(x / Math.SQRT2)); }

  /* Same formula as refresh_slate.py: efficiency x tempo, home-court 1.6 unless neutral. */
  function model(away, home, neutral) {
    var pace = PACE_K * 0.5 * ((away.adjT || 68.5) + (home.adjT || 68.5));
    var ptsA = (away.adjO || 104) * (home.adjD || 104) / AVG_EFF;
    var ptsH = (home.adjO || 104) * (away.adjD || 104) / AVG_EFF;
    var margin = (ptsH - ptsA) * pace / 100 + (neutral ? 0 : HCA);
    return { spread_home: Math.round(-margin * 10) / 10, total: Math.round((ptsA + ptsH) * pace / 100 * 10) / 10, pace: Math.round(pace * 10) / 10,
             home_win: Math.round(Math.min(0.995, Math.max(0.005, phi(margin / SD_MARGIN))) * 1000) / 1000, src: 'ratings' };
  }

  function rng(seed) {   // mulberry32: same game id gives the same simulation on every device
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function normal(r) { var u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function pct(sorted, q) { return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))]; }

  /* Replays the projected score n times. Margin spread 12.2 (the slate model's), total spread 11. */
  function simulate(spreadHome, total, seed, n) {
    n = n || N_SIM; var r = rng(seed || 1), m0 = -spreadHome, M = [], H = [], A = [], close = 0, blow = 0, bins = new Array(13).fill(0);
    for (var i = 0; i < n; i++) {
      var mar = m0 + SD_MARGIN * normal(r), tot = total + SD_TOTAL * normal(r);
      var h = Math.round((tot + mar) / 2), a = Math.round((tot - mar) / 2); if (h === a) h += mar >= 0 ? 1 : 0, a += mar >= 0 ? 0 : 1;
      var d = h - a; M.push(d); H.push(h); A.push(a);
      if (Math.abs(d) <= 5) close++; if (Math.abs(d) >= 15) blow++;
      bins[Math.max(0, Math.min(12, Math.floor((d + 32.5) / 5)))]++;
    }
    var Ms = M.slice().sort(function (x, y) { return x - y; }), Hs = H.slice().sort(function (x, y) { return x - y; }), As = A.slice().sort(function (x, y) { return x - y; });
    return { n: n, homeWin: M.filter(function (d) { return d > 0; }).length / n, medHome: pct(Hs, 0.5), medAway: pct(As, 0.5),
             lo: pct(Ms, 0.1), hi: pct(Ms, 0.9), close: close / n, blow: blow / n, bins: bins };
  }

  function inches(h) { var m = /(\d+)'\s*(\d+)/.exec(h || ''); return m ? (+m[1]) * 12 + (+m[2]) : null; }
  /* Rows of the head-to-head: starters are already ordered guards, forwards, centers, then by height. */
  function pairs(awayStarters, homeStarters) {
    var out = [], n = Math.max(awayStarters.length, homeStarters.length);
    for (var i = 0; i < n; i++) {
      var a = awayStarters[i] || null, h = homeStarters[i] || null, edges = [];
      if (a && h) {
        var ia = inches(a.ht), ih = inches(h.ht);
        if (ia != null && ih != null && Math.abs(ia - ih) >= 3) edges.push({ side: ia > ih ? 'a' : 'h', txt: 'Size +' + Math.abs(ia - ih) + ' in' });
        if (a.ppg != null && h.ppg != null && Math.abs(a.ppg - h.ppg) >= 4) edges.push({ side: a.ppg > h.ppg ? 'a' : 'h', txt: 'Scoring +' + Math.abs(a.ppg - h.ppg).toFixed(1) });
        if (a.apg != null && h.apg != null && Math.abs(a.apg - h.apg) >= 3) edges.push({ side: a.apg > h.apg ? 'a' : 'h', txt: 'Passing +' + Math.abs(a.apg - h.apg).toFixed(1) });
      }
      out.push({ a: a, h: h, edges: edges });
    }
    return out;
  }

  function seedOf(id) { var s = 0, t = String(id); for (var i = 0; i < t.length; i++) s = (s * 31 + t.charCodeAt(i)) >>> 0; return s || 1; }
  function fmtAsof(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'; }
  function statLine(p) { if (!p || p.mpg == null) return p && p.proj && p.proj.pts != null ? 'Preseason: ' + p.proj.min + ' min · ' + p.proj.pts + ' pts' : ''; return p.mpg + ' min · ' + p.ppg + ' pts · ' + p.rpg + ' reb · ' + p.apg + ' ast'; }
  var ctxLa = null, ctxLh = null;
  function playerCell(p, tid, side) {
    if (!p) return '<div class="gm-p ' + side + '"><span class="mut">—</span></div>';
    var nm = '<a href="#" class="plink" data-cbb-player="' + E(p.id) + '" data-cbb-tid="' + E(tid) + '" style="color:inherit">' + E(p.n) + '</a>';
    return '<div class="gm-p ' + side + '"><b>' + nm + '</b><span class="mut">' + E([p.pos, p.ht, p.yr].filter(Boolean).join(' · ')) + availPill(p, side === 'a' ? ctxLa : ctxLh) + '</span><br><span class="mut">' + E(statLine(p)) + (p.gs != null ? ' · started ' + p.gs + ' of ' + p.gp : '') + '</span></div>';
  }
  function bar(label, a, h, hiBetter, fmt, rkA, rkH) {
    if (a == null || h == null) return '';
    var mx = Math.max(Math.abs(a), Math.abs(h)) || 1, wa = Math.round(Math.abs(a) / mx * 100), wh = Math.round(Math.abs(h) / mx * 100), f = fmt || function (v) { return v; };
    var better = a === h ? '' : ((a > h) === hiBetter ? 'a' : 'h');
    return '<div class="gm-bar"><div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><span class="v"' + (better === 'a' ? ' style="color:#38d0f0"' : '') + '>' + E(f(a)) + (rkA ? ' <span class="mut" style="font-weight:400">#' + rkA + '</span>' : '') + '</span><div class="l" style="flex:1;max-width:120px"><i style="width:' + wa + '%"></i></div></div><div class="m">' + E(label) + '</div>'
      + '<div style="display:flex;align-items:center;gap:6px"><div class="r" style="flex:1;max-width:120px"><i style="width:' + wh + '%"></i></div><span class="v"' + (better === 'h' ? ' style="color:#8ee04a"' : '') + '>' + E(f(h)) + (rkH ? ' <span class="mut" style="font-weight:400">#' + rkH + '</span>' : '') + '</span></div></div>';
  }
  function benchHtml(L) {
    if (!L || !L.rotation || !L.rotation.length) return '<span class="mut sm">No bench minutes on file.</span>';
    return '<div class="gm-bench">' + L.rotation.map(function (p) { return '<span>' + E(p.n) + (p.mpg != null ? ' <span class="mut">' + p.mpg + ' min</span>' : '') + '</span>'; }).join('') + '</div>';
  }
  function flagsHtml(L, name) {
    if (!L || !L.flags) return '';
    var o = '';
    if (L.flags.not_on_roster && L.flags.not_on_roster.length) o += '<div class="gm-flag">⚠ ' + E(name) + ': the preseason projection listed ' + E(L.flags.not_on_roster.join(', ')) + ', who ' + (L.flags.not_on_roster.length > 1 ? 'are' : 'is') + ' not on the current roster. They are left out here.</div>';
    if (L.flags.missed_recent && L.flags.missed_recent.length) o += '<div class="gm-flag">⚠ ' + E(name) + ': ' + E(L.flags.missed_recent.join(', ')) + ' played regular minutes earlier but sat the last 2 games. Check status before tip.</div>';
    return o;
  }

  /* Preview Dec 20: availability pills (dark rounded), projected-starter fallback from cbb.json, ratings freshness note. */
  var PILL = 'display:inline-block;border-radius:999px;padding:1px 8px;margin-left:4px;font-size:10px;font-weight:800;background:#3a2d0b;border:1px solid #6b5316;color:#ffd77a;vertical-align:middle';
  function availMap(L) {
    var m = {}; if (!L || !L.flags) return m;
    (L.flags.availability || []).forEach(function (x) { m[String(x.id)] = x.tag; m['n:' + x.n] = x.tag; });
    (L.flags.missed_recent || []).forEach(function (n) { if (!m['n:' + n]) m['n:' + n] = 'Missed last 2'; });
    return m;
  }
  function availPill(p, L) {
    if (!p) return '';
    var m = availMap(L), tag = m[String(p.id)] || m['n:' + p.n];
    if (!tag && p.on_roster === false) tag = 'Not on current roster';
    return tag ? '<span class="gm-avail" style="' + PILL + '">' + E(tag) + '</span>' : '';
  }
  function availListHtml(L, name) {
    var av = L && L.flags && L.flags.availability;
    if (!av || !av.length) return '';
    return '<div class="gm-avail-list" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span class="mut sm"><b>' + E(name) + '</b> availability:</span>'
      + av.map(function (x) { return '<span style="border-radius:999px;background:#16213a;border:1px solid #2b3b5c;padding:3px 10px;font-size:12px">' + E(x.n) + ' <span class="mut">' + x.mpg + ' min</span><span style="' + PILL + '">' + E(x.tag) + '</span></span>'; }).join('')
      + '</div>';
  }
  function po(p) { var q = (p.pos || 'G').charAt(0); return q === 'G' ? 0 : q === 'C' ? 2 : 1; }
  /* When data/lineups.json has no entry for a team: the projected starters already published in cbb.json
     (the slate card's starters for this game, else the team's projected rotation). */
  function fallbackLineup(t, gStarters) {
    var rot = t.rot || [], byId = {}; rot.forEach(function (m) { byId[String(m.id)] = m; });
    function conv(m, s) {
      s = s || {};
      return { id: String(m.id || s.id), n: m.n || s.n, pos: m.pos || s.pos || '', ht: m.ht || '', yr: m.yr_short || '',
               proj: { min: m.proj_min != null ? m.proj_min : s.min, pts: m.proj_pts != null ? m.proj_pts : s.pts, reb: m.proj_reb != null ? m.proj_reb : s.reb, ast: m.proj_ast != null ? m.proj_ast : s.ast } };
    }
    var st = [], ids = {};
    if (gStarters && gStarters.length) gStarters.slice(0, 5).forEach(function (s) { var m = byId[String(s.id)] || {}; st.push(conv(m.n ? m : s, s)); ids[String(s.id)] = 1; });
    if (st.length < 5) {
      var pool = rot.filter(function (m) { return m.starter; }); if (pool.length < 5) pool = rot;
      pool.forEach(function (m) { if (st.length < 5 && !ids[String(m.id)]) { st.push(conv(m)); ids[String(m.id)] = 1; } });
    }
    if (!st.length) return null;
    st.sort(function (x, y) { return po(x) - po(y) || (inches(x.ht) || 0) - (inches(y.ht) || 0); });
    var bench = rot.filter(function (m) { return !ids[String(m.id)]; }).sort(function (x, y) { return (y.proj_min || 0) - (x.proj_min || 0); }).slice(0, 5).map(function (m) { return conv(m); });
    return { basis: 'projected starters from the published rotation (no recent-game lineup on file)', games: 0, starters: st, rotation: bench, flags: {}, fallback: true };
  }
  function dayOf(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }); }
  function ratingsNote(D) {
    var asof = fmtAsof(D.ratings_current_utc || D.ratings_as_of);
    return asof ? ' Team ratings updated ' + E(asof) + '.' : '';
  }
  function curLine(t) {
    var c = t && t.cur; if (!c) return '';
    return '<div class="gm-cur mut sm" style="margin-top:3px">Current ratings: #' + E(c.rk) + ' · Off ' + c.adjO.toFixed(1) + ' (#' + E(c.adjO_rk) + ') · Def ' + c.adjD.toFixed(1) + ' (#' + E(c.adjD_rk) + ') · Tempo ' + c.adjT.toFixed(1) + '</div>';
  }
  function currentRatingsHtml(D, a, h) {
    if (!(a && a.cur) && !(h && h.cur)) return '';
    var row = function (label, ka, fmt) {
      var f = fmt || function (v) { return v.toFixed(1); };
      var va = a.cur ? f(a.cur[ka]) : '—', vh = h.cur ? f(h.cur[ka]) : '—';
      return '<div class="gm-bar"><div style="display:flex;justify-content:flex-end"><span class="v">' + E(va) + '</span></div><div class="m">' + E(label) + '</div><div><span class="v">' + E(vh) + '</span></div></div>';
    };
    var when = fmtAsof(D.ratings_current_utc), lines = dayOf(D.ratings_lines_as_of || D.ratings_as_of);
    return '<div class="gm-current" style="margin-top:12px;border-top:1px solid #1f2a44;padding-top:8px"><div class="mut sm"><b>Current ratings</b>' + (when ? ' · barttorvik.com table pulled ' + E(when) : '') + (lines ? ' · game-lines ratings as of ' + E(lines) : '') + '. The comparison above uses the stored season ratings behind the model.</div>'
      + row('Overall rank', 'rk', function (v) { return '#' + v; }) + row('Offense (pts/100)', 'adjO') + row('Defense (pts/100)', 'adjD') + row('Tempo', 'adjT') + '</div>';
  }

  function render(el, ctx) {
    var D = ctx.D, g = ctx.g, sg = ctx.sg, a = ctx.away, h = ctx.home, LN = ctx.LN, now = ctx.now || new Date();
    var neutral = g ? !!g.neutral : !!(sg && sg.neutral), start = g ? g.start : sg.start;
    var mdl = g && g.spread_home != null ? { spread_home: g.spread_home, total: g.total, pace: g.pace, home_win: g.home_win, src: g.model_src || 'published' } : model(a, h, neutral);
    var sim = simulate(mdl.spread_home, mdl.total, seedOf(ctx.id), N_SIM);
    var La = LN && LN.teams && LN.teams[a.espnId], Lh = LN && LN.teams && LN.teams[h.espnId];
    if (!La || !La.starters || !La.starters.length) La = fallbackLineup(a, g && g.away_starters) || La;
    if (!Lh || !Lh.starters || !Lh.starters.length) Lh = fallbackLineup(h, g && g.home_starters) || Lh;
    var started = new Date(start) <= now, final = sg && sg.kind === 'final';
    var pill = final ? '<span class="gm-pill fin">Final</span>' : started ? '<span class="gm-pill live" id="gm-status">In progress or just ended</span>' : '<span class="gm-pill">' + E(CBB.fmtT(start)) + '</span>';
    var score = final ? '<div class="gm-score">' + sg.awayScore + ' – ' + sg.homeScore + '</div>' : '<div class="gm-score" id="gm-score" style="display:none"></div>';
    var spTxt = mdl.spread_home === 0 ? 'PK' : mdl.spread_home < 0 ? h.ab + ' ' + mdl.spread_home : a.ab + ' ' + (-mdl.spread_home);
    var projH = Math.round((mdl.total - mdl.spread_home) / 2), projA = Math.round((mdl.total + mdl.spread_home) / 2);
    var tm = function (t, side) { return '<div class="gm-team ' + side + '">' + (side === 'a' ? CBB.logo(t.id, 40) : '') + '<div style="min-width:0"><b>' + (t.ap ? '<span class="ap-tag">#' + t.ap + '</span> ' : '') + '<a href="team.html?id=' + t.id + '" style="color:inherit;text-decoration:none">' + E(t.team) + '</a></b><div class="mut">' + E(t.conf || '') + (t.torvikRk ? ' · rating rank ' + t.torvikRk : '') + '</div></div>' + curLine(t) + (side === 'h' ? CBB.logo(t.id, 40) : '') + '</div>'; };
    var html = '<div class="card"><div class="gm-hd">' + tm(a, 'a') + '<div class="gm-mid">' + pill + score + '<div class="mut sm" style="margin-top:4px">' + (neutral ? 'Neutral site' : 'at ' + E(h.team)) + '</div></div>' + tm(h, 'h') + '</div>'
      + '<div class="mut sm" style="margin-top:10px;text-align:center">' + E(CBB.fmtT(start)) + (g && g.venue ? ' · ' + E(g.venue) : '') + (g && g.tv ? ' · 📺 ' + E(g.tv) : '') + '</div>'
      + '<div style="text-align:center;margin-top:10px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><a class="chip" href="https://betlab.sportslabshq.com/index.html#sport=ncaamb" style="text-decoration:none">🔴 Live view in Bet Lab →</a><a class="chip" href="props.html?game=' + E(ctx.id) + '" style="text-decoration:none">Player props for this game →</a></div></div>';

    ctxLa = La; ctxLh = Lh;
    var pr = pairs(La ? La.starters : [], Lh ? Lh.starters : []);
    html += '<div class="card"><h3 style="margin:0 0 4px">Projected starters · who guards whom</h3><div class="gm-note">Matched by position, then size. ' + (La ? E(a.ab) + ': ' + E(La.basis) + '. ' : '') + (Lh ? E(h.ab) + ': ' + E(Lh.basis) + '. ' : '') + (LN ? 'Stats are per game over those games. Roster list updated ' + E(fmtAsof(LN.roster_asof) || 'recently') + '.' : '') + '</div>'
      + '<div class="gm-vs" style="border-top:0;margin-top:8px"><div class="mut sm"><b>' + E(a.ab) + '</b></div><div></div><div class="mut sm" style="text-align:right"><b>' + E(h.ab) + '</b></div></div>'
      + (pr.length ? pr.map(function (p) {
        var ed = p.edges.map(function (e) { return '<span>' + E((e.side === 'a' ? a.ab : h.ab) + ' · ' + e.txt) + '</span>'; }).join('');
        return '<div class="gm-vs">' + playerCell(p.a, a.id, 'a') + '<div class="gm-edge">' + (ed || '<span style="background:none;color:#586681">even</span>') + '</div>' + playerCell(p.h, h.id, 'h') + '</div>';
      }).join('') : '<p class="mut">No lineup data for this game yet.</p>')
      + flagsHtml(La, a.team) + flagsHtml(Lh, h.team) + availListHtml(La, a.team) + availListHtml(Lh, h.team)
      + '<div class="gm-grid" style="margin-top:10px"><div><div class="mut sm"><b>' + E(a.ab) + ' bench</b></div>' + benchHtml(La) + '</div><div><div class="mut sm"><b>' + E(h.ab) + ' bench</b></div>' + benchHtml(Lh) + '</div></div></div>';

    var binLabels = ['≤ -30', '', '', '', '', '', '0', '', '', '', '', '', '≥ 30'], mx = Math.max.apply(null, sim.bins) || 1;
    html += '<div class="card"><h3 style="margin:0 0 4px">Head-to-head projection</h3><div class="gm-note">' + (mdl.src === 'ratings' ? 'Built from both teams\' efficiency and tempo ratings (this game is not on the featured slate).' : 'Published slate model (' + E(mdl.src) + ').') + '</div>'
      + '<div class="cmp" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr));margin-top:10px"><div><div class="l">Projected score</div><b>' + E(a.ab) + ' ' + projA + ' – ' + E(h.ab) + ' ' + projH + '</b></div><div><div class="l">Projected line</div><b>' + E(spTxt) + '</b></div><div><div class="l">Projected total</div><b>' + mdl.total + '</b></div><div><div class="l">Tempo</div><b>' + mdl.pace + ' poss</b></div><div><div class="l">Win chance</div><b>' + E(a.ab) + ' ' + Math.round((1 - mdl.home_win) * 100) + '% · ' + E(h.ab) + ' ' + Math.round(mdl.home_win * 100) + '%</b></div></div>'
      + '<h4 style="margin:14px 0 2px;font-size:13px">Simulation · ' + sim.n.toLocaleString('en-US') + ' replays of the projected score</h4>'
      + '<div class="cmp" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-top:6px"><div><div class="l">Typical final</div><b>' + E(a.ab) + ' ' + sim.medAway + ' – ' + E(h.ab) + ' ' + sim.medHome + '</b></div><div><div class="l">Margin range (80%)</div><b>' + E(h.ab) + ' ' + (sim.lo > 0 ? '+' : '') + sim.lo + ' to ' + (sim.hi > 0 ? '+' : '') + sim.hi + '</b></div><div><div class="l">Decided by 5 or fewer</div><b>' + Math.round(sim.close * 100) + '%</b></div><div><div class="l">Decided by 15 or more</div><b>' + Math.round(sim.blow * 100) + '%</b></div></div>'
      + '<div class="gm-hist" role="img" aria-label="Distribution of the final margin">' + sim.bins.map(function (c, i) { return '<i class="' + (i < 6 ? 'a' : i > 6 ? 'h' : '') + '" style="height:' + Math.max(2, Math.round(c / mx * 100)) + '%" title="' + c + ' of ' + sim.n + '"></i>'; }).join('') + '</div>'
      + '<div style="display:flex;justify-content:space-between" class="gm-note"><span>← ' + E(a.ab) + ' wins by more</span><span>' + E(h.ab) + ' wins by more →</span></div></div>';

    var cmpRows = bar('Offense (pts/100)', a.adjO, h.adjO, true, function (v) { return v.toFixed(1); }, a.adjO_rk, h.adjO_rk)
      + bar('Defense (pts/100)', a.adjD, h.adjD, false, function (v) { return v.toFixed(1); }, a.adjD_rk, h.adjD_rk)
      + bar('Tempo', a.adjT, h.adjT, true, function (v) { return v.toFixed(1); })
      + bar('eFG%', a.efg, h.efg, true) + bar('3-pt rate', a.threeRate, h.threeRate, true) + bar('Off. reb %', a.orbPct, h.orbPct, true)
      + bar('Turnover %', a.tovRate, h.tovRate, false) + bar('FT rate', a.ftr, h.ftr, true) + bar('Press (stl+blk/40)', a.havoc40, h.havoc40, true);
    html += '<div class="card"><h3 style="margin:0 0 4px">Team comparison</h3><div class="gm-note">' + E(a.ab) + ' on the left, ' + E(h.ab) + ' on the right. The brighter number is the stronger side. Ratings: barttorvik.com.' + ratingsNote(D) + '</div>' + cmpRows + currentRatingsHtml(D, a, h) + '</div>';

    var props = (D.props || []).filter(function (p) { return String(p.gid) === String(ctx.id); }).sort(function (x, y) { return (y.edge || 0) - (x.edge || 0); }).slice(0, 5);
    if (props.length) html += '<div class="card"><h3 style="margin:0 0 6px">Top projected props</h3>' + props.map(function (p) { return '<div class="row" style="padding:5px 0;border-top:1px solid #1f2a44"><span><b>' + E(p.nm) + '</b> <span class="mut">(' + E(p.ab) + ')</span></span><span>' + (window.CBB && CBB.propPriced && CBB.propPriced(p) ? E(p.side) + ' ' + p.line + ' ' : '') + E(p.mk) + (window.CBB && CBB.propPriced && CBB.propPriced(p) ? '' : ' · No line') + ' <span style="color:#8ee04a;font-weight:800">(proj ' + p.proj + ')</span></span></div>'; }).join('') + '<p class="gm-note" style="margin:8px 0 0">These are model projections, not posted prices. Open the props page for the full list.</p></div>';
    el.innerHTML = html;
  }

  function liveStatus(id) {
    return fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/summary?event=' + encodeURIComponent(id)).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var c = d && d.header && d.header.competitions && d.header.competitions[0]; if (!c) return;
      var st = (c.status || {}).type || {}, sc = {}; (c.competitors || []).forEach(function (x) { sc[x.homeAway] = x.score; });
      var pillEl = document.getElementById('gm-status'), scEl = document.getElementById('gm-score');
      if (pillEl) { pillEl.textContent = st.state === 'in' ? '● ' + (st.shortDetail || 'Live') : st.state === 'post' ? 'Final' : (st.shortDetail || 'Not started'); pillEl.className = 'gm-pill ' + (st.state === 'in' ? 'live' : st.state === 'post' ? 'fin' : ''); }
      if (scEl && st.state !== 'pre' && sc.away != null) { scEl.style.display = ''; scEl.textContent = sc.away + ' – ' + sc.home; }
    }).catch(function () { });
  }

  function boot(el) {
    var id = new URLSearchParams(location.search).get('id');
    var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    CBB.data(function (D) {
      Promise.all([get('data/lineups.json?v=' + encodeURIComponent(D.slate_updated || D.built || '')), get('data/schedule_snapshot.json')]).then(function (res) {
        var LN = res[0], snap = res[1], g = (D.games || []).find(function (x) { return String(x.id) === String(id); }) || null, sg = snap && snap.games ? snap.games[String(id)] : null;
        if (!g && !sg) { el.innerHTML = '<div class="card"><h3>Game not found</h3><p class="mut">That game is not in the schedule on file. <a href="index.html">Back to Matchups &amp; Slate</a></p></div>'; return; }
        var byEspn = {}; D.teams.forEach(function (t) { if (t.espnId) byEspn[String(t.espnId)] = t; });
        var byId = {}; D.teams.forEach(function (t) { byId[t.id] = t; });
        var away = g ? byId[g.away_tid] : byEspn[String(sg.awayEspn)], home = g ? byId[g.home_tid] : byEspn[String(sg.homeEspn)];
        if (!away || !home) { el.innerHTML = '<div class="card"><h3>Ratings unavailable</h3><p class="mut">One of these teams has no rating row yet, so no projection is shown. <a href="index.html">Back</a></p></div>'; return; }
        var start = g ? g.start : sg.start; document.title = away.team + ' at ' + home.team + ' · CBB Hub · Sports Labs';
        render(el, { D: D, id: id, g: g, sg: sg, away: away, home: home, LN: LN });
        if (new Date(start) <= new Date() && !(sg && sg.kind === 'final')) liveStatus(id);
      });
    });
  }
  root.CBBGame = { model: model, simulate: simulate, pairs: pairs, seedOf: seedOf, phi: phi, boot: boot };
  if (typeof module !== 'undefined') module.exports = root.CBBGame;
})(typeof window !== 'undefined' ? window : globalThis);
