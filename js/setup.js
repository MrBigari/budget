// Saldi di partenza: la prima volta, e quando vanno corretti.
import { $, esc, parse, toInput, MIN_DATE, MAX_DATE, monthOf, firstOf, BAD_AMOUNT } from './util.js?v=6';
import { app, strip, ofKind } from './data.js?v=6';
import { withRole, names } from './calc.js?v=6';
import { save, field } from './ui.js?v=6';

let show = () => {};
export const onSetup = f => (show = f);
export const openSetup = () => show();

const first = () => !app.rows.settings.length;
const own = a => a.id !== 'storico';
export const setup = () => {
  const S = app.S, isNew = first(), cents = (id, label, v) => field(id, esc(label), isNew ? '' : toInput(v), 'inputmode="text"'), pair = list => `<div class="two">${list.map(a => cents(`o-${a.id}`, a.name, +a.opening_cents)).join('')}</div>`;
  return `<div class="top"><h1>${isNew ? 'Da quanto parti?' : 'Saldi di partenza'}</h1></div><form class="pad form" id="setup" novalidate><p>I saldi che avevi alla fine di una giornata. Un campo vuoto vale zero.</p>
  ${field('start', 'Alla fine del giorno', S.from, `type="date" min="${MIN_DATE}" max="${MAX_DATE}"`)}<p class="note">I movimenti fino a quel giorno restano come storico. Quelli successivi cambiano i saldi.</p>
  <h2>Conti e contanti</h2>${pair(ofKind('conto').filter(own))}<h2>Investimenti</h2>${pair(ofKind('inv'))}
  ${isNew ? `<h2>Obiettivi</h2><div class="two">${cents('s-goal', 'Obiettivo casa', 0)}${cents('s-quota', 'Quota viaggi al mese', 0)}${cents('s-target', `Da tenere su ${names(withRole('liq'))}`, 0)}</div>` : ''}
  <h2>Viaggi</h2>${cents('s-trips', 'Già messi da parte per i viaggi', S.tripsStart)}<p class="note">${isNew ? `Se lo lasci vuoto uso i saldi di ${esc(names(withRole('travel')))}.` : 'La cifra che avevi da parte quel giorno.'}</p>
  <p class="error" id="setup-error" role="alert"></p><button class="primary" id="setup-save">Salva</button>${isNew ? '' : '<button type="button" data-go="settings">Annulla</button>'}${isNew ? '<button type="button" data-do="copy">Ho una copia da ripristinare</button>' : ''}</form>`;
};
export const submitSetup = async done => {
  const isNew = first(), value = id => parse($(id).value || '0'), fail = (text, id) => { $('setup-error').textContent = text; $(id)?.focus(); };
  const rows = app.S.accounts.map(a => ({ ...strip(a), opening_cents: own(a) ? value(`o-${a.id}`) : +a.opening_cents })), bad = rows.find(r => isNaN(r.opening_cents)), day = $('start').value;
  if (bad) return fail(`${bad.name}: ${BAD_AMOUNT.toLowerCase()}`, `o-${bad.id}`);
  const trips = isNew && !$('s-trips').value.trim() ? rows.filter(r => r.role === 'travel').reduce((s, r) => s + r.opening_cents, 0) : value('s-trips');
  if (isNaN(trips)) return fail(BAD_AMOUNT, 's-trips');
  if (!day || day < MIN_DATE || day > MAX_DATE) return fail('Scegli il giorno dei saldi', 'start');
  const set = { user_id: app.uid, travel_opening_cents: trips, ...(day === app.S.from ? {} : { opening_day: day }) }, steps = [['put', 'accounts', rows]];
  if (isNew) {
    const [goal, quota, target] = ['s-goal', 's-quota', 's-target'].map(value);
    if (!(goal >= 0 && quota >= 0 && target >= 0)) return fail(BAD_AMOUNT, 's-goal');
    Object.assign(set, { goal_cents: goal, liquidity_target_cents: target });
    steps.push(['put', 'settings', [set]], ['put', 'budgets', [{ category: 'viaggi', from_month: firstOf(monthOf(day) + 1), amount_cents: quota }]]);
  } else steps.push(['put', 'settings', [set]]);
  $('setup-save').disabled = true;
  const error = await save('Saldi di partenza salvati', steps);
  if (error) { if ($('setup-save')) $('setup-save').disabled = false; return fail(error); }
  done();
};
