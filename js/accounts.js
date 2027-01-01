// Conti: totale, obiettivo casa e gruppi a scomparsa.
import { $, esc, eur, eur0, parse, signed, today, lower, thisMonth, yearOf, BASE_YEAR, longDate, BAD_AMOUNT } from './util.js?v=4';
import { icon, COLORS } from './icons.js?v=4';
import { app, toDb, strip, ofKind, accName } from './data.js?v=4';
import { balance, credit, wealth, withRole, roleBalance, daily, trips, tripsDue, tripQuota, done, mine, live, names, one } from './calc.js?v=4';
import { sheet, closeSheet, sheetError, save, toast, field, moneyField, PRIMARY, selectField, recentRows, bar } from './ui.js?v=4';

let open = 'spend';
export const toggleGroup = id => (open = open === id ? '' : id);

const shown = a => a.id !== 'storico' && (!a.hidden || balance(a.id) !== 0);
const isReserve = a => a.id === app.S.goalAcc || /emergenz/i.test(a.name) || ['fund', 'travel'].includes(a.role);

const groups = () => {
  const cash = ofKind('conto').filter(shown), d = daily(), S = app.S;
  const hole = a => Math.max(0, S.fund - balance(a.id));
  const about = a => ({
    main: 'Stipendio e bonifici di fine mese',
    liq: d.miss > 0 ? `${eur0(d.due)} da rimettere a fine mese` : 'Al completo',
    travel: 'Viaggi',
    fund: !S.fund ? 'Emergenze' : hole(a) ? `Emergenze, mancano ${eur0(hole(a))}` : 'Emergenze, al completo',
    card: 'Da pagare, si addebita a fine mese dopo',
  }[a.role] || (a.id === S.goalAcc ? 'Casa' : a.id === 'cash' ? 'In tasca' : isReserve(a) ? 'Da parte' : ''));
  const rows = list => list.map(a => ({ id: a.id, name: a.name, about: about(a), value: balance(a.id) }));
  const pay = cash.filter(a => ['main', 'card'].includes(a.role)), aside = cash.filter(a => !pay.includes(a) && isReserve(a)), spend = cash.filter(a => !pay.includes(a) && !aside.includes(a));
  const first = a => (a.role === 'liq' ? 0 : a.id === S.goalAcc ? 0 : a.role === 'fund' ? 1 : a.role === 'travel' ? 2 : 3);
  const order = list => [...list].sort((a, b) => first(a) - first(b));
  return [
    { id: 'spend', name: 'Per spendere', icon: 'wallet', color: COLORS.green, rows: rows(order(spend)) },
    { id: 'aside', name: 'Da parte', icon: 'house', color: '#B45309', rows: rows(order(aside)), trips: withRole('travel').length > 0 },
    { id: 'pay', name: 'Stipendio', icon: 'brief', color: COLORS.need, rows: rows(pay) },
    { id: 'invest', name: 'Investimenti', icon: 'grow', color: '#7B3FA0', rows: rows(ofKind('inv').filter(shown)) },
  ].filter(g => g.rows.length);
};

const group = g => {
  const isOpen = open === g.id, now = thisMonth(), t = trips(now);
  return `<section class="group"><h2><button type="button" data-group="${g.id}" aria-expanded="${isOpen}"><span class="tile" style="background:${g.color}">${icon(g.icon, 23)}</span><span class="grow"><b>${g.name}</b><small>${esc(g.rows.map(r => r.name).join(', '))}</small></span><span class="amount">${eur0(g.rows.reduce((s, r) => s + r.value, 0))}</span><span class="chevron">${icon('down', 20, 2.3)}</span></button></h2>
  ${isOpen ? `<div class="inside">${g.rows.map(r => `<button type="button" data-acc="${r.id}"><span class="grow"><b>${esc(r.name)}</b>${r.about ? `<small>${r.about}</small>` : ''}</span><span class="amount">${eur(r.value)}</span></button>`).join('')}${g.trips ? `<button type="button" data-do="trips"><span class="grow"><b>Salvadanaio viaggi</b><small>Con la quota di ${lower(now)}</small></span><span class="amount">${eur(t.put - t.spent)}</span></button>` : ''}</div>` : ''}</section>`;
};

