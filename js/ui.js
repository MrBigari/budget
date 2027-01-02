// Pezzi di interfaccia usati da più schermate: avvisi, finestre, righe, salvataggio con "Annulla".
import { $, esc, eur, signed, toInput, parse, BAD_AMOUNT, nearDate, monthName, yearOf } from './util.js?v=7';
import { icon, catIcon, COLORS } from './icons.js?v=7';
import { app, accName, shortName } from './data.js?v=7';
import { write, unsent, stateOf } from './sync.js?v=7';
import { mine, done, accLabel, newestFirst, firstMonth, lastMonth } from './calc.js?v=7';

// ----- Ridisegno: app.js registra qui la funzione che aggiorna la schermata aperta -----
let draw = () => {};
export const onDraw = f => (draw = f);
export const redraw = () => draw();

// ----- Ridisegnare senza disturbare chi sta toccando -----
let keyboard = false;
const mode = on => { keyboard = on; document.documentElement.classList.toggle('keys', on); };
addEventListener('keydown', e => { if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) mode(true); }, true);
addEventListener('pointerdown', () => mode(false), true);
/** Dopo un ridisegno rimette il fuoco, ma solo a chi usa la tastiera: su iPhone riaprirebbe i menu */
export const refocus = selector => { if (keyboard) document.querySelector(selector)?.focus(); };
/**
 * Ridisegna un contenitore lasciando al suo posto la riga con il comando appena usato.
 * Se quel menu venisse sostituito mentre si chiude, iOS lo riaprirebbe o mostrerebbe un riquadro nero.
 */
export const patch = (box, html, id) => {
  const next = document.createElement('div'), rowOf = root => [...root.children].find(x => x.querySelector(`#${id}`));
  next.innerHTML = html;
  const kept = rowOf(box), slot = rowOf(next);
  if (!kept || !slot) { box.replaceChildren(...next.childNodes); return; }
  const fresh = slot.querySelectorAll('[data-text]');
  kept.querySelectorAll('[data-text]').forEach((x, i) => { if (fresh[i]) x.textContent = fresh[i].textContent; });
  const all = [...next.childNodes], at = all.indexOf(slot);
  while (kept.previousSibling) kept.previousSibling.remove();
  while (kept.nextSibling) kept.nextSibling.remove();
  kept.before(...all.slice(0, at));
  kept.after(...all.slice(at + 1));
};

// ----- Avviso in basso, con "Annulla" -----
let timer, undo = null;
const hideToast = () => { $('toast').hidden = true; if ($('toast').matches(':popover-open')) $('toast').hidePopover(); };
/** C'è un avviso con "Annulla" ancora aperto */
export const canUndo = () => !$('toast').hidden && !!undo;
export const toast = (text, steps) => {
  clearTimeout(timer);
  undo = steps || null;
  $('toast').firstElementChild.textContent = text;
  $('toast').lastElementChild.hidden = !undo;
  hideToast();
  $('toast').hidden = false;
  $('toast').showPopover?.();          // sopra anche alle finestre aperte
  timer = setTimeout(hideToast, 7000);
};
export const save = async (text, steps, back) => {
  const error = await write(steps);
  redraw();
  if (!error) toast(unsent().length ? `${text}. Lo invio appena torna la rete` : text, back);
  return error;
};
/** Come save, ma mostra l'errore nell'avviso: per i tocchi fuori dalle finestre */
export const quick = async (...args) => { const e = await save(...args); if (e) toast(e); };
$('toast').lastElementChild.onclick = () => { const steps = undo; undo = null; hideToast(); if (steps) quick('Annullato', steps); };

