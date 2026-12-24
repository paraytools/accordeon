// Écrit dans app/sw.js la liste des fichiers à garder hors connexion et une version tirée de leur contenu.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const APP = new URL('../app/', import.meta.url);

export function sceller() {
  const tous = readdirSync(APP, { recursive: true, withFileTypes: true })
    .filter(f => f.isFile())
    .map(f => pathToFileURL(`${f.parentPath}/${f.name}`).href.slice(APP.href.length))
    .filter(f => f !== 'sw.js')
    .sort();
  const sons = tous.filter(f => f.startsWith('sons/')), app = tous.filter(f => !f.startsWith('sons/'));
  const h = createHash('sha256');
  for (const f of app) {
    const contenu = readFileSync(new URL(f, APP));
    h.update(f).update(f.endsWith('.png') ? contenu : contenu.toString().replaceAll('\r\n', '\n'));
  }
  const avant = readFileSync(new URL('sw.js', APP), 'utf8');
  const apres = avant
    .replace(/const VERSION = .*;/, `const VERSION = '${h.digest('hex').slice(0, 12)}';`)
    .replace(/const APP = .*;/, `const APP = ${JSON.stringify(['./', ...app])};`)
    .replace(/const SONS = .*;/, `const SONS = ${JSON.stringify(sons)};`);
  return { avant, apres };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { avant, apres } = sceller();
  if (avant !== apres) writeFileSync(new URL('sw.js', APP), apres);
  console.log(avant === apres ? 'Déjà à jour.' : 'app/sw.js mis à jour.');
}
