# budget

App personale per le spese. È una pagina statica (GitHub Pages) che legge e scrive i dati su Supabase: qui dentro non ci sono dati, solo il codice.

| File | Cosa contiene |
| --- | --- |
| `index.html` | struttura della pagina |
| `style.css` | tutto l'aspetto |
| `js/config.js` | indirizzo e chiave pubblica del progetto Supabase |
| `js/data.js` | lettura e scrittura dei dati |
| `js/calc.js` | tutti i calcoli: saldi, limite, viaggi, chiusura del mese |
| `js/util.js`, `js/icons.js`, `js/ui.js` | date e importi, icone e colori, pezzi di interfaccia comuni |
| `js/home.js`, `moves.js`, `accounts.js`, `analysis.js`, `settings.js`, `setup.js` | una schermata per file |
| `js/entry.js`, `js/closing.js` | inserimento di un movimento, chiusura del mese |
| `js/payments.js` | pagamenti Apple Pay da confermare e collegamento con l'iPhone |
| `js/excel.js` | file Excel da scaricare |
| `js/backup.js` | copia di sicurezza completa e ripristino |
| `js/main.js` | accesso, passaggio tra le schermate, tocchi |

Quando si modifica un file `.js` o `.css`, aumentare ovunque il numero `?v=`, così i telefoni non mescolano versioni vecchie e nuove.

Gli script SQL, il file Excel e le copie di sicurezza contengono dati personali: non vanno caricati qui.
