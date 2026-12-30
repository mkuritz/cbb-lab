/* Team page: current roster check + projected starters from recent games. Display-only. Reads data/roster_live.json and data/lineups.json. */
(function () {
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function get(u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'; }
  /* Preview Dec 20: projected-starter fallback from the cbb.json rotation, plus availability pills (dark rounded). */
  var PILL = 'display:inline-block;border-radius:999px;padding:1px 8px;margin-left:4px;font-size:10px;font-weight:800;background:#3a2d0b;border:1px solid #6b5316;color:#ffd77a;vertical-align:middle';
  function fallbackLineup(t) {
    var rot = t.rot || []; if (!rot.length) return null;
    var pool = rot.filter(function (m) { return m.starter; }); if (pool.length < 5) pool = rot;
    var st = pool.slice(0, 5).map(function (m) { return { id: String(m.id), n: m.n, pos: m.pos, ht: m.ht }; });
    return { basis: 'projected starters from the published rotation (no recent-game lineup on file)', starters: st, flags: {}, fallback: true };
  }
  function pill(txt) { return '<span style="' + PILL + '">' + E(txt) + '</span>'; }
  function mount(host) {
    CBB.data(function (D) {
      var id = +new URLSearchParams(location.search).get('id'), t = D.teams.find(function (x) { return x.id == id; }) || D.teams.find(function (x) { return x.ap == 1; }) || D.teams[0];
      if (!t || !t.espnId) return;
      Promise.all([get('data/lineups.json?v=' + encodeURIComponent(D.slate_updated || D.built || '')), get('data/roster_live.json?v=' + encodeURIComponent(D.slate_updated || D.built || ''))]).then(function (r) {
        var L = r[0] && r[0].teams && r[0].teams[String(t.espnId)], R = r[1] && r[1].teams && r[1].teams[String(t.espnId)];
        if (!L || !L.starters || !L.starters.length) L = fallbackLineup(t) || L;
        var names = {}; (R || []).forEach(function (p) { names[p[0]] = 1; });
        var gone = (t.rot || []).filter(function (p) { return R && !names[String(p.id)] && !(R.some(function (q) { return q[1] === p.n; })); });
        var h = '<div class="card" style="border-color:#2a4f86"><h3 style="margin:0 0 4px">Current roster check</h3><div class="mut sm">Roster list updated ' + E(when(r[1] && r[1].asof)) + '. ' + (R ? R.length + ' players are on the team now. ' : '') + 'The rotation table below is the preseason projection' + (gone.length ? '; ' + gone.length + ' of its ' + (t.rot || []).length + ' players are not on the current roster' : '') + '.</div>';
        if (L && L.starters && L.starters.length) h += '<div style="margin-top:10px"><b style="font-size:13px">Projected starters</b> <span class="mut sm">(' + E(L.basis) + ')</span><div class="gm-bench" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' + L.starters.map(function (p) { return '<span style="border-radius:999px;background:#16213a;border:1px solid #2b3b5c;padding:3px 10px;font-size:12px"><a href="#" class="plink" data-cbb-player="' + E(p.id) + '" data-cbb-tid="' + t.id + '" style="color:inherit">' + E(p.n) + '</a> <span class="mut">' + E([p.pos, p.ht].filter(Boolean).join(' · ')) + (p.mpg != null ? ' · ' + p.mpg + ' min' : '') + '</span>' + (function () { var f = L.flags || {}, tag = null; (f.availability || []).forEach(function (x) { if (String(x.id) === String(p.id)) tag = x.tag; }); if (!tag && (f.missed_recent || []).indexOf(p.n) >= 0) tag = 'Missed last 2'; if (!tag && p.on_roster === false) tag = 'Not on current roster'; return tag ? pill(tag) : ''; })() + '</span>'; }).join('') + '</div></div>';
        var av = (L.flags && L.flags.availability) || [];
        if (av.length) h += '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><b style="font-size:12px">Availability</b>' + av.map(function (x) { return '<span style="border-radius:999px;background:#16213a;border:1px solid #2b3b5c;padding:3px 10px;font-size:12px">' + E(x.n) + ' <span class="mut">' + x.mpg + ' min</span>' + pill(x.tag) + '</span>'; }).join('') + '</div><div class="mut sm" style="margin-top:4px">Availability is based on the last 2 box scores and the current roster, not a confirmed injury report.</div>'; 
        if (gone.length) h += '<div style="margin-top:10px;font-size:12px;color:#ffd77a">Not on the current roster: ' + E(gone.map(function (p) { return p.n; }).join(', ')) + '</div>';
        if (t.cur) { var c = t.cur, w = when(D.ratings_current_utc); h += '<div style="margin-top:10px;font-size:12px"><b>Current ratings</b> <span class="mut sm">(barttorvik.com' + (w ? ', updated ' + E(w) : '') + ')</span><div class="gm-bench" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' + [['Overall rank', '#' + c.rk], ['AdjO', c.adjO.toFixed(1) + ' (#' + c.adjO_rk + ')'], ['AdjD', c.adjD.toFixed(1) + ' (#' + c.adjD_rk + ')'], ['Tempo', c.adjT.toFixed(1)], ['AdjEM', (c.adjEM > 0 ? '+' : '') + c.adjEM.toFixed(1)]].map(function (x) { return '<span style="border-radius:999px;background:#16213a;border:1px solid #2b3b5c;padding:3px 10px;font-size:12px"><span class="mut">' + x[0] + '</span> ' + E(x[1]) + '</span>'; }).join('') + '</div><div class="mut sm" style="margin-top:4px">The profile below uses the stored season ratings behind the model' + (t.torvikRk ? ' (stored rank ' + E(t.torvikRk) + ')' : '') + '.</div></div>'; }
        host.innerHTML = h + '</div>';
      });
    });
  }
  document.addEventListener('DOMContentLoaded', function () { var h = document.getElementById('roster-check'); if (h) mount(h); });
})();
