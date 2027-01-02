// Pagamenti con Apple Pay: l'iPhone li manda a Supabase, qui si confermano.
import { $, esc, eur, nearDate, sum, today, longDate } from './util.js?v=7';
import { icon, catIcon } from './icons.js?v=7';
import { app, toDb, strip, visible, ofKind, accName, shortName } from './data.js?v=7';
import { fetchAll } from './sync.js?v=7';
import { newestFirst, one } from './calc.js?v=7';
import { quick, sheet, redraw, toast, sheetError, PRIMARY } from './ui.js?v=7';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=7';

// ----- Dal negozio alla categoria -----
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, ' ').trim();
// Solo per la prima volta in un negozio: poi vale la categoria scelta l'ultima volta
const GUESS = {
  spesa: 'esselunga|conad|coop|ipercoop|lidl|eurospin|carrefour|pam|despar|eurospar|aldi|penny|todis|tigre|elite|naturasi|tuodi|supermercat[oi]|alimentari|macelleria|panificio|forno',
  rist: 'mcdonalds?|burger|kfc|old wild west|pizzeria|pizza|ristorante|trattoria|osteria|sushi|poke|poke house|deliveroo|glovo|just eat|braceria|bistrot',
  dopo: 'bar|pub|caffe|caffetteria|gelateria|birreria|cocktail|enoteca|lounge', mezzi: 'atac|atm|cotral|trenitalia|italo|metro|metropolitana|uber|taxi|freenow|itabus|flixbus',
  salute: 'farmacia|parafarmacia|ottica|dentista|poliambulatorio', benz: 'q ?easy|eni station|agip|tamoil|esso|stazione di servizio',
  shop: 'zara|amazon|decathlon|nike|adidas|uniqlo|ovs|pull bear|bershka|primark|zalando', cult: 'cinema|uci cinemas|the space|teatro|museo|ticketone|feltrinelli|mondadori',
  pal: 'palestra|mcfit|virgin active|anytime fitness', animali: 'arcaplanet|isola dei tesori|pet store', cap: 'barbiere|barber|parrucchiere', roma: 'as roma',
};
const usable = id => visible(app.S.categories).some(c => c.id === id && c.macro !== 'Entrate');
const categoryFor = shop => {
  const name = plain(shop);
  if (!name) return null;
  const last = newestFirst(app.S.moves.filter(m => m.type === 'out' && plain(m.shop) === name))[0]?.cat;
  return [last, ...Object.keys(GUESS).filter(id => new RegExp(`\\b(${GUESS[id]})\\b`).test(name))].find(id => id && usable(id)) || null;
};
/** Il conto si riconosce dal nome della carta nel Wallet, altrimenti è quello di tutti i giorni */
const accountFor = card => visible(ofKind('conto')).find(a => a.role !== 'card' && a.id !== 'cash' && a.id !== 'storico' && plain(a.name) && ` ${plain(card)} `.includes(` ${plain(a.name)} `))?.id || one('liq') || one('main');
const nice = s => (s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.'&-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s);

/** Le spese in attesa, con categoria e conto proposti */
export const waiting = () => app.rows.payments.map(p => ({
  id: p.id, day: p.day, amount: p.amount_cents === null ? 0 : +p.amount_cents, text: p.amount_text, shop: p.shop, title: nice(p.shop) || 'Pagamento senza nome',
  note: nice(p.shop), cat: categoryFor(p.shop), acc: accountFor(p.card), row: p,
})).reverse();
/** Passi per togliere una spesa dall'attesa, e per rimettercela */
export const settle = p => ({ steps: [['del', 'payments', { id: p.id }]], back: [['put', 'payments', [strip(p.row)]]] });
const isTwin = p => p.amount && app.S.moves.some(m => m.type === 'out' && m.day === p.day && m.amount === p.amount && !m.shop);

const SHOWN = 5;
export const waitingBox = () => {
  const list = waiting();
  if (!list.length) return '';
  const all = sum(list, p => p.amount), row = p => `<div class="pay"><button type="button" class="row" data-pay="${p.id}">${p.cat ? catIcon(p.cat) : `<span class="ci">${icon('ask')}</span>`}<span class="grow"><b>${esc(p.title)}</b><small>${nearDate(p.day)}, ${p.cat ? `${esc(shortName(p.cat))}, ${esc(accName(p.acc))}` : 'scegli la categoria'}${isTwin(p) ? '. <em>Forse l\'hai già segnata</em>' : ''}</small></span><span class="amount">${p.amount ? eur(p.amount) : esc(p.text) || 'Importo?'}</span></button>${p.cat && p.amount ? `<button type="button" class="confirm" data-confirm="${p.id}" aria-label="Conferma ${esc(p.title)}">${icon('check', 22, 2.6)}</button>` : ''}</div>`;
  return `<section class="waiting"><h2>Da confermare</h2><p class="note">${list.length === 1 ? 'Un pagamento' : `${list.length} pagamenti`} con Apple Pay${all ? `, ${eur(all)}` : ''}. ${list.length === 1 ? 'Non conta' : 'Non contano'} finché non ${list.length === 1 ? 'lo' : 'li'} confermi.</p>${list.slice(0, SHOWN).map(row).join('')}${list.length > SHOWN ? `<p class="note">E altri ${list.length - SHOWN}.</p>` : ''}</section>`;
};
export const confirmPayment = id => {
  const p = waiting().find(x => x.id === id);
  if (!p) return null;
  const s = settle(p), m = { id, day: p.day, type: 'out', amount: p.amount, acc: p.acc, cat: p.cat, note: p.note, shop: p.shop };
  // stesso codice del pagamento: confermarlo due volte non crea doppioni
  return quick(`Salvato in ${shortName(p.cat)}`, [['put', 'movements', [toDb(m)]], ...s.steps], [['del', 'movements', { id }], ...s.back]);
};

// ----- Collegare l'iPhone -----
// La chiave resta su questo telefono solo finché non arriva il primo pagamento, per poter riprendere la configurazione
const STORE = 'chiave-pagamenti';
const keep = k => { try { if (k) localStorage.setItem(STORE, k); else localStorage.removeItem(STORE); } catch { /* spazio non disponibile */ } };
const kept = () => { try { return localStorage.getItem(STORE); } catch { return null; } };
export const payLabel = () => (!app.pay ? 'Da attivare' : !app.payKey ? 'Da collegare' : app.payKey.last_at ? 'Attivi' : 'In attesa del primo');

const guide = key => {
  const values = { url: `${SUPABASE_URL}/rest/v1/rpc/ricevi_pagamento`, api: SUPABASE_KEY, key }, copy = id => `<button type="button" class="copy" data-copy-value="${id}"><code>${esc(values[id])}</code><span>Copia</span></button>`;
  sheet('Collega Apple Pay', `<p>Serve una volta sola, cinque minuti. Passa da quest'app a Comandi Rapidi e copia i valori che servono.</p>
  <ol class="guide"><li>Apri <b>Comandi Rapidi</b>, scheda <b>Automazione</b>, tocca <b>+</b> e scegli <b>Transazione</b> (o <b>Wallet</b>).</li>
  <li>Scegli le carte che usi, poi <b>Esegui immediatamente</b> e <b>Avanti</b>.</li>
  <li>Tocca <b>Nuova automazione vuota</b> e aggiungi l'azione <b>Ottieni contenuti dell'URL</b>. Nel campo URL incolla:${copy('url')}</li>
  <li>Apri i dettagli dell'azione e metti <b>Metodo: POST</b>.</li>
  <li>In <b>Intestazioni</b> aggiungine una. Chiave: <b>apikey</b>. Testo:${copy('api')}</li>
  <li>In <b>Corpo richiesta</b> lascia <b>JSON</b> e aggiungi quattro campi di tipo <b>Testo</b>, con questi nomi in minuscolo:
  <dl><dt>chiave</dt><dd>${copy('key')}</dd><dt>importo</dt><dd>Input comando rapido, poi toccalo e scegli <b>Importo</b></dd><dt>esercente</dt><dd>Input comando rapido, poi <b>Esercente</b></dd><dt>carta</dt><dd>Input comando rapido, poi <b>Carta</b></dd></dl></li>
  <li>Conferma con <b>Fine</b>. Il prossimo pagamento compare in home.</li></ol>
  <p class="note">Se non arriva niente, controlla che Wallet possa usare i dati cellulare: Impostazioni, App, Wallet.</p>`);
  $('sheet-body').querySelectorAll('[data-copy-value]').forEach(b => (b.onclick = async () => {
    try { await navigator.clipboard.writeText(values[b.dataset.copyValue]); b.lastElementChild.textContent = 'Copiato'; setTimeout(() => (b.lastElementChild.textContent = 'Copia'), 2000); }
    catch { toast('Copia non riuscita: tieni premuto sul testo'); }
  }));
};
const newKey = async () => {
  const { data, error } = await app.db.rpc('nuova_chiave_pagamenti');
  if (error) return 'Non riesco a creare la chiave: controlla la connessione e riprova.';
  keep(data);
  await fetchAll().catch(() => { /* lo stato si aggiorna alla prossima apertura */ });
  redraw();
  setTimeout(() => guide(data), 0);
  return undefined;
};
const moment = at => { const d = new Date(at), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return `${day === today() ? 'oggi' : longDate(day)} alle ${d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`; };
export const openPay = () => {
  const k = app.payKey;
  if (k?.last_at) keep(null);
  if (!app.pay) { sheet('Pagamenti Apple Pay', '<p>Prima esegui <b>04-pagamenti-apple-pay.sql</b> nell\'SQL Editor di Supabase, poi chiudi e riapri l\'app.</p>'); return; }
  if (!k) { sheet('Pagamenti Apple Pay', `<p>Quando paghi con l'iPhone, importo e negozio arrivano qui da soli. Tu confermi con un tocco.</p><p class="note">L'iPhone riceve una chiave che può solo aggiungere spese da confermare: non legge i tuoi dati.</p>${PRIMARY('Crea la chiave')}`, newKey); return; }
  const key = kept();
  sheet('Pagamenti Apple Pay', `<p>${k.last_at ? `Ultimo pagamento ricevuto ${moment(k.last_at)}.` : 'La chiave è pronta, ma non è ancora arrivato nessun pagamento.'}</p>${key ? '<button type="button" class="primary" id="pay-guide">Vedi i passaggi</button>' : ''}<p class="error" id="sheet-error" role="alert"></p>
  <button type="button" id="pay-new">Crea una chiave nuova</button><button type="button" class="danger" id="pay-off">Scollega</button><p class="note">Con una chiave nuova quella vecchia smette di funzionare: va incollata di nuovo in Comandi Rapidi.</p>`);
  if (key) $('pay-guide').onclick = () => guide(key);
  $('pay-new').onclick = async () => { const error = await newKey(); if (error) sheetError(error); };
  $('pay-off').onclick = async () => {
    const { error } = await app.db.from('pay_keys').delete().eq('user_id', app.uid);
    if (error) { sheetError('Non riesco a scollegare: controlla la connessione e riprova.'); return; }
    keep(null); app.payKey = null; redraw(); openPay(); toast('Scollegato. Ricordati di eliminare l\'automazione in Comandi Rapidi');
  };
};
