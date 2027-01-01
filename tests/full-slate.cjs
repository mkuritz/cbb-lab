const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const F = require('../cbb-full-slate.js');
const D = JSON.parse(fs.readFileSync(path.join(root, 'data/cbb.json'), 'utf8'));
const S = JSON.parse(fs.readFileSync(path.join(root, 'data/schedule_snapshot.json'), 'utf8'));

let checks = 0;
function check(fn) { fn(); checks++; }
const day = '2027-01-01';
const before = JSON.stringify(D.games);

// Self-contained fixture: featured status depends only on published games.
const snapshot = {
  season: '2026-27',
  games: {
    a: {start:'2027-01-01T19:00Z'},
    b: {start:'2027-01-02T00:00Z'},
    c: {start:'2027-01-02T17:00Z'},
    d: {start:'2026-12-31T22:00Z'}
  },
  byDate: {
    '2027-01-01':['b','a','a'],
    '2027-01-02':['c'],
    '2026-12-31':['d']
  }
};
const now = new Date('2027-01-01T16:00:00Z');
check(() => assert.equal(F.day('2027-01-02T00:00Z'), day));
check(() => assert.equal(F.day(new Date('2027-01-02T04:59:00Z')), day));
check(() => assert.equal(F.day(new Date('2027-01-02T05:00:00Z')), '2027-01-02'));
check(() => {
  const data={games:[{id:'c',start:'2027-01-02T17:00Z'}]};
  const f=F.fallback(data,snapshot,now);
  assert.deepEqual(Object.keys(f),['2026-12-31','2027-01-01']);
  assert.deepEqual(f[day].map(g=>g.id),['a','b']);
  assert.equal(F.nearest(Object.keys(f),day),day);
});
check(() => {
  const data={games:[{id:'a',start:'2027-01-01T19:00Z',game_state:'final'}]};
  assert.equal(F.fallback(data,snapshot,now)[day],undefined);
});
check(() => assert.deepEqual(F.fallback({games:[]},null,now),{}));
check(() => assert.deepEqual(F.fallback({games:[]},{...snapshot,season:'2025-26'},now),{}));
check(() => assert.equal(F.nearest(['2027-01-02'],day),'2027-01-02'));
check(() => assert.equal(F.nearest(['2026-12-31'],day),'2026-12-31'));
check(() => {
  const f=F.fallback(D,S,now);
  if (S.byDate[day] && !(D.games||[]).some(g=>F.day(g.start)===day)) {
    assert.deepEqual(f[day].map(g=>g.id).sort(), [...new Set(S.byDate[day].map(String))].sort());
  }
  for (const g of D.games||[]) assert.equal(f[F.day(g.start)],undefined);
  assert.equal(JSON.stringify(D.games),before);
});
check(() => {
  const games=F.scheduleDay(S,day);
  const confs=[...new Set(D.teams.map(t=>t.conf).filter(Boolean))];
  if (games.length) {
    const conf='Metro';
    const filtered=F.filter(games,D,{conf});
    for (const g of filtered) {
      const teams=D.teams.filter(t=>String(t.espnId)===String(g.homeEspn)||String(t.espnId)===String(g.awayEspn));
      assert(teams.some(t=>t.conf===conf));
    }
    assert(confs.length);
    assert.deepEqual(F.filter(games,D,{conf:'No such conference'}),[]);
  }
});
console.log('full-slate: '+checks+' checks passed');
