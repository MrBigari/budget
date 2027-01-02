// Conserva i file dell'app sul dispositivo, così si apre anche senza rete. I dati di Supabase non passano da qui.
// VERSION e FILES li scrive la pubblicazione: ogni file ha la sua impronta, così non si conserva mai una versione mista.
const VERSION = '7';
const FILES = {
  "./": "053c51f52528c6342a8783f3ef65fb4029b696222bb7ab027cea50bbf161b321",
  "icona.png": "7a01ca6637e049c3c514048ced08643875f5d337bc75f31b0c19cbd494d153a5",
  "style.css?v=7": "84a0e862028f3f48f2d77cf09c2b8bea1fafda9a6bd85cbb4f1ac6e108a63e47",
  "js/accounts.js?v=7": "79c65e72e3820ac7f6fefd6a55172e08161472750e98b3b9797d390f335aa56e",
  "js/analysis.js?v=7": "24dea5b1e25e4573e3c32d96ab11cb12afd0ce1d0017ebab5c4fafc9d82c6906",
  "js/backup.js?v=7": "9a2ec8ab445890c845773e9becf06db4642817a7072816d899cc2663ad5f7bf1",
  "js/calc.js?v=7": "839ccc4f465cf6930d81f78693cb50e9b3f73fa769f9177a4e0047cc8fd6aa44",
  "js/closing.js?v=7": "ccfe70ba48149bc02b8130491fa3bec22c411bdb942e382f455c765b92b7d909",
  "js/config.js?v=7": "d2556621d59aaac9ed56170fcf35f46b1d3da01287e916271fd189473d958a1b",
  "js/data.js?v=7": "b4e61e0ebc7b8eaa35a27a61f0ae8f8db136365c164248aae38907348693f467",
  "js/entry.js?v=7": "d37bdbf397d5f4a6faaf3d6d546588b1e789709e27a2118375d0604826bcdcc5",
  "js/excel.js?v=7": "d13cdcfde6809b3484df245a6bde897285a9309399b48d352a1a30f5f9efa56d",
  "js/home.js?v=7": "c4c79cc9496923b901fed672766e7bf48b3a635c4471281a026b9be66f542185",
  "js/icons.js?v=7": "972dd254366e8ff87bb328e5aa21032f61beeaf2ae5ea05e27e4255b75bf12ab",
  "js/main.js?v=7": "31ec59a672f3336927e6a5849ab4d8a71dfa049361fc2ec276b62304a0e87933",
  "js/moves.js?v=7": "0d0afeaca2cda9fabe2bb9a638f1e80c48e69e2a902c5a47f026ab27c86563a2",
  "js/payments.js?v=7": "1231ff9b434621fb3e275185792291bea7db85192eac8dd1dc2f585414730f74",
  "js/settings.js?v=7": "dfa6aa60ab5ed53d13d66751f2d5de7d22e2be7bbd84ca583a177a1f5c2b0e3c",
  "js/setup.js?v=7": "855da63d19e86b4ad0b881207d4aa2c994435ac295d0dfe339d304b30e309b69",
  "js/sync.js?v=7": "7ba01a04a53fca90cf09f814fc2de91203aca3f20f25762954512530d31bfaaf",
  "js/ui.js?v=7": "396118e7a950304eee00485f3e33b763e92a598c24be134c8ed6d7c2a8857fda",
  "js/update.js?v=7": "a3826abdae1d191a2d3a232cdf82a59df363b3ea0ba1a5095304abae1dd141b0",
  "js/util.js?v=7": "4b9fb8dcb5ef5dc7bd33167b8ccd91c585ff11ab8e6fb45c016d5524263bc2b9"
};
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
const FONT = 'https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600;700&display=swap';
const OUTSIDE = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
// altri siti dello stesso indirizzo hanno le loro copie: qui si toccano solo quelle che iniziano così
const PREFIX = 'spese-v', CACHE = PREFIX + VERSION;

const print = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const install = async () => {
  const c = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([url, mark]) => {
    const r = await fetch(url, { cache: 'reload' }), body = await r.arrayBuffer();
    if (!r.ok || await print(body) !== mark) throw new Error(`File non aggiornato: ${url}`);
    await c.put(url, new Response(body, { headers: { 'content-type': r.headers.get('content-type') || '' } }));
  }));
  const lib = await fetch(LIB);
  if (!lib.ok) throw new Error('Libreria non disponibile');
  await c.put(LIB, lib);
  try {
    const css = await fetch(FONT), text = await css.clone().text();
    await c.put(FONT, css);
    await c.addAll([...new Set(text.match(/https:\/\/fonts\.gstatic\.com\/[^)'"]+/g) || [])]);
  } catch { /* senza il carattere l'app usa quello del telefono */ }
};
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(install()); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), base = new URL(self.registration.scope), own = u.origin === base.origin;
  if (r.method !== 'GET' || (!own && !OUTSIDE.includes(u.host))) return;
  const page = r.mode === 'navigate';
  if (page && ![base.pathname, `${base.pathname}index.html`].includes(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(page ? './' : r, { ignoreVary: true });
    if (hit) return hit;
    const fresh = await fetch(r);
    if (!own && (fresh.ok || fresh.type === 'opaque')) await c.put(r, fresh.clone());
    return fresh;
  })());
});
