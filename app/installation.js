// Installation sur l'écran d'accueil, copie hors connexion et mise à jour.
const $ = id => document.getElementById(id);
const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function preparerInstallation() {
  let invite = null;
  const montrer = () => { $('installer').hidden = installee(); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; montrer(); });
  addEventListener('appinstalled', () => { $('installer').hidden = true; });
  $('installer').onclick = async () => {
    if (invite) {
      const demande = invite;
      invite = null;
      await demande.prompt();
      return;
    }
    $(iOS ? 'aide-ios' : 'aide-autre').hidden = false;
    $('aide').showModal();
  };
  $('fermer-aide').onclick = () => $('aide').close();
  montrer();
}

// Désactivé sur le PC de développement, où la copie cacherait les modifications en cours ; ajouter ?pwa pour l'essayer.
export function preparerHorsConnexion(annoncer, versionPrete) {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const sw = navigator.serviceWorker;
  if (!sw || (local && !new URLSearchParams(location.search).has('pwa'))) return;
  sw.onmessage = ({ data }) => { if (data.horsLigne && data.nouveaux) annoncer('L’app marche maintenant sans connexion.'); };

  sw.register('sw.js').then(async r => {
    const proposer = () => {
      const nouvelle = r.waiting;
      if (!nouvelle || !sw.controller) return;
      versionPrete(() => {
        sw.addEventListener('controllerchange', () => location.reload(), { once: true });
        nouvelle.postMessage('mettre-a-jour');
      });
    };
    r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', proposer));
    proposer();
    // Une app installée peut rester ouverte des jours : on cherche une nouvelle version à chaque retour dessus.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
    (await sw.ready).active.postMessage('garder-les-sons');
  }).catch(() => { /* l'app reste utilisable en ligne */ });
}
