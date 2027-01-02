// Aggiungere o modificare un movimento: prima la categoria, poi l'importo.
import { $, esc, eur, parse, toInput, today, monthOf, nextDue, nearDate, longDate, MIN_DATE, MAX_DATE } from './util.js?v=7';
import { icon, catIcon } from './icons.js?v=7';
import { app, toDb, ofKind, macro, shortName, catName, visible, accName } from './data.js?v=7';
import { favourites, accountFor, one, roleOf } from './calc.js?v=7';
import { save, select, toggle, patch, toast } from './ui.js?v=7';
import { settle } from './payments.js?v=7';

let e = null;                 // il movimento che si sta scrivendo
let afterRule = () => {};     // dopo una nuova spesa fissa si rileggono i dati: potrebbero esserci scadenze già passate
export const onNewRule = f => (afterRule = f);

const isInv = () => e.type === 'out' && macro(e.cat) === 'Investimenti';
const cents = () => Math.max(0, parse(e.amount || '0') || 0);
const byKeyboard = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/** m = movimento da modificare, pay = pagamento Apple Pay da confermare */
export const openEntry = (m, pay) => {
  const shared = m?.type === 'out' && (m.pct < 100 || m.by === 'lei');
  e = m
    ? { was: m, id: m.id, type: m.type === 'inv' ? 'out' : m.type, step: 2, cat: m.cat, amount: toInput(m.amount), acc: m.acc, to: m.to, day: m.day, note: m.note || '', trip: m.trip || '', shared, by: m.by || 'me', pct: shared ? m.pct : 50, kind: m.emergency ? 'e' : m.months ? 'r' : 'n', months: m.months || 4, repeat: false }
    : { was: null, id: crypto.randomUUID(), type: 'out', step: 1, cat: null, amount: '', acc: null, to: null, day: today(), note: '', trip: '', shared: false, by: 'me', pct: 50, kind: 'n', months: 4, repeat: false };
  e.ruleId = crypto.randomUUID();
  if (pay) Object.assign(e, { pay, id: pay.id, step: pay.cat ? 2 : 1, cat: pay.cat, acc: pay.acc, day: pay.day, note: pay.note, amount: pay.amount ? toInput(pay.amount) : '' });
  draw();
  if (!$('full').open) { $('full').showModal(); fit(); }       // la larghezza della cifra si misura solo a finestra aperta
};

// ----- Passo 1: la categoria -----
const TABS = [['out', 'Uscita'], ['in', 'Entrata'], ['tr', 'Sposta soldi']];
const tile = c => `<button type="button" data-choose="${c.id}">${catIcon(c.id, 27)}<span>${esc(shortName(c.id))}</span></button>`;
const DISCARD = '<button type="button" class="link bad" data-discard>Scarta</button>';
const stepOne = () => {
  const cats = visible(app.S.categories, e.cat), of = g => cats.filter(c => c.macro === g), top = favourites(6);
  const others = [...of('Stile di vita'), ...of('Necessarie')].filter(c => !top.includes(c.id) && (c.id !== 'nt' || e.cat === 'nt'));
  const body = e.type === 'in' ? `<div class="tiles">${of('Entrate').map(tile).join('')}</div>`
    : `<h3>Le tue più usate</h3><div class="tiles">${top.map(id => tile(app.S.cat[id])).join('')}</div><h3>Tutte le altre</h3><div class="tiles slim">${others.map(tile).join('')}</div>${of('Investimenti').length ? `<h3>Metti da parte</h3><div class="tiles slim">${of('Investimenti').map(tile).join('')}</div>` : ''}`;
  return `<div class="top"><h1 id="full-title">${e.type === 'in' ? 'Cosa hai ricevuto?' : 'Cosa hai pagato?'}</h1><button type="button" class="plain-icon" data-close aria-label="Chiudi">${icon('close', 26)}</button></div>${e.pay ? `<div class="pay-about"><span class="grow"><b>${esc(e.pay.title)}</b><small>${nearDate(e.pay.day)}${e.pay.amount ? `, ${eur(e.pay.amount)}` : e.pay.text ? `, ${esc(e.pay.text)}` : ''}</small></span>${DISCARD}</div>` : ''}
  <div class="tabs" role="group" aria-label="Tipo di movimento">${TABS.map(([v, t]) => `<button type="button" data-type="${v}" aria-pressed="${v === e.type}">${t}</button>`).join('')}</div><div class="choose">${body}</div>`;
};

