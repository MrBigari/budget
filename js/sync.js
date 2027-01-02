// Salvataggi e dati sul dispositivo: l'app si apre e registra i movimenti anche senza rete.
import { app, KEYS, derive, readAll, run, explain } from './data.js?v=7';

const store = {
  get: k => { try { return localStorage.getItem(`spese:${k}`); } catch { return null; } },
  set: (k, v) => { try { if (v === null) localStorage.removeItem(`spese:${k}`); else localStorage.setItem(`spese:${k}`, v); return true; } catch { return false; } },
};
const read = k => { try { return JSON.parse(store.get(k)); } catch { return null; } };
const NO_NET = 'Non salvato: controlla la connessione e riprova.';

// ----- Ultimi dati visti: servono ad aprire l'app senza aspettare la rete -----
const remember = () => { if (app.uid && app.rows?.settings.length) store.set('dati', JSON.stringify({ uid: app.uid, copy: app.copy, pay: app.pay, payKey: app.payKey, at: app.at, rows: app.rows })); };
export const forget = () => store.set('dati', null);
/** Riapre gli ultimi dati, con sopra i movimenti ancora da inviare. false se non ce ne sono */
export const recall = () => {
  const d = read('dati');
  if (!d?.uid || !Object.keys(KEYS).every(t => Array.isArray(d.rows?.[t])) || !d.rows.settings.length) return false;
  Object.assign(app, d);
  for (const e of queue()) apply(e);
  derive();
  return true;
};

// ----- Coda: una voce per ogni riga cambiata, in ordine. Sta nel dispositivo e ogni scheda la rilegge -----
// { t: tabella, id, row: riga da scrivere (null = eliminare), g: salvataggio di cui fa parte, n: codice unico, error: perché è stata rifiutata }
let memo = { raw: null, list: [] };
const queue = () => {
  const raw = store.get(`coda:${app.uid}`);
  if (raw !== memo.raw) { let list = []; try { list = JSON.parse(raw) || []; } catch { /* coda illeggibile */ } memo = { raw, list }; }
  return memo.list;
};
const setQueue = list => store.set(`coda:${app.uid}`, list.length ? JSON.stringify(list) : null);
const sameRow = (a, b) => a.t === b.t && a.id === b.id;
/** Movimenti da inviare e movimenti rifiutati. Un pagamento confermato conta una volta sola */
export const refused = () => queue().filter(e => e.error);
export const unsent = () => { const stuck = new Set(refused().map(e => e.g)); return [...new Map(queue().filter(e => !stuck.has(e.g)).map(e => [e.g, e])).values()]; };
/** Riprova anche con quelli rifiutati */
export const retry = () => setQueue(queue().map(({ error, ...e }) => e));
export const stateOf = id => { const e = queue().find(x => x.t === 'movements' && x.id === id); return !e ? '' : e.error ? 'non accettato' : 'da inviare'; };

let changes = 0;      // aumenta a ogni modifica: dice se i dati appena letti sono già vecchi
const apply = e => {
  const list = app.rows[e.t], i = list.findIndex(r => r.id === e.id);
  if (!e.row) { if (i >= 0) list.splice(i, 1); } else if (i < 0) list.push({ user_id: app.uid, ...e.row }); else list[i] = { ...list[i], ...e.row };
};
const settled = () => { if (app.rows) { derive(); remember(); } };

const send = async e => {
  const t = app.db.from(e.t), query = e.row ? t.upsert(e.row, { onConflict: 'id' }).select() : t.delete().eq('id', e.id);
  try {
    const { data, error, status } = await query.abortSignal(AbortSignal.timeout(10000));
    if (!error) return { row: data?.[0] };
    // 401 e 403: accesso da rinnovare. Il movimento resta in coda, non va perso
    return status >= 400 && status < 500 && ![401, 403, 408, 429].includes(status) ? { error } : { offline: true };
  } catch { return { offline: true }; }
};
const reason = (e, error) => (e.row && error.code === '23503' ? 'La categoria o il conto non c\'è più: scegline un altro.' : explain(error));
const sendAll = async () => {
  const uid = app.uid, stuck = new Set(refused().map(e => e.g));
  let moved = false;
  while (uid) {
    const e = queue().find(x => !stuck.has(x.g));
    if (!e) break;
    const r = await send(e);
    if (app.uid !== uid) return false;
    if (r.offline) { const was = app.offline; app.offline = true; return moved || !was; }
    app.offline = false; moved = true; changes += 1;
    // mentre partiva, la stessa riga può essere cambiata ancora: in quel caso in coda c'è già la versione nuova
    const current = queue().some(x => x.n === e.n);
    if (r.error) stuck.add(e.g);
    if (current && !setQueue(r.error ? queue().map(x => (x.n === e.n ? { ...x, error: reason(e, r.error) } : x)) : queue().filter(x => x.n !== e.n))) break;
    if (current && r.row && app.rows) apply({ ...e, row: r.row });
  }
  if (moved) settled();
  return moved;
};
let chain = Promise.resolve();
/** Invia quello che è in coda, un invio alla volta. Restituisce true se è cambiato qualcosa */
export const flush = () => (chain = chain.then(sendAll, sendAll));
let changed = () => {};
export const onSync = f => (changed = f);

