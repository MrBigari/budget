// Analisi: il mese e l'anno.
import { ym, eur, eur0, sum, MONTHS, BASE_YEAR, monthName, yearOf, thisMonth, today, daysIn } from './util.js?v=4';
import { icon, catIcon, catColor, COLORS } from './icons.js?v=4';
import { app, macro, shortName } from './data.js?v=4';
import { split, ranking, usual, limit, life, isMonth, done, dayTotals, firstMonth, lastMonth } from './calc.js?v=4';
import { bar } from './ui.js?v=4';

const view = { mode: 'month', year: null, picked: null };
export const setMode = mode => (view.mode = mode);
export const pickMonth = i => (view.picked = i);
export const moveBy = n => { if (view.mode === 'month') app.month += n; else { view.year = year() + n; view.picked = null; } };
const thisYear = () => yearOf(thisMonth());
// a gennaio l'anno nuovo è ancora vuoto: si parte da quello appena finito
const year = () => view.year ?? (ym(thisMonth()).endsWith('-01') && yearOf(firstMonth()) < thisYear() ? thisYear() - 1 : thisYear());

const arrows = (title, prev, next) => `<div class="period"><button type="button" data-step="-1" aria-label="Periodo precedente" ${prev ? '' : 'disabled'}>${icon('left', 20, 2.4)}</button><h2 aria-live="polite">${title}</h2><button type="button" data-step="1" aria-label="Periodo successivo" ${next ? '' : 'disabled'}>${icon('right', 20, 2.4)}</button></div>`;
const totals = list => `<div class="totals">${list.map(([name, value, cls]) => `<div><span>${name}</span><b class="${cls || ''}">${value}</b></div>`).join('')}</div>`;
const catRow = (x, max, note) => `<button type="button" class="cat-row" data-cat="${x.id}">${catIcon(x.id)}<span class="grow"><span class="pair"><b>${shortName(x.id)}</b><b>${eur0(x.value)}</b></span>${bar(x.value, max, catColor(x.id))}<small>${note}</small></span></button>`;
const block = (title, side, rows) => (rows.length ? `<section class="pad"><div class="pair"><h3>${title}</h3><span class="side">${side}</span></div>${rows.join('')}</section>` : '');

// ----- Mese -----
const monthView = () => {
  const k = app.month, s = split(k), now = thisMonth(), future = k > now;
  const rows = ranking(() => true, m => isMonth(m, k) && (future || done(m)));
  const of = test => { const l = rows.filter(test), max = l[0]?.value; return l.map(x => { const u = usual(x.id, k); return catRow(x, max, u === null ? 'Prima volta' : u ? `Di solito ${eur0(u)} al mese` : 'Di solito niente'); }); };
  const days = dayTotals(k, m => m.acc !== 'storico'), top = Math.max(...days), last = k === now ? +today().slice(8) : daysIn(k), best = days.indexOf(top) + 1;
  const put = app.S.moves.filter(m => m.type === 'inv' && isMonth(m, k) && (future || done(m))), by = {};
  for (const m of put) by[m.cat] = (by[m.cat] || 0) + m.amount;
  const max = limit(k), extra = s.life - life(k);
  return `${arrows(`${monthName(k)} ${yearOf(k)}`, k > firstMonth(), k < lastMonth())}
  ${totals([[k === now ? 'Spese finora' : future ? 'In programma' : 'Spese', eur0(s.spent)], ['Stile di vita', eur0(s.life)], ['Necessarie', eur0(s.need)]])}
  ${s.income ? `<p class="lead small">Entrati ${eur0(s.income)}, ${s.income >= s.spent ? `da parte ${eur0(s.income - s.spent)}` : `spesi ${eur0(s.spent - s.income)} in più`}</p>` : ''}</section>
  ${top > 0 ? `<section class="pad"><h3>Giorno per giorno</h3><div class="days" role="img" aria-label="Il giorno in cui hai speso di più è il ${best}, con ${eur(top)}">${days.map((v, i) => `<i class="${v ? 'on' : i < last ? 'past' : ''}" style="height:${v ? Math.max(4, v / top * 90).toFixed(0) : 3}px"></i>`).join('')}</div><div class="day-scale"><span>1</span><span>${k === now ? `oggi, ${last}` : `il più caro: ${best}`}</span><span>${daysIn(k)}</span></div></section>` : ''}
  ${block('Stile di vita', max ? `${eur0(life(k))} su ${eur0(max)}${extra > 0 ? `, più ${eur0(extra)} fuori dal limite` : ''}` : eur0(s.life), of(x => macro(x.id) === 'Stile di vita' && x.id !== 'viaggi'))}
  ${block('Necessarie', eur0(s.need), of(x => macro(x.id) === 'Necessarie'))}
  ${block('Viaggi', '', of(x => x.id === 'viaggi'))}
  ${put.length ? `<section class="pad"><div class="pair"><h3>Messi da parte</h3><span class="side">${eur0(sum(put, m => m.amount))}</span></div>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, v]) => `<button type="button" class="row" data-cat="${id}">${catIcon(id)}<span class="grow"><b>${shortName(id)}</b></span><span class="amount">${eur0(v)}</span></button>`).join('')}</section>` : ''}
  ${!rows.length && !put.length ? '<p class="pad empty">Nessuna spesa in questo mese.</p>' : ''}`;
};