// ----- Passo 2: importo e dettagli -----
const line = (label, control, id) => `<div class="detail-row"><label ${id ? `for="${id}"` : ''}>${label}</label>${control}</div>`;
const accounts = (id, list, now) => `<span class="value">${select(id, list.map(a => [a.id, a.name]), now)}${icon('down', 15, 2.4)}</span>`;
const details = () => {
  const S = app.S, conti = visible(ofKind('conto'), e.acc).filter(a => a.id !== 'storico' || e.acc === 'storico'), inv = isInv(), out = e.type === 'out' && !inv, lei = out && e.shared && e.by === 'lei', part = Math.round(cents() * e.pct / 100);
  const from = e.cat === 'ipen' ? [{ id: 'busta', name: 'Busta paga' }, ...conti] : conti, canKind = out && !lei && e.cat !== 'viaggi' && !e.repeat, canRates = roleOf(e.acc) === 'liq';
  if (!canRates && e.kind === 'r') e.kind = 'n';
  const kind = canKind ? e.kind : 'n', rows = [];
  if (!lei) rows.push(line({ out: inv ? 'Da' : 'Pagato con', in: 'Su', tr: 'Da' }[e.type], accounts('e-acc', from, e.acc), 'e-acc'));
  if (inv || e.type === 'tr') rows.push(line('A', accounts('e-to', visible(inv ? S.accounts.filter(a => a.id !== 'storico') : conti, e.to), e.to), 'e-to'));
  rows.push(line('Quando', `<span class="value date"><span data-text>${nearDate(e.day)}</span>${icon('down', 15, 2.4)}<input type="date" id="e-day" value="${e.day}" min="${MIN_DATE}" max="${MAX_DATE}"></span>`, 'e-day'));
  if (out && e.cat === 'viaggi') rows.push(line('Viaggio', `<input class="inline" id="e-trip" maxlength="80" list="e-trips" autocomplete="off" placeholder="Per esempio Lisbona" value="${esc(e.trip)}"><datalist id="e-trips">${[...new Set(S.moves.map(x => x.trip).filter(Boolean))].map(t => `<option value="${esc(t)}">`).join('')}</datalist>`, 'e-trip'));
  if (out) rows.push(toggle('e-shared', 'Spesa in due', e.shared));
  if (out && e.shared) rows.push(`<div class="extra"><div class="segments" role="group" aria-label="Chi ha pagato"><button type="button" data-by="me" aria-pressed="${e.by === 'me'}">Ho pagato io</button><button type="button" data-by="lei" aria-pressed="${e.by === 'lei'}">Ha pagato lei</button></div><label class="label" for="e-pct">La mia parte: <span id="e-pct-text">${e.pct}%, ${eur(part)}</span></label><input type="range" id="e-pct" min="0" max="100" step="5" value="${e.pct}"></div>`);
  if (canKind) rows.push(line('Tipo di spesa', `<span class="value">${select('e-kind', [['n', 'Normale'], ['e', 'Emergenza'], ...(canRates ? [['r', 'A rate']] : [])], kind)}${icon('down', 15, 2.4)}</span>`, 'e-kind'));
  if (kind === 'r') rows.push(`<div class="extra"><label class="label" for="e-months">In quanti stipendi: <span id="e-months-text">${e.months}, ${eur((e.shared ? part : cents()) / e.months)} l'uno</span></label><input type="range" id="e-months" min="2" max="24" value="${e.months}"></div>`);
  if (e.type === 'out' && !e.was && !(out && e.shared) && e.cat !== 'viaggi' && kind === 'n') rows.push(toggle('e-repeat', 'Si ripete ogni mese', e.repeat));
  rows.push(line('Nota', `<input class="inline" id="e-note" maxlength="200" autocomplete="off" placeholder="Aggiungi" value="${esc(e.note)}">`, 'e-note'));
  const hints = [];
  if (e.pay && !e.pay.amount) hints.push(e.pay.text ? `L'iPhone ha mandato "${esc(e.pay.text)}": scrivi quanto hai pagato in euro.` : 'L\'importo non è arrivato: scrivilo tu.');
  if (inv) hints.push('Non conta come spesa: sposta soldi tra i tuoi conti.');
  if (kind === 'e') hints.push(roleOf(e.acc) === 'liq' && one('fund') ? `Resta fuori dal limite. Alla chiusura del mese la copre ${accName(one('fund'))}, e dal mese dopo rimetti i soldi nel fondo.` : 'Resta fuori dal limite del mese.');
  if (kind === 'r') hints.push('Resta fuori dal limite del mese.');
  if (e.day > today()) hints.push(`In programma: entra nei saldi il ${longDate(e.day)}.`);
  if (e.day <= S.from) hints.push(`Fino al ${longDate(S.from)} è storico: entra nelle statistiche, non cambia i saldi.`);
  return rows.join('') + (hints.length ? `<p class="note">${hints.join(' ')}</p>` : '');
};
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'];
const stepTwo = () => `<div class="top entry-top"><button type="button" class="plain-icon" data-back aria-label="Cambia categoria o tipo">${icon('left', 26)}</button><h1 id="full-title">${e.type === 'tr' ? `<span class="ci">${icon('move', 25)}</span>Sposta soldi` : `${catIcon(e.cat, 26)}${esc(catName(e.cat))}`}</h1>${e.was ? '<button type="button" class="link bad" data-delete>Elimina</button>' : e.pay ? DISCARD : `<button type="button" class="plain-icon" data-close aria-label="Chiudi">${icon('close', 26)}</button>`}</div>
  <div class="amount-box"><input id="amount" ${byKeyboard() ? 'inputmode="decimal"' : 'inputmode="none"'} autocomplete="off" placeholder="0" aria-label="Importo in euro" value="${esc(e.amount)}"><span aria-hidden="true">€</span><i id="amount-size" aria-hidden="true"></i></div>
  <p class="error pad" id="entry-error" role="alert"></p><div class="details" id="details">${details()}</div>
  <div class="pad-keys">${KEYS.map(k => `<button type="button" data-key="${k}" aria-label="${k === 'del' ? 'Cancella' : k === ',' ? 'Virgola' : k}">${k === 'del' ? icon('erase', 26) : k}</button>`).join('')}</div>
  <div class="save-bar"><button class="primary" id="entry-save">${saveLabel()}</button></div>`;
