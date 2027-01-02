// Impostazioni: regole, spese fisse, categorie, conti.
import { $, esc, eur, eur0, parse, thisMonth, firstOf, monthOf, monthName, lower, yearOf, longDate, nextDue, today, BAD_AMOUNT } from './util.js?v=7';
import { icon, catIcon } from './icons.js?v=7';
import { app, strip, FIXED, catName, accName } from './data.js?v=7';
import { limit, tripQuota, withRole, names, closingOf, ruleLabel } from './calc.js?v=7';
import { sheet, closeSheet, save, quick, redraw, toast, askAmount, field, moneyField, selectField, toggle, PRIMARY, sheetError } from './ui.js?v=7';
import { write, flush, unsent } from './sync.js?v=7';
import { openSetup } from './setup.js?v=7';
import { exportExcel } from './excel.js?v=7';
import { openLastClosing } from './closing.js?v=7';
import { openCopy, copyLabel } from './backup.js?v=7';
import { openPay, payLabel } from './payments.js?v=7';

const item = (id, name, value = '') => `<button type="button" class="setting" data-set="${id}"><span>${name}</span><small>${value}</small>${icon('right', 18, 2.2)}</button>`;
export const settings = () => {
  const S = app.S, now = thisMonth(), daily = names(withRole('liq')), main = names(withRole('main')), count = S.rules.filter(r => r.active).length;
  const last = closingOf(now - 1);
  return `<div class="top"><h1>Impostazioni</h1><button type="button" class="plain-icon" data-go="home" aria-label="Torna alla home">${icon('close', 26)}</button></div>
  <section class="pad settings"><h2>Le tue regole</h2>${item('limit', 'Limite stile di vita', limit(now) ? eur0(limit(now)) : 'Nessuno')}${item('target', `Da tenere su ${esc(daily)}`, eur0(S.target))}${item('quota', 'Quota viaggi', `${eur0(tripQuota(now))} al mese`)}${item('fund', 'Fondo emergenza', eur0(S.fund))}${item('goal', 'Obiettivo casa', S.goal ? eur0(S.goal) : 'Da impostare')}${item('keep', `Da lasciare su ${esc(main)}`, eur0(S.keep))}</section>
  <section class="pad"><h2>Liste</h2>${item('rules', 'Spese fisse', count || 'Nessuna')}${item('categories', 'Categorie', S.categories.filter(c => !c.hidden).length)}${item('accounts', 'Conti', S.accounts.filter(a => !a.hidden).length)}${item('setup', 'Saldi di partenza', longDate(S.from))}</section>
  <section class="pad"><h2>Dati</h2>${last ? item('last-closing', `Chiusura di ${lower(now - 1)}`, 'Fatta') : ''}${item('pay', 'Pagamenti Apple Pay', payLabel())}${item('copy', 'Copia di sicurezza', copyLabel())}${item('excel', 'Scarica Excel')}${item('logout', 'Esci')}</section>`;
};

