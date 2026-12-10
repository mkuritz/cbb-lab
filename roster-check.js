/* Team page: current roster check + projected starters from recent games. Display-only. Reads data/roster_live.json and data/lineups.json. */
(function () {
  var E = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function get(u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET'; }
  function mount(host) {
    CBB.data(function (D) {
      var id = +new URLSearchParams(location.search).get('id'), t = D.teams.find(function (x) { return x.id == id; }) || D.teams.find(function (x) { return x.ap == 1; }) || D.teams[0];
      if (!t || !t.espnId) return;
      Promise.all([get('data/lineups.json'), get('data/roster_live.json')]).then(function (r) {
        var L = r[0] && r[0].teams && r[0].teams[String(t.espnId)], R = r[1] && r[1].teams && r[1].teams[String(t.espnId)];
        if (!L && !R) return;
        var names = {}; (R || []).forEach(function (p) { names[p[0]] = 1; });
        var gone = (t.rot || []).filter(function (p) { return R && !names[String(p.id)] && !(R.some(function (q) { return q[1] === p.n; })); });
        var h = '<div class="card" style="border-color:#2a4f86"><h3 style="margin:0 0 4px">Current roster check</h3><div class="mut sm">Roster list updated ' + E(when(r[1] && r[1].asof)) + '. ' + (R ? R.length + ' players are on the team now. ' : '') + 'The rotation table below is the preseason projection' + (gone.length ? '; ' + gone.length + ' of its ' + (t.rot || []).length + ' players are not on the current roster' : '') + '.</div>';
        if (L && L.starters && L.starters.length) h += '<div style="margin-top:10px"><b style="font-size:13px">Projected starters</b> <span class="mut sm">(' + E(L.basis) + ')</span><div class="gm-bench" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' + L.starters.map(function (p) { return '<span style="border-radius:999px;background:#16213a;border:1px solid #2b3b5c;padding:3px 10px;font-size:12px"><a href="#" class="plink" data-cbb-player="' + E(p.id) + '" data-cbb-tid="' + t.id + '" style="color:inherit">' + E(p.n) + '</a> <span class="mut">' + E([p.pos, p.ht].filter(Boolean).join(' · ')) + (p.mpg != null ? ' · ' + p.mpg + ' min' : '') + '</span></span>'; }).join('') + '</div></div>'; 
        if (gone.length) h += '<div style="margin-top:10px;font-size:12px;color:#ffd77a">Not on the current roster: ' + E(gone.map(function (p) { return p.n; }).join(', ')) + '</div>';
        host.innerHTML = h + '</div>';
      });
    });
  }
  document.addEventListener('DOMContentLoaded', function () { var h = document.getElementById('roster-check'); if (h) mount(h); });
})();
