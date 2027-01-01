// Chiusura del mese: i bonifici da fare, calcolati e poi registrati tutti insieme.
import { $, esc, eur, eur0, parse, toInput, today, lower, monthName, firstOf, thisMonth, BAD_AMOUNT, sum } from './util.js?v=1';
import { icon } from './icons.js?v=1';
import { app, toDb, strip, accName, shortName } from './data.js?v=1';
import { plan, installment, limit, life, one, roleOf, closingOf } from './calc.js?v=1';
import { save, quick, sheet, PRIMARY } from './ui.js?v=1';

let c = null;   // la chiusura aperta

// Le spunte e le cifre corrette restano se si passa all'app della banca e il telefono chiude questa pagina
const key = () => `chiusura-${firstOf(c.k)}`;
const remember = () => { try { localStorage.setItem(key(), JSON.stringify({ ticks: c.ticks, typed: c.typed, mode: c.mode, rates: c.rates })); } catch { /* spazio non disponibile */ } };
const recall = () => { try { return JSON.parse(localStorage.getItem(key())) || {}; } catch { return {}; } };
const forget = () => { try { localStorage.removeItem(key()); } catch { /* niente da togliere */ } };

export const openClosing = k => {
  const S = app.S, p = plan(k);
  c = { ...p, ids: {}, ticks: {}, typed: {}, mode: S.fundLeft > 1 ? 'rates' : 'all', rates: Math.max(2, S.fundLeft || 3) };
  Object.assign(c, recall());
  const isCat = x => x.macro === 'Investimenti' && !x.hidden && x.id !== 'ipen' && x.dest_account;
  c.homeCat = S.categories.find(x => isCat(x) && x.dest_account === S.goalAcc)?.id;
  c.others = S.categories.filter(x => isCat(x) && x.dest_account !== S.goalAcc && ![p.main, p.fund].includes(x.dest_account) && roleOf(x.dest_account) !== 'liq');
  draw();
  if (!$('full').open) $('full').showModal();
};

const amount = (id, auto) => (id in c.typed ? parse(c.typed[id] || '0') : auto);
/** Tutti i bonifici con le cifre attuali */
const compute = () => {
  const rates = !c.hole ? 0 : { all: 1, rates: c.rates, none: 0 }[c.mode], f = installment(c.hole, rates), name = lower(c.k);
  const list = [
    { id: 'refill', from: c.main, to: c.dailyAcc, value: amount('refill', c.refill), why: `spese di ${name}`, note: `Reintegro di ${name}` },
    { id: 'covered', from: c.fund, to: c.dailyAcc, value: c.covered, why: `emergenze di ${name}`, note: 'Emergenze coperte dal fondo', fixed: true },
    { id: 'fund', from: c.main, to: c.fund, value: f.now, why: f.left ? `fondo emergenza, ne restano ${f.left}` : 'fondo emergenza', note: 'Ripristino fondo emergenza', fixed: true },
    { id: 'travel', from: c.main, to: one('travel'), value: amount('travel', c.travel), why: 'quota viaggi', note: 'Quota vacanze' },
    ...c.others.map(x => ({ id: x.id, from: c.main, to: x.dest_account, value: amount(x.id, 0), why: shortName(x.id).toLowerCase(), cat: x.id, other: true })),
  ];
  const used = sum(list.filter(x => x.from === c.main), x => x.value || 0), rest = Math.max(0, c.available - used);
  list.splice(4, 0, { id: 'home', from: c.main, to: app.S.goalAcc, value: amount('home', rest), why: 'tutto il resto, per la casa', cat: c.homeCat });
  return { list, left: c.available - sum(list.filter(x => x.from === c.main), x => x.value || 0), bad: list.some(x => !(x.value >= 0)), fundLeft: c.hole && c.mode !== 'none' ? f.left : app.S.fundLeft, now: f.now };
};

