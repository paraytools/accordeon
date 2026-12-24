// Les accordéons au choix. « Musette » est calculée ; les autres sont des enregistrements,
// chargés seulement quand on les choisit. Origine et licences : credits.html.
export const SONS = {
  musette: 'Musette',
  hohner: 'Hohner',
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

// Complète chaque note à préparer avec son enregistrement `x`, sa vitesse de lecture
// et la zone [a, b] à répéter pour la tenir.
export async function enregistrements(ctx, cle, notes) {
  const sr = ctx.sampleRate;
  if (cle === 'hohner') {
    const zones = await lire('hohner/notes.json', 'json');
    const sons = await Promise.all(zones.map(async z => decoder(ctx, await lire(`hohner/${z.fichier}`, 'arrayBuffer'))));
    return notes.map(n => {
      const i = Math.max(0, zones.findIndex(z => n.midi <= z.haut)), z = zones[i], k = sr / 44100;
      // Correction d'accord fournie, sauf pour les basses, étirées depuis la note la plus grave.
      const cents = z.cents + (n.midi < 47 ? 25 : 0);
      return {
        ...n, x: sons[i], vitesse: 2 ** ((n.midi - z.midi + cents / 100) / 12),
        a: Math.round(Math.min(z.debut, .5 * 44100) * k), b: Math.round(z.fin * k),
      };
    });
  }
  const banque = await lire(`${cle}.json`, 'json');
  return Promise.all(notes.map(async n => ({
    ...n, vitesse: 1, a: Math.round(.7 * sr), b: Math.round(2.8 * sr),
    x: await decoder(ctx, Uint8Array.from(atob(banque[n.midi]), c => c.charCodeAt(0)).buffer),
  })));
}
