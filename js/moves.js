// Movimenti del mese, con ricerca e filtri.
import { $, esc, eur, weekday } from './util.js?v=2';
import { icon } from './icons.js?v=2';
import { app, MACROS, catName } from './data.js?v=2';
import { mine, isMonth, newestFirst } from './calc.js?v=2';
import { monthPicker, moveRow } from './ui.js?v=2';

const filter = { text: '', acc: '', cat: '' };
/** Apre i movimenti già filtrati su una categoria */
export const filterBy = cat => Object.assign(filter, { text: '', acc: '', cat });

const matches = m => isMonth(m, app.month) && (!filter.acc || m.acc === filter.acc || m.to === filter.acc)
  && (!filter.cat || m.cat === filter.cat || app.S.cat[m.cat]?.macro === filter.cat)
  && (!filter.text || [m.note, m.trip, catName(m.cat)].join(' ').toLowerCase().includes(filter.text));

const list = () => {
  const found = newestFirst(app.S.moves.filter(matches)), spent = found.reduce((s, m) => s + mine(m), 0);
  let day = '';
  const rows = found.map(m => {
    const head = m.day === day ? '' : `<small>${weekday(m.day).slice(0, 3)}</small><b>${+m.day.slice(8)}</b>`;
    day = m.day;
    return moveRow(m, 'column', head);
  });
  return `<p class="summary"><b>${eur(spent)}</b> di spese, ${found.length} ${found.length === 1 ? 'movimento' : 'movimenti'}</p>${rows.join('') || '<p class="empty">Nessun movimento.</p>'}`;
};

export const moves = () => {
  const S = app.S, opt = (v, t, now) => `<option value="${esc(v)}" ${v === now ? 'selected' : ''}>${esc(t)}</option>`;
  return `<div class="top"><h1>Movimenti</h1>${monthPicker('moves-month')}</div>
  <section class="pad"><label class="search">${icon('search', 21)}<input type="search" id="find" placeholder="Cerca una spesa" aria-label="Cerca una spesa" value="${esc(filter.text)}"></label>
  <div class="filters"><label class="pick"><select id="find-acc" aria-label="Filtra per conto">${opt('', 'Tutti i conti', filter.acc)}${S.accounts.map(a => opt(a.id, a.name, filter.acc)).join('')}</select>${icon('down', 15, 2.4)}</label>
  <label class="pick"><select id="find-cat" aria-label="Filtra per categoria">${opt('', 'Tutte le categorie', filter.cat)}${MACROS.map(g => `<optgroup label="${g}">${opt(g, `Tutte: ${g}`, filter.cat)}${S.categories.filter(c => c.macro === g).map(c => opt(c.id, c.name, filter.cat)).join('')}</optgroup>`).join('')}</select>${icon('down', 15, 2.4)}</label></div>
  <div id="found">${list()}</div></section>`;
};
export const wireMoves = () => {
  const update = () => { Object.assign(filter, { text: $('find').value.trim().toLowerCase(), acc: $('find-acc').value, cat: $('find-cat').value }); $('found').innerHTML = list(); };
  $('find').oninput = $('find-acc').onchange = $('find-cat').onchange = update;
};