// ----- Leggere -----
export const fetchAll = async () => {
  await flush();
  for (let i = 0; ; i++) {
    const uid = app.uid, mark = changes;
    let fresh;
    try { fresh = await readAll(); } catch (e) { app.offline = true; throw e; }
    if (app.uid !== uid) return;
    if (mark !== changes && i < 3) continue;
    Object.assign(app, fresh, { offline: false, at: new Date().toISOString() });
    for (const e of queue()) apply(e);
    settled();
    return;
  }
};

// ----- Scrivere -----
const busy = on => { app.busy = on; document.body.classList.toggle('busy', on); };
/** Si possono mettere in coda movimenti e pagamenti da confermare. Il resto (chiusure, conti, regole) vuole la rete */
const toEntries = steps => {
  if (!steps.every(([op, t, x]) => ['movements', 'payments'].includes(t) && (op === 'put' || Object.keys(x).join() === 'id'))) return null;
  const g = crypto.randomUUID(), isNew = (t, id) => !app.rows[t].some(r => r.id === id);
  const list = steps.flatMap(([op, t, x]) => (op === 'put'
    ? x.map(row => ({ t, id: row.id, row: isNew(t, row.id) ? { created_at: new Date().toISOString(), ...row } : row }))
    : [x.id].flat().map(id => ({ t, id, row: null }))));
  return list.length <= 20 ? list.map(e => ({ ...e, g, n: crypto.randomUUID() })) : null;
};
const queued = async entries => {
  const before = entries.map(e => [e, app.rows[e.t].find(r => r.id === e.id) || null]), g = entries[0].g;
  const replaced = queue().filter(q => entries.some(e => sameRow(e, q)));
  if (!setQueue([...queue().filter(q => !replaced.includes(q)), ...entries])) return null;   // niente spazio: si salva come prima
  entries.forEach(apply);
  changes += 1;
  settled();
  if (!navigator.onLine) app.offline = true;
  const wait = !app.offline, sending = flush();
  if (!wait) { sending.then(x => x && changed()); return ''; }
  busy(true);
  const inTime = await Promise.race([sending.then(() => true), new Promise(r => setTimeout(r, 5000, false))]);
  busy(false);
  const no = queue().find(q => q.g === g && q.error);
  if (no) {                                                 // rifiutato dal database: si torna a prima
    const left = queue().filter(q => q.g === g);
    setQueue([...queue().filter(q => q.g !== g), ...replaced.filter(r => left.some(q => sameRow(q, r)))]);
    for (const [e, row] of before) if (left.some(q => sameRow(q, e))) { apply({ ...e, row: null }); if (row) apply({ ...e, row }); }
    changes += 1;
    settled();
    return no.error;
  }
  if (!inTime) { app.offline = true; sending.then(x => x && changed()); }
  return '';
};
const direct = async steps => {
  busy(true);
  try {
    await flush();
    if (unsent().length) return NO_NET;
    for (const s of steps) { await run(s); changes += 1; }
    return '';
  } catch (e) { return explain(e); } finally { settled(); busy(false); }
};
/** Esegue i passi in ordine. Restituisce '' se sono salvati o in coda, altrimenti il motivo */
export const write = async steps => {
  if (app.busy) return 'Sto ancora salvando.';
  const entries = toEntries(steps);
  return (entries?.length ? await queued(entries) : null) ?? direct(steps);
};
