// Funzioni di base: pagina, date, importi.

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ----- Date. Un mese è un numero intero: 0 = gennaio 2027, -1 = dicembre 2026 -----
export const BASE_YEAR = 2027;
export const MIN_DATE = '2020-01-01';
export const MAX_DATE = '2035-12-31';
export const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const WEEK = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];

export const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const monthOf = day => (+day.slice(0, 4) - BASE_YEAR) * 12 + +day.slice(5, 7) - 1;
export const yearOf = k => BASE_YEAR + Math.floor(k / 12);
const monthInYear = k => ((k % 12) + 12) % 12;
export const ym = k => `${yearOf(k)}-${pad(monthInYear(k) + 1)}`;
export const monthName = k => MONTHS[monthInYear(k)];
export const lower = k => monthName(k).toLowerCase();
export const daysIn = k => new Date(yearOf(k), monthInYear(k) + 1, 0).getDate();
export const thisMonth = () => monthOf(today());
export const firstOf = k => `${ym(k)}-01`;
export const endOf = k => `${ym(k)}-${pad(daysIn(k))}`;
/** "a gennaio", "ad aprile" */
export const inMonth = k => `${/^[aeiou]/.test(lower(k)) ? 'ad' : 'a'} ${lower(k)}`;
export const capital = s => s[0].toUpperCase() + s.slice(1);

export const weekday = day => WEEK[new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)).getDay()];
/** 15 gennaio, oppure 15 gennaio 2026 se l'anno non è quello in corso */
export const longDate = day => `${+day.slice(8)} ${lower(monthOf(day))}${day.slice(0, 4) === today().slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;
/** Oggi, Ieri, Venerdì 15, oppure la data intera */
export const nearDate = day => {
  const now = today();
  if (day === now) return 'Oggi';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (day === iso(y)) return 'Ieri';
  return day.slice(0, 7) === now.slice(0, 7) ? `${weekday(day)} ${+day.slice(8)}` : capital(longDate(day));
};
/** Prima data successiva ad "after" che cade nel giorno del mese indicato */
export const nextDue = (dayOfMonth, after) => {
  for (let k = monthOf(after); ; k++) {
    const d = `${ym(k)}-${pad(Math.min(dayOfMonth, daysIn(k)))}`;
    if (d > after) return d;
  }
};

// ----- Importi: sempre in centesimi interi -----
const money2 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const money0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
const minus = s => s.replace('-', '−');
export const eur = c => minus(money2.format(c / 100));
export const eur0 = c => minus(money0.format(Math.round(c / 100)));
/** Per quello che resta da spendere: mai più del vero */
export const eurDown = c => money0.format(Math.floor(c / 100));
export const signed = c => (c > 0 ? '+' : '−') + eur(Math.abs(c));
export const toInput = c => (c / 100).toFixed(2).replace('.', ',');
/** "1.234,5" -> 123450. Restituisce NaN se non è un importo */
export const parse = s => {
  s = s.trim().replace(/[€\s]/g, '').replace('−', '-');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d+(\.\d{0,2})?$/.test(s) ? Math.round(+s * 100) : NaN;
};
export const BAD_AMOUNT = 'Scrivi un importo valido, per esempio 12,50';

export const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
