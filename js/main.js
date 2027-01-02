// Avvio: accesso, passaggio tra le schermate, tocchi.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=6';
import { $, esc, eur, signed, thisMonth, longDate, lower } from './util.js?v=6';
import { icon } from './icons.js?v=6';
import { app, connect, fetchAll, toDb, accName, shortName } from './data.js?v=6';
import { onDraw, patch, refocus, sheet, closeSheet, save, toast, valueTitle, PRIMARY } from './ui.js?v=6';
import { home, setHomeView } from './home.js?v=6';
import { moves, wireMoves, filterBy } from './moves.js?v=6';
import { accounts, toggleGroup, openAccount, openRefund, openTrips } from './accounts.js?v=6';
import { analysis, setMode, pickMonth, moveBy, monthForCat } from './analysis.js?v=6';
import { settings, settingsClick, switchRule, openGoal, openQuota } from './settings.js?v=6';
import { setup, submitSetup, onSetup } from './setup.js?v=6';
import { openEntry, entryClick, entryInput, entryChange, entrySubmit, entryClosed, entryOpen, onNewRule } from './entry.js?v=6';
import { openClosing, closingClick, closingInput, closingSubmit, closingClosed, closingOpen } from './closing.js?v=6';
import { openCopy, copyLater, readCopyDate, onRestored } from './backup.js?v=6';
import { waiting, confirmPayment } from './payments.js?v=6';
import { toClose } from './calc.js?v=6';

const SCREENS = { home, moves, accounts, analysis, settings, setup };
let screen = 'home';

// ----- Menu in basso -----
$('nav').innerHTML = [['home', 'Home', 'home'], ['moves', 'Movimenti', 'list'], null, ['accounts', 'Conti', 'wallet'], ['analysis', 'Analisi', 'bars']]
  .map(x => (x ? `<button type="button" data-go="${x[0]}">${icon(x[2], 24, 1.9)}<span>${x[1]}</span></button>` : `<button type="button" class="add-button" data-do="add" aria-label="Aggiungi un movimento">${icon('plus', 30, 2.4)}</button>`)).join('');

const draw = () => {
  if (!app.uid || !app.rows) return;
  $('view').innerHTML = SCREENS[screen]();
  $('login').hidden = true;
  $('view').hidden = false;
  $('nav').hidden = screen === 'setup';
  for (const b of $('nav').querySelectorAll('[data-go]')) { if (b.dataset.go === screen) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (screen === 'moves') wireMoves();
};
onDraw(draw);
const go = name => { screen = name; draw(); scrollTo(0, 0); };
onSetup(() => go('setup'));
onRestored(() => go('home'));

// ----- Tocchi -----
/** Una differenza segnata come spesa o entrata: si può dire che era solo un errore */
const openDifference = m => {
  const out = m.type === 'out', back = [['put', 'movements', [toDb(m)]]];
  sheet('Differenza di saldo', `<p>${eur(m.amount)} ${out ? 'in meno' : 'in più'} su ${esc(accName(m.acc))}, ${longDate(m.day)}. Adesso conta come ${out ? 'spesa' : 'entrata'}.</p>${PRIMARY(`Era un errore, non una ${out ? 'spesa' : 'entrata'}`)}<button type="button" id="known">Mi ricordo cos'era</button>`,
    () => save('Ora è una correzione del saldo', [['put', 'movements', [toDb({ id: m.id, day: m.day, type: 'val', amount: out ? -m.amount : m.amount, acc: m.acc })]]], back));
  $('known').onclick = () => { closeSheet(); openEntry(m); };
};
const openMovement = id => {
  const m = app.S.moves.find(x => x.id === id);
  if ($('sheet').open) closeSheet();
  if (!m) return;
  if (m.note === 'Differenza di saldo' && (m.type === 'out' || m.type === 'in')) return openDifference(m);
  if (m.type !== 'val' && m.type !== 'rb') return openEntry(m);
  const isValue = m.type === 'val';
  sheet(isValue ? valueTitle(m) : 'Rimborso', `<p>${isValue ? `${esc(accName(m.acc))}: ${signed(m.amount)}` : `${eur(Math.abs(m.amount))} ${m.amount > 0 ? 'ricevuti su' : 'pagati da'} ${esc(accName(m.acc))}`}, ${longDate(m.day)}.</p>${PRIMARY('Elimina')}`, () => save('Eliminato', [['del', 'movements', { id }]], [['put', 'movements', [toDb(m)]]]));
};
const DO = { add: () => openEntry(), 'close-month': () => { const k = toClose(); if (k !== null) openClosing(k); }, refund: openRefund, trips: openTrips, goal: openGoal, quota: openQuota, copy: openCopy, 'copy-later': copyLater };
const showCategory = id => {
  const k = monthForCat(id), jumped = k !== app.month;
  app.month = k; filterBy(id); go('moves');
  if (jumped) toast(`${shortName(id)}: ti mostro ${lower(k)}, il mese più alto`);
};
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if ('close' in d) b.closest('dialog').close();
  else if (b.closest('#full')) { entryClick(b); closingClick(b); }
  else if (d.go) go(d.go);
  else if (d.do) DO[d.do]();
  else if (d.edit) openMovement(d.edit);
  else if (d.pay) { const p = waiting().find(x => x.id === d.pay); if (p) openEntry(null, p); }
  else if (d.confirm) { b.disabled = true; confirmPayment(d.confirm); }
  else if (d.home) { setHomeView(d.home); draw(); refocus(`[data-home="${d.home}"]`); }
  else if (d.group) { toggleGroup(d.group); draw(); refocus(`[data-group="${d.group}"]`); }
  else if (d.acc) openAccount(d.acc);
  else if (d.mode) { setMode(d.mode); draw(); refocus(`[data-mode="${d.mode}"]`); }
  else if (d.step) { moveBy(+d.step); draw(); refocus(`[data-step="${d.step}"]`); }
  else if (d.pick) { pickMonth(+d.pick); draw(); refocus(`[data-pick="${d.pick}"]`); }
  else if (d.monthGo) { app.month = +d.monthGo; setMode('month'); go('analysis'); }
  else if (d.cat) showCategory(d.cat);
  else settingsClick(b);
});
document.addEventListener('change', e => {
  const t = e.target;
  if ('month' in t.dataset) { app.month = +t.value; patch($('view'), SCREENS[screen](), t.id); if (screen === 'moves') wireMoves(); }
  else if (t.dataset.ruleOn) switchRule(t);
  else if (t.closest('#full')) entryChange(t);
});
document.addEventListener('submit', e => { if (e.target.id === 'setup') { e.preventDefault(); submitSetup(() => go('home')); } });