// ----- Anno -----
const H = 190;
const yearView = () => {
  const y = year(), start = (y - BASE_YEAR) * 12, now = thisMonth(), months = MONTHS.map((_, i) => split(start + i).spent || split(start + i).income ? { ...split(start + i), on: start + i <= now } : null).map((m, i) => (m && m.on ? m : { need: 0, life: 0, trips: 0, spent: 0, income: 0, empty: true, i }));
  const income = sum(months, m => m.income), spent = sum(months, m => m.spent), outs = months.map(m => m.spent), best = outs.indexOf(Math.max(...outs)), pick = view.picked ?? best;
  // un'entrata eccezionale (per esempio una liquidazione) non deve schiacciare tutto il grafico
  const typical = months.map(m => m.income).filter(Boolean).sort((a, b) => a - b), middle = typical[Math.floor(typical.length / 2)] || 0, top = Math.max(...outs, middle * 1.5, 1), px = v => `${(v / top * H).toFixed(1)}px`;
  const over = months.some(m => m.income > top);
  const inYear = n => m => m.day.startsWith(String(n)) && done(m), rows = ranking(() => true, inYear(y)), count = Math.max(1, months.filter(m => !m.empty).length), whole = y < thisYear();
  const before = whole && firstMonth() <= start - 12 ? Object.fromEntries(ranking(() => true, inYear(y - 1)).map(x => [x.id, x.value])) : null;
  const note = x => {
    const avg = `${eur0(x.value / count)} al mese`;
    if (!before) return avg;
    if (!before[x.id]) return `${avg}, niente nel ${y - 1}`;
    const d = Math.round((x.value / before[x.id] - 1) * 100);
    return `${avg}, ${d === 0 ? `come nel ${y - 1}` : Math.abs(d) >= 200 ? `${eur0(Math.abs(x.value - before[x.id]))} in ${d > 0 ? 'più' : 'meno'} del ${y - 1}` : `${Math.abs(d)}% in ${d > 0 ? 'più' : 'meno'} del ${y - 1}`}`;
  };
  const sel = months[pick], list = rows.map(x => catRow(x, rows[0].value, note(x)));
  const key = (name, color, cls = '') => `<span><i class="${cls}" style="background:${color}"></i>${name}</span>`;
  return `${arrows(y, y > yearOf(firstMonth()), y < thisYear())}
  ${totals([['Entrate', eur0(income)], ['Spese', eur0(spent)], [whole ? 'Da parte' : 'Finora', eur0(income - spent), income >= spent ? 'good' : 'bad']])}</section>
  <section class="pad"><div class="year">${months.map((m, i) => `<button type="button" data-pick="${i}" aria-pressed="${i === pick}" aria-label="${MONTHS[i]}, ${m.empty ? 'nessun movimento' : `spesi ${eur0(m.spent)}`}"><span class="cols">${m.income ? `<u class="${m.income > top ? 'over' : ''}" style="bottom:${px(Math.min(m.income, top))}"></u>` : ''}<i style="height:${px(m.trips)};background:${COLORS.trips}"></i><i style="height:${px(m.life)};background:${COLORS.life}"></i><i style="height:${px(m.need)};background:${COLORS.need}"></i></span><span class="letter">${MONTHS[i][0]}</span></button>`).join('')}</div>
  <div class="keys">${key('Necessarie', COLORS.need)}${key('Stile di vita', COLORS.life)}${key('Viaggi', COLORS.trips)}${key('Entrate', '#101613', 'dash')}</div>${over ? '<p class="note">La freccia segna un\'entrata più alta del grafico.</p>' : ''}
  <div class="detail" aria-live="polite"><b>${MONTHS[pick]}${whole && pick === best ? ', il mese più caro' : ''}</b><span>${sel.empty ? 'Ancora nessun movimento' : `Entrati ${eur0(sel.income)}, spesi ${eur0(sel.spent)}${sel.trips ? `, di cui viaggi ${eur0(sel.trips)}` : ''}`}</span>${sel.empty ? '' : `<button type="button" class="link" data-month-go="${start + pick}">Vedi il mese</button>`}</div></section>
  ${list.length ? `<section class="pad"><h3>Dove sono andati</h3>${list.slice(0, 8).join('')}${list.length > 8 ? `<details><summary>Altre ${list.length - 8} voci</summary>${list.slice(8).join('')}</details>` : ''}</section>` : ''}`;
};

export const analysis = () => `<div class="top"><h1>Analisi</h1></div><section class="pad"><div class="switcher" role="group" aria-label="Periodo"><button type="button" data-mode="month" aria-pressed="${view.mode === 'month'}">Mese</button><button type="button" data-mode="year" aria-pressed="${view.mode === 'year'}">Anno</button></div>${view.mode === 'month' ? monthView() : yearView()}`;
/** Mese da aprire toccando una categoria: quello in vista, oppure il più caro dell'anno per quella voce */
export const monthForCat = id => {
  if (view.mode === 'month') return app.month;
  const start = (year() - BASE_YEAR) * 12;
  return MONTHS.map((_, i) => [start + i, sum(app.S.moves.filter(m => m.cat === id && isMonth(m, start + i) && done(m)), m => m.amount)]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};
