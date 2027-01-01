// Calcoli. Nessuna grafica qui dentro: solo numeri, in centesimi.
import { app, accName, catName, macro, ofKind } from './data.js?v=1';
import { today, monthOf, thisMonth, ym, firstOf, endOf, daysIn, sum } from './util.js?v=1';

const moves = () => app.S.moves;

// ----- Movimenti -----
/** La parte che pesa su di me (per le spese in due è solo la mia quota) */
export const mine = m => (m.type === 'out' ? Math.round(m.amount * m.pct / 100) : 0);
export const done = m => m.day <= today();
/** Conta nei saldi: è avvenuto dopo il giorno dei saldi di partenza */
export const live = m => m.day > app.S.from && done(m);
export const isMonth = (m, k) => m.day.startsWith(ym(k));
export const newestFirst = list => [...list].sort((a, b) => (b.day < a.day ? -1 : b.day > a.day ? 1 : b.at < a.at ? -1 : 1));
export const firstMonth = () => moves().reduce((k, m) => Math.min(k, monthOf(m.day)), Math.min(thisMonth(), monthOf(app.S.from)));
export const lastMonth = () => moves().reduce((k, m) => Math.max(k, monthOf(m.day)), thisMonth());
/** Somma del mese: nei mesi futuri conta anche quello che è in programma */
export const total = (k, test) => sum(moves().filter(m => isMonth(m, k) && (k > thisMonth() || done(m)) && test(m)), m => (m.type === 'out' ? mine(m) : m.amount));

// ----- Saldi -----
const flow = (list, id) => list.reduce((s, m) => {
  if (m.type === 'tr' || m.type === 'inv') return s - (m.acc === id ? m.amount : 0) + (m.to === id ? m.amount : 0);
  if (m.acc !== id) return s;
  return m.type === 'out' ? s - m.amount : s + m.amount;
}, +(app.S.acc[id]?.opening_cents || 0));
export const balance = id => flow(moves().filter(live), id);
/** Saldo alla fine del mese k: le spese successive non contano, bonifici ed entrate già fatti dopo sì */
const balanceAt = (id, k) => flow(moves().filter(m => live(m) && (m.day <= endOf(k) || m.type !== 'out')), id);
/** Spese in due. Positivo: lei deve a me. Negativo: io devo a lei */
export const credit = () => sum(moves().filter(live), m => (m.type === 'rb' ? -m.amount : m.type !== 'out' ? 0 : m.by === 'lei' ? -mine(m) : m.amount - mine(m)));
export const wealth = () => sum(app.S.accounts, a => balance(a.id)) + credit();

// ----- Ruoli dei conti: main (stipendio), liq (tutti i giorni), travel (viaggi), fund (emergenze), card (carta con addebito dopo) -----
export const withRole = role => ofKind('conto').filter(a => a.role === role);
export const one = role => withRole(role)[0]?.id;
export const roleBalance = role => sum(withRole(role), a => balance(a.id));
export const names = list => new Intl.ListFormat('it').format(list.map(a => a.name)) || 'nessun conto';
export const roleOf = id => app.S.acc[id]?.role;

// ----- Cifre che valgono "da un mese in poi" -----
const since = (rows, k) => rows.filter(r => r.from_month <= firstOf(k)).reduce((a, b) => (!a || b.from_month > a.from_month ? b : a), null);
export const limit = k => +(since(app.rows.limits, k)?.amount_cents || 0);
export const tripQuota = k => +(since(app.rows.budgets.filter(b => b.category === 'viaggi'), k)?.amount_cents || 0);

// ----- Stile di vita: un limite unico al mese, senza viaggi, emergenze e spese a rate -----
export const isLife = m => m.type === 'out' && macro(m.cat) === 'Stile di vita' && m.cat !== 'viaggi' && !m.months && !m.emergency;
export const life = k => total(k, isLife);
/** Stile di vita già previsto da qui a fine mese: spese fisse e movimenti in programma */
export const lifeAhead = k => (k !== thisMonth() ? 0
  : sum(app.S.rules.filter(r => r.active && r.type === 'out' && macro(r.category) === 'Stile di vita' && r.category !== 'viaggi' && r.next_day > today() && monthOf(r.next_day) === k), r => +r.amount_cents)
  + sum(moves().filter(m => isMonth(m, k) && !done(m) && isLife(m)), mine));

