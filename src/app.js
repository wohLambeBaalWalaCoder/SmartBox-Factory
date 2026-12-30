'use strict';
const M = window.Model, $ = id => document.getElementById(id), /* storage names stay as they were so saved quotes keep opening */ STORE = 'jts-quotes-v1', DRAFT = 'jts-draft-v1';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = (x, d = 0) => x == null ? '–' : x.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
const cr = (x, d = 2) => x == null ? '–' : (x < -0.004 ? '−' : '') + '₹' + num(Math.abs(x), d) + ' Cr';
const yrs = x => x == null ? 'No payback' : num(x, 1) + ' years';
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const SRC = { default: 'Default', estimate: 'Client estimate', confirmed: 'Client confirmed' };
// Ten inputs that move the result most; shown as "x of 10 confirmed".
const KEY = ['capacity', 'util', 'days', 'asp', 'varCost', 'conv', 'ctc', 'otherFixed', 'debtPct', 'rate'];

/* ---------- quote state: the Expected scenario holds every value, the others only their differences ---------- */
let q, active = 0, dirty = false;
function newQuote() {
  return { id: 'q' + Date.now() + Math.random().toString(36).slice(2, 6), client: { type: 'New plant', date: today() }, base: M.defaults(), src: {}, scenarios: [
    { name: 'Expected', over: {}, src: {} }, { name: 'Conservative', over: { util: 60 }, src: {} }, { name: 'Optimistic', over: { util: 90 }, src: {} }] };
}
const vals = i => Object.assign({}, q.base, i ? q.scenarios[i].over : {});
const cur = () => vals(active);
const isDiff = k => active > 0 && k in q.scenarios[active].over;
function srcOf(k, i = active) {
  const s = q.scenarios[i];
  if (i && k in s.src) return s.src[k];
  if (i && k in s.over) return 'estimate';
  return q.src[k] || 'default';
}
function setVal(k, x) {
  if (active) {
    // Same as Expected means no difference to keep.
    if (x === q.base[k]) delete q.scenarios[active].over[k]; else q.scenarios[active].over[k] = x;
  } else q.base[k] = x;
}
function setSrc(k, s) { if (active) q.scenarios[active].src[k] = s; else q.src[k] = s; }
function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
function write(key, x) { try { localStorage.setItem(key, JSON.stringify(x)); return true; } catch (e) { return false; } }
const usable = x => x && x.base && Array.isArray(x.scenarios) && x.scenarios.length && x.client;
function load(x) { q = x; q.base = Object.assign(M.defaults(), q.base); q.src = q.src || {}; active = 0; }
function changed() { dirty = true; write(DRAFT, { q, dirty }); paint(); }

