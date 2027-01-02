// Copia di sicurezza: un file con tutti i dati, e il ripristino da quel file.
import { $, today, thisMonth, firstOf, longDate } from './util.js?v=7';
import { app, KEYS, strip } from './data.js?v=7';
import { fetchAll, write } from './sync.js?v=7';
import { closingOf } from './calc.js?v=7';
import { sheet, redraw, toast, sheetError, PRIMARY } from './ui.js?v=7';

const APP = 'spese', VERSION = 1, TABLES = Object.keys(KEYS).filter(t => t !== 'payments');

// ----- Quando è stata fatta l'ultima copia: la data sta nell'account, così vale su telefono e PC -----
export const readCopyDate = user => (app.copy = user?.user_metadata?.ultima_copia || null);
const noteCopy = () => { app.copy = today(); redraw(); app.db.auth.updateUser({ data: { ultima_copia: app.copy } }).catch(() => { /* la data si aggiorna alla prossima copia */ }); };

const LATER = 'copia-piu-tardi';
const postponed = () => { try { return localStorage.getItem(LATER) === firstOf(thisMonth()); } catch { return false; } };
export const copyLater = () => { try { localStorage.setItem(LATER, firstOf(thisMonth())); } catch { /* spazio non disponibile */ } redraw(); };
/** Una volta al mese, dopo la chiusura */
export const copyDue = () => !!closingOf(thisMonth() - 1) && (!app.copy || app.copy < firstOf(thisMonth())) && !postponed();
export const copyLabel = () => (app.copy ? longDate(app.copy) : 'Mai fatta');

// ----- Salvare -----
const snapshot = () => ({ app: APP, version: VERSION, day: today(), at: new Date().toISOString(), rows: Object.fromEntries(TABLES.map(t => [t, app.rows[t].map(strip)])) });
const download = file => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
/** Su iPhone apre il menu di condivisione ("Salva su File"), altrove scarica il file */
const saveCopy = async () => {
  const file = new File([JSON.stringify(snapshot())], `Spese copia ${today()}.json`, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); noteCopy(); toast('Copia salvata'); return; }
    catch (e) { if (e.name === 'AbortError') return; }   // chiuso senza scegliere dove salvarla
  }
  download(file); noteCopy(); toast('Copia scaricata');
};

// ----- Controllare il file prima di toccare i dati -----
const keyOf = (t, r) => (t === 'settings' ? 'uno' : KEYS[t].map(k => r[k]).join('|'));
const check = f => {
  if (f?.app !== APP || !f.rows) return 'Questo file non è una copia di quest\'app.';
  if (f.version !== VERSION) return 'Questa copia viene da una versione più nuova: ricarica l\'app e riprova.';
  const r = f.rows, broken = 'Il file è rovinato o incompleto: non ho toccato niente.';
  if (!TABLES.every(t => Array.isArray(r[t]) && r[t].every(x => x && typeof x === 'object' && (t === 'settings' || KEYS[t].every(k => x[k]))))) return broken;
  if (r.settings.length !== 1 || !r.accounts.length || TABLES.some(t => new Set(r[t].map(x => keyOf(t, x))).size < r[t].length)) return broken;
  const has = Object.fromEntries(['accounts', 'categories', 'recurring'].map(t => [t, new Set(r[t].map(x => x.id))])), ok = (t, id) => !id || has[t].has(id);
  const linked = x => ok('accounts', x.account) && ok('accounts', x.to_account) && ok('categories', x.category) && ok('recurring', x.recurring_id);
  const money = x => Number.isInteger(x.amount_cents);
  return [...r.movements, ...r.recurring].every(x => linked(x) && money(x)) && [...r.budgets, ...r.limits].every(money) && r.budgets.every(linked) && r.categories.every(c => ok('accounts', c.dest_account)) ? '' : broken;
};

// ----- Ripristinare: solo le differenze tra i dati di adesso e la copia -----
// Valori che nel database non possono ripetersi, oltre alla chiave
const UNIQUE = {
  accounts: r => [r.name.toLowerCase()],
  categories: r => [`${r.macro}|${r.name.toLowerCase()}`],
  movements: r => [r.recurring_id && `r|${r.recurring_id}|${r.day}`, r.settles && `s|${r.to_account}|${r.settles}`],
};
const compare = (t, now, then) => {
  const mine = new Map(now.map(r => [keyOf(t, r), r])), wanted = new Set(then.map(r => keyOf(t, r)));
  const same = r => { const x = mine.get(keyOf(t, r)); return x && Object.keys(r).every(k => k === 'user_id' || x[k] === r[k]); };
  const owner = new Map(UNIQUE[t] ? then.flatMap(r => UNIQUE[t](r).filter(Boolean).map(u => [u, keyOf(t, r)])) : []);
  return {
    extra: now.filter(r => !wanted.has(keyOf(t, r))), put: then.filter(r => !same(r)), added: then.filter(r => !mine.has(keyOf(t, r))).length,
    clash: UNIQUE[t] ? now.filter(r => UNIQUE[t](r).some(u => u && owner.has(u) && owner.get(u) !== keyOf(t, r))) : [],
  };
};
const differences = (now, then) => Object.fromEntries(TABLES.map(t => [t, compare(t, now[t], then[t])]));
const pieces = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/** I passi si possono ripetere: se la connessione cade a metà, basta ripartire */
const stepsFor = d => {
  const put = (t, rows) => pieces(rows, 400).map(x => ['put', t, x]), drop = t => d[t].extra.map(r => ['del', t, Object.fromEntries(KEYS[t].map(k => [k, r[k]]))]);
  const gone = [...new Set([...d.movements.extra, ...d.movements.clash].map(r => r.id))];
  return [
    ...pieces(gone, 80).map(id => ['del', 'movements', { id }]),
    // libera i nomi che nella copia appartengono a un'altra voce
    ...put('accounts', d.accounts.clash.map(r => ({ ...strip(r), name: '' }))), ...put('categories', d.categories.clash.map(r => ({ ...strip(r), name: `${r.id} (da togliere)` }))),
    ...['accounts', 'categories'].flatMap(t => put(t, d[t].put.map(strip))), ...put('settings', d.settings.put.map(r => ({ ...r, user_id: app.uid }))),
    ...['recurring', 'budgets', 'limits', 'movements', 'closings'].flatMap(t => put(t, d[t].put.map(strip))),
    ...['recurring', 'budgets', 'limits', 'closings', 'categories', 'accounts'].flatMap(drop),
  ];
};

