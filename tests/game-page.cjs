const assert = require('assert');
global.window = undefined;
const G = require('../game.js');
// model: same formula as refresh_slate.py (checked against a published slate card)
const wvu = { adjO: 114.0, adjD: 97.9, adjT: 67.9 }, pitt = { adjO: 111.5, adjD: 101.8, adjT: 69.4 };
const m = G.model(wvu, pitt, true);
assert.strictEqual(m.spread_home, 4.5); assert.strictEqual(m.total, 146.1); assert.ok(Math.abs(m.home_win - 0.357) < 0.002);
const mh = G.model(wvu, pitt, false); assert.ok(mh.spread_home < m.spread_home, 'home court moves the line toward the home team');
// simulation: deterministic per game, consistent with the analytic win chance, histogram sums to n
const s1 = G.simulate(4.5, 146.2, G.seedOf('401909712')), s2 = G.simulate(4.5, 146.2, G.seedOf('401909712'));
assert.deepStrictEqual(s1, s2);
assert.ok(Math.abs(s1.homeWin - G.phi(-4.5 / 12.2)) < 0.02);
assert.strictEqual(s1.bins.reduce((a, b) => a + b, 0), s1.n);
assert.ok(s1.medAway > s1.medHome && s1.lo < s1.hi);
// pairs: position slots line up, size / scoring edges flagged, missing players handled
const a = [{ n: 'A1', ht: "6' 0\"", ppg: 15 }, { n: 'A2', ht: "6' 10\"", ppg: 5 }], h = [{ n: 'H1', ht: "6' 4\"", ppg: 8 }];
const p = G.pairs(a, h);
assert.strictEqual(p.length, 2); assert.ok(p[0].edges.some(e => e.side === 'h' && /Size/.test(e.txt))); assert.ok(p[0].edges.some(e => e.side === 'a' && /Scoring/.test(e.txt)));
assert.strictEqual(p[1].h, null); assert.deepStrictEqual(p[1].edges, []);
console.log('game page tests ok');