const fundBox = q => {
  const fund = accName(c.fund), parts = [];
  if (c.covered || c.direct) parts.push(`<section class="box warm"><h2>Emergenze di ${lower(c.k)}: ${eur0(c.covered + c.direct)}</h2><p>${c.covered ? `Le copre il fondo: ${eur(c.covered)} passano da ${esc(fund)} a ${esc(accName(c.dailyAcc))}. ` : ''}Li rimetti nel fondo dalla prossima chiusura, tutti insieme o a rate.</p></section>`);
  if (c.hole) {
    const b = (mode, text) => `<button type="button" data-mode-fund="${mode}" aria-pressed="${c.mode === mode}">${text}</button>`;
    parts.push(`<section class="box warm"><h2>Al fondo mancano ${eur(c.hole)}</h2><p>Come li rimetti su ${esc(fund)}?</p><div class="segments" role="group" aria-label="Come ripristinare il fondo">${b('all', 'Tutti ora')}${b('rates', 'A rate')}${b('none', 'Non ora')}</div>
    ${c.mode === 'rates' ? `<div class="stepper"><button type="button" data-rates="-1" aria-label="Una rata in meno" ${c.rates <= 2 ? 'disabled' : ''}>−</button><b aria-live="polite">${c.rates} rate</b><button type="button" data-rates="1" aria-label="Una rata in più" ${c.rates >= 24 ? 'disabled' : ''}>+</button></div>` : ''}
    <p aria-live="polite">${c.mode === 'all' ? 'Il fondo torna al completo.' : c.mode === 'none' ? 'Te lo richiedo alla prossima chiusura.' : `Adesso ${eur(q.now)}, poi ${q.fundLeft === 1 ? 'un\'altra rata il mese prossimo' : `una rata al mese per altri ${q.fundLeft} mesi`}.`}</p></section>`);
  }
  return parts.join('');
};
const row = x => `<div class="transfer"><label class="tick"><input type="checkbox" data-tick="${x.id}" ${c.ticks[x.id] ? 'checked' : ''}><i>${icon('check', 18, 3)}</i><span class="grow"><b>A ${esc(accName(x.to))}</b><small>Da ${esc(accName(x.from))}, ${x.why}</small></span></label>${x.fixed ? `<span class="amount">${eur(x.value)}</span>` : `<span class="money"><input inputmode="decimal" autocomplete="off" data-typed="${x.id}" aria-label="Importo a ${esc(accName(x.to))}" value="${x.id in c.typed ? esc(c.typed[x.id]) : x.value ? toInput(x.value) : ''}" placeholder="0,00">€</span>`}</div>`;

const draw = () => {
  const q = compute(), max = limit(c.k), spent = life(c.k), S = app.S, line = (a, b) => `<div class="line"><span>${esc(a)}</span><b>${b}</b></div>`;
  // quelli a zero stanno a parte: di solito non servono
  const offered = x => x.to && (x.id === 'home' || x.value > 0 || x.id in c.typed), shown = q.list.filter(x => !x.other && offered(x)), others = q.list.filter(x => x.to && !x.fixed && (x.other || !offered(x)));
  $('full-body').className = 'closing';
  $('full-body').innerHTML = `<div class="top"><h1 id="full-title">Chiudi ${lower(c.k)}</h1><button type="button" class="plain-icon" data-close aria-label="Chiudi la finestra">${icon('close', 26)}</button></div>
  <section class="pad">${max ? `<p class="lead dark">${spent <= max ? `Sei rimasto <em>${eur0(max - spent)} sotto il limite</em>. Vanno alla casa.` : `Hai superato il limite di <em class="bad">${eur0(spent - max)}</em>.`}</p>` : ''}
  <div class="lines">${line(`Su ${accName(c.main)}`, eur(c.onMain))}${c.gone.map(x => line(x.name, `−${eur(x.value)}`)).join('')}${c.cards.map(x => line(`Da lasciare per ${x.name}`, `−${eur(x.value)}`)).join('')}${S.keep ? line('Da lasciare sempre lì', `−${eur(S.keep)}`) : ''}</div></section>
  ${fundBox(q)}
  <section class="pad"><h2>Bonifici da fare</h2><p class="note">Spuntali man mano che li fai in banca. Le cifre si possono correggere.</p>${shown.map(row).join('')}
  ${others.length ? `<details ${others.some(x => x.value) ? 'open' : ''}><summary>Altri bonifici</summary>${others.map(row).join('')}</details>` : ''}<p class="note" id="closing-left" aria-live="polite"></p><p class="error" id="closing-error" role="alert"></p></section>
  <div class="save-bar"><button class="primary" id="closing-save">Fatti, chiudi ${lower(c.k)}</button></div>`;
  status(q);
};
const status = q => {
  const main = accName(c.main), lasts = sum(c.cards, x => x.value) + app.S.keep;
  $('closing-left').textContent = q.bad ? '' : q.left < 0 ? `Su ${main} mancano ${eur(-q.left)}: riduci qualche bonifico.` : `Su ${main} restano ${eur(q.left + lasts)}${lasts ? ', compresi quelli da lasciare' : ''}.`;
  const home = document.querySelector('[data-typed="home"]');
  if (home && !('home' in c.typed)) { const v = q.list.find(x => x.id === 'home').value; home.value = v ? toInput(v) : ''; }
};