const saveLabel = () => (cents() ? `Salva ${eur(cents())}` : 'Salva');

const draw = () => {
  $('full-body').className = `step-${e.step}`;
  $('full-body').innerHTML = e.step === 1 ? stepOne() : stepTwo();
  $('full').scrollTop = 0;
  fit();
  if (e.step === 2 && byKeyboard() && !e.was) $('amount').focus();
};
const redrawDetails = id => { if (id) patch($('details'), details(), id); else $('details').innerHTML = details(); };
/** Il campo è largo quanto la cifra, così il simbolo dell'euro le sta accanto */
const fit = () => {
  const a = $('amount');
  if (!a) return;
  a.parentElement.classList.toggle('long', a.value.length > 6);
  $('amount-size').textContent = a.value || '0';
  a.style.width = `${$('amount-size').offsetWidth + 4}px`;
};
const typed = () => { $('entry-error').textContent = ''; $('entry-save').textContent = saveLabel(); fit(); if (e.shared || e.kind === 'r') { const part = Math.round(cents() * e.pct / 100); if ($('e-pct-text')) $('e-pct-text').textContent = `${e.pct}%, ${eur(part)}`; if ($('e-months-text')) $('e-months-text').textContent = `${e.months}, ${eur((e.shared ? part : cents()) / e.months)} l'uno`; } };

const defaults = () => {
  if (e.type === 'tr') { e.cat = null; e.acc = one('main') || ofKind('conto')[0]?.id; e.to = one('liq') || 'cash'; }
  else if (e.type === 'in') e.acc ||= one('main') || ofKind('conto')[0]?.id;
  else if (isInv()) { e.acc = e.cat === 'ipen' ? 'busta' : one('main') || one('liq'); e.to = app.S.cat[e.cat].dest_account || app.S.goalAcc; }
  else e.acc = e.pay ? e.pay.acc : accountFor(e.cat);
};
const press = k => {
  let a = e.amount;
  if (k === 'del') a = a.slice(0, -1);
  else if (k === ',') a = a.includes(',') ? a : `${a || '0'},`;
  else if (!/,\d\d$/.test(a) && a.replace(/\D/g, '').length < 8) a = a === '0' ? k : a + k;
  e.amount = $('amount').value = a;
  typed();
};
const fail = text => { $('entry-error').textContent = text; if (byKeyboard()) $('amount').focus(); };

