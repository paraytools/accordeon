// Les accordéons au choix. « Musette » est calculée ; les autres sont des enregistrements,
// chargés seulement quand on les choisit. Origine et licences : credits.html.
export const SONS = {
  hohner: 'Hohner',
  musette: 'Musette',
  'vibrant-clair': 'Vibrant clair',
  'vibrant-doux': 'Vibrant doux',
  'sans-vibrato': 'Sans vibrato',
  'tango-brillant': 'Tango brillant',
  'tango-doux': 'Tango doux',
};

async function lire(chemin, format) {
  const r = await fetch(new URL(`./sons/${chemin}`, import.meta.url));
  if (!r.ok) throw new Error(`${chemin} : ${r.status}`);
  return r[format]();
}
const decoder = async (ctx, octets) => (await ctx.decodeAudioData(octets)).getChannelData(0);

// Donne une fonction qui complète une note à préparer avec son enregistrement `x`, sa vitesse de lecture
// et la zone [a, b] à répéter pour la tenir. Chaque enregistrement n'est décodé qu'au moment utile.
export async function enregistrements(ctx, cle) {
  const sr = ctx.sampleRate;
  if (cle === 'hohner') {
    const zones = await lire('hohner/notes.json', 'json'), sons = new Map();
    return async n => {
      const z = zones[Math.max(0, zones.findIndex(x => n.midi <= x.haut))], k = sr / 44100;
      if (!sons.has(z)) sons.set(z, lire(`hohner/${z.fichier}`, 'arrayBuffer').then(o => decoder(ctx, o)));
      // Correction d'accord fournie, sauf pour les basses, étirées depuis la note la plus grave.
      const cents = z.cents + (n.midi < 47 ? 25 : 0);
      return {
        ...n, x: await sons.get(z), vitesse: 2 ** ((n.midi - z.midi + cents / 100) / 12),
        a: Math.round(Math.min(z.debut, .5 * 44100) * k), b: Math.round(z.fin * k),
      };
    };
  }
  const banque = await lire(`${cle}.json`, 'json');
  return async n => ({
    ...n, vitesse: 1, a: Math.round(.7 * sr), b: Math.round(2.8 * sr),
    x: await decoder(ctx, Uint8Array.from(atob(banque[n.midi]), c => c.charCodeAt(0)).buffer),
  });
}
