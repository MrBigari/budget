// Scarica un file Excel con movimenti, riepilogo mensile e saldi.
import { today, monthName, yearOf, thisMonth } from './util.js?v=6';
import { app, accName, catName, macro, ofKind } from './data.js?v=6';
import { mine, done, live, newestFirst, firstMonth, total, balance, credit, wealth, split } from './calc.js?v=6';
import { toast } from './ui.js?v=6';

const library = () => window.XLSX ? Promise.resolve() : new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  s.integrity = 'sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw';
  s.crossOrigin = 'anonymous';
  s.onload = ok;
  s.onerror = () => { s.remove(); no(Error('Libreria Excel non caricata, controlla la connessione')); };
  document.head.append(s);
});
const TYPES = { out: 'Uscita', in: 'Entrata', tr: 'Trasferimento', rb: 'Rimborso', inv: 'Investimento', val: 'Aggiornamento valore' };
const USES = { main: 'Stipendio', liq: 'Tutti i giorni', travel: 'Viaggi', fund: 'Fondo emergenza', card: 'Addebito differito' };
const serial = d => (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) - Date.UTC(1899, 11, 30)) / 864e5;
const num = (v, z) => ({ t: 'n', v, z }), euro = c => num(c / 100, '#,##0.00 "€"');

const workbook = () => {
  const X = window.XLSX, S = app.S, book = X.utils.book_new(), add = (name, rows, widths) => { const s = X.utils.aoa_to_sheet(rows); s['!cols'] = widths.map(wch => ({ wch })); X.utils.book_append_sheet(book, s, name); return s; };
  const list = newestFirst(S.moves).reverse();
  const a = add('Movimenti', [['Data', 'Mese', 'Tipo', 'Importo', 'Conto', 'Verso conto', 'Macro categoria', 'Voce', 'Nota', 'Viaggio', 'Pagato da', 'Mia quota', 'Nel mio budget', 'Automatica', 'Recupero in stipendi', 'Tipo spesa', 'Stato'],
    ...list.map(m => { const out = m.type === 'out'; return [num(serial(m.day), 'dd/mm/yyyy'), m.day.slice(0, 7), TYPES[m.type], euro(m.amount), accName(m.acc), accName(m.to), macro(m.cat) || '', catName(m.cat), m.note, m.trip, out ? (m.by === 'lei' ? 'Lei' : 'Io') : '', out ? num(m.pct / 100, '0%') : '', out ? euro(mine(m)) : '', m.rule ? 'Sì' : '', m.months ? num(m.months, '0') : '', out ? (m.emergency ? 'Emergenza' : m.months ? 'A rate' : 'Normale') : '', !done(m) ? 'In programma' : live(m) ? 'Nei saldi' : 'Storico']; })], [11, 9, 14, 12, 15, 15, 15, 30, 28, 18, 10, 10, 14, 11, 12, 12, 12]);
  a['!autofilter'] = { ref: a['!ref'] };
  const months = Array.from({ length: thisMonth() - firstMonth() + 1 }, (_, i) => firstMonth() + i), line = (group, name, f) => { const v = months.map(f); return [group, name, ...v.map(euro), euro(v.reduce((x, y) => x + y, 0))]; };
  add('Riepilogo mensile', [['Macro categoria', 'Voce', ...months.map(k => `${monthName(k)} ${yearOf(k)}`), 'Totale'],
    ...S.categories.filter(c => c.macro === 'Entrate').map(c => line('Entrate', c.name, k => total(k, m => m.type === 'in' && m.cat === c.id))), line('Entrate', 'Quota pensione in busta paga', k => total(k, m => m.acc === 'busta')),
    ...['Necessarie', 'Stile di vita', 'Investimenti'].flatMap(g => S.categories.filter(c => c.macro === g).map(c => line(g, c.name, k => total(k, m => m.cat === c.id)))),
    line('Totali', 'Entrate', k => split(k).income), line('Totali', 'Spese, viaggi compresi', k => split(k).spent), line('Totali', 'Investimenti', k => total(k, m => m.type === 'inv'))], [16, 34, ...months.map(() => 15), 14]);
  const own = [...ofKind('conto'), ...ofKind('inv')].filter(x => x.id !== 'storico');
  add('Saldi', [['Conto', `Saldo al ${S.from.split('-').reverse().join('/')}`, 'Saldo di oggi', 'Uso'], ...own.map(x => [x.name, euro(+x.opening_cents), euro(balance(x.id)), USES[x.role] || '']), ['Credito spese in due', euro(0), euro(credit())], ['Patrimonio', euro(own.reduce((s, x) => s + +x.opening_cents, 0)), euro(wealth())]], [24, 20, 16, 18]);
  return book;
};
export const exportExcel = async () => {
  try { await library(); window.XLSX.writeFile(workbook(), `Spese ${today()}.xlsx`); toast('File Excel creato'); }
  catch (e) { toast(e.message); }
};