const store = async () => {
  const inv = isInv(), type = inv ? 'inv' : e.type, amount = parse(e.amount || '0'), out = type === 'out', shared = out && e.shared, by = shared ? e.by : 'me', was = e.was;
  if (!(amount > 0)) return fail('Scrivi un importo, per esempio 12,50');
  if ((type === 'tr' || inv) && e.acc === e.to) return fail('Scegli due conti diversi');
  if (!e.day || e.day < MIN_DATE || e.day > MAX_DATE) return fail('Scegli una data tra il 2020 e il 2035');
  const m = { id: e.id, day: e.day, type, amount, note: e.note.trim(), rule: was?.rule, closing: was?.closing, settles: was?.settles, shop: was?.shop || e.pay?.shop };
  if (type !== 'tr') m.cat = e.cat;
  if (by === 'me') m.acc = e.acc;
  if (type === 'tr' || inv) m.to = e.to;
  const repeat = !was && !shared && (out || inv) && e.cat !== 'viaggi' && e.repeat;
  if (out) {
    m.by = by; m.pct = shared ? e.pct : 100;
    if (e.cat === 'viaggi') m.trip = e.trip.trim();
    else if (by === 'me' && !repeat) { m.emergency = e.kind === 'e'; if (e.kind === 'r') m.months = e.months; }
  }
  const steps = [], back = [['del', 'movements', { id: e.id }]];
  if (repeat) {
    m.rule = e.ruleId;
    const row = toDb(m), day = +e.day.slice(8);
    steps.push(['put', 'recurring', [{ id: e.ruleId, type, amount_cents: amount, account: row.account, to_account: row.to_account, from_payroll: row.from_payroll, category: m.cat, note: row.note, day_of_month: day, next_day: nextDue(day, e.day < app.S.from ? app.S.from : e.day), active: true }]]);
    back.push(['del', 'recurring', { id: e.ruleId }]);
  }
  steps.push(['put', 'movements', [toDb(m)]]);
  if (e.pay) { const s = settle(e.pay); steps.push(...s.steps); back.push(...s.back); }
  $('entry-save').disabled = true;
  app.month = monthOf(e.day);
  const error = await save(was ? 'Movimento aggiornato' : e.day > today() ? 'Movimento programmato' : 'Salvato', steps, was ? [['put', 'movements', [toDb(was)]]] : back);
  if (error) { $('entry-save').disabled = false; return fail(error); }
  $('full').close();
  if (repeat) afterRule();
};

/** Tocchi e scritture dentro la finestra. Restituisce true se li ha gestiti */
export const entryClick = async b => {
  if (!e) return false;
  const d = b.dataset;
  if (d.type) { e.type = d.type; e.cat = e.acc = e.to = null; if (d.type === 'tr') { defaults(); e.step = 2; } draw(); }
  else if (d.choose) { if (d.choose !== e.cat) { e.cat = d.choose; defaults(); } e.step = 2; draw(); }
  else if ('back' in d) { e.step = 1; if (e.type === 'tr') { e.type = 'out'; e.acc = e.to = null; } draw(); }
  else if (d.key) press(d.key);
  else if (d.by) { e.by = d.by; redrawDetails(); }
  else if ('discard' in d) { const s = settle(e.pay); b.disabled = true; const error = await save('Pagamento scartato', s.steps, s.back); if (error) { b.disabled = false; toast(error); } else $('full').close(); }
  else if ('delete' in d) { b.disabled = true; const error = await save('Movimento eliminato', [['del', 'movements', { id: e.id }]], [['put', 'movements', [toDb(e.was)]]]); if (error) { b.disabled = false; fail(error); } else $('full').close(); }
  else return false;
  return true;
};
export const entryInput = t => {
  if (!e) return;
  if (t.id === 'amount') { e.amount = t.value; typed(); }
  else if (t.id === 'e-note') e.note = t.value;
  else if (t.id === 'e-trip') e.trip = t.value;
  else if (t.id === 'e-pct') { e.pct = +t.value; typed(); }
  else if (t.id === 'e-months') { e.months = +t.value; typed(); }
};
export const entryChange = t => {
  if (!e) return;
  const set = { 'e-acc': 'acc', 'e-to': 'to', 'e-day': 'day', 'e-kind': 'kind' }[t.id], flag = { 'e-shared': 'shared', 'e-repeat': 'repeat' }[t.id];
  if (set) e[set] = t.value || e[set]; else if (flag) e[flag] = t.checked; else return;
  redrawDetails(t.id);
};
export const entrySubmit = () => e && e.step === 2 && store();
export const entryClosed = () => (e = null);
export const entryOpen = () => !!e;