/* ---------- form ---------- */
const team = (k, label, unit) => ({ k, label, unit, team: true });
const cl = (k, label, unit, o) => Object.assign({ k, label, unit, src: true }, o);
const calc = (id, label, unit) => ({ id, label, unit });
const LV = k => '@' + k; // "@amc" means the active automation level's amc
const real = k => k[0] === '@' ? cur().level + '.' + k.slice(1) : k;
function field(f) {
  const id = 'f-' + (f.k || f.id).replace(/[@.]/g, '_'), unit = f.unit ? `<span class="unit">${f.unit}</span>` : '';
  if (f.id) return `<div class="field"><label for="${id}">${f.label}</label><div class="box calc"><output id="${id}"></output>${unit}</div><div class="meta">Calculated</div></div>`;
  return `<div class="field" data-field="${f.k}"><label for="${id}">${f.label}</label><div class="box"><input id="${id}" data-k="${f.k}" inputmode="decimal" ${f.opt ? 'placeholder="Optional"' : ''}>${unit}</div><div class="meta">${f.src ? srcSelect(f.k, f.label) : ''}<span data-hint="${f.k}">${f.hint || ''}</span></div></div>`;
}
const srcSelect = (k, label) => `<select data-src="${k}" aria-label="Source of ${esc(label.toLowerCase())}">${Object.entries(SRC).map(([a, b]) => `<option value="${a}">${b}</option>`).join('')}</select>`;
const card = (t, sub, inner) => `<section class="card"><div><h2>${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${inner}</section>`;
const fields = a => `<div class="fields">${a.map(field).join('')}</div>`;
function buildForm() {
  const c = (k, label, extra) => `<div class="field"><label for="c-${k}">${label}</label><div class="box">${extra || `<input id="c-${k}" data-c="${k}" maxlength="120">`}</div></div>`;
  $('form').innerHTML =
    card('Client', '', `<div class="fields">${c('company', 'Company')}${c('contact', 'Contact person')}${c('location', 'Plant location')}${c('type', 'Plant type', '<select id="c-type" data-c="type"><option>New plant</option><option>Existing plant, upgrade</option><option>Existing plant, expansion</option></select>')}${c('sales', 'Salesperson')}${c('date', 'Quote date', '<input id="c-date" data-c="date" type="date">')}</div>`) +
    card('Automation level', '', `<div class="levels"><label><input type="radio" name="level" value="full"><span><b>Fully automated</b><small>Highest labour saving</small></span></label><label><input type="radio" name="level" value="semi"><span><b>Semi automated</b><small>More people, needs plant figures</small></span></label></div>`) +
    card('Plant and market', '', fields([cl('capacity', 'Installed capacity', 'T / year'), cl('util', 'Capacity utilisation', '%'), cl('days', 'Working days', 'days / year'), cl('shifts', 'Shifts', 'per day'), cl('asp', 'Average selling price', '₹ / kg'), cl('varCost', 'Material and variable cost', '₹ / kg'), { k: 'paper', label: 'Of which paper', unit: '₹ / kg', opt: 1 }, cl('waste', 'Expected waste reduction', '%'), calc('perDay', 'Production', 'T / day')]) +
      '<p class="small">Enter a waste reduction only when the client agrees to it. It applies to paper cost if that is filled in, otherwise to all material and variable cost.</p>') +
    card('Manpower and running costs', '', `<div class="scroll"><table><thead><tr><th scope="col">People by department</th><th scope="col">Without automation</th><th scope="col" data-col="semi">Semi automated</th><th scope="col" data-col="full">Fully automated</th></tr></thead><tbody>${M.DEPTS.map((d, i) => `<tr><th scope="row">${d}</th>${[['conv.', 'without automation'], ['semi.people.', 'semi automated'], ['full.people.', 'fully automated']].map(([p, l]) => `<td ${p === 'conv.' ? '' : `data-col="${p.slice(0, 4)}"`}><input class="cell" data-k="${p + i}" inputmode="decimal" aria-label="${d}, ${l}"></td>`).join('')}</tr>`).join('')}<tr class="total"><th scope="row">Total</th><td id="t-conv"></td><td id="t-semi" data-col="semi"></td><td id="t-full" data-col="full"></td></tr></tbody></table></div><div class="meta">Manpower without automation: ${srcSelect('conv', 'manpower without automation')}</div>` +
      fields([cl('ctc', 'Average cost per person', '₹ lakh / year'), team(LV('amc'), 'Automation maintenance', '₹ Cr / year'), Object.assign(team(LV('otherFixed'), 'Other fixed expenses', '₹ Cr / year'), { src: true, srcKey: 'otherFixed' }), calc('salaries', 'Total salaries', '₹ Cr / year')]) + '<p class="small">Other fixed expenses must not include salaries or automation maintenance.</p>') +
    card('Investment', 'Suggested figures adjust with capacity. You can change every item for each quote.', fields(M.CAPEX.map(c => team(LV('capex.' + c[0]), c[1], '₹ Cr')).concat([team('wc', 'Working capital', '₹ Cr'), { k: 'land', label: 'Land, if to be bought', unit: '₹ Cr', opt: 1 }, calc('investment', 'Total investment', '₹ Cr')]))) +
    card('Debt and own contribution', 'Interest does not change EBITDA. It changes PAT, cash accrual and payback.', '<div class="split" id="split"><div class="d"></div><div class="o"></div></div>' + fields([cl('debtPct', 'Debt share', '%'), calc('debt', 'Debt', '₹ Cr'), calc('own', 'Own contribution', '₹ Cr'), cl('rate', 'Interest rate', '% / year'), cl('years', 'Loan period', 'years'), calc('interest', 'Interest, first year', '₹ Cr'), team(LV('dep'), 'Depreciation', '₹ Cr / year'), cl('tax', 'Tax rate', '%')])) +
    '<div class="actions" style="justify-content:flex-end"><a class="btn primary" href="#results">See results</a></div>';
}
const srcKey = k => k === '@otherFixed' ? 'otherFixed' : k;
const show = x => x == null ? '' : String(+(+x).toFixed(4)).replace(/^\d{4,}(?=\.|$)/, m => (+m).toLocaleString('en-IN'));
const showSug = x => x == null ? '' : show((+x).toFixed(2));
function parse(s) { s = s.replace(/[,\s₹%]/g, ''); if (!s) return null; const n = Number(s); return isFinite(n) && n >= 0 && /^[\d.]+$/.test(s) ? n : NaN; }
function fillOne(el, v) {
  const k = real(el.dataset.k), own = v[k];
  el.value = own != null ? show(own) : M.canSuggest(k) ? showSug(M.suggest(k, v)) : '';
}
function fill() { // push state into the form; only on load, scenario or level switches
  const v = cur();
  document.querySelectorAll('[data-k]').forEach(el => { fillOne(el, v); el.classList.remove('bad'); el.closest('.box')?.classList.remove('bad'); });
  document.querySelectorAll('[data-c]').forEach(el => { el.value = q.client[el.dataset.c] || ''; });
  document.querySelectorAll('[name=level]').forEach(el => { el.checked = el.value === v.level; });
}

