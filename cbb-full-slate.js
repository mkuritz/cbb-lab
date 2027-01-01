/* Display-only fallback for days with no published featured CBB games.
   Never changes D.games, the CBB model, picks, or Highlighted entries. */
(function (root) {
  "use strict";
  var TZ = "America/New_York";
  var fmtDate = new Intl.DateTimeFormat("en-US", {timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit"});
  function day(value) {
    var d = value instanceof Date ? value : new Date(value);
    if (!value || isNaN(d.getTime())) return "";
    var p = {};
    fmtDate.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p.year + "-" + p.month + "-" + p.day;
  }
  function shift(key, n) {
    var d = new Date(key + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function season(key) {
    var y = +key.slice(0, 4), s = +key.slice(5, 7) >= 7 ? y : y - 1;
    return s + "-" + String(s + 1).slice(2);
  }
  function num(v) { return typeof v === "number" && isFinite(v); }
  function odds(v) { return num(v) && Math.abs(v) >= 100; }
  function E(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function am(v) { return odds(v) ? (v > 0 ? "+" : "") + v : "No price"; }
  function signed(v) { return num(v) ? (v > 0 ? "+" : "") + v.toFixed(1) : "—"; }
  function windowDays(now) {
    var t = day(now || new Date());
    return [shift(t, -1), t, shift(t, 1)];
  }
  function scheduleDay(snapshot, key) {
    if (!snapshot || !snapshot.byDate || !snapshot.games || snapshot.season !== season(key)) return [];
    var seen = {};
    return (snapshot.byDate[key] || []).map(function (id) {
      id = String(id);
      var g = snapshot.games[id];
      if (!g || seen[id] || day(g.start) !== key) return null;
      seen[id] = true;
      var o = {id:id};
      Object.keys(g).forEach(function (k) { o[k] = g[k]; });
      return o;
    }).filter(Boolean).sort(function (a, b) {
      return (a.timeTBD ? 1 : 0) - (b.timeTBD ? 1 : 0) || new Date(a.start) - new Date(b.start);
    });
  }
  function fallback(data, snapshot, now) {
    var out = {}, featured = {};
    ((data && data.games) || []).forEach(function (g) { featured[day(g.start)] = true; });
    windowDays(now).forEach(function (key) {
      if (featured[key]) return;
      var games = scheduleDay(snapshot, key);
      if (games.length) out[key] = games;
    });
    return out;
  }
  function nearest(keys, today) {
    keys = keys.slice().sort();
    if (keys.indexOf(today) >= 0) return today;
    for (var i = 0; i < keys.length; i++) if (keys[i] > today) return keys[i];
    return keys.length ? keys[keys.length - 1] : "";
  }
  function label(key) {
    if (!key) return "";
    return new Date(key + "T12:00:00Z").toLocaleDateString("en-US", {weekday:"short", month:"short", day:"numeric", timeZone:"UTC"});
  }
  function stamp(v) {
    if (!v || isNaN(new Date(v).getTime())) return "";
    return new Date(v).toLocaleString("en-US", {timeZone:TZ, month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}) + " ET";
  }

  var lines = null, linesDone = false, linesPromise = null, listeners = [];
var posted = {}, postedPromise = null, expanded = {};
  var live = {}, liveTimer = null, livePromise = null;
  var BET = "https://betlab.sportslabshq.com/data/";
  function get(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function listen(fn) { if (listeners.indexOf(fn) < 0) listeners.push(fn); }
  function notify() { listeners.forEach(function (fn) { fn(); }); }
  function loadLines(betlab) {
    if (linesPromise) return linesPromise;
    var url = (betlab ? "data/" : BET) + "cbb_lines.json?v=" + Math.floor(Date.now() / 300000);
    linesPromise = get(url).then(function (j) {
      lines = j; linesDone = true; notify();
    });
    return linesPromise;
  }
  function loadPosted(betlab) {
    if (!postedPromise) {
      postedPromise = get(BET + "posted_lines.json?v=" + Math.floor(Date.now() / 300000)).then(function (j) {
        if (j && j.games) posted = j.games;
        notify();
      });
    }
    return postedPromise;
  }
  function postedSpread(g) {
    var p = posted[String(g.id)];
    if (p && p.has_line && typeof p.details === "string" && p.details.trim()) {
      return E(p.details) + " " + none;
    }
    return none;
  }
  function refreshLive() {
    if (livePromise) return livePromise;
    livePromise = get(BET + "live_stats.json?t=" + Math.floor(Date.now() / 60000)).then(function (j) {
      livePromise = null;
      if (j && j.g) {
        var next = {};
        Object.keys(j.g).forEach(function (k) {
          if (k.indexOf("cbb|") === 0 && Array.isArray(j.g[k])) next[k.slice(4)] = j.g[k];
        });
        live = next;
      }
      applyLive();
    });
    return livePromise;
  }
  function ensureLoads(betlab) {
    loadLines(betlab);
    loadPosted(betlab);
    if (!liveTimer) {
      refreshLive();
      liveTimer = setInterval(function () {
        if (document.querySelector("[data-cbb-fs]")) refreshLive();
      }, 60000);
    }
  }
  function applyLive() {
    document.querySelectorAll("[data-cbb-fs]").forEach(function (card) {
      var l = live[card.getAttribute("data-cbb-fs")];
      if (!l || (l[0] !== "in" && l[0] !== "post")) return;
      var el = card.querySelector(".cfs-status");
      if (!el) return;
      var text = l[0] === "post" ? "Final" : "Live" + (l[1] ? " · " + l[1] : "");
      if (l[3] != null && l[5] != null) {
        text += " · " + (card.getAttribute("data-away") || l[2]) + " " + l[3] + ", " +
          (card.getAttribute("data-home") || l[4]) + " " + l[5];
      }
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle("is-live", l[0] === "in");
    });
  }

  function teamMap(data, ratings) {
    var map = {};
    ((data && data.teams) || []).forEach(function (t) {
      var id = t.espnId;
      if (id == null && t.logo) {
        var m = /\/ncaa\/(?:500\/)?(\d+)\.png/.exec(t.logo);
        if (m) id = m[1];
      }
      if (id != null && id !== "") map[String(id)] = t;
    });
    if (ratings && ratings.teams) {
      Object.keys(ratings.teams).forEach(function (id) { map[id] = ratings.teams[id]; });
    }
    return map;
  }
  function lineFor(g) {
    if (!lines || lines.status === "ratings_delayed" || !Array.isArray(lines.games)) return null;
    for (var i = 0; i < lines.games.length; i++) {
      var l = lines.games[i];
      if (String(l.game_id) !== String(g.id)) continue;
      if (l.start && day(l.start) !== day(g.start)) return null;
      if (l.home_id != null && g.homeEspn && String(l.home_id) !== String(g.homeEspn)) return null;
      if (l.away_id != null && g.awayEspn && String(l.away_id) !== String(g.awayEspn)) return null;
      return l;
    }
    return null;
  }
  function spread(home, value, away, homeTeam) {
    if (!num(value)) return "—";
    if (value === 0) return "PK";
    if (value > 0) return E(away) + " -" + value;
    return E(homeTeam) + " " + value;
  }
  function status(g, a, h) {
    var labels = {scheduled:"Scheduled", live:"Live", final:"Final", postponed:"Postponed", cancelled:"Cancelled", delayed:"Delayed", suspended:"Suspended", unknown:"Status unavailable"};
    var k = g.kind || "unknown";
    if (k === "scheduled" && new Date(g.start) <= new Date()) return "Started · score unavailable";
    if (k === "final") {
      return num(g.awayScore) && num(g.homeScore)
        ? "Final · " + a + " " + g.awayScore + ", " + h + " " + g.homeScore
        : "Final · score unavailable";
    }
    return labels[k] || "Status unavailable";
  }
  function filter(games, data, opts) {
    opts = opts || {};
    var map = teamMap(data, opts.ratings);
    return games.filter(function (g) {
      var a = map[String(g.awayEspn)], h = map[String(g.homeEspn)];
      if (opts.conf && !((a && a.conf === opts.conf) || (h && h.conf === opts.conf))) return false;
      if (opts.top25 && !((a && a.ap) || (h && h.ap))) return false;
      return true;
    });
  }
  function daysHtml(dates, selected) {
    var today = day(new Date());
    return '<div class="cfs-days" role="group" aria-label="Slate day">' + dates.map(function (key) {
      var text = key === today ? "Today · " + new Date(key + "T12:00:00Z").toLocaleDateString("en-US", {month:"short", day:"numeric", timeZone:"UTC"}) : label(key);
      return '<button type="button" class="cfs-day' + (key === selected ? " on" : "") +
        '" data-cfs-day="' + E(key) + '" aria-pressed="' + (key === selected ? "true" : "false") + '">' + E(text) + "</button>";
    }).join("") + "</div>";
  }
  function teamHtml(g, side, t, betlab) {
    var name = (t && t.team) || g[side + "Name"] || "Unknown";
    var title = (t && t.ap ? '<span class="cfs-ap">#' + E(t.ap) + "</span> " : "") + E(name);
    var url = (betlab ? "https://cbblab.sportslabshq.com/" : "") + "team.html?id=";
    var link = t && t.id != null
      ? '<a href="' + url + encodeURIComponent(t.id) + '"' + (betlab ? ' target="_blank" rel="noopener"' : "") + ">" + title + "</a>"
      : "<span>" + title + "</span>";
    var logo = t && t.logo ? '<img src="' + E(t.logo) + '" alt="" loading="lazy" onerror="this.remove()">' : "";
    var rating;
    if (t && t.cur && (num(t.cur.adjEM) || num(t.cur.rk))) {
      var c = t.cur;
      rating = (num(c.rk) ? "Torvik #" + E(c.rk) : "Torvik") +
        (num(c.adjEM) ? " · Net " + signed(c.adjEM) : "");
    } else if (t && (num(t.adjEM) || num(t.torvikRk))) {
      rating = "Preseason" + (num(t.torvikRk) ? " Torvik #" + E(t.torvikRk) : "") +
        (num(t.adjEM) ? " · Net " + signed(t.adjEM) : "");
    } else rating = "Rating unavailable";
    return '<div class="cfs-team"><div class="cfs-team-name">' + logo + link + '</div><div class="cfs-rating">' + E(rating) + "</div></div>";
  }
  function market(title, body) {
    return '<div class="cfs-market"><div class="cfs-label">' + E(title) + "</div><div>" + body + "</div></div>";
  }
  var none = '<span class="cfs-none">No price</span>';
  function priced(text, price) {
    return E(text) + (odds(price) ? " <span class=\"cfs-odds\">(" + E(am(price)) + ")</span>" : " " + none);
  }
  function card(g, map, opts) {
    var a = map[String(g.awayEspn)], h = map[String(g.homeEspn)], l = lineFor(g);
    var aa = (a && (a.ab || a.team)) || (l && l.away_abbr) || g.awayName;
    var hh = (h && (h.ab || h.team)) || (l && l.home_abbr) || g.homeName;
    var markets = {};
    ((l && l.markets) || []).forEach(function (m) { markets[m.market] = m; });
    var sp = markets.spread || {}, to = markets.total || {}, ml = markets.moneyline || {};
    var spHtml = num(sp.book_line_home)
      ? priced(sp.book_line_home === 0 ? "PK" : sp.book_line_home < 0 ? hh + " " + sp.book_line_home : aa + " -" + sp.book_line_home, sp.book_odds)
      : postedSpread(g);
    var toHtml = num(to.book_line) ? priced("O/U " + to.book_line, to.book_odds) : none;
    var mlHtml = !odds(ml.book_away) && !odds(ml.book_home) ? none :
      E(aa) + " " + (odds(ml.book_away) ? E(am(ml.book_away)) : none) + " · " +
      E(hh) + " " + (odds(ml.book_home) ? E(am(ml.book_home)) : none);
    var time = g.timeTBD ? "Time TBA" : new Date(g.start).toLocaleTimeString("en-US", {timeZone:TZ, hour:"numeric", minute:"2-digit"}) + " ET";
    var model = l && (num(l.sl_model_spread_home) || num(l.sl_model_total))
      ? '<div class="cfs-model">SL model: ' + spread(hh, l.sl_model_spread_home, aa, hh) +
        (num(l.sl_model_total) ? " · Total " + E(l.sl_model_total) : "") + "</div>"
      : "";
    var base = opts.betlab ? "https://cbblab.sportslabshq.com/" : "";
    var gameUrl = base + "game.html?id=" + encodeURIComponent(g.id);
    var gameLabel = "View matchup →";
    // The existing game page requires ratings for both teams.
    if (!a || !h) {
      var known = h || a;
      gameUrl = known && known.id != null ? base + "team.html?id=" + encodeURIComponent(known.id) : "";
      gameLabel = known ? "View " + known.team + " →" : "";
    }
    return '<article class="cfs-game" data-cbb-fs="' + E(g.id) + '" data-away="' + E(aa) + '" data-home="' + E(hh) + '">' +
      '<div class="cfs-top"><span>' + E(time) + (g.neutral ? " · Neutral" : "") + '</span><span class="cfs-label-pill">Full slate</span></div>' +
      teamHtml(g, "away", a, opts.betlab) + '<div class="cfs-at">' + (g.neutral ? "vs" : "at") + "</div>" + teamHtml(g, "home", h, opts.betlab) +
      '<div class="cfs-status">' + E(status(g, aa, hh)) + "</div>" +
      '<div class="cfs-markets">' + market("Book A spread", spHtml) + market("Book A total", toHtml) + market("Moneyline", mlHtml) + "</div>" +
      model + (gameUrl ? '<a class="cfs-link" href="' + gameUrl + '"' + (opts.betlab ? ' target="_blank" rel="noopener"' : "") + ">" + E(gameLabel) + "</a>" : "") + "</article>";
  }
  function featuredCard(g, opts) {
    var time = new Date(g.start).toLocaleTimeString("en-US", {timeZone:TZ, hour:"numeric", minute:"2-digit"}) + " ET";
    var final = g.game_state === "final" && num(g.away_score) && num(g.home_score);
    var url = (opts.betlab ? "https://cbblab.sportslabshq.com/" : "") + "game.html?id=" + encodeURIComponent(g.id);
    var sm = {
      id:String(g.id), start:g.start,
      awayEspn:g.awayEspn || "", homeEspn:g.homeEspn || "",
      awayName:g.away_name, homeName:g.home_name
    };
    var l = lineFor(sm), m = {};
    ((l && l.markets) || []).forEach(function (x) { m[x.market] = x; });
    var sp = m.spread || {}, to = m.total || {};
    return '<article class="cfs-game" data-cbb-fs="' + E(g.id) + '" data-away="' + E(g.away) + '" data-home="' + E(g.home) + '">' +
      '<div class="cfs-top"><span>' + E(time) + '</span><span class="cfs-label-pill">Featured</span></div>' +
      '<div class="cfs-team"><div class="cfs-team-name">' + E(g.away_name || g.away) + " " + (g.neutral ? "vs" : "at") + " " + E(g.home_name || g.home) + "</div></div>" +
      '<div class="cfs-status">' + E(final ? "Final · " + g.away + " " + g.away_score + ", " + g.home + " " + g.home_score : status({kind:g.game_state,start:g.start}, g.away, g.home)) + "</div>" +
      '<div class="cfs-markets">' +
      market("Book A spread", num(sp.book_line_home) ? priced(sp.book_line_home === 0 ? "PK" : sp.book_line_home < 0 ? g.home + " " + sp.book_line_home : g.away + " -" + sp.book_line_home, sp.book_odds) : postedSpread(g)) +
      market("Book A total", num(to.book_line) ? priced("O/U " + to.book_line, to.book_odds) : none) + "</div>" +
      '<div class="cfs-model">SL model: ' + spread(g.home, g.spread_home, g.away, g.home) + (num(g.total) ? " · Total " + E(g.total) : "") + "</div>" +
      '<a class="cfs-link" href="' + url + '"' + (opts.betlab ? ' target="_blank" rel="noopener"' : "") + ">View matchup →</a></article>";
  }

  function render(el, opts) {
    css();
    var data = opts.data, full = !!opts.full, map = teamMap(data, opts.ratings);
    var all = opts.games || [];
    var games = full ? filter(all, data, opts) : all;
    var count = games.length;
    var title = full ? "🏀 Division I Matchups" : "🏀 Featured Matchups";
    var meta = ['Schedule: ' + (stamp(opts.snapshot && opts.snapshot.fetched_at) || "unavailable")];
    if (linesDone && lines && stamp(lines.updated)) meta.push("Lines: " + stamp(lines.updated));
    else if (linesDone) meta.push("Lines unavailable");
    else meta.push("Loading lines…");
    var ratingsAt = opts.ratings ? opts.ratings.ratings_current_utc : data.ratings_current_utc;
    if (full) meta.push("Ratings: barttorvik.com" + (stamp(ratingsAt) ? " (" + stamp(ratingsAt) + ")" : ""));
    if (opts.snapshot && opts.snapshot.fetched_at && Date.now() - new Date(opts.snapshot.fetched_at) > 36 * 3600000) meta.push("Schedule is older than 36 hours");
    var html = '<section class="card cfs" aria-label="' + E(label(opts.day)) + ' college basketball slate">' +
      '<div class="cfs-head"><h3>' + title + " (" + count + ")</h3>" +
      (full ? '<span class="cfs-label-pill">Full slate</span>' : '<span class="cfs-label-pill">Featured</span>') + "</div>" +
      '<p class="cfs-note">' + E(label(opts.day)) + (full ? " · No featured matchups on this day, so every Division I game is shown." : " · Published featured matchups.") + "</p>" +
      '<div class="cfs-day-slot">' + daysHtml(opts.dates, opts.day) + "</div>" +
      (opts.styleFilter ? '<p class="cfs-note">The selected style filter applies to featured matchup cards. The full slate below still follows the conference filter.</p>' : "") +
      '<div class="cfs-grid">' + (count ? (!full && !expanded[opts.day] ? games.slice(0, 6) : games).map(function (g) {
        return full ? card(g, map, opts) : featuredCard(g, opts);
      }).join("") : '<p class="cfs-note">No games match this filter.</p>') + "</div>" +
      (!full && count > 6 ? '<div class="cfs-days"><button type="button" class="cfs-day" data-cfs-more="1">' +
        (expanded[opts.day] ? "Show first 6" : "Show all " + count + " matchups") + "</button></div>" : "") +
      '<p class="cfs-note cfs-foot">' + meta.map(E).join(" · ") + "</p></section>";

    // Preserve focus and horizontal scroll when asynchronous data redraws the section.
    var active = document.activeElement;
    var focusDay = active && el.contains(active) ? active.getAttribute("data-cfs-day") : null;
    el.innerHTML = html;
    bind(el, opts.onDay);
    var more = el.querySelector("[data-cfs-more]");
    if (more) more.addEventListener("click", function () {
      expanded[opts.day] = !expanded[opts.day];
      render(el, opts);
    });
    if (focusDay) {
      el.querySelectorAll("[data-cfs-day]").forEach(function (b) {
        if (b.getAttribute("data-cfs-day") === focusDay) b.focus({preventScroll:true});
      });
    }
    ensureLoads(!!opts.betlab);
    applyLive();
  }
  function bind(el, onDay) {
    el.querySelectorAll("[data-cfs-day]").forEach(function (b) {
      b.addEventListener("click", function () { onDay(b.getAttribute("data-cfs-day")); });
    });
  }
  function renderDayBar(el, dates, selected, onDay) {
    css();
    el.innerHTML = daysHtml(dates, selected);
    bind(el, onDay);
  }
  function css() {
    if (document.getElementById("cbb-full-slate-style")) return;
    var s = document.createElement("style");
    s.id = "cbb-full-slate-style";
    s.textContent = [
      ".cfs{margin-bottom:14px;background:var(--panel,#121826);color:var(--txt,#e6ebf5);border:1px solid var(--line,#243049);border-radius:16px;padding:14px;box-sizing:border-box}",
      "body.cbb-viz-on #cbb-full-slate-out{display:none!important}",
      ".cfs *{box-sizing:border-box}.cfs-head,.cfs-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}",
      ".cfs-head{justify-content:flex-start}.cfs h3{margin:0}.cfs-note{color:var(--mut,#9aa7bf);font-size:12px;margin:6px 0 10px}",
      ".cfs-label-pill{display:inline-flex;align-items:center;border:1px solid #354866;background:#17243a;color:#b8c9e3;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;white-space:nowrap}",
      ".cfs-days{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0}.cfs-days button.cfs-day{appearance:none;min-height:44px;padding:8px 15px;border-radius:999px;border:1px solid #304563;background:#18243a;color:#dce5f5;font:600 13px system-ui,sans-serif;cursor:pointer}",
      ".cfs-days button.cfs-day.on{background:#123d3a;border-color:#4bbda9;color:#d7fff5}.cfs-days button.cfs-day:focus-visible,.cfs a:focus-visible{outline:2px solid #7dd3fc;outline-offset:2px}",
      ".cfs-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}",
      ".cfs-game{min-width:0;background:var(--panel2,#182135);border:1px solid var(--line,#243049);border-radius:14px;padding:13px;display:flex;flex-direction:column;gap:7px}",
      ".cfs-top{font-size:12px;color:var(--mut,#9aa7bf)}.cfs-team{display:flex;justify-content:space-between;align-items:center;gap:4px 8px;flex-wrap:wrap}",
      ".cfs-team-name{display:flex;align-items:center;gap:7px;min-width:0;font-weight:800;font-size:14px;overflow-wrap:anywhere}.cfs-team-name img{width:23px;height:23px;object-fit:contain;flex:none}",
      ".cfs-team-name a{color:var(--txt,#e6ebf5);text-decoration:none;display:inline-flex;align-items:center;min-height:32px}.cfs-team-name a:hover{text-decoration:underline}",
      ".cfs-at{font-size:10px;color:var(--mut,#9aa7bf);margin:-7px 0;padding-left:30px}.cfs-rating{font-size:11.5px;color:var(--mut,#9aa7bf)}",
      ".cfs-status{font-size:11.5px;color:#b6c3d8}.cfs-status.is-live{color:#fda4af;font-weight:700}",
      ".cfs-markets{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#0e1523;border-radius:10px;padding:9px}",
      ".cfs-market{font-size:12.5px;font-weight:700;min-width:0;overflow-wrap:anywhere}.cfs-market:nth-child(3){grid-column:1/-1}",
      ".cfs-label{font-size:10.5px;font-weight:600;color:#9aa7bf;margin-bottom:2px}.cfs-odds{font-weight:500;color:#c3cee0}.cfs-none{color:#aab6ca;font-weight:500}",
      ".cfs-model{font-size:11.5px;color:#b6c3d8}.cfs a.cfs-link{margin-top:auto;align-self:flex-start;display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border:1px solid #304563;border-radius:999px;background:#121c2e;color:#a9dcff;text-decoration:none;font-size:12px;font-weight:700}",
      ".cfs-foot{margin:12px 0 0}@media(max-width:1050px){.cfs-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.cfs{padding:10px}.cfs-grid{grid-template-columns:minmax(0,1fr)}.cfs-days{gap:6px}.cfs-days button.cfs-day{flex:1 1 30%;padding:6px 7px;font-size:12px}.cfs a.cfs-link{min-height:44px}}"
    ].join("\n");
    document.head.appendChild(s);
  }

  var api = {day:day, shift:shift, fallback:fallback, scheduleDay:scheduleDay, nearest:nearest, windowDays:windowDays,
    render:render, renderDayBar:renderDayBar, listen:listen, get:get, filter:filter};
  root.CBBFullSlate = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