// ----- Finestra semplice -----
let submit = null;
export const sheet = (title, html, onSave) => {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = html;
  $('sheet-body').oninput = null;
  submit = onSave || null;
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
};
export const closeSheet = () => $('sheet').close();
export const sheetError = text => { const x = $('sheet-error'); if (x) x.textContent = text; };
$('sheet-form').addEventListener('input', () => sheetError(''));
$('sheet-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!submit) return;
  const buttons = $('sheet-form').querySelectorAll('button');
  buttons.forEach(b => (b.disabled = true));
  const error = await submit();
  buttons.forEach(b => (b.disabled = false));
  if (error) sheetError(error); else if (error === '') closeSheet();
});
const ERROR = '<p class="error" id="sheet-error" role="alert"></p>';
export const PRIMARY = text => `${ERROR}<button class="primary">${text}</button>`;
export const field = (id, label, value, extra = '') => `<div><label class="label" for="${id}">${label}</label><input class="input" id="${id}" autocomplete="off" value="${esc(value)}" ${extra}></div>`;
/** sign: l'importo può essere negativo, quindi serve la tastiera completa */
export const moneyField = (id, label, cents, sign) => field(id, label, cents === '' || cents === null ? '' : toInput(cents), sign ? '' : 'inputmode="decimal"');
export const select = (id, options, value) => `<select class="input" id="${id}">${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
export const selectField = (id, label, options, value) => `<div><label class="label" for="${id}">${label}</label>${select(id, options, value)}</div>`;
export const toggle = (id, label, on) => `<label class="switch-row"><span>${label}</span><input class="switch" type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
/** Una cifra sola */
export const askAmount = (title, intro, label, cents, onSave) => sheet(title, `${intro}${moneyField('value', label, cents || '')}${PRIMARY('Salva')}`, () => {
  const a = parse($('value').value || '0');
  return a >= 0 ? onSave(a) : BAD_AMOUNT;
});

// ----- Mese in alto -----
export const monthPicker = id => {
  const list = [];
  for (let k = Math.max(lastMonth(), app.month); k >= Math.min(firstMonth(), app.month); k--) list.push(`<option value="${k}" ${k === app.month ? 'selected' : ''}>${monthName(k)} ${yearOf(k)}</option>`);
  return `<label class="month"><span data-text>${monthName(app.month)}${yearOf(app.month) === new Date().getFullYear() ? '' : ` ${yearOf(app.month)}`}</span>${icon('down', 16, 2.5)}<select id="${id}" data-month aria-label="Scegli il mese">${list.join('')}</select></label>`;
};

// ----- Righe dei movimenti -----
export const valueTitle = m => (app.S.acc[m.acc]?.kind === 'inv' ? 'Aggiornamento di valore' : 'Correzione del saldo');
const OTHER = { tr: 'move', rb: 'two', val: 'grow' };
const describe = m => {
  const route = `Da ${accName(m.acc)} a ${accName(m.to)}`;
  if (m.type === 'tr') return { title: m.note || 'Spostamento', sub: route, value: eur(m.amount) };
  if (m.type === 'inv') return { title: m.note || shortName(m.cat), sub: route, value: eur(m.amount) };
  if (m.type === 'rb') return { title: 'Rimborso spese in due', sub: accName(m.acc), value: signed(m.amount) };
  if (m.type === 'val') return { title: valueTitle(m), sub: accName(m.acc), value: signed(m.amount) };
  const extra = [(m.note || m.trip) && m.note !== shortName(m.cat) ? shortName(m.cat) : '', accLabel(m), m.emergency ? 'emergenza' : '', m.months ? `in ${m.months} stipendi` : '', m.rule ? 'si ripete' : ''];
  return { title: m.note || m.trip || shortName(m.cat), sub: extra.filter(Boolean).join(', '), value: (m.type === 'in' ? '+' : '') + eur(m.amount), shared: m.type === 'out' && (m.pct < 100 || m.by === 'lei') ? mine(m) : null };
};
const look = m => (OTHER[m.type] ? `<span class="ci" style="color:${COLORS.need}">${icon(OTHER[m.type], 25)}</span>` : catIcon(m.cat));
/** date: 'near' mette la data sotto al titolo, 'column' la mette a sinistra */
export const moveRow = (m, date = 'near', head = '') => {
  const d = describe(m);
  return `<button type="button" class="row" data-edit="${m.id}">${date === 'column' ? `<span class="when">${head}</span>` : ''}${look(m)}<span class="grow"><b>${esc(d.title)}</b><small>${date === 'near' ? `${nearDate(m.day)}, ` : ''}${esc(d.sub)}${done(m) ? '' : ', in programma'}${stateOf(m.id) ? `, <em>${stateOf(m.id)}</em>` : ''}</small></span><span class="amount${m.type === 'in' ? ' plus' : ''}">${d.value}${d.shared === null || d.shared === undefined ? '' : `<small>tua parte ${eur(d.shared)}</small>`}</span></button>`;
};
export const recentRows = (list, n) => newestFirst(list).slice(0, n).map(m => moveRow(m)).join('');
export const bar = (value, max, color) => `<span class="bar"><i style="width:${max > 0 ? Math.max(0, Math.min(100, value / max * 100)).toFixed(1) : 0}%;background:${color}"></i></span>`;
