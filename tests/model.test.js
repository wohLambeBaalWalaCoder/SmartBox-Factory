// Run: node tests/model.test.js   (expected values are read from the Excel model)
const assert = require('assert'), M = require('../src/model.js'), X = require('./excel-values.json');
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-6, `${m}: app ${a}, expected ${b}`);
const run = (o, l) => M.compute(Object.assign(M.defaults(), o), l);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok  ' + name); };
const staff = total => { const o = { 'full.people.0': total }; for (let i = 1; i < 6; i++) o['full.people.' + i] = 0; return o; };

t('base case', () => { const r = run({}); assert(r.ok); near(r.turnover, 85.5, 'turnover'); near(r.ebitda, 8, 'ebitda'); near(r.pat, X.pat, 'pat'); near(r.saving, .55, 'saving'); near(r.investment, 30, 'inv'); near(r.interest, 1.5, 'int'); });
t('Excel utilisation table (7 rows)', () => X.util.forEach(([u, rev, e, c, p]) => { const r = run({ util: u * 100 }); near(r.turnover, rev, 'rev'); near(r.ebitda, e, 'ebitda'); near(r.cash, c, 'cash'); near(r.payback, p, 'payback'); }));
t('Excel price matrix (49 cells)', () => X.ebitda.forEach(([u, a, e]) => near(run({ util: u * 100, asp: a }).ebitda, e, 'ebitda')));
t('Excel headcount payback matrix (49 cells)', () => X.payback.forEach(([u, h, p]) => near(run({ util: u * 100, ...staff(h) }).payback, p, 'payback')));
t('Excel wage matrix (56 cells)', () => X.saving.forEach(([h, c, s]) => near(run({ ctc: c, ...staff(h) }).saving, s, 'saving')));
t('headcount, wages and maintenance reach profit', () => { near(run(staff(40)).ebitda, 7.8, 'hc'); near(run({ ctc: 3.5 }).ebitda, 7.68, 'ctc'); near(run({ 'full.amc': .8 }).ebitda, 7.6, 'amc'); });
t('debt changes PAT and payback, not EBITDA', () => { const a = run({ debtPct: 0, rate: null, years: null }), b = run({ debtPct: 70 }); assert(a.ok); near(a.ebitda, b.ebitda, 'e'); near(b.interest, 2.1, 'i'); assert(a.pat > b.pat && a.payback < b.payback && a.dscr === null); });
t('capacity scaling and override', () => { near(run({ capacity: 6000 }).investment, 26.5 * Math.pow(.5, .6) + 1.75, '6k'); near(run({ capacity: 24000, 'full.capex.building': 10 }).investment, 22 * Math.pow(2, .6) + 10 + 7, '24k'); });
t('waste: whole cost, or paper only', () => { near(run({ waste: 1 }).wasteSaving, .72, 'all'); near(run({ waste: 1, paper: 60 }).wasteSaving, .54, 'paper'); near(run({ waste: 1 }).ebitda, 8.72, 'e'); });
t('semi automated asks for plant figures, then works', () => {
  const r = run({}, 'semi'); assert(!r.ok); assert.equal(r.missing.length, 16);
  const o = { 'semi.amc': .2, 'semi.dep': 1.8 }; M.DEPTS.forEach((_, i) => o['semi.people.' + i] = 8); M.CAPEX.forEach(c => o['semi.capex.' + c[0]] = 2.5);
  const s = run(o, 'semi'); assert(s.ok); near(s.investment, 23.5, 'inv'); near(s.ebitda, 13.5 - 1.2 - .2 - 4.3, 'e');
});
t('bad input is stopped', () => { assert(!run({ util: 120 }).ok); assert(!run({ capacity: 0 }).ok); assert(!run({ asp: null }).ok); assert(!run({ years: 0 }).ok); assert(!run({ paper: 90 }).ok); assert.equal(run({ asp: 82 }).payback, null); });
console.log(n + ' groups passed');