// ----- Finestra a tutto schermo: inserimento e chiusura -----
$('full-form').addEventListener('submit', e => { e.preventDefault(); entrySubmit(); closingSubmit(); });
$('full-form').addEventListener('input', e => { entryInput(e.target); closingInput(e.target); });
// su telefono, quando si scrive una nota la tastiera dell'app lascia posto a quella del telefono
$('full-form').addEventListener('focusin', e => $('full').classList.toggle('writing', /^e-(note|trip)$/.test(e.target.id)));
$('full-form').addEventListener('click', e => { if (e.target.type === 'date') try { e.target.showPicker(); } catch { /* si apre da sola */ } });
$('full').addEventListener('close', () => { entryClosed(); closingClosed(); $('full-body').innerHTML = ''; });
for (const d of [$('full'), $('sheet')]) d.addEventListener('click', e => {
  if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close();
});

// ----- Aggiornamento quando si torna sull'app, senza toccare quello che si sta scrivendo -----
let loading = null;
const refresh = () => {
  if (!app.uid || !app.rows?.settings.length || app.busy || loading || entryOpen() || closingOpen() || $('sheet').open || screen === 'setup') return;
  loading = fetchAll().then(() => { if (app.uid && screen !== 'setup') draw(); }).catch(() => toast('Non riesco ad aggiornare: vedi gli ultimi dati caricati')).finally(() => (loading = null));
};
onNewRule(refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

// ----- Accesso -----
const showLogin = text => {
  app.uid = null; app.rows = app.S = null; screen = 'home';
  for (const d of [$('full'), $('sheet')]) if (d.open) d.close();
  $('login').hidden = false; $('view').hidden = $('nav').hidden = true; $('view').innerHTML = '';
  $('login-wait').hidden = true; $('login-form').hidden = false; $('login-error').textContent = text || '';
};
const enter = async id => {
  if (app.uid === id) return;
  app.uid = id;
  $('login-form').hidden = true; $('login-wait').hidden = false; $('login-wait').textContent = 'Carico i tuoi dati…';
  try {
    await fetchAll();
    app.month = thisMonth();
    go(app.rows.settings.length ? 'home' : 'setup');
  } catch (e) {
    const missing = /does not exist|schema cache|could not find/i.test(e?.message || '');
    $('login-wait').innerHTML = `${missing ? 'Manca un passaggio su Supabase: nell\'SQL Editor esegui <b>03-aggiornamento-completo.sql</b>, poi premi Riprova.' : `Non riesco a caricare i dati. ${esc(e?.message || '')}`}<button type="button" class="primary" id="retry">Riprova</button>`;
    $('retry').onclick = () => { app.uid = null; enter(id); };
  }
};
$('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  $('login-error').textContent = ''; $('login-go').disabled = true;
  const { error } = await app.db.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value }).catch(error => ({ error }));
  $('login-go').disabled = false;
  if (!error) $('password').value = '';
  else $('login-error').textContent = /invalid login/i.test(error.message) ? 'E-mail o password non corrette.' : /fetch|network/i.test(error.message) ? 'Controlla la connessione e riprova.' : error.message;
});

if (!SUPABASE_URL.startsWith('https://') || !SUPABASE_KEY) { showLogin('Manca la configurazione: inserisci i valori nel file js/config.js.'); $('login-go').disabled = true; }
else if (!window.supabase) { showLogin('Non riesco a caricare una parte dell\'app. Controlla la connessione e ricarica la pagina.'); $('login-go').disabled = true; }
else connect().auth.onAuthStateChange((event, session) => setTimeout(() => { if (session?.user) { readCopyDate(session.user); enter(session.user.id); } else if (app.uid || event === 'INITIAL_SESSION') showLogin(); }, 0));