const store = async () => {
  const q = compute(), S = app.S, month = firstOf(c.k);
  if (q.bad) return ($('closing-error').textContent = BAD_AMOUNT);
  if (q.left < 0) return ($('closing-error').textContent = `Su ${accName(c.main)} mancano ${eur(-q.left)}: riduci qualche bonifico.`);
  const rows = q.list.filter(x => x.value > 0).map(x => toDb({ id: (c.ids[x.id] ||= crypto.randomUUID()), day: today(), type: x.cat ? 'inv' : 'tr', amount: x.value, acc: x.from, to: x.to, cat: x.cat, note: x.cat ? '' : x.note, closing: month }));
  const steps = [...(rows.length ? [['put', 'movements', rows]] : []), ['put', 'settings', [{ user_id: app.uid, fund_left: q.fundLeft }]], ['put', 'closings', [{ month, fund_before: S.fundLeft }]]];
  const back = [...rows.map(r => ['del', 'movements', { id: r.id }]), ['put', 'settings', [{ user_id: app.uid, fund_left: S.fundLeft }]], ['del', 'closings', { month }]];
  $('closing-save').disabled = true;
  const error = await save(`${monthName(c.k)} chiuso`, steps, back);
  if (error) { $('closing-save').disabled = false; $('closing-error').textContent = error; return; }
  forget();
  $('full').close();
};

export const closingClick = b => {
  if (!c) return false;
  const d = b.dataset;
  if (d.modeFund) c.mode = d.modeFund; else if (d.rates) c.rates = Math.min(24, Math.max(2, c.rates + +d.rates)); else return false;
  const focus = d.modeFund ? `[data-mode-fund="${d.modeFund}"]` : `[data-rates="${d.rates}"]`, y = $('full-body').scrollTop;
  remember(); draw();
  $('full-body').scrollTop = y;
  document.querySelector(focus)?.focus();
  return true;
};
export const closingInput = t => {
  if (!c) return;
  if (t.dataset.tick) c.ticks[t.dataset.tick] = t.checked;
  else if (t.dataset.typed) { const v = t.value.trim(), id = t.dataset.typed; if (v === '' && id === 'home') delete c.typed.home; else c.typed[id] = v; $('closing-error').textContent = ''; status(compute()); }
  remember();
};
export const closingSubmit = () => c && store();
export const closingClosed = () => (c = null);
export const closingOpen = () => !!c;

/** L'ultima chiusura: cosa ha registrato, e come annullarla */
export const openLastClosing = () => {
  const k = thisMonth() - 1, done = closingOf(k), rows = app.rows.movements.filter(m => m.closing === done.month), S = app.S;
  sheet(`Chiusura di ${lower(k)}`, `${rows.length ? `<div>${rows.map(m => `<div class="line"><span>Da ${esc(accName(m.account))} a ${esc(accName(m.to_account))}</span><b>${eur(+m.amount_cents)}</b></div>`).join('')}</div>` : '<p>I bonifici erano già compresi nei saldi di partenza.</p>'}<p class="note">Se l'annulli, questi spostamenti spariscono dall'app e puoi rifare la chiusura.</p>${PRIMARY('Annulla la chiusura')}`, async () => {
    await quick('Chiusura annullata', [...rows.map(m => ['del', 'movements', { id: m.id }]), ['put', 'settings', [{ user_id: app.uid, fund_left: done.fund_before }]], ['del', 'closings', { month: done.month }]],
      [...(rows.length ? [['put', 'movements', rows.map(strip)]] : []), ['put', 'settings', [{ user_id: app.uid, fund_left: S.fundLeft }]], ['put', 'closings', [strip(done)]]]);
    return '';
  });
};
