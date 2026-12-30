/* SmartBox Factory model. All money in Rs crore unless a label says otherwise.
   Values live in a flat map; a null plant value means "use the suggestion". */
(function (root) {
  'use strict';
  const BASE_CAPACITY = 12000;
  const DEPTS = ['Production', 'Material handling', 'Quality inspection', 'Packing and dispatch', 'Maintenance', 'Admin and supervision'];
  // [key, label, amount at 12,000 T]
  const CAPEX = [
    ['building', 'Building and civil works', 4.5], ['corrugation', 'Corrugation line', 8],
    ['printing', 'Printing and converting', 5], ['robotics', 'Robotics and handling', 3.5],
    ['utilities', 'Utilities and compressed air', 2], ['electrical', 'Electrical and digital', 1.5],
    ['engineering', 'Engineering and installation', 1], ['contingency', 'Pre-operative, contingency', 1]
  ];
  const CONV = [32, 12, 6, 10, 5, 5], FULL = [14, 3, 3, 4, 4, 4];
  const LEVELS = { full: 'Fully automated', semi: 'Semi automated' };

  function defaults() {
    const v = {
      level: 'full', capacity: BASE_CAPACITY, util: 75, days: 300, shifts: 2, asp: 95, varCost: 80,
      paper: null, waste: 0, ctc: 2.5, wc: null, land: null, debtPct: 50, rate: 10, years: 7, tax: 25.58
    };
    CONV.forEach((n, i) => { v['conv.' + i] = n; });
    ['full', 'semi'].forEach(l => {
      DEPTS.forEach((_, i) => { v[l + '.people.' + i] = null; });
      CAPEX.forEach(c => { v[l + '.capex.' + c[0]] = null; });
      v[l + '.amc'] = null; v[l + '.otherFixed'] = null; v[l + '.dep'] = null;
    });
    return v;
  }

  // Suggested value for a plant figure, or null when it has to be entered.
  function suggest(key, v) {
    const ratio = v.capacity > 0 ? v.capacity / BASE_CAPACITY : 1;
    const plant = Math.pow(ratio, 0.6);
    if (key === 'wc') return 3.5 * ratio;
    if (key.endsWith('.otherFixed')) return 4.3;
    if (!key.startsWith('full.')) return null;
    if (key === 'full.amc') return 0.4;
    if (key === 'full.dep') return 2.2 * plant;
    let m = key.match(/^full\.people\.(\d)$/);
    if (m) return FULL[+m[1]];
    m = key.match(/^full\.capex\.(\w+)$/);
    if (m) return CAPEX.find(c => c[0] === m[1])[2] * plant;
    return null;
  }
  const canSuggest = key => key === 'wc' || /^(full|semi)\./.test(key);
  const scales = key => key === 'wc' || key === 'full.dep' || key.startsWith('full.capex.');
  function value(key, v) { return v[key] == null && canSuggest(key) ? suggest(key, v) : v[key]; }

  function compute(v, level) {
    level = level || v.level;
    const missing = [], errors = [], warnings = [];
    const need = (key, label) => {
      const x = value(key, v);
      if (x == null) { missing.push({ key, label }); return 0; }
      return x;
    };
    const cap = need('capacity', 'Installed capacity'), util = need('util', 'Capacity utilisation');
    const days = need('days', 'Working days'), shifts = need('shifts', 'Shifts');
    const asp = need('asp', 'Average selling price'), vc = need('varCost', 'Material and variable cost');
    const ctc = need('ctc', 'Average cost per person'), waste = v.waste || 0;
    const debtPct = need('debtPct', 'Debt share');
    const rate = debtPct > 0 ? need('rate', 'Interest rate') : (v.rate || 0);
    const years = debtPct > 0 ? need('years', 'Loan period') : (v.years || 0);
    const tax = need('tax', 'Tax rate');
    let conv = 0, people = 0, plantCost = 0;
    DEPTS.forEach((d, i) => {
      conv += need('conv.' + i, d + ' (without automation)');
      people += need(level + '.people.' + i, d + ' (' + LEVELS[level].toLowerCase() + ')');
    });
    CAPEX.forEach(c => { plantCost += need(level + '.capex.' + c[0], c[1]); });
    const amc = need(level + '.amc', 'Automation maintenance');
    const other = need(level + '.otherFixed', 'Other fixed expenses');
    const dep = need(level + '.dep', 'Depreciation');
    const wc = need('wc', 'Working capital'), land = v.land || 0;

    const gone = k => missing.some(m => m.key === k);
    if (!gone('capacity') && cap <= 0) errors.push('Installed capacity must be more than 0.');
    if (util > 100) errors.push('Capacity utilisation cannot be above 100%.');
    if (!gone('util') && util <= 0) errors.push('Capacity utilisation must be more than 0%.');
    if (!gone('asp') && asp <= 0) errors.push('Average selling price must be more than 0.');
    if (days > 366) errors.push('Working days cannot be above 366.');
    if (debtPct > 100) errors.push('Debt share cannot be above 100%.');
    if (tax > 100) errors.push('Tax rate cannot be above 100%.');
    if (waste > 100) errors.push('Waste reduction cannot be above 100%.');
    if (debtPct > 0 && !gone('years') && years <= 0) errors.push('Loan period must be more than 0 years when there is debt.');
    if (v.paper != null && v.paper > vc) errors.push('Paper cost cannot be more than the total material and variable cost.');

    if (vc >= asp && asp > 0) warnings.push('Selling price does not cover the material and variable cost.');
    if (util > 0 && util < 40) warnings.push('Utilisation below 40% is unusually low.');
    if (waste > 5) warnings.push('A waste reduction above 5% is high. Check it with the client.');
    if (ctc > 0 && (ctc < 1.2 || ctc > 12)) warnings.push('Average cost per person looks unusual. It is in ₹ lakh per year.');
    if (rate > 20) warnings.push('Interest rate above 20% looks unusual.');
    if (shifts > 3) warnings.push('More than 3 shifts a day looks unusual.');
    if (cap > 0 && (cap < 4000 || cap > 36000)) warnings.push('This capacity is far from 12,000 T, so suggested investment figures are only rough.');
    if (cap > 0 && cap !== BASE_CAPACITY) {
      const keys = DEPTS.map((_, i) => level + '.people.' + i).concat(level + '.amc', level + '.otherFixed');
      if (keys.some(k => v[k] == null && suggest(k, v) != null)) warnings.push('Manpower, maintenance or other fixed expenses still use 12,000 T figures. Review them for this capacity.');
    }

    const r = { level, missing, errors, warnings, ok: !missing.length && !errors.length };
    r.production = cap * util / 100;
    r.perDay = days > 0 ? r.production / days : null;
    r.perShift = days > 0 && shifts > 0 ? r.perDay / shifts : null;
    r.conv = conv; r.people = people; r.salaries = people * ctc / 100;
    r.plantCost = plantCost; r.investment = plantCost + wc + land;
    r.debt = r.investment * debtPct / 100; r.own = r.investment - r.debt; r.interest = r.debt * rate / 100;
    r.turnover = r.production * asp / 1e4;
    // Waste reduction applies to paper when the paper cost is known, else to all material cost.
    r.wasteSaving = r.production * (v.paper != null ? v.paper : vc) * waste / 100 / 1e4;
    r.variable = r.production * vc / 1e4 - r.wasteSaving;
    r.amc = amc; r.other = other; r.dep = dep;
    r.ebitda = r.turnover - r.variable - r.salaries - amc - other;
    r.margin = r.turnover > 0 ? r.ebitda / r.turnover : null;
    r.pbt = r.ebitda - dep - r.interest;
    r.tax = Math.max(0, r.pbt * tax / 100);
    r.pat = r.pbt - r.tax;
    r.cash = r.pat + dep;
    r.payback = r.cash > 0 ? r.investment / r.cash : null;
    r.principal = r.debt > 0 && years > 0 ? r.debt / years : 0;
    r.afterLoan = r.cash - r.principal;
    r.dscr = r.principal + r.interest > 0 ? (r.cash + r.interest) / (r.principal + r.interest) : null;
    r.labourSaving = (conv - people) * ctc / 100;
    r.saving = r.labourSaving - amc + r.wasteSaving;
    r.perPerson = people > 0 ? r.production / people : null;
    r.perPersonConv = conv > 0 ? r.production / conv : null;
    if (r.ok && r.cash <= 0) warnings.push('The plant does not generate cash with these inputs, so there is no payback.');
    if (r.ok && r.dscr != null && r.dscr < 1) warnings.push('Yearly cash does not cover the loan repayment (DSCR below 1).');
    return r;
  }

  const api = { BASE_CAPACITY, DEPTS, CAPEX, LEVELS, defaults, suggest, canSuggest, scales, value, compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Model = api;
})(typeof window !== 'undefined' ? window : globalThis);
