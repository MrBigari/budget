// Home: quanto resta da spendere, dove sono andati i soldi, ultime spese.
import { eur0, eurDown, today, thisMonth, monthOf, daysIn, lower, inMonth, capital, endOf } from './util.js?v=7';
import { icon, catColor, COLORS } from './icons.js?v=7';
import { app, shortName } from './data.js?v=7';
import { life, lifeAhead, limit, ranking, isLife, isMonth, done, split, toClose } from './calc.js?v=7';
import { monthPicker, recentRows } from './ui.js?v=7';
import { copyDue } from './backup.js?v=7';
import { waiting, waitingBox } from './payments.js?v=7';

let view = 'life';     // 'life' = solo stile di vita, 'all' = tutte le spese
export const setHomeView = v => (view = v);

const TOP = 4;
const lifeParts = k => {
  const all = ranking(isLife, m => isMonth(m, k) && (k > thisMonth() || done(m))), rest = all.slice(TOP);
  const parts = all.slice(0, TOP).map(x => ({ name: shortName(x.id), value: x.value, color: catColor(x.id) }));
  if (rest.length) parts.push({ name: rest.length === 1 ? shortName(rest[0].id) : 'Altre', value: rest.reduce((s, x) => s + x.value, 0), color: rest.length === 1 ? catColor(rest[0].id) : COLORS.other });
  return parts;
};
const macroParts = k => {
  const s = split(k);
  return [['Necessarie', s.need, COLORS.need], ['Stile di vita', s.life, COLORS.life], ['Viaggi', s.trips, COLORS.trips]]
    .map(([name, value, color]) => ({ name, value, color })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
};

const headline = (k, spent, max, left) => {
  const now = k === thisMonth(), green = s => `<em>${s}</em>`;
  if (k > thisMonth()) return [`${capital(inMonth(k))}<br>hai in programma ${green(eur0(split(k).spent))}`, ''];
  if (!max) return [`${now ? 'Finora hai speso' : `${capital(inMonth(k))} hai speso`}<br>${green(eur0(spent))}`, 'per lo stile di vita'];
  if (!now) return left >= 0
    ? [`${capital(inMonth(k))} sei rimasto<br>${green(eur0(left))} sotto il limite`, '']
    : [`${capital(inMonth(k))} hai superato<br>il limite di <em class="bad">${eur0(-left)}</em>`, ''];
  const days = daysIn(k) - +today().slice(8) + 1, ahead = lifeAhead(k), note = ahead ? `, tolti ${eur0(ahead)} già in programma` : '';
  if (left < 0) return [`Hai superato<br>il limite di <em class="bad">${eur0(-left)}</em>`, 'Quello che spendi da qui in poi lo togli alla casa'];
  const perDay = Math.floor(left / days / 100) * 100;
  return [`Puoi spendere<br>ancora ${green(eurDown(left))}`, days === 1 ? `Oggi è l'ultimo giorno di ${lower(k)}${note}` : `${perDay >= 100 ? `${eur0(perDay)} al giorno fino` : 'Fino'} al ${+endOf(k).slice(8)} ${lower(k)}${note}`];
};

const breakdown = (k, spent, max) => {
  const isLifeView = view === 'life', parts = isLifeView ? lifeParts(k) : macroParts(k), sum = parts.reduce((s, x) => s + x.value, 0);
  const scale = isLifeView ? Math.max(max, spent, 1) : Math.max(sum, 1), now = k === thisMonth();
  const mark = isLifeView && max && (now || spent > max) ? (spent > max ? max / scale : +today().slice(8) / daysIn(k)) * 100 : null;
  const row = (x, cls) => `<div class="${cls}"><i style="background:${x.color}"></i><span>${cls === 'first' ? 'Più di tutto: ' : ''}${x.name}</span><b>${eur0(x.value)}</b></div>`;
  return `<div class="switcher" role="group" aria-label="Cosa mostrare"><button type="button" data-home="life" aria-pressed="${isLifeView}">Stile di vita</button><button type="button" data-home="all" aria-pressed="${!isLifeView}">Tutte le spese</button></div>
  <div class="stack" role="img" aria-label="${parts.map(x => `${x.name} ${eur0(x.value)}`).join(', ') || 'Nessuna spesa'}"><div>${parts.map(x => `<i style="width:${(x.value / scale * 100).toFixed(2)}%;background:${x.color}"></i>`).join('')}</div>${mark === null ? '' : `<u style="left:${Math.min(99, mark).toFixed(1)}%"></u>`}</div>
  <div class="caption"><span>${sum ? `Spesi ${isLifeView ? '' : 'in tutto '}${eur0(sum)}` : 'Ancora nessuna spesa'}</span>${mark === null || !sum ? '' : `<span>${spent > max ? 'La tacca è il limite' : 'La tacca è oggi'}</span>`}${isLifeView && max ? `<span>Limite ${eur0(max)}</span>` : ''}</div>
  ${parts.length ? row(parts[0], 'first') : ''}${parts.length > 1 ? `<div class="legend">${parts.slice(1).map(x => row(x, 'item')).join('')}</div>` : ''}`;
};

const copyBanner = `<section class="banner calm"><h2>Metti al sicuro i dati</h2><p>Una volta al mese salva una copia di tutto.</p><div><button type="button" data-do="copy">Salva una copia</button><button type="button" data-do="copy-later">Non ora</button></div></section>`;
const closeBanner = () => {
  const k = toClose();
  if (k === null) return copyDue() ? copyBanner : '';
  const max = limit(k), left = max - life(k), known = max && life(k) > 0;
  const title = !known ? `${capital(lower(k))} è finito` : left >= 0 ? `${capital(lower(k))} è finito, ${eur0(left)} sotto il limite` : `${capital(lower(k))} è finito, ${eur0(-left)} oltre il limite`;
  return `<section class="banner"><h2>${title}</h2><p>${waiting().some(p => monthOf(p.day) === k) ? 'Prima conferma i pagamenti in attesa, poi fai i bonifici.' : 'Ora tocca ai bonifici di fine mese.'}</p><button type="button" data-do="close-month">Chiudi ${lower(k)}</button></section>`;
};

export const home = () => {
  const k = app.month, max = limit(k), spent = life(k), left = max - spent - lifeAhead(k), [title, sub] = headline(k, spent, max, left);
  const recent = app.S.moves.filter(m => done(m) && m.acc !== 'storico' && m.type !== 'val' && !(m.acc === 'busta' && m.day <= app.S.from));
  return `<div class="top">${monthPicker('home-month')}<button type="button" class="plain-icon" data-go="settings" aria-label="Impostazioni">${icon('settings', 24, 1.9)}</button></div>
${closeBanner()}${k === thisMonth() ? waitingBox() : ''}  <section class="pad"><h1 class="headline">${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ''}${breakdown(k, spent, max)}</section>
  <section class="pad"><div class="title-row"><h2>Ultime spese</h2>${recent.length ? '<button type="button" class="link" data-go="moves">Vedi tutte</button>' : ''}</div>
  ${recentRows(recent, 4) || '<p class="empty">Ancora niente. Tocca + per segnare la prima spesa.</p>'}</section>`;
};