// ----- Cifre che valgono da un mese in poi: limite e quota viaggi -----
const stepped = ({ title, intro, label, table, rows, current, row }) => {
  const now = thisMonth(), future = rows.filter(r => r.from_month > firstOf(now)).sort((a, b) => (a.from_month < b.from_month ? -1 : 1)), name = k => `${monthName(k)} ${yearOf(k)}`;
  sheet(title, `<p>${intro}</p>${moneyField('value', label, current(now) || '')}${selectField('from', 'Da quale mese?', Array.from({ length: 13 }, (_, i) => [now + i, i ? name(now + i) : `${name(now)}, adesso`]), now)}<p class="note">I mesi prima non cambiano.</p>
  ${future.length ? `<div><h3>Già previsti</h3>${future.map(r => `<div class="line"><span>Da ${lower(monthOf(r.from_month))} ${r.from_month.slice(0, 4)}: <b>${eur0(+r.amount_cents)}</b></span><button type="button" class="link" data-drop="${r.from_month}">Togli</button></div>`).join('')}</div>` : ''}${PRIMARY('Salva')}`, () => {
    const a = parse($('value').value || '0'), from = firstOf(+$('from').value), old = rows.find(r => r.from_month === from);
    if (!(a >= 0)) return BAD_AMOUNT;
    return save(`${title}: ${eur0(a)}${from > firstOf(now) ? ` da ${lower(monthOf(from))}` : ''}`, [['put', table, [row(from, a)]]], old ? [['put', table, [row(from, +old.amount_cents)]]] : [['del', table, strip(Object.fromEntries(Object.entries(row(from, 0)).filter(([k]) => k !== 'amount_cents')))]]);
  });
  $('sheet-body').querySelectorAll('[data-drop]').forEach(b => (b.onclick = async () => {
    const old = rows.find(r => r.from_month === b.dataset.drop), { amount_cents, ...k } = row(old.from_month, 0);
    closeSheet();
    await quick('Tolto', [['del', table, k]], [['put', table, [row(old.from_month, +old.amount_cents)]]]);
  }));
};
const openLimit = () => stepped({ title: 'Limite stile di vita', intro: 'Quanto vuoi spendere al massimo ogni mese, senza contare viaggi, emergenze e spese a rate.', label: 'Limite al mese', table: 'limits', rows: app.rows.limits, current: limit, row: (from_month, amount_cents) => ({ from_month, amount_cents }) });
export const openQuota = () => stepped({ title: 'Quota viaggi', intro: 'Quanto metti da parte ogni mese. Non è una spesa finché non paghi qualcosa.', label: 'Quota al mese', table: 'budgets', rows: app.rows.budgets.filter(b => b.category === 'viaggi'), current: tripQuota, row: (from_month, amount_cents) => ({ category: 'viaggi', from_month, amount_cents }) });

const setting = (column, text) => a => save(text, [['put', 'settings', [{ user_id: app.uid, [column]: a }]]], [['put', 'settings', [{ user_id: app.uid, [column]: app.rows.settings[0][column] }]]]);
export const openGoal = () => {
  const old = app.rows.settings[0];
  sheet('Obiettivo casa', `${moneyField('value', 'Quanto vuoi mettere da parte?', app.S.goal || '')}${selectField('goal-acc', 'Su quale conto?', app.S.accounts.filter(a => a.id !== 'storico').map(a => [a.id, a.name]), app.S.goalAcc)}${PRIMARY('Salva')}`, () => {
    const a = parse($('value').value || '0');
    return a >= 0 ? save('Obiettivo aggiornato', [['put', 'settings', [{ user_id: app.uid, goal_cents: a, goal_account: $('goal-acc').value }]]], [['put', 'settings', [{ user_id: app.uid, goal_cents: old.goal_cents, goal_account: old.goal_account }]]]) : BAD_AMOUNT;
  });
};