/** Voci di spesa del mese, dalla più alta: [{ id, value }] */
export const ranking = (test, filter) => {
  const by = {};
  for (const m of moves()) if (m.type === 'out' && test(m) && filter(m)) by[m.cat] = (by[m.cat] || 0) + mine(m);
  return Object.entries(by).map(([id, value]) => ({ id, value })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
};
/** Spese divise in necessarie, stile di vita e viaggi, più le entrate */
export const split = k => {
  const out = test => total(k, m => m.type === 'out' && test(m));
  const trips = out(m => m.cat === 'viaggi'), need = out(m => macro(m.cat) === 'Necessarie'), lifeAll = out(m => macro(m.cat) === 'Stile di vita' && m.cat !== 'viaggi');
  return { need, life: lifeAll, trips, spent: need + lifeAll + trips, income: total(k, m => m.type === 'in' || (m.type === 'inv' && m.acc === 'busta')) };
};
/** Media mensile di una voce negli ultimi 12 mesi prima di k. null se non c'è storia */
export const usual = (cat, k) => {
  const from = Math.max(firstMonth(), k - 12), n = k - from;
  if (n < 1) return null;
  return Math.round(sum(moves().filter(m => m.type === 'out' && m.cat === cat && monthOf(m.day) >= from && monthOf(m.day) < k), mine) / n);
};

// ----- Viaggi: quote messe da parte meno viaggi pagati -----
export const trips = (k, onlyDone) => {
  let put = app.S.tripsStart;
  for (let i = monthOf(app.S.from) + 1; i <= k; i++) put += tripQuota(i);
  return { put, spent: sum(moves().filter(m => m.cat === 'viaggi' && m.day > app.S.from && monthOf(m.day) <= k && (!onlyDone || done(m))), mine) };
};
/** Quanto deve esserci sui conti viaggi: la quota di un mese si versa quando quel mese si chiude */
export const tripsDue = k => trips(k).put - trips(thisMonth(), true).spent;

// ----- Spese a rate: a ogni stipendio dopo la spesa se ne recupera una quota -----
const paydays = m => [...new Set(moves().filter(s => s.type === 'in' && s.cat === 'stip' && done(s) && (s.day > m.day || (s.day === m.day && s.at > m.at))).map(s => s.day.slice(0, 7)))].sort();
/** Conto di tutti i giorni: quanto c'è, quanto manca, quanto di quello che manca si recupera poco alla volta */
export const daily = () => {
  const have = roleBalance('liq'), miss = app.S.target - have;
  const open = sum(moves().filter(m => m.months && done(m) && roleOf(m.acc) === 'liq'), m => Math.round(mine(m) * (m.months - Math.min(m.months, paydays(m).length)) / m.months));
  const slow = Math.min(Math.max(0, miss), open);
  return { have, miss, slow, due: Math.max(0, miss - slow) };
};

// ----- Chiusura del mese -----
export const closingOf = k => app.rows.closings.find(c => c.month === firstOf(k));
/** Il mese appena finito, se è ancora da chiudere */
export const toClose = () => {
  const k = thisMonth() - 1;
  return app.S.target && one('main') && one('liq') && endOf(k) >= app.S.from && today() > app.S.from && !closingOf(k) ? k : null;
};
/**
 * I bonifici per chiudere il mese k.
 * Un'emergenza pagata con il conto di tutti i giorni: alla chiusura del suo mese il fondo la copre per intero (covered),
 * dalla chiusura del mese dopo lo stipendio ripristina il fondo (hole), tutto insieme o a rate.
 */
export const plan = k => {
  const S = app.S, end = endOf(k), main = one('main'), dailyAcc = one('liq'), fund = one('fund');
  const last = app.rows.closings.map(c => endOf(monthOf(c.month))).filter(d => d < end).sort().at(-1) || S.from;
  const paid = m => new Set(moves().filter(x => x.type === 'in' && x.cat === 'stip' && x.day <= end && x.day > m.day).map(x => x.day.slice(0, 7))).size;
  const slow = sum(moves().filter(m => m.months && m.day <= end && roleOf(m.acc) === 'liq'), m => Math.round(mine(m) * Math.max(0, m.months - paid(m)) / m.months));
  const miss = Math.max(0, S.target - sum(withRole('liq'), a => balanceAt(a.id, k)) - slow);
  const emergencies = moves().filter(m => m.emergency && m.day > last && m.day <= end);
  const covered = fund ? Math.min(miss, sum(emergencies.filter(m => roleOf(m.acc) === 'liq'), m => m.amount)) : 0;
  const direct = sum(emergencies.filter(m => m.acc === fund), m => m.amount);       // pagate direttamente dal fondo in questo mese
  const hole = fund && S.fund ? Math.max(0, S.fund - balanceAt(fund, k) - direct) : 0;
  const now = thisMonth();
  const gone = moves().filter(m => m.type === 'out' && m.acc === main && m.day > end && m.day > S.from && monthOf(m.day) <= now).map(m => ({ name: m.note || catName(m.cat), value: m.amount }))
    .concat(S.rules.filter(r => r.active && r.account === main && r.next_day > today() && monthOf(r.next_day) <= now).map(r => ({ name: r.note || catName(r.category), value: +r.amount_cents })));
  const cards = withRole('card').map(a => ({ name: a.name, value: Math.max(0, -balanceAt(a.id, k)) })).filter(x => x.value);
  return {
    k, main, dailyAcc, fund, covered, hole, direct, gone, cards,
    refill: miss - covered,                                                       // spese normali da rimettere
    travel: one('travel') ? Math.max(0, tripsDue(k) - roleBalance('travel')) : 0,
    available: balanceAt(main, k) - sum(gone, x => x.value) - sum(cards, x => x.value) - S.keep,
    onMain: balanceAt(main, k),
  };
};
/** Una rata del fondo: quanto versare ora e quante rate restano dopo */
export const installment = (hole, rates) => {
  const now = rates ? Math.min(hole, Math.ceil(hole / rates)) : 0;
  return { now, left: rates && now < hole ? rates - 1 : 0 };
};

// ----- Abitudini -----
/** Le categorie più usate, per l'inserimento. Finché non c'è storia nell'app propone quelle del vecchio foglio */
export const favourites = n => {
  const ok = c => c && !c.hidden && c.id !== 'nt' && c.macro !== 'Entrate' && c.macro !== 'Investimenti';
  const count = test => { const by = {}; for (const m of moves()) if (m.type === 'out' && test(m)) by[m.cat] = (by[m.cat] || 0) + 1; return Object.keys(by).sort((a, b) => by[b] - by[a]); };
  const recent = firstOf(thisMonth() - 6);
  return [...new Set([...count(m => m.acc !== 'storico' && !m.rule && m.day >= recent), ...count(m => m.acc === 'storico'), ...app.S.categories.map(c => c.id)])].filter(id => ok(app.S.cat[id])).slice(0, n);
};
const lastUsed = test => moves().filter(m => m.type === 'out' && m.acc && m.acc !== 'storico' && !m.rule && test(m)).reduce((a, b) => (!a || b.at > a.at ? b : a), null)?.acc;
/** Il conto da proporre per una categoria: l'ultimo usato per quella voce, altrimenti quello di tutti i giorni */
export const accountFor = cat => {
  const usable = id => id && app.S.acc[id] && !app.S.acc[id].hidden ? id : null;
  if (cat === 'ipen') return 'busta';
  return usable(lastUsed(m => m.cat === cat)) || (cat === 'benz' && one('card')) || (cat === 'garage' && usable('cash'))
    || (cat === 'viaggi' && withRole('travel').at(-1)?.id) || one('liq') || ofKind('conto')[0]?.id;
};
/** Descrizione corta del conto di un movimento */
export const accLabel = m => (m.by === 'lei' ? 'Pagato da lei' : m.acc === 'storico' ? 'Vecchio foglio' : accName(m.acc));
export const dayTotals = (k, test) => { const d = Array(daysIn(k)).fill(0); for (const m of moves()) if (isMonth(m, k) && done(m) && m.type === 'out' && test(m)) d[+m.day.slice(8) - 1] += mine(m); return d; };
export const ruleLabel = r => r.note || catName(r.category);