export const accounts = () => {
  const S = app.S, saved = balance(S.goalAcc), c = credit();
  return `<div class="top"><h1>Conti</h1></div>
  <section class="pad"><p class="wealth"><b>${eur0(wealth())}</b><span>in tutto</span></p>
  ${S.goal ? `<div class="goal"><span><b>Obiettivo casa, ${Math.floor(saved / S.goal * 100)}%</b></span><span>${saved < S.goal ? `mancano ${eur0(S.goal - saved)}` : 'raggiunto'}</span></div>${bar(saved, S.goal, COLORS.green)}` : '<button type="button" class="link" data-do="goal">Imposta l\'obiettivo casa</button>'}</section>
  <div class="groups">${groups().map(group).join('')}
  ${c ? `<section class="group"><button type="button" data-do="refund"><span class="tile" style="background:#9D174D">${icon('two', 23)}</span><span class="grow"><b>Spese in due</b><small>${c > 0 ? 'Lei ti deve' : 'Le devi'}</small></span><span class="amount">${eur(Math.abs(c))}</span><span class="chevron side">${icon('down', 20, 2.3)}</span></button></section>` : ''}</div>
  ${today() <= S.from ? `<p class="pad note">I saldi valgono alla fine del ${longDate(S.from)}. Fino a quel giorno i movimenti non li cambiano.</p>` : ''}`;
};

// ----- Un conto: saldo vero e ultimi movimenti -----
// Una differenza può essere un errore di conto (cambia solo il saldo) oppure soldi spesi o ricevuti e mai segnati: decide chi usa l'app
export const openAccount = id => {
  const S = app.S, holding = S.acc[id].kind === 'inv', now = balance(id), before = today() <= S.from, mid = crypto.randomUUID();
  const rows = S.moves.filter(m => done(m) && (m.acc === id || m.to === id)), hint = 'Scrivi la cifra vera e vedi la differenza.';
  const ask = holding ? 'Quanto vale oggi?' : id === 'cash' ? 'Quanto hai davvero in tasca?' : 'Quanto vedi nell\'app della banca?';
  const read = () => { const real = parse($('real').value); return { real, diff: real - now }; };
  const add = (text, m) => save(text, [['put', 'movements', [toDb({ id: mid, day: today(), acc: id, ...m })]]], [['del', 'movements', { id: mid }]]);
  const correct = () => {
    const { real, diff } = read();
    if (isNaN(real)) return BAD_AMOUNT;
    if (!diff) { toast('Il saldo torna, niente da registrare'); return ''; }
    if (before) { const put = cents => [['put', 'accounts', [{ ...strip(S.acc[id]), opening_cents: cents }]]]; return save('Saldo di partenza corretto', put(real), put(+S.acc[id].opening_cents)); }
    return add(holding ? 'Valore aggiornato' : 'Saldo corretto', { type: 'val', amount: diff });
  };
  const count = () => {
    const { diff } = read();
    return diff < 0 ? add(`Segnati ${eur(-diff)} tra le spese non tracciate`, { type: 'out', amount: -diff, cat: 'nt', note: 'Differenza di saldo' }) : add(`Segnati ${eur(diff)} in altre entrate`, { type: 'in', amount: diff, cat: 'altre', note: 'Differenza di saldo' });
  };
  sheet(accName(id), `<p>${holding ? 'Ultimo valore registrato' : 'Secondo l\'app ci sono'}<b class="huge">${eur(now)}</b></p>${field('real', ask, '', 'inputmode="text"')}<p id="difference" class="note" aria-live="polite">${hint}</p>${PRIMARY(holding ? 'Aggiorna il valore' : 'Correggi il saldo')}${holding || before ? '' : '<button type="button" id="count" hidden></button>'}${rows.length ? `<div><h3>Ultimi movimenti</h3>${recentRows(rows, 6)}</div>` : ''}`, correct);
  if ($('count')) $('count').onclick = async () => { $('count').disabled = true; const error = await count(); if (error) { $('count').disabled = false; sheetError(error); } else closeSheet(); };
  $('real').oninput = () => {
    const { diff: d } = read(), other = $('count');
    $('difference').textContent = isNaN(d) ? hint : d === 0 ? 'Torna al centesimo.' : before ? `Il saldo di partenza cambia di ${signed(d)}.`
      : holding ? `${signed(d)} rispetto all'ultimo valore. Cambia il totale, non le entrate.`
        : `${d < 0 ? `Mancano ${eur(-d)}` : `Ci sono ${eur(d)} in più`}. Se correggi il saldo non conta come ${d < 0 ? 'spesa e il limite non cambia' : 'entrata'}.`;
    if (other) { other.hidden = !d; other.textContent = d < 0 ? `No, ho speso ${eur(-d)} e non li ho segnati` : `No, ho ricevuto ${eur(d)} e non li ho segnati`; }
  };
};

