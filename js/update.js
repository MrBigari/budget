// Versione sul dispositivo: sw.js conserva i file dell'app, qui si passa da soli alla versione nuova.
export const startUpdates = canReload => {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  let had = !!sw.controller, ready = false;
  const reload = () => { if (ready && canReload()) location.reload(); };
  sw.addEventListener('controllerchange', () => { ready = had; had = true; reload(); });
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) { reload(); r?.update().catch(() => { /* senza rete si riprova dopo */ }); } }))
    .catch(() => { /* senza questa parte l'app funziona, ma solo con la rete */ });
  setInterval(reload, 3000);
};