let restored = () => {};
export const onRestored = f => (restored = f);
const OFFLINE = 'Non riesco a leggere i dati: controlla la connessione e riprova.';
const restore = async file => {
  try { await fetchAll(); } catch { return OFFLINE; }
  const before = structuredClone(app.rows), error = await write(stepsFor(differences(app.rows, file.rows)));
  if (error) return `Ripristino non finito: ${error.replace(/^Non salvato: /, '').replace(/\.$/, '')}. Premi di nuovo Ripristina, riparte da dove era arrivato.`;
  await fetchAll().catch(() => { /* i dati salvati sono già giusti */ });
  app.month = thisMonth();
  restored();
  toast('Dati ripristinati', before.settings.length ? stepsFor(differences(app.rows, before)) : null);
  return '';
};
const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const openPreview = file => {
  const d = differences(app.rows, file.rows), m = d.movements, others = TABLES.filter(t => t !== 'movements').reduce((n, t) => n + d[t].put.length + d[t].extra.length, 0);
  const line = (a, b) => (b ? `<div class="line"><span>${a}</span><b>${b}</b></div>` : ''), time = new Date(file.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const about = `<p>Copia del ${longDate(file.day)}, ore ${time}, con ${count(file.rows.movements.length, 'movimento', 'movimenti')}.</p>`;
  if (!stepsFor(d).length) { sheet('Ripristina', `${about}<p>I dati di adesso sono già uguali a questa copia: non c'è niente da ripristinare.</p>`); return; }
  sheet('Ripristina', `${about}<div class="lines">${line('Movimenti che tornano', m.added)}${line('Movimenti che cambiano', m.put.length - m.added)}${line('Movimenti che spariscono', m.extra.length)}${line('Modifiche a conti, categorie e regole', others)}</div>
  <p class="note">L'app torna com'era in quel momento. Quello che hai segnato dopo si perde, tranne le spese fisse, che si registrano di nuovo.</p>${PRIMARY('Ripristina')}${app.rows.settings.length ? '<button type="button" id="copy-first">Prima salva i dati di adesso</button>' : ''}`, () => restore(file));
  if ($('copy-first')) $('copy-first').onclick = saveCopy;
};
const readFile = async input => {
  const chosen = input.files[0];
  input.value = '';                                       // per poter scegliere di nuovo lo stesso file
  if (!chosen) return;
  let file = null;
  try { file = JSON.parse(await chosen.text()); } catch { /* lo dice il controllo */ }
  const error = check(file);
  if (error) sheetError(error); else openPreview(file);
};
/** La finestra si apre subito; i pulsanti si attivano quando i dati sono aggiornati */
export const openCopy = async () => {
  const isNew = !app.rows.settings.length;
  sheet(isNew ? 'Ripristina da una copia' : 'Copia di sicurezza', `${isNew ? '<p>Scegli il file che avevi salvato.</p>' : `<p>Un file con tutti i tuoi dati: movimenti, conti, categorie e regole. Serve se cancelli qualcosa per sbaglio o se Supabase ha un problema.</p><p class="note">Ultima copia: <b>${copyLabel().toLowerCase()}</b>. Tienila in un posto solo tuo, per esempio iCloud o OneDrive: chi apre il file vede le tue spese.</p>`}
  <p class="error" id="sheet-error" role="alert"></p>${isNew ? '' : '<button type="button" class="primary" id="copy-save" disabled>Salva una copia</button>'}<button type="button" id="copy-pick" disabled>${isNew ? 'Scegli il file' : 'Ripristina da una copia'}</button><input type="file" id="copy-file" accept="application/json,.json" aria-label="File della copia" hidden>`);
  const save = $('copy-save'), pick = $('copy-pick'), input = $('copy-file');
  if (save) save.onclick = saveCopy;
  pick.onclick = () => input.click();
  input.onchange = () => readFile(input);
  try { await fetchAll(); } catch { if (pick.isConnected) sheetError(OFFLINE); return; }
  for (const b of [save, pick]) if (b) b.disabled = false;
};