// ----- Spese in due -----
export const openRefund = () => {
  const c = credit();
  sheet(c > 0 ? 'Lei ti rimborsa' : 'La rimborsi tu', `${moneyField('value', 'Importo', Math.abs(c))}${selectField('where', c > 0 ? 'Dove arrivano?' : 'Da quale conto?', ofKind('conto').filter(a => !a.hidden).map(a => [a.id, a.name]), one('liq'))}${PRIMARY('Registra')}`, () => {
    const a = parse($('value').value), id = crypto.randomUUID();
    if (!(a > 0)) return BAD_AMOUNT;
    return save('Rimborso registrato', [['put', 'movements', [toDb({ id, day: today(), type: 'rb', amount: c > 0 ? a : -a, acc: $('where').value })]]], [['del', 'movements', { id }]]);
  });
};

// ----- Salvadanaio viaggi -----
export const openTrips = () => {
  const now = thisMonth(), t = trips(now), real = roleBalance('travel'), due = tripsDue(now - 1), withThis = tripsDue(now), year = yearOf(now), by = {};
  for (const m of app.S.moves) if (m.cat === 'viaggi' && live(m) && m.day.startsWith(String(year))) by[m.trip || 'Senza nome'] = (by[m.trip || 'Senza nome'] || 0) + mine(m);
  const end = trips((year - BASE_YEAR) * 12 + 11).put - t.spent, where = names(withRole('travel'));
  const check = real === due ? `Tornano: i ${eur0(tripQuota(now))} di ${lower(now)} li versi alla chiusura del mese.` : real === withThis ? `Tornano, compresa la quota di ${lower(now)}.`
    : real < due ? `Mancano ${eur(due - real)}: una quota da spostare, oppure viaggi pagati con altri conti.` : `Sono ${eur(real - due)} in più del previsto.`;
  sheet('Salvadanaio viaggi', `<p>A fine ${lower(now)} avrai<b class="huge">${eur(t.put - t.spent)}</b></p><p>Oggi su ${where} ci sono <b>${eur(real)}</b>. ${check}</p>
  ${Object.keys(by).length ? `<div><h3>Viaggi del ${year}</h3>${Object.entries(by).map(([n, v]) => `<div class="line"><span>${esc(n)}</span><b>${eur(v)}</b></div>`).join('')}</div>` : ''}
  <p class="note">Senza altri viaggi, dopo la chiusura di dicembre ${year} avrai ${eur0(end)}. L'avanzo passa all'anno dopo.</p><button type="button" data-do="quota">Cambia quota: ${eur0(tripQuota(now))} al mese</button>`, null);
};