/* ---------- painting ---------- */
function paint() {
  const v = cur(), r = M.compute(v);
  document.querySelectorAll('[data-k]').forEach(el => {
    const k = real(el.dataset.k), sug = v[k] == null && M.canSuggest(k);
    if (sug && el !== document.activeElement && !el.classList.contains('bad') && !el.closest('.box')?.classList.contains('bad')) fillOne(el, v);
    if (el.classList.contains('cell')) { el.classList.toggle('sug', sug); el.classList.toggle('diff', isDiff(k)); el.placeholder = sug && M.suggest(k, v) == null ? 'Needed' : ''; }
  });
  document.querySelectorAll('[data-field]').forEach(el => {
    const fk = el.dataset.field, k = real(fk), hint = el.querySelector('[data-hint]');
    el.classList.toggle('diff', isDiff(k));
    let h = '';
    if (M.canSuggest(k)) {
      const s = M.suggest(k, v);
      if (v[k] != null) h = '<b class="team">Entered</b>' + (s != null && !isDiff(k) ? ` <button type="button" class="link" data-reset="${k}">Use suggested</button>` : '');
      else if (s == null) h = '<b class="est">Figure needed</b>';
      else h = `<b class="team">Suggested</b>` + (M.scales(k) && v.capacity !== M.BASE_CAPACITY ? ' <span>Indicative</span>' : '');
      if (fk === '@otherFixed') h = v[k] != null && !isDiff(k) ? `<button type="button" class="link" data-reset="${k}">Use suggested</button>` : '';
    }
    if (isDiff(k)) h += ` <button type="button" class="link" data-reset="${k}">Same as Expected</button>`;
    if (hint.innerHTML !== h) hint.innerHTML = h;
  });
  document.querySelectorAll('[data-src]').forEach(el => { const s = srcOf(srcKey(el.dataset.src)); el.value = s; el.className = s; });
  const out = (id, x) => { $('f-' + id).textContent = x; };
  const part = keys => !keys.some(k => r.missing.some(m => m.key === k || m.key.startsWith(k + '.')));
  out('perDay', r.perDay != null ? num(r.perDay, 1) : '–');
  out('salaries', part([v.level + '.people', 'ctc']) ? num(r.salaries, 2) : '–');
  const inv = part([v.level + '.capex']);
  out('investment', inv ? num(r.investment, 2) : '–');
  ['debt', 'own', 'interest'].forEach(k => out(k, inv && part(['debtPct', 'rate']) ? num(r[k], 2) : '–'));
  const total = p => { let s = 0, any = false; M.DEPTS.forEach((_, i) => { const x = M.value(p + i, v); if (x != null) { s += x; any = true; } }); return any ? show(s) : '–'; };
  $('t-conv').textContent = total('conv.'); $('t-semi').textContent = total('semi.people.'); $('t-full').textContent = total('full.people.');
  document.querySelectorAll('[data-col]').forEach(el => el.classList.toggle('hl', el.dataset.col === v.level));
  const d = Math.min(100, Math.max(0, v.debtPct || 0)), sp = $('split').children;
  sp[0].style.width = d + '%'; sp[0].hidden = d === 0; sp[0].textContent = d >= 15 ? `Debt ${show(d)}%` : ''; sp[1].hidden = d === 100; sp[1].textContent = d <= 85 ? `Own ${show(100 - d)}%` : '';
  paintLive(r); paintScenarios(); paintResults();
  $('saveState').textContent = dirty ? 'Not saved yet' : q.savedAt ? 'Saved' : '';
}
const missText = r => r.missing.length > 3 ? `${r.missing.length} figures needed` : 'Needed: ' + r.missing.map(m => m.label).join(', ');
function paintLive(r) {
  $('liveTitle').textContent = 'Live result: ' + q.scenarios[active].name;
  $('livePayback').textContent = r.ok ? yrs(r.payback) : '–';
  $('liveRows').innerHTML = [['Automation saving', r.saving], ['EBITDA', r.ebitda], ['Interest', r.interest], ['PAT', r.pat]].map(([a, b]) => `<div><dt>${a}</dt><dd>${r.ok ? cr(b) : '–'}</dd></div>`).join('');
  $('liveNote').innerHTML = r.errors.concat(r.missing.length ? [missText(r)] : []).concat(r.ok ? r.warnings : []).map(x => `<p>${esc(x)}</p>`).join('') + (r.missing.length ? `<button type="button" class="link" data-goto="${r.missing[0].key}">Go to the first one</button>` : '');
}
let scenKey = '';
function paintScenarios() {
  const key = q.id + active + '|' + q.scenarios.length;
  $('scenarios').innerHTML = q.scenarios.map((s, i) => `<button type="button" data-scen="${i}" aria-pressed="${i === active}">${esc(s.name)}</button>`).join('') + (q.scenarios.length < 6 ? '<button type="button" data-scen="add">+ Add scenario</button>' : '');
  if (key !== scenKey) {
    $('scenEdit').innerHTML = active ? `<label for="scenName">Scenario name</label><div class="box"><input id="scenName" maxlength="40" value="${esc(q.scenarios[active].name)}"></div><p>Only what you change here differs from Expected. Changed fields are shaded.</p><button type="button" class="link" id="scenDel" style="align-self:flex-start">Remove this scenario</button>` : '<p>Fill in Expected first. The other scenarios copy it and keep only their own changes.</p>';
    scenKey = key;
  }
}
const kv = rows => `<dl class="kv">${rows.map(([a, b, s]) => `<div class="${s ? 's' : ''}"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
function paintResults() {
  const v = cur(), r = M.compute(v), s = q.scenarios[active], c = q.client, el = $('p-results');
  const conf = KEY.filter(k => srcOf(k) === 'confirmed').length;
  let h = `<div class="pagehead"><div><h1>${c.company ? 'What ' + esc(c.company) + ' gains' : 'What the client gains'}</h1><p class="lead">${esc(s.name)} scenario: ${M.LEVELS[v.level].toLowerCase()}, ${show(v.capacity) || '–'} T capacity, ${show(v.util) || '–'}% utilisation, ${show(v.debtPct) || '–'}% debt</p><p class="small">${conf} of ${KEY.length} key inputs confirmed by the client</p></div><div class="actions"><a class="btn" href="#inputs">Change inputs</a></div></div>`;
  if (!r.ok) h += `<section class="notice"><h2>${r.errors.length ? 'Some inputs need correcting' : 'More figures needed'}</h2><ul>${r.errors.map(e => `<li>${esc(e)}</li>`).join('')}${r.missing.map(m => `<li>${esc(m.label)}</li>`).join('')}</ul><button type="button" class="btn" ${r.missing.length ? `data-goto="${r.missing[0].key}"` : 'data-goto=""'}>Go to inputs</button></section>`;
  else {
    if (r.warnings.length) h += `<section class="notice"><h2>Please check</h2><ul>${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></section>`;
    const lab = r.conv - r.people;
    h += `<div class="big"><section class="dark"><h2>Payback period</h2><b>${yrs(r.payback)}</b><span>${cr(r.investment)} investment ÷ ${cr(r.cash)} yearly cash accrual</span></section><section class="warm"><h2>${r.saving < 0 ? 'Extra yearly cost of automation' : 'Yearly saving from automation'}</h2><b>${cr(Math.abs(r.saving))}</b><span>Compared with a conventional plant of ${show(r.conv)} people</span></section></div>`;
    h += `<div class="three">${card('Where the saving comes from', '', kv([[`Labour ${lab < 0 ? 'added' : 'saved'} (${show(Math.abs(lab))} people)`, cr(r.labourSaving)], ['Added maintenance', cr(-r.amc)], ['Waste reduction', r.wasteSaving > 0 ? cr(r.wasteSaving) : 'Not claimed'], ['Net yearly saving', cr(r.saving), 1]]))}${card('Profit after funding', '', kv([['Turnover', cr(r.turnover)], [`EBITDA (${num(r.margin * 100, 1)}%)`, cr(r.ebitda), 1], ['Depreciation', cr(-r.dep)], [`Interest on ${cr(r.debt)} debt`, cr(-r.interest)], ['Tax', cr(-r.tax)], ['PAT', cr(r.pat), 1]]))}${card(r.debt > 0 ? 'Can it service the loan?' : 'Funding', '', r.debt > 0 ? kv([['Own contribution', cr(r.own)], ['Cash accrual', cr(r.cash)], ['Loan principal per year', cr(r.principal)], ['Cash left after loan', cr(r.afterLoan), 1], ['DSCR (loan cover)', num(r.dscr, 2) + '×', 1]]) : kv([['Own contribution', cr(r.own)], ['Debt', 'None'], ['Cash accrual', cr(r.cash), 1]]))}</div>`;
  }
  const all = q.scenarios.map((x, i) => ({ n: x.name, v: vals(i), r: M.compute(vals(i)) })), g = f => x => x.r.ok ? f(x.r) : '–';
  const table = (heads, rows, hl) => `<div class="scroll"><table><thead><tr><th scope="col"></th>${heads.map((x, i) => `<th scope="col" class="${i === hl ? 'hl' : ''}">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(([l, cs, t]) => `<tr class="${t ? 'total' : ''}"><th scope="row">${l}</th>${cs.map((x, i) => `<td class="${i === hl ? 'hl' : ''}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  h += card('Compare scenarios', '', table(all.map(x => x.n), [
    ['Automation', all.map(x => x.v.level === 'full' ? 'Fully' : 'Semi')], ['Capacity', all.map(x => (show(x.v.capacity) || '–') + ' T')], ['Utilisation', all.map(x => (show(x.v.util) || '–') + '%')], ['Selling price', all.map(x => '₹' + (show(x.v.asp) || '–') + ' / kg')], ['Material and variable cost', all.map(x => '₹' + (show(x.v.varCost) || '–') + ' / kg')], ['Cost per person', all.map(x => '₹' + (show(x.v.ctc) || '–') + ' lakh')],
    ['Turnover', all.map(g(r => cr(r.turnover, 1)))], ['EBITDA', all.map(g(r => cr(r.ebitda)))], ['PAT', all.map(g(r => cr(r.pat)))], ['Automation saving', all.map(g(r => cr(r.saving)))], ['DSCR', all.map(g(r => r.dscr == null ? 'No debt' : num(r.dscr, 2) + '×'))], ['Payback', all.map(g(r => yrs(r.payback))), 1]], active));
  const lv = ['semi', 'full'].map(l => M.compute(v, l)), need = f => r => r.ok ? f(r) : r.missing.some(m => m.key.startsWith(r.level + '.')) ? 'Figures needed' : '–';
  h += card('Semi or fully automated', 'Same plant and funding, different automation level.', table(['Semi automated', 'Fully automated'], [['Investment', lv.map(need(r => cr(r.investment)))], ['People', lv.map(need(r => show(r.people)))], ['Yearly saving', lv.map(need(r => cr(r.saving)))], ['PAT', lv.map(need(r => cr(r.pat)))], ['Payback', lv.map(need(r => yrs(r.payback))), 1]], v.level === 'semi' ? 0 : 1));
  const full = v.level === 'full', more = r.ok && r.perPerson > r.perPersonConv, sh = v.shifts;
  const ben = [['Stronger quality checks', full ? 'Online inspection replaces manual sampling, so more defects are caught before dispatch.' : 'Online checks at key points support manual sampling, so more defects are caught before dispatch.'],
    ['More tonnage, fewer people', more ? `${num(r.perPerson)} T per person a year, against ${num(r.perPersonConv)} T in a conventional plant.` : 'Produce more for each person employed.'],
    ['Easier to scale', sh > 0 && sh < 3 ? `Running ${show(sh)} ${sh === 1 ? 'shift' : 'shifts'} a day leaves room to add another when demand rises.` : 'Output can grow without adding people at the same rate.'],
    ['Less dependence on manpower', 'Output is steadier when people are absent or hard to hire.'], ['Safer handling', 'Less manual lifting of reels and stacks.'], ['Live monitoring', full ? 'Production and machine health visible at any time.' : 'Machine-level production data in place of paper reports.']];
  h += `<section class="stack"><h2>Benefits beyond the numbers</h2><div class="benefits">${ben.map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div></section><p class="small">Indicative figures, subject to final quotation. Payback is before loan principal repayment. Interest and loan cover are for the first year on the full loan.</p>`;
  el.innerHTML = h;
}