// ----- Spese fisse -----
const openRules = () => {
  const list = app.S.rules;
  sheet('Spese fisse', `<p class="note">Si registrano da sole alla scadenza, quando apri l'app. Per aggiungerne una, attiva "Si ripete ogni mese" mentre inserisci la spesa.</p><div>${list.map(r => `<div class="rule"><button type="button" class="row" data-rule="${r.id}">${catIcon(r.category)}<span class="grow"><b>${esc(ruleLabel(r))}</b><small>${r.active ? `Prossima: ${longDate(r.next_day)}` : 'Sospesa'}, ${esc(accName(r.from_payroll ? 'busta' : r.account))}</small></span><span class="amount">${eur(+r.amount_cents)}</span></button><input class="switch" type="checkbox" data-rule-on="${r.id}" ${r.active ? 'checked' : ''} aria-label="${esc(ruleLabel(r))} attiva"></div>`).join('') || '<p class="empty">Ancora nessuna.</p>'}</div>`, null);
};
const openRule = id => {
  const r = app.S.rules.find(x => x.id === id);
  sheet(ruleLabel(r), `<p>${esc(catName(r.category))}, il ${r.day_of_month} di ogni mese.</p>${moneyField('value', 'Importo da ora in poi', +r.amount_cents)}<p class="note">Le spese già registrate restano.</p>${PRIMARY('Salva')}<button type="button" class="danger" id="rule-delete">Elimina la spesa fissa</button>`, async () => {
    const a = parse($('value').value);
    return a > 0 ? back(await save('Spesa fissa aggiornata', [['put', 'recurring', [{ ...r, amount_cents: a }]]], [['put', 'recurring', [r]]]), openRules) : BAD_AMOUNT;
  });
  $('rule-delete').onclick = async () => { const error = await save('Spesa fissa eliminata', [['del', 'recurring', { id }]]); if (error) sheetError(error); else openRules(); };
};
export const switchRule = async input => {
  const r = app.S.rules.find(x => x.id === input.dataset.ruleOn), on = input.checked;
  // quando la riattivi, riparte dalla prossima scadenza e non recupera i mesi sospesi
  const error = await write([['put', 'recurring', [{ ...r, active: on, ...(on && r.next_day <= today() ? { next_day: nextDue(r.day_of_month, today()) } : {}) }]]]);
  redraw();
  toast(error || (on ? 'Spesa fissa riattivata' : 'Spesa fissa sospesa'));
  openRules();
};
/** Dopo il salvataggio torna all'elenco invece di chiudere la finestra */
const back = (error, list) => { if (error) return error; setTimeout(list, 0); return undefined; };

