// Dati: copia locale delle tabelle di Supabase, sempre allineata al database.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=6';
import { today } from './util.js?v=6';

/** Stato dell'app. rows = tabelle così come sono nel database, S = gli stessi dati pronti per i calcoli */
export const app = { db: null, uid: null, rows: null, S: null, month: 0, busy: false, copy: null, pay: false, payKey: null };

export const connect = () => (app.db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY));

export const KEYS = { movements: ['id'], recurring: ['id'], budgets: ['category', 'from_month'], accounts: ['id'], categories: ['id'], settings: ['user_id'], limits: ['from_month'], closings: ['month'], payments: ['id'] };
const PER_USER = ['budgets', 'accounts', 'categories', 'limits', 'closings'];

// ----- Movimenti: dal database ai calcoli e ritorno -----
export const fromDb = r => ({
  id: r.id, day: r.day, type: r.type, amount: +r.amount_cents, acc: r.from_payroll ? 'busta' : r.account || undefined, to: r.to_account || undefined,
  cat: r.category || undefined, note: r.note, trip: r.trip, pct: r.my_pct, by: r.paid_by, rule: r.recurring_id, months: r.recover_months || 0,
  emergency: !!r.emergency, closing: r.closing, settles: r.settles, at: r.created_at || '', shop: r.shop || '',
});
export const toDb = m => ({
  id: m.id, day: m.day, type: m.type, amount_cents: m.amount, account: m.acc === 'busta' ? null : m.acc || null, to_account: m.to || null,
  from_payroll: m.acc === 'busta', category: m.cat || null, note: m.note || '', trip: m.trip || '', my_pct: m.pct ?? 100, paid_by: m.by || 'me',
  recurring_id: m.rule || null, recover_months: m.months || null, emergency: !!m.emergency, closing: m.closing || null, settles: m.settles || null, ...(app.pay ? { shop: m.shop || '' } : {}),
});
export const strip = ({ user_id, ...row }) => row;

// ----- Conti e categorie -----
// Voci con un ruolo nell'app: si possono rinominare, non eliminare
export const FIXED = ['viaggi', 'stip', 'altre', 'nt', 'ipen'];
export const MACROS = ['Necessarie', 'Stile di vita', 'Entrate', 'Investimenti'];
const bySort = (a, b) => a.sort - b.sort || a.name.localeCompare(b.name);

export const derive = () => {
  const t = app.rows, set = t.settings[0] || {};
  const accounts = [...t.accounts].sort(bySort), categories = [...t.categories].sort(bySort);
  app.S = {
    accounts, categories,
    acc: Object.fromEntries(accounts.map(a => [a.id, a])),
    cat: Object.fromEntries(categories.map(c => [c.id, c])),
    moves: t.movements.map(fromDb),
    rules: [...t.recurring].sort((a, b) => a.day_of_month - b.day_of_month),
    from: set.opening_day || '2026-12-31',              // giorno dei saldi di partenza
    goal: +(set.goal_cents || 0), goalAcc: set.goal_account || 'tr',
    target: +(set.liquidity_target_cents || 0),          // quanto tenere sul conto di tutti i giorni
    tripsStart: +(set.travel_opening_cents || 0),
    fund: +(set.fund_target_cents || 0), fundLeft: set.fund_left || 0,
    keep: +(set.keep_main_cents || 0),
  };
};
export const accName = id => (id === 'busta' ? 'Busta paga' : app.S.acc[id]?.name || '');
export const catName = id => app.S.cat[id]?.name || '';
/** Nome corto per pulsanti e grafici: "Dopo cena/ Aperitivi" -> "Dopo cena" */
export const shortName = id => catName(id).replace(/\s*\(.*\)\s*$/, '').split('/')[0].trim() || catName(id);
export const macro = id => app.S.cat[id]?.macro;
export const visible = (list, keep) => list.filter(x => !x.hidden || x.id === keep);
export const ofKind = kind => app.S.accounts.filter(a => a.kind === kind);

// ----- Lettura e scrittura -----
const need = async query => { const { data, error } = await query; if (error) throw error; return data; };

const allMovements = async () => {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const page = await need(app.db.from('movements').select('*').order('day').order('id').range(i, i + 999));
    out.push(...page);
    if (page.length < 1000) return out;
  }
};
/** Pagamenti Apple Pay in attesa. Senza lo script 04 la tabella non c'è: l'app funziona lo stesso */
const fetchPayments = async () => {
  const { data, error } = await app.db.from('payments').select('*').order('created_at');
  if (error && !['PGRST205', '42P01'].includes(error.code)) throw error;
  if (error) return { pay: false, payKey: null, list: [] };
  return { pay: true, payKey: (await need(app.db.from('pay_keys').select('created_at,last_at')))[0] || null, list: data };
};
export const fetchAll = async () => {
  await need(app.db.rpc('post_recurring', { p_today: today() }));   // registra le spese fisse scadute
  const names = Object.keys(KEYS).filter(t => !['movements', 'payments'].includes(t));
  const [movements, { pay, payKey, list }, ...rest] = await Promise.all([allMovements(), fetchPayments(), ...names.map(t => need(app.db.from(t).select('*')))]);
  Object.assign(app, { pay, payKey });
  app.rows = { movements, payments: list, ...Object.fromEntries(names.map((t, i) => [t, rest[i]])) };
  derive();
};

// Un passo è ['put', tabella, righe] oppure ['del', tabella, chiave], dove la chiave può essere un elenco. "put" si può ripetere senza creare doppioni.
const run = async ([op, table, x]) => {
  const t = app.rows, same = (a, b) => KEYS[table].every(k => a[k] === b[k]);
  if (op === 'put') {
    const onConflict = (PER_USER.includes(table) ? 'user_id,' : '') + KEYS[table].join(',');
    for (const row of await need(app.db.from(table).upsert(x, { onConflict }).select())) {
      const i = t[table].findIndex(o => same(o, row));
      if (i < 0) t[table].push(row); else t[table][i] = row;
    }
  } else {
    let q = app.db.from(table).delete();
    for (const k in x) q = Array.isArray(x[k]) ? q.in(k, x[k]) : q.eq(k, x[k]);
    await need(q);
    t[table] = t[table].filter(o => !Object.keys(x).every(k => [x[k]].flat().includes(o[k])));
  }
};
const explain = e => {
  const m = e?.message || '';
  if (e?.code === '23505') return 'C\'è già una voce con questo nome.';
  if (e?.code === '23503') return 'Non si può eliminare: è usata da qualche movimento o regola. Puoi nasconderla.';
  if (!navigator.onLine || /fetch|network|load failed/i.test(m)) return 'Non salvato: controlla la connessione e riprova.';
  return `Non salvato: ${m || 'errore sconosciuto'}`;
};
/** Esegue i passi in ordine. Restituisce '' se è andato tutto bene, altrimenti il motivo */
export const write = async steps => {
  if (app.busy) return 'Sto ancora salvando.';
  app.busy = true;
  document.body.classList.add('busy');
  try { for (const s of steps) await run(s); return ''; }
  catch (e) { return explain(e); }
  finally { derive(); app.busy = false; document.body.classList.remove('busy'); }
};