/* ---------- events ---------- */
$('form').addEventListener('submit', e => e.preventDefault());
$('form').addEventListener('input', e => {
  const el = e.target, d = el.dataset;
  if (d.c) { q.client[d.c] = el.value; return changed(); }
  if (!d.k) return;
  const x = parse(el.value), k = real(d.k), bad = Number.isNaN(x);
  (el.closest('.box') || el).classList.toggle('bad', bad);
  // Text that is not a number counts as missing, so an old value is never used silently.
  setVal(k, bad ? null : x);
  const s = d.k.startsWith('conv.') ? 'conv' : srcKey(d.k);
  if (document.querySelector(`[data-src="${d.k.startsWith('conv.') ? 'conv' : d.k}"]`) && srcOf(s) === 'default') setSrc(s, 'estimate');
  changed();
});
$('form').addEventListener('focusout', e => {
  const el = e.target; if (!el.dataset.k) return;
  if (!Number.isNaN(parse(el.value))) fillOne(el, cur());
});
$('form').addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.src) { setSrc(srcKey(el.dataset.src), el.value); changed(); }
  if (el.name === 'level') { setVal('level', el.value); fill(); changed(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.reset) {
    if (active) { delete q.scenarios[active].over[d.reset]; delete q.scenarios[active].src[d.reset]; } else q.base[d.reset] = null;
    document.activeElement.blur(); fill(); changed();
  } else if (d.scen) {
    if (d.scen === 'add') { q.scenarios.push({ name: 'Scenario ' + (q.scenarios.length + 1), over: {}, src: {} }); active = q.scenarios.length - 1; fill(); changed(); }
    else { active = +d.scen; fill(); paint(); }
    document.querySelector(`[data-scen="${active}"]`).focus();
  } else if (b.id === 'scenDel') {
    if (confirm(`Remove the scenario "${q.scenarios[active].name}"?`)) { q.scenarios.splice(active, 1); active = 0; fill(); changed(); }
  } else if ('goto' in d) {
    location.hash = '#inputs'; route();
    const lv = cur().level + '.', k = d.goto, t = k && (document.querySelector(`[data-k="${k}"]`) || document.querySelector(`[data-k="@${k.replace(lv, '')}"]`));
    if (t) { t.scrollIntoView({ block: 'center' }); t.focus({ preventScroll: true }); }
  } else if (d.open) {
    if (dirty && !confirm('The current quote has changes that are not saved. Open another quote anyway?')) return;
    load(JSON.parse(JSON.stringify(quotes().find(x => x.id === d.open)))); dirty = false; write(DRAFT, { q, dirty }); $('quotes').close(); fill(); paint();
  } else if (d.del) {
    const x = quotes().find(y => y.id === d.del);
    if (confirm(`Delete the saved quote for ${x.client.company || 'unnamed client'}? This cannot be undone.`)) { write(STORE, quotes().filter(y => y.id !== d.del)); if (q.id === d.del) { dirty = true; delete q.savedAt; write(DRAFT, { q, dirty }); paint(); } listQuotes(); }
  }
});
$('scenEdit').addEventListener('input', e => { if (e.target.id === 'scenName') { q.scenarios[active].name = e.target.value.trim() || 'Scenario ' + (active + 1); changed(); } });
const quotes = () => (read(STORE) || []).filter(usable);
function listQuotes() {
  const a = quotes().sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0));
  $('quoteList').innerHTML = a.length ? a.map(x => `<div class="quote"><div><b>${esc(x.client.company || 'Unnamed client')}</b><div class="small">${esc(x.client.location || 'No location')}, saved ${new Date(x.savedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div></div><div class="actions"><button type="button" class="btn" data-open="${esc(x.id)}">Open</button><button type="button" class="btn" data-del="${esc(x.id)}">Delete</button></div></div>`).join('') : '<p>No saved quotes yet.</p>';
}
$('saveQuote').onclick = () => {
  if (!q.client.company) { alert('Enter the company name first, so you can find this quote later.'); $('c-company').focus(); return; }
  q.savedAt = Date.now();
  if (!write(STORE, quotes().filter(x => x.id !== q.id).concat(q))) { alert('This browser could not save the quote. Check that private browsing is off and storage is allowed.'); return; }
  dirty = false; write(DRAFT, { q, dirty }); paint();
};
$('openQuotes').onclick = () => { listQuotes(); $('quotes').showModal(); };
$('closeQuotes').onclick = () => $('quotes').close();
$('newQuote').onclick = () => {
  if (dirty && !confirm('The current quote has changes that are not saved. Start a new quote anyway?')) return;
  load(newQuote()); dirty = false; write(DRAFT, { q, dirty }); fill(); paint(); $('c-company').focus();
};
function route() {
  const id = ['why', 'inputs', 'results'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'why';
  ['why', 'inputs', 'results'].forEach(x => { $('p-' + x).hidden = x !== id; });
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });
const draft = read(DRAFT);
if (draft && usable(draft.q)) { load(draft.q); dirty = !!draft.dirty; } else load(newQuote());
buildForm(); fill(); paint(); route();
