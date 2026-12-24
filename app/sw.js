// Hors connexion : l'app est gardée en entier à l'installation, puis les sons un par un.
// VERSION et les listes sont écrites par `npm run sceller`, à lancer avant chaque publication.
const VERSION = '8bb10643d416';
const APP = ["./","app.js","calcul.js","carnet.js","credits.html","enregistrement.js","icones/192.png","icones/512.png","icones/apple-180.png","icones/masque-512.png","index.html","installation.js","interface.js","manifest.webmanifest","morceaux.js","moteur.js","musique.js","sons.js","standards.js","style.css","synthese.js"];
const SONS = ["sons/hohner/47.wav","sons/hohner/50.wav","sons/hohner/54.wav","sons/hohner/55.wav","sons/hohner/57.wav","sons/hohner/59.wav","sons/hohner/60.wav","sons/hohner/62.wav","sons/hohner/64.wav","sons/hohner/66.wav","sons/hohner/67.wav","sons/hohner/69.wav","sons/hohner/71.wav","sons/hohner/72.wav","sons/hohner/74.wav","sons/hohner/76.wav","sons/hohner/79.wav","sons/hohner/LICENSE.txt","sons/hohner/notes.json","sons/sans-vibrato.json","sons/tango-brillant.json","sons/tango-doux.json","sons/vibrant-clair.json","sons/vibrant-doux.json"];
const CACHE_APP = `app-${VERSION}`, CACHE_SONS = 'sons-1';

self.addEventListener('install', e => {
  // `reload` évite de garder une vieille copie du navigateur.
  e.waitUntil(caches.open(CACHE_APP).then(c => c.addAll(APP.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const nom of await caches.keys()) {
      if (nom.startsWith('app-') && nom !== CACHE_APP) await caches.delete(nom);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r ?? fetch(e.request)));
});

// La nouvelle version attend que la personne touche « Mettre à jour ».
self.addEventListener('message', e => { if (e.data === 'mettre-a-jour') self.skipWaiting(); });

// L'app demande les sons une fois prête : un téléchargement interrompu reprend au lancement suivant.
self.addEventListener('message', e => {
  if (e.data !== 'garder-les-sons') return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE_SONS);
    let nouveaux = 0;
    try {
      for (const f of SONS) if (!await cache.match(f)) { await cache.add(f); nouveaux++; }
      e.source?.postMessage({ horsLigne: true, nouveaux });
    } catch { /* pas de réseau : on réessaiera */ }
  })());
});