// ----- Categorie e conti -----
const USES = { main: 'stipendio', liq: 'spese di tutti i giorni', travel: 'viaggi', fund: 'fondo emergenza', card: 'addebito il mese dopo' };
const badName = n => (!n ? 'Scrivi un nome' : n.length > 60 ? 'Il nome può avere al massimo 60 caratteri' : /[<>*?~"]/.test(n) || /^[=+@-]/.test(n) ? 'Nel nome non usare < > * ? ~ " e non iniziare con = + @ -' : '');
const newId = () => `x${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
const used = (table, id) => {
  const t = app.rows;
  return table === 'categories' ? t.movements.some(m => m.category === id) || t.recurring.some(x => x.category === id) || t.budgets.some(b => b.category === id)
    : t.movements.some(m => m.account === id || m.to_account === id) || t.recurring.some(x => x.account === id || x.to_account === id) || t.categories.some(c => c.dest_account === id) || app.S.goalAcc === id || +app.S.acc[id].opening_cents !== 0;
};
/** Rimette in ordine il gruppo e restituisce solo le righe cambiate */
const place = (list, row, at) => {
  const o = list.filter(x => x.id !== row.id);
  o.splice(at, 0, row);
  return o.map((x, i) => ({ ...x, sort: (i + 1) * 10 })).filter(x => x.id === row.id || list.find(y => y.id === x.id)?.sort !== x.sort).map(strip);
};
const position = (list, id) => {
  const at = list.findIndex(x => x.id === id), options = list.map((x, i) => [i, i + 1 + (i === at ? ' (attuale)' : '')]);
  if (at < 0) options.push([list.length, `${list.length + 1} (in fondo)`]);
  return selectField('position', 'Posizione', options, at < 0 ? list.length : at);
};
const listRow = (table, x, about, lead = '') => `<button type="button" class="row" data-table="${table}" data-id="${x.id}">${lead}<span class="grow"><b>${esc(x.name)}</b>${about || x.hidden ? `<small>${esc([about, x.hidden ? 'nascosta dalle scelte' : ''].filter(Boolean).join(', '))}</small>` : ''}</span><span class="side">Modifica</span></button>`;
const openCategories = () => sheet('Categorie', ['Necessarie', 'Stile di vita', 'Entrate', 'Investimenti'].map(m => `<div><h3>${m}</h3>${app.S.categories.filter(c => c.macro === m).map(c => listRow('categories', c, c.dest_account ? `su ${accName(c.dest_account)}` : '', catIcon(c.id, 22))).join('')}<button type="button" class="add" data-table="categories" data-new="${m}">Aggiungi a ${m}</button></div>`).join(''), null);
const openAccounts = () => sheet('Conti', [['conto', 'Conti e contanti'], ['inv', 'Investimenti']].map(([k, h]) => `<div><h3>${h}</h3>${app.S.accounts.filter(a => a.kind === k && a.id !== 'storico').map(a => listRow('accounts', a, USES[a.role] || '')).join('')}<button type="button" class="add" data-table="accounts" data-new="${k}">Aggiungi</button></div>`).join(''), null);
const wireDelete = (table, id, text, list) => { const b = $('delete'); if (b) b.onclick = async () => { const old = app.rows[table].find(x => x.id === id), error = await save(text, [['del', table, { id }]], [['put', table, [strip(old)]]]); if (error) sheetError(error); else list(); }; };
const deleteButton = (table, id) => (id && !used(table, id) ? '<button type="button" class="danger" id="delete">Elimina</button>' : '');

const editCategory = (id, macro) => {
  const c = id ? app.S.cat[id] : { id: newId(), name: '', macro, hidden: false, dest_account: null }, fixed = FIXED.includes(c.id), group = m => app.S.categories.filter(x => x.macro === m), movable = id && !fixed && ['Necessarie', 'Stile di vita'].includes(c.macro);
  const note = fixed ? 'Questa voce serve all\'app: puoi rinominarla ma non eliminarla.' : id ? `Se la rinomini cambia anche nei movimenti passati e in Excel.${used('categories', id) ? ' Ha già dei movimenti, quindi puoi nasconderla ma non eliminarla.' : ''}` : '';
  sheet(id ? 'Modifica categoria' : 'Nuova categoria', `<p class="note">${c.macro}</p>${field('name', 'Nome', c.name, 'maxlength="60"')}${movable ? selectField('macro', 'Gruppo', ['Necessarie', 'Stile di vita'].map(x => [x, x]), c.macro) : ''}${c.macro === 'Investimenti' ? selectField('dest', 'Dove vanno i soldi, di solito', app.S.accounts.filter(a => a.id !== 'storico').map(a => [a.id, a.name]), c.dest_account) : ''}${position(group(c.macro), c.id)}${id && !fixed ? toggle('hidden', 'Nascondi dalle scelte', c.hidden) : ''}<p class="note">${note}</p>${PRIMARY('Salva')}${fixed ? '' : deleteButton('categories', id)}`, async () => {
    const name = $('name').value.trim(), m = $('macro')?.value || c.macro, moved = m !== c.macro;
    return badName(name) || back(await save(id ? 'Categoria aggiornata' : 'Categoria aggiunta', [['put', 'categories', place(group(m), { ...strip(c), name, macro: m, dest_account: $('dest')?.value || null, hidden: !!$('hidden')?.checked }, moved ? group(m).length : +$('position').value)]]), openCategories);
  });
  wireDelete('categories', id, 'Categoria eliminata', openCategories);
};
const editAccount = (id, kind) => {
  const a = id ? app.S.acc[id] : { id: newId(), name: '', kind, role: null, hidden: false, opening_cents: 0 }, group = app.S.accounts.filter(x => x.kind === a.kind), card = a.role === 'card', start = longDate(app.S.from);
  sheet(id ? 'Modifica conto' : a.kind === 'inv' ? 'Nuovo investimento' : 'Nuovo conto', `${field('name', 'Nome', a.name, 'maxlength="60"')}${a.kind === 'conto' ? selectField('role', 'A cosa serve', [['', 'Altro'], ['main', 'Stipendio'], ['liq', 'Spese di tutti i giorni'], ['travel', 'Viaggi'], ['fund', 'Fondo emergenza'], ['card', 'Carta con addebito il mese dopo']], a.role || '') : ''}${moneyField('opening', `${card ? 'Da pagare' : 'Saldo'} alla fine del ${start}`, card ? Math.abs(+a.opening_cents) : +a.opening_cents, true)}<p class="note">${card ? 'Quanto dovevi ancora pagare quel giorno per i rifornimenti già fatti.' : id ? 'Cambialo solo se era sbagliato il punto di partenza.' : 'Se il conto è nuovo lascia zero e registra uno spostamento quando ci metti dei soldi.'}</p>${position(group, a.id)}${id ? toggle('hidden', 'Nascondi dalle scelte', a.hidden) : ''}${PRIMARY('Salva')}${deleteButton('accounts', id)}`, async () => {
    const name = $('name').value.trim(), cents = parse($('opening').value || '0'), role = $('role')?.value || null;
    if (badName(name)) return badName(name);
    if (isNaN(cents)) return BAD_AMOUNT;
    if (/^busta paga$/i.test(name)) return 'Questo nome è riservato';
    // stipendio e fondo emergenza possono stare su un conto solo
    const others = ['main', 'fund'].includes(role) ? app.S.accounts.filter(x => x.role === role && x.id !== a.id).map(x => ({ ...strip(x), role: null })) : [];
    return back(await save(id ? 'Conto aggiornato' : 'Conto aggiunto', [...(others.length ? [['put', 'accounts', others]] : []), ['put', 'accounts', place(group.map(x => others.find(y => y.id === x.id) || x), { ...strip(a), name, role, opening_cents: role === 'card' ? -Math.abs(cents) : cents, hidden: !!$('hidden')?.checked }, +$('position').value)]]), openAccounts);
  });
  wireDelete('accounts', id, 'Conto eliminato', openAccounts);
};

/** I movimenti non inviati restano sul dispositivo e partono al prossimo accesso */
const leave = async () => {
  const out = async () => { const { error } = await app.db.auth.signOut({ scope: 'local' }); return error ? 'Per uscire serve la connessione.' : ''; };
  if (unsent().length) await flush();
  const n = unsent().length;
  if (n) { sheet('Esci', `<p>${n === 1 ? 'Un movimento non è ancora stato inviato' : `${n} movimenti non sono ancora stati inviati`}. Se esci ${n === 1 ? 'resta' : 'restano'} su questo dispositivo e ${n === 1 ? 'parte' : 'partono'} quando rientri.</p>${PRIMARY('Esci lo stesso')}`, out); return; }
  const error = await out();
  if (error) toast(error);
};
const OPEN = {
  copy: openCopy, pay: openPay,
  limit: openLimit, quota: openQuota, goal: openGoal, rules: openRules, categories: openCategories, accounts: openAccounts, setup: openSetup, excel: exportExcel, 'last-closing': openLastClosing,
  target: () => askAmount('Conto di tutti i giorni', `<p>Quanto vuoi avere su ${esc(names(withRole('liq')))} all'inizio di ogni mese.</p>`, 'Da tenere', app.S.target, setting('liquidity_target_cents', 'Aggiornato')),
  fund: () => askAmount('Fondo emergenza', `<p>Il valore pieno del fondo su ${esc(names(withRole('fund')))}. Se scende sotto, alla chiusura del mese l'app ti propone come ripristinarlo.</p>`, 'Valore pieno', app.S.fund, setting('fund_target_cents', 'Fondo aggiornato')),
  keep: () => askAmount('Conto stipendio', `<p>Quanto vuoi che resti sempre su ${esc(names(withRole('main')))} dopo i bonifici di fine mese.</p>`, 'Da lasciare', app.S.keep, setting('keep_main_cents', 'Aggiornato')),
  logout: leave,
};
export const settingsClick = b => {
  const d = b.dataset;
  if (d.set) OPEN[d.set]();
  else if (d.table) (d.table === 'categories' ? editCategory : editAccount)(d.id, d.new);
  else if (d.rule) openRule(d.rule);
  else return false;
  return true;
};
